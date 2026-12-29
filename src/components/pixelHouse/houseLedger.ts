/**
 * 記帳：分類、加總、餅乾罐（預算）、存錢筒、他的評語（不碰畫面、存檔），好測。
 * 這是使用者自己的錢，跟小屋的金幣是兩回事；內容不會自己送給 AI，要自己按「跟他說」。
 */

export type CatId = "food" | "drink" | "move" | "shop" | "fun" | "home" | "health" | "other" | "income";
export const CATS: readonly { id: CatId; name: string }[] = [
  { id: "food", name: "吃飯" },
  { id: "drink", name: "飲料點心" },
  { id: "move", name: "交通" },
  { id: "shop", name: "購物" },
  { id: "fun", name: "玩樂" },
  { id: "home", name: "家用房租" },
  { id: "health", name: "看病保健" },
  { id: "other", name: "其他" },
  { id: "income", name: "收入" },
];
export const CAT_NAME = Object.fromEntries(CATS.map((c) => [c.id, c.name])) as Record<CatId, string>;

export interface Entry {
  id: string;
  /** 哪一天的（毫秒） */
  at: number;
  amount: number;
  cat: CatId;
  note: string;
}
export interface Goal {
  name: string;
  target: number;
  saved: number;
}
export interface LedgerMeta {
  /** 每個月的預算；0 = 沒設 */
  budget: number;
  goal: Goal | null;
}

// ===== 月份 =====

/** 2026-12 */
export const monthKey = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
export function shiftMonth(key: string, n: number): string {
  const [y, m] = key.split("-").map(Number);
  return monthKey(new Date(y, m - 1 + n, 1));
}
export const monthName = (key: string) => `${Number(key.slice(0, 4))} 年 ${Number(key.slice(5))} 月`;

// ===== 金額 =====

/** 四捨五入到小數兩位 */
export const money = (n: number) => Math.round(n * 100) / 100;
export const showMoney = (n: number) => money(n).toLocaleString("en-US", { maximumFractionDigits: 2 });

/** 按數字鍵：最多八位數、小數兩位 */
export function press(text: string, key: string): string {
  if (key === "back") return text.slice(0, -1);
  if (key === ".") return text.includes(".") ? text : `${text || "0"}.`;
  const next = (text === "0" ? "" : text) + key;
  const [int, dec = ""] = next.split(".");
  return int.length > 8 || dec.length > 2 ? text : next.replace(/^0+(?=\d)/, "");
}

// ===== 加總 =====

export interface MonthSum {
  spend: number;
  income: number;
  /** 花最多的在前面 */
  cats: { id: CatId; sum: number; n: number }[];
}
export function monthSum(list: readonly Entry[]): MonthSum {
  const by = new Map<CatId, { sum: number; n: number }>();
  let spend = 0;
  let income = 0;
  for (const e of list) {
    if (e.cat === "income") {
      income += e.amount;
      continue;
    }
    spend += e.amount;
    const c = by.get(e.cat) ?? { sum: 0, n: 0 };
    by.set(e.cat, { sum: c.sum + e.amount, n: c.n + 1 });
  }
  return { spend: money(spend), income: money(income), cats: [...by].map(([id, v]) => ({ id, sum: money(v.sum), n: v.n })).sort((a, b) => b.sum - a.sum) };
}
/** 照日子分組，新的在上面 */
export function byDay(list: readonly Entry[]): { day: string; at: number; spend: number; items: Entry[] }[] {
  const out = new Map<string, { day: string; at: number; spend: number; items: Entry[] }>();
  for (const e of [...list].sort((a, b) => b.at - a.at)) {
    const d = new Date(e.at);
    const key = `${d.getMonth() + 1}/${d.getDate()}`;
    const g = out.get(key) ?? { day: key, at: e.at, spend: 0, items: [] };
    g.items.push(e);
    if (e.cat !== "income") g.spend = money(g.spend + e.amount);
    out.set(key, g);
  }
  return [...out.values()];
}

// ===== 餅乾罐：這個月的預算 =====

export const COOKIES = 30;
/** 罐子裡還有幾片：還有錢就至少一片 */
export function cookiesLeft(budget: number, spend: number): number {
  if (!(budget > 0)) return 0;
  return Math.max(0, Math.min(COOKIES, Math.ceil(((budget - spend) / budget) * COOKIES)));
}
/** 照這個月到目前的速度，幾號會吃完；撐得到月底、還沒開始花就是 null */
export function runsOut(budget: number, spend: number, now: Date): number | null {
  const today = now.getDate();
  if (!(budget > 0) || !(spend > 0) || spend >= budget) return null;
  const days = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
  const day = Math.floor(budget / (spend / today)) + 1;
  // 月初花一筆大的不準，前三天先不說
  return today >= 3 && day <= days ? Math.max(day, today + 1) : null;
}
/** 餅乾疊在罐子裡的位置（罐子圖的格子）：一排五片，一排一排往上，左右錯開 */
export function cookieSpot(i: number): { x: number; y: number } {
  const row = Math.floor(i / 5);
  return { x: 5 + (i % 5) * 13 + (row % 2 ? 1 : 0), y: 70 - row * 9 - ((i * 7) % 3) + 1 };
}

