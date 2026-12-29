/**
 * 廚房和購物清單：存檔、付錢、他出門買菜、端上桌的菜（規則和內容在 houseKitchen.ts）。
 *
 * 省電：沒有一直跑的計時器。他出門只記「幾點回來」，時間到了由小屋那邊的 syncOut（一次性）叫 settleTrip。
 */
import { computed, ref, watch, type Ref } from "vue";
import { countDaily, dailyLeft, dayKey, loadHouseLifeState, payCapped, rollDay, saveHouseLifeState } from "./houseLife";
import {
  addStock,
  COOK_DAILY_CAP,
  CRAVING_BONUS,
  cravingOf,
  eatLine,
  FIRST_THREE_STARS,
  foodToBuy,
  HIS_WISHES,
  listFood,
  listOwn,
  missingFor,
  RECIPE_BY_ID,
  sellPrice,
  starsOf,
  stockCost,
  stockCount,
  stockText,
  TRIP_MS,
  useStock,
  WISH_CHANCE,
  WISH_DAILY,
  type DishId,
  type IngId,
  type KitchenState,
  type Stars,
} from "./houseKitchen";
import { logHouseNews } from "./houseNews";
import { SAY_MS, type PatMood } from "./houseLines";
import { earnCoins, payCoins } from "./wardrobeShop";

/** 他去餐桌吃你做的菜（ACTS 以外的動作，站哪由小屋那邊算） */
export const EAT_ACT = "eat-dish";

export interface CookResult {
  dish: DishId;
  stars: Stars;
  /** 第一次做到三顆星：多給多少 */
  first: number;
  /** 剛好是他今天想吃的 */
  craved: boolean;
  /** 現在賣掉可以拿多少（今天的上限用完就是 0） */
  price: number;
}

