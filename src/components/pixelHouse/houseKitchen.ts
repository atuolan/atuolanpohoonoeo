/**
 * 廚房：食材、食譜、分數、食材庫存、購物清單、叫他出門買菜。這裡只有算的部分和固定的內容（不碰畫面、不碰存檔），好測。
 *
 * - 食材要買：叫他去買（幾分鐘後拎回來）或外送（馬上到，貴一點）
 * - 做好的菜可以端給他、分給寵物、賣給鄰居
 * - 省電：他出門買菜只存「幾點回來」，不用計時器一直算；話都是寫好的句子，不呼叫 AI
 */

// ===== 食材 =====

export const ING = {
  tomato: { name: "番茄", price: 12 },
  egg: { name: "雞蛋", price: 8 },
  rice: { name: "白飯", price: 10 },
  scallion: { name: "蔥", price: 6 },
  corn: { name: "玉米", price: 12 },
  milk: { name: "牛奶", price: 14 },
  potato: { name: "馬鈴薯", price: 10 },
  carrot: { name: "紅蘿蔔", price: 10 },
  meat: { name: "豬肉", price: 24 },
  salmon: { name: "鮭魚", price: 36 },
  lemon: { name: "檸檬", price: 10 },
  flour: { name: "麵粉", price: 10 },
  noodles: { name: "麵條", price: 14 },
  honey: { name: "蜂蜜", price: 16 },
  sugar: { name: "砂糖", price: 8 },
} as const satisfies Record<string, { name: string; price: number }>;
export type IngId = keyof typeof ING;
export const ING_IDS = Object.keys(ING) as IngId[];
/** 一種最多放幾份 */
export const STOCK_MAX = 20;

// ===== 步驟、食譜 =====

export type BitId = "tomato" | "egg" | "rice" | "scallion" | "carrot" | "potato" | "meat";
export type CutId = "tomato" | "scallion" | "potato" | "carrot" | "lemon";
export type ShakerId = "salt" | "pepper" | "honey" | "caramel";
export type DishId = "tomatoEgg" | "friedRice" | "pancake" | "cornSoup" | "ramen" | "salmon" | "curry" | "pudding";

export type StepDef =
  /** 菜刀從左到右，壓到虛線時點 */
  | { kind: "chop"; item: CutId }
  /** 在碗裡畫圈 */
  | { kind: "mix"; color: "egg" | "batter" | "custard" }
  /** 用鍋鏟撥，不要讓同一塊一直貼著鍋底 */
  | { kind: "fry"; bits: BitId[] }
  /** 煎到金黃就點它翻面 */
  | { kind: "flip"; item: "pancake" | "fillet"; n: number }
  /** 按住開大火，讓火候留在綠色裡 */
  | { kind: "simmer"; soup: "corn" | "ramen" | "curry" | "caramel" }
  /** 按住倒，倒到線就放開 */
  | { kind: "season"; with: ShakerId[] };
export type StepKind = StepDef["kind"];

export interface RecipeDef {
  id: DishId;
  name: string;
  needs: IngId[];
  steps: StepDef[];
  /** 他吃到三顆星時說的話 */
  love: string;
}