// ===== 他的評語 =====

const LINES: Record<CatId, readonly string[]> = {
  food: ["有吃飽就好", "吃了什麼好料？", "下次帶我去", "吃飯的錢不要省"],
  drink: ["又是珍奶嗎", "少糖了沒", "也幫我買一杯", "這杯看起來很好喝"],
  move: ["路上小心", "今天跑了好遠", "辛苦了，回家休息", "下次我陪你走"],
  shop: ["買了什麼？給我看", "是需要還是想要？", "拆箱叫我", "放得下嗎"],
  fun: ["玩得開心嗎", "這個錢花得值得", "下次一起", "開心最重要"],
  home: ["家裡靠你了", "這個省不了", "大人的味道", "繳完就安心了"],
  health: ["有好一點嗎", "要按時吃藥", "身體比較重要", "多喝水，早點睡"],
  other: ["記下來就不會忘", "收到", "這是什麼神祕支出", "好，寫上去了"],
  income: ["恭喜進帳", "今天請我吃飯嗎", "辛苦賺來的", "先存一點起來"],
};
const LATE = ["這麼晚還在吃宵夜？", "半夜最容易亂買喔"];
const BIG = ["這筆有點大，我陪你", "哇，大手筆"];
const LOW = ["罐子快見底了", "剩沒幾片了，省一點"];
const EMPTY = ["罐子空了…先吃我的", "下個月再裝滿吧"];
const pick = (list: readonly string[], rand: () => number) => list[Math.min(list.length - 1, Math.floor(rand() * list.length))];
export const ALL_LINES: readonly string[] = [...Object.values(LINES).flat(), ...LATE, ...BIG, ...LOW, ...EMPTY];

/** 記完一筆他說什麼：先看罐子，再看這筆大不大、幾點，最後照分類 */
export function remark(e: Entry, ctx: { budget: number; spend: number; hour: number }, rand: () => number = Math.random): string {
  if (e.cat === "income") return pick(LINES.income, rand);
  if (ctx.budget > 0) {
    if (ctx.spend >= ctx.budget) return pick(EMPTY, rand);
    if (cookiesLeft(ctx.budget, ctx.spend) <= 5) return pick(LOW, rand);
    if (e.amount >= ctx.budget * 0.2) return pick(BIG, rand);
  }
  if ((ctx.hour >= 23 || ctx.hour < 4) && (e.cat === "food" || e.cat === "drink" || e.cat === "shop")) return LATE[e.cat === "shop" ? 1 : 0];
  return pick(LINES[e.cat], rand);
}
/** 按「跟他說」：寫進小屋的事 */
export function tellText(e: Entry): string {
  const what = e.note ? `「${e.note}」` : CAT_NAME[e.cat];
  return e.cat === "income" ? `{user}記帳：有一筆收入 ${showMoney(e.amount)} 元${e.note ? `（${e.note}）` : ""}` : `{user}記帳：${what}花了 ${showMoney(e.amount)} 元`;
}

// ===== 存錢筒 =====

export const putIn = (g: Goal, n: number): Goal => ({ ...g, saved: Math.max(0, money(g.saved + n)) });
export const isFull = (g: Goal) => g.saved >= g.target;
/** 敲幾下會破 */
export const HITS = 3;
/** 存滿敲開的時候小屋給的金幣 */
export const GOAL_COINS = 300;
/** 每天第一次記帳 */
export const DAILY_COINS = 30;

// ===== 讀存檔 =====

const CAT_IDS = new Set<string>(CATS.map((c) => c.id));
const pos = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v) && v > 0;
export function parseEntries(raw: unknown): Entry[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((e): e is Entry => !!e && typeof e === "object" && typeof e.id === "string" && pos(e.at) && pos(e.amount) && CAT_IDS.has(e.cat))
    .map((e) => ({ id: e.id, at: e.at, amount: money(e.amount), cat: e.cat, note: typeof e.note === "string" ? e.note.slice(0, 40) : "" }));
}
export function parseMeta(raw: unknown): LedgerMeta {
  const r = (raw && typeof raw === "object" ? raw : {}) as { budget?: unknown; goal?: Partial<Goal> | null };
  const g = r.goal;
  return {
    budget: pos(r.budget) ? money(r.budget) : 0,
    goal: g && typeof g === "object" && pos(g.target) ? { name: typeof g.name === "string" ? g.name.slice(0, 20) : "", target: money(g.target), saved: pos(g.saved) ? money(g.saved) : 0 } : null,
  };
}
