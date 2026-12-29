/**
 * 記帳的存取：每個月一筆，存在 settings 表 pixel-house-ledger-<年-月>（自動進備份和同步），
 * 預算和存錢筒在 pixel-house-ledger-meta。規則在 houseLedger.ts。
 */
import { computed, ref } from "vue";
import { db, DB_STORES } from "@/db/database";
import { scheduleSelfHostedAutoSync } from "@/services/selfHostedSyncState";
import { useGameEconomyStore } from "@/stores/gameEconomy";
import { countDaily, loadHouseLifeState, saveHouseLifeState } from "./houseLife";
import { DAILY_COINS, GOAL_COINS, isFull, money, monthKey, monthSum, parseEntries, parseMeta, putIn, tellText, type CatId, type Entry, type Goal, type LedgerMeta } from "./houseLedger";
import { logHouseNews } from "./houseNews";
import { WARDROBE_WALLET_ID } from "./wardrobeData";
import { earnCoins } from "./wardrobeShop";

const KEY = "pixel-house-ledger-";
const META = `${KEY}meta`;

export interface CoinLog {
  id: string;
  at: number;
  /** 收入是正的，花掉是負的 */
  amount: number;
  text: string;
}

export function useHouseLedger() {
  const meta = ref<LedgerMeta>({ budget: 0, goal: null });
  /** 正在看的月份 */
  const month = ref(monthKey(new Date()));
  const entries = ref<Entry[]>([]);
  /** 這個月（現在）的：餅乾罐用，翻到別的月份也不變 */
  const current = ref<Entry[]>([]);
  const ready = ref(false);
  const sum = computed(() => monthSum(entries.value));
  const spent = computed(() => monthSum(current.value).spend);

  const read = async (key: string) => parseEntries(await db.get<unknown>(DB_STORES.SETTINGS, KEY + key));
  /** 寫入一個一個排隊：連點兩下不會互相蓋掉 */
  let queue: Promise<unknown> = Promise.resolve();
  function edit(key: string, change: (list: Entry[]) => Entry[]): Promise<void> {
    const job = queue.then(async () => {
      // 拆掉 Vue 的外殼再存
      const next = JSON.parse(JSON.stringify(change(await read(key)))) as Entry[];
      await db.put(DB_STORES.SETTINGS, next, KEY + key);
      scheduleSelfHostedAutoSync();
      if (key === month.value) entries.value = next;
      if (key === monthKey(new Date())) current.value = next;
    });
    queue = job.catch(() => undefined);
    return job;
  }

  /** 打開的時候讀；設過存錢筒的話桌上會擺一隻小豬，所以進小屋也讀一次 meta */
  async function loadMeta() {
    try {
      await db.init();
      meta.value = parseMeta(await db.get<unknown>(DB_STORES.SETTINGS, META));
    } catch {
      // 讀不到就當成沒設過
    }
  }
  async function open() {
    ready.value = false;
    await loadMeta();
    const now = monthKey(new Date());
    month.value = now;
    current.value = entries.value = await read(now).catch(() => []);
    ready.value = true;
  }
  async function show(key: string) {
    month.value = key;
    const got = await read(key).catch(() => []);
    if (month.value === key) entries.value = got;
  }

  async function saveMeta(next: Partial<LedgerMeta>) {
    meta.value = { ...meta.value, ...next };
    await db.put(DB_STORES.SETTINGS, JSON.parse(JSON.stringify(meta.value)), META);
    scheduleSelfHostedAutoSync();
  }

  /** 記一筆；回傳這一筆，和今天第一次記的金幣 */
  async function add(amount: number, cat: CatId, note: string, at: number): Promise<{ entry: Entry; coins: number }> {
    const entry: Entry = { id: `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`, at, amount: money(amount), cat, note: note.trim().slice(0, 40) };
    await edit(monthKey(new Date(at)), (l) => [...l, entry]);
    const counted = countDaily(loadHouseLifeState(), "ledger", 1, new Date());
    if (!counted) return { entry, coins: 0 };
    saveHouseLifeState(counted);
    await earnCoins(DAILY_COINS, "小屋：今天有記帳", "pixel-house:ledger:daily");
    return { entry, coins: DAILY_COINS };
  }
  const remove = (e: Entry) => edit(monthKey(new Date(e.at)), (l) => l.filter((x) => x.id !== e.id));
  const restore = (e: Entry) => edit(monthKey(new Date(e.at)), (l) => (l.some((x) => x.id === e.id) ? l : [...l, e]));
  /** 使用者自己按的才寫進「小屋的事」，再由使用者決定要不要傳給他 */
  const tell = (e: Entry) => logHouseNews(tellText(e), "user");

  const setBudget = (n: number) => saveMeta({ budget: Math.max(0, money(n)) });
  const setGoal = (goal: Goal | null) => saveMeta({ goal });
  const save = (n: number) => (meta.value.goal ? saveMeta({ goal: putIn(meta.value.goal, n) }) : Promise.resolve());
  /** 敲開小豬：存滿了才有；拿到金幣就把目標清掉 */
  async function smash(): Promise<boolean> {
    const g = meta.value.goal;
    if (!g || !isFull(g)) return false;
    await saveMeta({ goal: null });
    await earnCoins(GOAL_COINS, `小屋：存到${g.name || "目標"}了`, "pixel-house:ledger:goal");
    logHouseNews(`{user}的存錢筒存滿了${g.name ? `（${g.name}）` : ""}，跟{char}一起把小豬敲開`, "user");
    return true;
  }

  // ===== 小屋金幣：跟商店、遊戲同一個錢包 =====
  const coins = ref<{ balance: number; list: CoinLog[]; earn: number; spend: number }>({ balance: 0, list: [], earn: 0, spend: 0 });
  async function loadCoins() {
    try {
      const store = useGameEconomyStore();
      await store.loadState(WARDROBE_WALLET_ID);
      const all = store.getTransactions(WARDROBE_WALLET_ID);
      const now = new Date();
      const from = new Date(now.getFullYear(), now.getMonth(), 1).getTime();
      const mine = all.filter((t) => t.timestamp >= from);
      const add = (type: string) => mine.filter((t) => t.type === type).reduce((s, t) => s + t.amount, 0);
      coins.value = {
        balance: store.getBalance(WARDROBE_WALLET_ID),
        earn: add("income"),
        spend: add("expense"),
        list: all.slice(0, 60).map((t) => ({ id: t.id, at: t.timestamp, amount: t.type === "income" ? t.amount : -t.amount, text: (t.description || (t.type === "income" ? "收入" : "支出")).replace(/^小屋：/, "") })),
      };
    } catch {
      // 讀不到錢包就留空
    }
  }

  return { meta, month, entries, ready, sum, spent, open, show, loadMeta, add, remove, restore, tell, setBudget, setGoal, save, smash, coins, loadCoins };
}