export const RECIPES: RecipeDef[] = [
  { id: "tomatoEgg", name: "番茄炒蛋", needs: ["tomato", "egg"], steps: [{ kind: "chop", item: "tomato" }, { kind: "mix", color: "egg" }, { kind: "fry", bits: ["egg", "tomato"] }], love: "番茄酸酸甜甜的，好下飯" },
  { id: "friedRice", name: "蛋炒飯", needs: ["rice", "egg", "scallion"], steps: [{ kind: "chop", item: "scallion" }, { kind: "fry", bits: ["rice", "egg", "scallion"] }, { kind: "season", with: ["salt", "pepper"] }], love: "粒粒分明，比外面賣的還好吃" },
  { id: "pancake", name: "鬆餅", needs: ["flour", "egg", "honey"], steps: [{ kind: "mix", color: "batter" }, { kind: "flip", item: "pancake", n: 3 }, { kind: "season", with: ["honey"] }], love: "好鬆軟，我可以吃三片" },
  { id: "cornSoup", name: "玉米濃湯", needs: ["corn", "milk", "potato"], steps: [{ kind: "chop", item: "potato" }, { kind: "simmer", soup: "corn" }, { kind: "season", with: ["pepper"] }], love: "好濃，喝完整個人都暖了" },
  { id: "ramen", name: "湯麵", needs: ["noodles", "egg", "scallion"], steps: [{ kind: "chop", item: "scallion" }, { kind: "simmer", soup: "ramen" }, { kind: "season", with: ["salt", "pepper"] }], love: "湯都喝光了" },
  { id: "salmon", name: "檸檬煎鮭魚", needs: ["salmon", "lemon"], steps: [{ kind: "season", with: ["salt"] }, { kind: "flip", item: "fillet", n: 2 }, { kind: "chop", item: "lemon" }], love: "皮好脆，你什麼時候偷練的" },
  { id: "curry", name: "咖哩飯", needs: ["potato", "carrot", "meat", "rice"], steps: [{ kind: "chop", item: "carrot" }, { kind: "fry", bits: ["meat", "carrot", "potato"] }, { kind: "simmer", soup: "curry" }], love: "再一碗！" },
  { id: "pudding", name: "焦糖布丁", needs: ["egg", "milk", "sugar"], steps: [{ kind: "mix", color: "custard" }, { kind: "simmer", soup: "caramel" }, { kind: "season", with: ["caramel"] }], love: "晃一下就會抖，好可愛" },
];
export const RECIPE_BY_ID = Object.fromEntries(RECIPES.map((r) => [r.id, r])) as Record<DishId, RecipeDef>;

/** 這道菜的食材總共多少錢 */
export function recipeCost(r: RecipeDef): number {
  return r.needs.reduce((n, id) => n + ING[id].price, 0);
}

/** 缺哪幾樣 */
export function missingFor(r: RecipeDef, stock: Stock): IngId[] {
  return r.needs.filter((id) => !(stock[id] ?? 0));
}

// ===== 分數 =====

export type Stars = 1 | 2 | 3;

/** 每一步的分數（0～1）平均起來幾顆星 */
export function starsOf(scores: ReadonlyArray<number>): Stars {
  if (!scores.length) return 1;
  const avg = scores.reduce((a, b) => a + b, 0) / scores.length;
  return avg >= 0.84 ? 3 : avg >= 0.58 ? 2 : 1;
}

/** 賣給鄰居的價錢：一顆星賠一點、三顆星賺快一倍 */
export function sellPrice(r: RecipeDef, stars: Stars): number {
  return Math.round(recipeCost(r) * [0.6, 1.2, 1.9][stars - 1]);
}
/** 賣菜一天最多收多少 */
export const COOK_DAILY_CAP = 300;
/** 第一次把一道菜做到三顆星 */
export const FIRST_THREE_STARS = 100;
/** 做的剛好是他今天想吃的 */
export const CRAVING_BONUS = 60;

/** 今天他想吃什麼：照日期和角色算，同一天都一樣 */
export function cravingOf(day: string, charId: string): DishId {
  let h = 2166136261;
  for (const ch of `${day}|${charId}`) h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0;
  return RECIPES[h % RECIPES.length].id;
}

// ===== 他說的話 =====

/** 做菜時他在旁邊看：開始、切得漂亮、失手、快焦了、做完 */
export type CookCue = StepKind | "perfect" | "good" | "bad" | "burn" | "spill" | "steal" | "shoo";
export const COOK_LINES: Record<CookCue, string[]> = {
  chop: ["看準虛線再切喔", "手指收好！", "我來負責看"],
  mix: ["畫圈圈就好", "我也想攪", "不要太快，會噴出來"],
  fry: ["每一塊都要翻到", "好香", "鍋子給我也沒關係喔"],
  flip: ["變金黃就翻", "我數一二三？", "等一下…再等一下…"],
  simmer: ["火不要太大", "滾了滾了", "小心溢出來"],
  season: ["我喜歡剛剛好的", "一點點就好", "不要倒太多喔"],
  perfect: ["漂亮！", "好厲害", "完美", "專業的"],
  good: ["不錯喔", "可以可以", "有樣子"],
  bad: ["啊…", "沒關係啦", "我什麼都沒看到", "還是吃得下"],
  burn: ["要焦了要焦了！", "冒煙了！", "快翻一下！"],
  spill: ["灑出來了！", "我去拿抹布", "哇，小心"],
  steal: ["牠偷吃！", "被叼走了…"],
  shoo: ["牠也想吃", "好了，乖乖等"],
};
export function cookLine(cue: CookCue, rand: () => number = Math.random): string {
  const l = COOK_LINES[cue];
  return l[Math.min(l.length - 1, Math.floor(rand() * l.length))];
}

