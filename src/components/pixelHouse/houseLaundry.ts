/**
 * 洗衣服、曬衣繩、四季的衣服：內容和規則（不碰畫面、存檔），好測。
 *
 * 曬衣服只記「幾點乾」，沒有計時器；打開小屋時用現在的時間算一次。
 */
import type { BadKind } from "./laundry/engine";
import { parseOutfit, type Outfit } from "./wardrobeLogic";

// ===== 曬衣繩 =====

export type HangKind = "shirt" | "jacket" | "pants" | "sock" | "towel";
export interface Hang {
  kind: HangKind;
  /** 他那件衣服的顏色；毛巾沒有 */
  color: string | null;
}
export interface LineState {
  /** 晾上去的時間、幾點乾（毫秒） */
  at: number;
  dryAt: number;
  items: Hang[];
  /** 幾顆星：收的時候的金幣 */
  stars: Stars;
}
export type Stars = 1 | 2 | 3;
export type FindId = "note" | "coin" | "button";

export type Season = "spring" | "summer" | "autumn" | "winter";
export const SEASONS: readonly Season[] = ["spring", "summer", "autumn", "winter"];
export const SEASON_NAMES: Record<Season, string> = { spring: "春天", summer: "夏天", autumn: "秋天", winter: "冬天" };
/** 3～5 月春、6～8 月夏、9～11 月秋、12～2 月冬 */
export function seasonOf(d: Date): Season {
  return SEASONS[Math.floor(((d.getMonth() + 10) % 12) / 3)];
}

/** 窗外偶爾飄過的：春天花瓣、秋天落葉、冬天雪、夏天晚上螢火蟲（白天沒有） */
export const SEASON_BITS: Record<Season, { colors: string[]; size: number; n: number; sec: number; rise?: boolean; nightOnly?: boolean }> = {
  spring: { colors: ["#f7b9c6", "#fbd9e0"], size: 2, n: 9, sec: 6 },
  summer: { colors: ["#e8f58a"], size: 1, n: 7, sec: 7, rise: true, nightOnly: true },
  autumn: { colors: ["#d98a3d", "#c65f3a", "#e3b04b"], size: 2, n: 7, sec: 5 },
  winter: { colors: ["#ffffff", "#eef6fb"], size: 1, n: 16, sec: 7 },
};

/** 一個季節的一套：他穿的，加上那時候家裡家具的款式 */
export interface SeasonSet {
  outfit: Outfit;
  /** "房間:家具" → 款式 id；沒有一起存就是 null */
  skins: Record<string, string> | null;
}
export interface Closet {
  /** 換季時自動換上 */
  auto: boolean;
  /** 上次看到的是哪一季：不一樣就是換季了 */
  last: Season | null;
  sets: Partial<Record<Season, SeasonSet>>;
}
export interface LaundryState {
  line: LineState | null;
  /** 角色 id → 四季的衣服 */
  closets: Record<string, Closet>;
  /** 口袋裡找到的小紙條（第幾張），看過的不會丟 */
  notes: number[];
}

export const emptyLaundry = (): LaundryState => ({ line: null, closets: {}, notes: [] });
export const emptyCloset = (): Closet => ({ auto: true, last: null, sets: {} });

/** 夏天乾得快，冬天慢；沒擰乾要更久 */
const DRY_HOURS: Record<Season, number> = { summer: 2, spring: 3, autumn: 3, winter: 5 };
export function dryMs(season: Season, wring: number): number {
  return Math.round(DRY_HOURS[season] * (1.6 - 0.6 * Math.min(1, Math.max(0, wring))) * 3600_000);
}
/** 乾了放這麼久還沒收，他自己會去收 */
export const HE_TAKES_MS = 6 * 3600_000;
export const isDry = (line: LineState, now: number) => now >= line.dryAt;

/** 「還要多久」：給人看的 */
export function waitText(ms: number): string {
  const min = Math.max(1, Math.ceil(ms / 60_000));
  if (min < 60) return `${min} 分鐘`;
  const h = Math.floor(min / 60);
  const half = min % 60 >= 30;
  return `${h} 個${half ? "半" : ""}小時`;
}

export const FOLD_PAY: Record<Stars, number> = { 1: 25, 2: 40, 3: 60 };
/** 一天最多賺這麼多（一天洗兩次就到了） */
export const LAUNDRY_DAILY_CAP = 120;
export const FIND_COINS = 20;
export function starsOf(scores: readonly number[]): Stars {
  const avg = scores.length ? scores.reduce((s, v) => s + v, 0) / scores.length : 0;
  return avg >= 0.86 ? 3 : avg >= 0.6 ? 2 : 1;
}

/** 混到紅襪子：全部染成粉紅 */
export const PINK = "#f2b3bd";
export function hangItems(colors: { shirt: string; jacket: string | null; pants: string }, pink: boolean): Hang[] {
  const tone = (c: string) => (pink ? PINK : c);
  const out: Hang[] = [
    { kind: "towel", color: null },
    { kind: "shirt", color: tone(colors.shirt) },
    { kind: "pants", color: pink ? "#c98a9a" : colors.pants },
    { kind: "sock", color: pink ? PINK : "#e9e4da" },
  ];
  out.splice(2, 0, colors.jacket ? { kind: "jacket", color: tone(colors.jacket) } : { kind: "sock", color: pink ? PINK : "#e9e4da" });
  return out;
}