export function useHouseKitchen(deps: {
  charId: Ref<string | null>;
  pronoun: Ref<string>;
  act: Ref<string>;
  walking: Ref<boolean>;
  /** 他在家、醒著、沒在忙 */
  free: Ref<boolean>;
  ask: (act: string) => boolean;
  speak: (text: string, ms: number) => void;
  react: (mood: PatMood, text: string) => void;
  notify: (text: string, now?: boolean) => void;
}) {
  const kitchen = ref<KitchenState>(loadHouseLifeState().kitchen);
  let busy = false;

  /** 改完存起來：先讀最新的存檔再改，別的玩法剛存的東西不會被蓋掉 */
  function patch(next: Partial<KitchenState>) {
    const state = loadHouseLifeState();
    kitchen.value = { ...state.kitchen, ...next };
    saveHouseLifeState({ ...state, kitchen: kitchen.value });
  }

  /** 他今天想吃什麼（沒人住就沒有） */
  const craving = computed<DishId | null>(() => (deps.charId.value ? cravingOf(dayKey(new Date()), deps.charId.value) : null));

  // ===== 做菜 =====

  /** 做完了：用掉食材、算星星。食材做完才扣，中途不做了不會少東西 */
  async function finish(dish: DishId, scores: number[]): Promise<CookResult | null> {
    const r = RECIPE_BY_ID[dish];
    const left = useStock(kitchen.value.stock, r);
    if (!left) return null;
    const stars = starsOf(scores);
    const before = kitchen.value.best[dish] ?? 0;
    const first = stars === 3 && before < 3;
    patch({ stock: left, best: stars > before ? { ...kitchen.value.best, [dish]: stars } : kitchen.value.best });
    if (first) await earnCoins(FIRST_THREE_STARS, `小屋：${r.name}做到三顆星`, `pixel-house:cook:first:${dish}`);
    return { dish, stars, first: first ? FIRST_THREE_STARS : 0, craved: craving.value === dish, price: Math.min(sellPrice(r, stars), dailyLeft(rollDay(loadHouseLifeState(), new Date()), "cookSale", COOK_DAILY_CAP)) };
  }

  /** 端給他：放在餐桌上，他有空就過來吃 */
  function serve(dish: DishId, stars: Stars) {
    patch({ served: { dish, stars, at: Date.now() } });
    const r = RECIPE_BY_ID[dish];
    if (deps.free.value && deps.ask(EAT_ACT)) deps.speak("這是給我的嗎？", SAY_MS);
    else deps.notify(`${r.name}放在餐桌上了，${deps.pronoun.value}有空就會來吃`, true);
  }

  async function sell(dish: DishId, stars: Stars) {
    const r = RECIPE_BY_ID[dish];
    const { state, paid } = payCapped(loadHouseLifeState(), "cookSale", COOK_DAILY_CAP, sellPrice(r, stars), new Date());
    saveHouseLifeState(state);
    if (paid > 0) await earnCoins(paid, `小屋：${r.name}賣給鄰居`, `pixel-house:cook:sale:${dish}`);
    deps.notify(paid > 0 ? `${r.name}賣給鄰居了　＋${paid} 金幣` : `今天鄰居都吃飽了，${r.name}送給他們嚐嚐`, true);
    logHouseNews(`{user}做了${r.name}賣給鄰居`, "user");
  }

  /** 挑下一件事之前：桌上有菜就先去吃 */
  function pickExtra(current: string): string | null {
    return kitchen.value.served && deps.free.value && current !== EAT_ACT ? EAT_ACT : null;
  }

  // 走到餐桌了：先說一句
  watch(deps.walking, (now, was) => {
    const s = kitchen.value.served;
    if (was && !now && deps.act.value === EAT_ACT && s) deps.speak(s.stars === 3 ? "哇，看起來好好吃" : s.stars === 2 ? "我要開動了" : "嗯…是焦糖色的", SAY_MS);
  });

  watch(deps.act, (_next, prev) => {
    // 吃完了（走到一半被叫走的不算，桌上還留著）
    const s = kitchen.value.served;
    if (prev === EAT_ACT && s && eating) {
      eating = false;
      void ate(s.dish, s.stars);
    }
    // 翻完冰箱：想到要買什麼就寫上去
    if (prev === "fridge" && deps.free.value && Math.random() < WISH_CHANCE) wish();
  });
  let eating = false;
  watch(
    () => deps.act.value === EAT_ACT && !deps.walking.value,
    (there) => {
      if (there) eating = true;
    },
    { flush: "sync" },
  );

  async function ate(dish: DishId, stars: Stars) {
    const r = RECIPE_BY_ID[dish];
    const craved = craving.value === dish;
    patch({ served: null });
    deps.react(stars === 1 ? "sleepy" : "happy", eatLine(r, stars, craved));
    logHouseNews(craved ? `{user}做了{char}今天想吃的${r.name}，{char}吃光光` : stars === 1 ? `{user}做的${r.name}有點焦，{char}還是吃完了` : `{user}做了${r.name}，{char}吃光光`, "user");
    if (!craved || stars < 2) return;
    const counted = countDaily(loadHouseLifeState(), "craving", 1, new Date());
    if (!counted) return;
    saveHouseLifeState(counted);
    await earnCoins(CRAVING_BONUS, `小屋：做了${deps.pronoun.value}想吃的${r.name}`, "pixel-house:cook:craving");
    deps.notify(`剛好是${deps.pronoun.value}今天想吃的　＋${CRAVING_BONUS} 金幣`);
  }

  // ===== 購物清單 =====

  const setList = (list: KitchenState["list"]) => patch({ list });
  const addOwn = (text: string) => setList(listOwn(kitchen.value.list, text));
  const addFood = (id: IngId, n = 1) => setList(listFood(kitchen.value.list, id, n));
  const addMissing = (dish: DishId) => setList(missingFor(RECIPE_BY_ID[dish], kitchen.value.stock).reduce((l, id) => (l.some((i) => i.food === id && !i.done) ? l : listFood(l, id)), kitchen.value.list));
  const toggle = (id: string) => setList(kitchen.value.list.map((i) => (i.id === id && !i.food ? { ...i, done: !i.done } : i)));
  const setCount = (id: string, n: number) => setList(n < 1 ? kitchen.value.list.filter((i) => i.id !== id) : kitchen.value.list.map((i) => (i.id === id ? { ...i, n: Math.min(9, n) } : i)));
  const remove = (id: string) => setList(kitchen.value.list.filter((i) => i.id !== id));
  const clearDone = () => setList(kitchen.value.list.filter((i) => !i.done));

  /** 他自己寫上去的（一天最多兩樣） */
  function wish() {
    const open = kitchen.value.list.filter((i) => !i.done).map((i) => i.text);
    const left = HIS_WISHES.filter((w) => !open.includes(w));
    if (!left.length) return;
    const counted = countDaily(loadHouseLifeState(), "wish", WISH_DAILY, new Date());
    if (!counted) return;
    saveHouseLifeState(counted);
    const text = left[Math.floor(Math.random() * left.length)];
    setList(listOwn(kitchen.value.list, text, true));
    deps.speak(`${text}…寫到清單上好了`, SAY_MS);
    logHouseNews(`{char}在購物清單上寫了「${text}」`, "char", deps.charId.value ?? undefined);
  }

  /** 買清單上的食材。him：叫他去買（幾分鐘後回來）；不然外送馬上到。回傳做了沒 */
  async function buy(him: boolean): Promise<boolean> {
    const items = foodToBuy(kitchen.value.list);
    if (busy || !stockCount(items)) return false;
    if (him && (!deps.free.value || !deps.charId.value)) {
      deps.notify(`${deps.pronoun.value}現在不能出門，可以先叫外送`, true);
      return false;
    }
    busy = true;
    try {
      const cost = stockCost(items, !him);
      const paid = await payCoins(cost, `小屋：${him ? "買菜" : "外送食材"}（${stockText(items)}）`, `pixel-house:grocery:${him ? "trip" : "delivery"}`);
      if (!paid.ok) {
        deps.notify(paid.error === "insufficient_funds" ? `金幣不夠（要 ${cost} 金幣）` : "付款失敗，再試一次", true);
        return false;
      }
      const list = kitchen.value.list.filter((i) => !i.food || i.done);
      if (him) {
        patch({ list, trip: { until: Date.now() + TRIP_MS, items, charId: deps.charId.value! } });
        deps.notify(`${deps.pronoun.value}出門買菜了，大約 ${Math.round(TRIP_MS / 60_000)} 分鐘後回來　−${cost} 金幣`, true);
        logHouseNews("{char}幫{user}出門買菜", "char", deps.charId.value ?? undefined);
      } else {
        patch({ list, stock: addStock(kitchen.value.stock, items) });
        deps.notify(`外送到了：${stockText(items)}　−${cost} 金幣`, true);
      }
      return true;
    } finally {
      busy = false;
    }
  }

  /** 他買菜回來了嗎：回來了就把東西放進冰箱，回傳買了什麼 */
  function settleTrip(now = Date.now()): string | null {
    const t = kitchen.value.trip;
    if (!t || now < t.until) return null;
    const text = stockText(t.items);
    patch({ trip: null, stock: addStock(kitchen.value.stock, t.items) });
    return text;
  }

  /** 打開小屋、回到前景：存檔可能在別的地方變了 */
  function refresh() {
    kitchen.value = loadHouseLifeState().kitchen;
  }

  return { kitchen, craving, finish, serve, sell, pickExtra, addOwn, addFood, addMissing, toggle, setCount, remove, clearDone, buy, settleTrip, refresh };
}