/** 他吃完說的話（三顆星說那道菜自己的） */
export function eatLine(r: RecipeDef, stars: Stars, craved: boolean, rand: () => number = Math.random): string {
  if (craved && stars > 1) return `你怎麼知道我今天想吃${r.name}`;
  if (stars === 3) return r.love;
  const l = stars === 2 ? ["好吃，我吃光了", "味道剛剛好", "下次還要吃這個"] : ["嗯…有你的味道", "焦焦的也很香", "下次我們一起做"];
  return l[Math.min(l.length - 1, Math.floor(rand() * l.length))];
}

// ===== 庫存、端上桌的菜、購物清單 =====

export type Stock = Partial<Record<IngId, number>>;

/** 端在餐桌上、等他來吃的菜 */
export interface Served {
  dish: DishId;
  stars: Stars;
  at: number;
}

/** 購物清單的一項：food = 小屋做菜的食材（買回來進庫存）；沒有 food 就是你自己要買的東西 */
export interface ShopItem {
  id: string;
  text: string;
  food?: IngId;
  n: number;
  done: boolean;
  /** 他自己加上去的 */
  byHim?: boolean;
}

/** 他出門買菜：幾點回來、買了什麼 */
export interface Trip {
  until: number;
  items: Stock;
  charId: string;
}

export interface KitchenState {
  stock: Stock;
  /** 每道菜最好幾顆星 */
  best: Partial<Record<DishId, Stars>>;
  served: Served | null;
  list: ShopItem[];
  trip: Trip | null;
}

/** 一開始冰箱裡就有的：可以馬上做一次番茄炒蛋和蛋炒飯 */
export const FIRST_STOCK: Stock = { tomato: 1, egg: 2, rice: 1, scallion: 1 };

export function emptyKitchen(): KitchenState {
  return { stock: { ...FIRST_STOCK }, best: {}, served: null, list: [], trip: null };
}

const isIng = (id: string): id is IngId => id in ING;
const isDish = (id: unknown): id is DishId => typeof id === "string" && id in RECIPE_BY_ID;
const isStars = (n: unknown): n is Stars => n === 1 || n === 2 || n === 3;

function parseStock(raw: unknown): Stock {
  const out: Stock = {};
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return out;
  for (const [id, n] of Object.entries(raw as Record<string, unknown>)) {
    if (isIng(id) && typeof n === "number" && Number.isFinite(n) && n >= 1) out[id] = Math.min(STOCK_MAX, Math.floor(n));
  }
  return out;
}

/** 購物清單：一項最多幾個字、最多幾項 */
export const SHOP_TEXT_MAX = 40;
export const SHOP_LIST_MAX = 60;

function parseList(raw: unknown): ShopItem[] {
  if (!Array.isArray(raw)) return [];
  const out: ShopItem[] = [];
  for (const r of raw) {
    if (!r || typeof r !== "object") continue;
    const i = r as Record<string, unknown>;
    if (typeof i.id !== "string" || !i.id || typeof i.text !== "string" || !i.text.trim() || out.some((o) => o.id === i.id)) continue;
    const food = typeof i.food === "string" && isIng(i.food) ? i.food : undefined;
    out.push({
      id: i.id,
      text: food ? ING[food].name : i.text.trim().slice(0, SHOP_TEXT_MAX),
      ...(food ? { food } : {}),
      n: typeof i.n === "number" && Number.isFinite(i.n) ? Math.min(STOCK_MAX, Math.max(1, Math.floor(i.n))) : 1,
      done: i.done === true,
      ...(i.byHim === true ? { byHim: true } : {}),
    });
    if (out.length >= SHOP_LIST_MAX) break;
  }
  return out;
}