// ===== 他說的話 =====

export const NOTES: readonly string[] = [
  "記得問吃飯了沒。不是催，是想聊天",
  "被說過這件好看，再穿一次",
  "牛奶、麵包、那個很愛吃的餅乾",
  "今天忍住沒說，明天再說",
  "今天想到幾次：正正正正",
  "第一次一起去買的，發票不能丟",
  "睡著的時候手會抓東西，可愛",
  "練習：早安。想你。不對，太直接了",
];
export function nextNote(seen: readonly number[], rand: () => number = Math.random): number {
  const left = NOTES.map((_, i) => i).filter((i) => !seen.includes(i));
  const from = left.length ? left : NOTES.map((_, i) => i);
  return from[Math.min(from.length - 1, Math.floor(rand() * from.length))];
}

export const LAUNDRY_LINES = {
  sort: ["不能洗的先挑出來", "我的手機呢？", "小心紅襪子"],
  scrub: ["領口那邊很髒", "泡泡好多", "這塊是咖啡吧"],
  wring: ["我拉這邊，你拉那邊", "左、右、左、右", "再用力一點"],
  saved: { red: "紅襪子！好險", phone: "我的手機！謝謝你", duck: "鴨子不用洗啦", pet: "牠自己跳進來的" } as Record<BadKind, string>,
  leaked: { red: "啊…變粉紅色了", phone: "我的手機在游泳…", duck: "鴨子洗得很開心", pet: "牠生氣了，快跑" } as Record<BadKind, string>,
  oops: ["那件要洗的啦", "衣服飛出去了"],
  clean: ["乾淨了", "哇，不見了", "厲害"],
  find: "口袋裡有東西！",
  squeeze: ["嘿咻", "水好多", "再一下"],
  fold: ["有太陽的味道", "好暖，抱一下", "這件是你洗的"],
  pink: "…粉紅色也不錯",
} as const;
export const pickLine = (list: readonly string[], rand: () => number = Math.random) => list[Math.min(list.length - 1, Math.floor(rand() * list.length))];
export const SEASON_LINES: Record<Season, string> = { spring: "變暖了，換薄一點的", summer: "好熱，短袖拿出來了", autumn: "有點涼，加一件", winter: "好冷，厚衣服出來了" };

// ===== 換季 =====

/**
 * 看一下是不是換季了。第一次只記住是哪一季。
 * wear：自動換上那一套；turned：換季了（要不要提醒）
 */
export function checkSeason(closet: Closet, season: Season): { closet: Closet; turned: boolean; wear: SeasonSet | null } {
  if (closet.last === season) return { closet, turned: false, wear: null };
  const next = { ...closet, last: season };
  if (!closet.last) return { closet: next, turned: false, wear: null };
  return { closet: next, turned: true, wear: closet.auto ? (closet.sets[season] ?? null) : null };
}

/** 換上那一套：買過的款式照現在的（不會換一換就要重買） */
export function wearSet(set: SeasonSet, current: Outfit): Outfit {
  return { ...set.outfit, owned: [...new Set([...current.owned, ...set.outfit.owned])] };
}

// ===== 讀存檔 =====

const HEX = /^#[0-9a-f]{6}$/i;
const HANGS: readonly string[] = ["shirt", "jacket", "pants", "sock", "towel"];
const num = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);

function parseLine(raw: unknown, now: number): LineState | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  if (!num(r.at) || !num(r.dryAt) || !Array.isArray(r.items)) return null;
  const items = r.items
    .filter((i): i is Hang => !!i && typeof i === "object" && HANGS.includes((i as Hang).kind))
    .slice(0, 6)
    .map((i) => ({ kind: i.kind, color: typeof i.color === "string" && HEX.test(i.color) ? i.color : null }));
  if (!items.length) return null;
  const stars: Stars = r.stars === 1 || r.stars === 2 || r.stars === 3 ? r.stars : 1;
  // 手機時間往回調過：最久就是從現在開始曬一輪，不會永遠不乾
  return { at: Math.min(r.at, now), dryAt: Math.min(r.dryAt, now + 9 * 3600_000), items, stars };
}

function parseSkins(raw: unknown): Record<string, string> | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  return Object.fromEntries(Object.entries(raw as Record<string, unknown>).filter((e): e is [string, string] => typeof e[1] === "string"));
}

export function parseLaundry(raw: unknown, now: number): LaundryState {
  if (!raw || typeof raw !== "object") return emptyLaundry();
  const r = raw as Record<string, unknown>;
  const closets: Record<string, Closet> = {};
  if (r.closets && typeof r.closets === "object") {
    for (const [id, c] of Object.entries(r.closets as Record<string, Partial<Closet>>)) {
      if (!c || typeof c !== "object") continue;
      const sets: Closet["sets"] = {};
      for (const s of SEASONS) {
        const v = c.sets?.[s];
        if (v && typeof v === "object" && v.outfit) sets[s] = { outfit: parseOutfit(v.outfit, "boy"), skins: parseSkins(v.skins) };
      }
      closets[id] = { auto: c.auto !== false, last: SEASONS.includes(c.last as Season) ? (c.last as Season) : null, sets };
    }
  }
  return { line: parseLine(r.line, now), closets, notes: Array.isArray(r.notes) ? [...new Set(r.notes.filter((n): n is number => Number.isInteger(n) && n >= 0 && n < NOTES.length))] : [] };
}