/** 讀存檔：沒有這一塊（舊的存檔）就給一開始的食材 */
export function parseKitchen(raw: unknown, now: number): KitchenState {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return emptyKitchen();
  const r = raw as Record<string, unknown>;
  const best: KitchenState["best"] = {};
  if (r.best && typeof r.best === "object") for (const [id, n] of Object.entries(r.best as Record<string, unknown>)) if (isDish(id) && isStars(n)) best[id] = n;
  const s = r.served as Record<string, unknown> | null | undefined;
  const t = r.trip as Record<string, unknown> | null | undefined;
  return {
    stock: parseStock(r.stock),
    best,
    served: s && typeof s === "object" && isDish(s.dish) && isStars(s.stars) && typeof s.at === "number" ? { dish: s.dish, stars: s.stars, at: s.at } : null,
    list: parseList(r.list),
    // 離現在太遠的（手機時間被改過）當成已經回來了，買的東西還是要給
    trip: t && typeof t === "object" && typeof t.until === "number" && Number.isFinite(t.until) && typeof t.charId === "string" ? { until: Math.min(t.until, now + TRIP_MS), items: parseStock(t.items), charId: t.charId } : null,
  };
}

/** 加進庫存（超過上限的不算） */
export function addStock(stock: Stock, items: Stock): Stock {
  const out = { ...stock };
  for (const id of ING_IDS) if (items[id]) out[id] = Math.min(STOCK_MAX, (out[id] ?? 0) + items[id]!);
  return out;
}

/** 做這道菜用掉的；不夠回傳 null */
export function useStock(stock: Stock, r: RecipeDef): Stock | null {
  if (missingFor(r, stock).length) return null;
  const out = { ...stock };
  for (const id of r.needs) {
    const left = (out[id] ?? 0) - 1;
    if (left > 0) out[id] = left;
    else delete out[id];
  }
  return out;
}

// ===== 購物清單 =====

/** 他出門買菜多久 */
export const TRIP_MS = 5 * 60_000;
/** 外送每一樣多付多少 */
export const DELIVERY_FEE = 4;

export const newId = (now = Date.now(), rand: () => number = Math.random) => `${now.toString(36)}${Math.floor(rand() * 46656).toString(36)}`;

/** 清單加食材：已經有還沒買的就加份數 */
export function listFood(list: ShopItem[], food: IngId, n = 1, id = newId()): ShopItem[] {
  const had = list.find((i) => i.food === food && !i.done);
  if (had) return list.map((i) => (i === had ? { ...i, n: Math.min(STOCK_MAX, i.n + n) } : i));
  if (list.length >= SHOP_LIST_MAX) return list;
  return [...list, { id, text: ING[food].name, food, n, done: false }];
}

/** 清單加自己要買的東西；空白、滿了、已經有一樣還沒買的就不加 */
export function listOwn(list: ShopItem[], text: string, byHim = false, id = newId()): ShopItem[] {
  const t = text.trim().slice(0, SHOP_TEXT_MAX);
  if (!t || list.length >= SHOP_LIST_MAX || list.some((i) => !i.done && !i.food && i.text === t)) return list;
  return [...list, { id, text: t, n: 1, done: false, ...(byHim ? { byHim: true } : {}) }];
}

/** 清單上還沒買的食材 */
export function foodToBuy(list: ReadonlyArray<ShopItem>): Stock {
  const out: Stock = {};
  for (const i of list) if (i.food && !i.done) out[i.food] = Math.min(STOCK_MAX, (out[i.food] ?? 0) + i.n);
  return out;
}

/** 多少錢；delivery = 外送 */
export function stockCost(items: Stock, delivery = false): number {
  return ING_IDS.reduce((sum, id) => sum + (items[id] ?? 0) * (ING[id].price + (delivery ? DELIVERY_FEE : 0)), 0);
}
export function stockCount(items: Stock): number {
  return ING_IDS.reduce((n, id) => n + (items[id] ?? 0), 0);
}
/** 「番茄、雞蛋×2」 */
export function stockText(items: Stock): string {
  return ING_IDS.filter((id) => items[id]).map((id) => ING[id].name + (items[id]! > 1 ? `×${items[id]}` : "")).join("、");
}

/** 他翻完冰箱，自己寫上去的（只是寫著，不會真的花錢） */
export const HIS_WISHES = ["布丁", "冰淇淋", "氣泡水", "草莓", "洋芋片", "無糖綠茶", "衛生紙", "洗碗精", "巧克力", "電池", "你愛吃的那個", "牙膏"];
export const WISH_CHANCE = 0.25;
export const WISH_DAILY = 2;
