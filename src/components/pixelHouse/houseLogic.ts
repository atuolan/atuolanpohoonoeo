/**
 * 像素小屋的純邏輯（不碰畫面）：時間、家具能放哪、他站哪、走哪條路、住的是誰、他現在的狀態。
 */
import type { CharAway } from "@/types/chat";
import {
  ACT_WEIGHTS,
  ACTS,
  DEPTH_BIAS,
  FLAT_ITEMS,
  ROOM_H,
  ROOM_W,
  STRIP_ROOMS,
  type ActDef,
  type ItemZone,
  type RoomId,
  type Scene,
} from "./houseData";

/** 白天 6～17 點、黃昏 17～19 點、晚上 19～6 點（照現實時間） */
export function sceneAt(date: Date): Scene {
  const h = date.getHours();
  if (h >= 6 && h < 17) return "day";
  if (h >= 17 && h < 19) return "dusk";
  return "night";
}

// ===== 家具擺放 =====

export interface ItemBox {
  x: number;
  y: number;
  w: number;
  h: number;
}

/**
 * 拖動家具後的位置：取整數格子，限制在自己的房間裡，牆上的只能在牆上、地上的底部要在地板上
 * @param floorTop 地板從哪一列開始（牆和地板的分界）
 * @param defaultY 門只能左右移，y 固定在原本的位置
 */
export function clampPlacement(
  zone: ItemZone,
  box: ItemBox,
  floorTop: number,
  defaultY: number,
): { x: number; y: number } {
  const clamp = (v: number, lo: number, hi: number) => Math.min(Math.max(v, lo), Math.max(lo, hi));
  const x = clamp(Math.round(box.x), 0, ROOM_W - box.w);
  let y = Math.round(box.y);
  if (zone === "row" || zone === "fixed") y = defaultY;
  else if (zone === "wall") y = clamp(y, 0, floorTop - box.h);
  else if (zone === "floor") y = clamp(y, floorTop - 6 - box.h, ROOM_H - box.h);
  else y = clamp(y, 0, ROOM_H - box.h);
  return { x, y };
}

/**
 * 一組家具一起移動（窗戶和窗簾）：整組當成一個大框，限制在牆上，回傳實際移了幾格。
 * 每件之間的相對位置不變。
 */
export function clampGroupMove(boxes: ItemBox[], dx: number, dy: number, floorTop: number): { dx: number; dy: number } {
  if (!boxes.length) return { dx: 0, dy: 0 };
  const left = Math.min(...boxes.map((b) => b.x));
  const top = Math.min(...boxes.map((b) => b.y));
  const right = Math.max(...boxes.map((b) => b.x + b.w));
  const bottom = Math.max(...boxes.map((b) => b.y + b.h));
  const pos = clampPlacement("wall", { x: left + dx, y: top + dy, w: right - left, h: bottom - top }, floorTop, top);
  return { dx: pos.x - left, dy: pos.y - top };
}

// ===== 誰在前面 =====

export interface DepthItem extends ItemBox {
  id: string;
  zone: ItemZone;
}

/** 每件家具的前後，和它放在哪件上面 */
export interface Stack {
  /** 排在多前面（數字大的在前面；houseDepth.zOf 換成 z-index） */
  depth: Record<string, number>;
  /** 放在別件家具上面的 → 下面那件 */
  on: Record<string, string>;
}

/**
 * 每件家具排在多前面（一樣大的照原本的順序）：
 * - 牆上的、不能動的：-1，在最下面
 * - 平貼地上的（地毯）：0
 * - 其他：看底部在哪一列，越下面越前面
 * - 放在別件家具上面的（桌上的杯子、櫃子上的電視）跟著那件家具，再前面一點
 * - 窗簾：掛在窗台前面，窗台上的盆栽和貓在它後面
 */
export function stackItems(room: RoomId, items: ReadonlyArray<DepthItem>): Stack {
  const flat = FLAT_ITEMS[room];
  const bias = DEPTH_BIAS[room];
  const depth: Record<string, number> = {};
  const on: Record<string, string> = {};
  const solid = items.filter((it) => it.zone !== "wall" && it.zone !== "fixed" && !flat.includes(it.id));
  const bottom = (it: DepthItem) => it.y + it.h;
  // 由下往上算：下面那件先算好，上面的才能跟著它
  const sorted = [...solid].sort((a, b) => bottom(b) - bottom(a));
  for (const it of items) {
    if (it.zone === "wall" || it.zone === "fixed") depth[it.id] = -1;
    else if (flat.includes(it.id)) depth[it.id] = 0;
  }
  const win = items.find((it) => it.id === "window");
  if (win && "curtains" in depth) depth.curtains = bottom(win);
  for (const a of sorted) {
    let d = bottom(a) + (bias[a.id] ?? 0);
    const cx = a.x + a.w / 2;
    for (const b of sorted) {
      if (b === a || bottom(b) <= bottom(a) || depth[b.id] === undefined) continue;
      // 比 b 窄的 a，底部落在 b 的範圍裡（含剛好放在 b 上緣）：a 放在 b 上面或擺在它前面
      if (a.w <= b.w && bottom(a) >= b.y - 2 && cx >= b.x && cx < b.x + b.w && depth[b.id] + 0.01 > d) {
        d = depth[b.id] + 0.01;
        on[a.id] = b.id;
      }
    }
    depth[a.id] = d;
  }
  return { depth, on };
}

// ===== 他站哪 =====

export interface Spot {
  room: RoomId;
  x: number;
  y: number;
}

/** 可以走的範圍（腳的位置） */
export function clampWalkable(x: number, y: number): { x: number; y: number } {
  return {
    x: Math.min(Math.max(x, 6), ROOM_W - 6),
    y: Math.min(Math.max(y, 150), 272),
  };
}

type Pos = { x: number; y: number };

/**
 * 做這件事時站哪：照設計稿的站位，家具搬了就跟著平移
 * @param current  這間房家具現在的位置
 * @param defaults 這間房家具預設的位置
 */
export function actSpot(
  act: ActDef,
  current: Record<string, Pos>,
  defaults: Record<string, Pos>,
): Spot {
  let { x, y } = act;
  if (act.anchor && current[act.anchor] && defaults[act.anchor]) {
    x += current[act.anchor].x - defaults[act.anchor].x;
    y += current[act.anchor].y - defaults[act.anchor].y;
  }
  return { room: act.room, ...clampWalkable(x, y) };
}

/** 跟著家具平移的點（蒸氣、躺的位置） */
export function followAnchor(
  point: [number, number],
  anchor: string | undefined,
  current: Record<string, Pos>,
  defaults: Record<string, Pos>,
): Pos {
  if (!anchor || !current[anchor] || !defaults[anchor]) return { x: point[0], y: point[1] };
  return {
    x: point[0] + current[anchor].x - defaults[anchor].x,
    y: point[1] + current[anchor].y - defaults[anchor].y,
  };
}

// ===== 他自己決定下一步 =====

/** 照時間的機率挑下一件事；一半以上的機會留在同一間，比較像在房間裡晃 */
export function pickAct(scene: Scene, current: string | null, room: RoomId | null, rand: () => number = Math.random): string {
  const weights = ACT_WEIGHTS[scene];
  let keys = Object.keys(weights).filter((k) => k !== current);
  const same = keys.filter((k) => ACTS[k].room === room);
  if (room && same.length && rand() < 0.55) keys = same;
  const total = keys.reduce((s, k) => s + weights[k], 0);
  let r = rand() * total;
  for (const k of keys) {
    r -= weights[k];
    if (r <= 0) return k;
  }
  return keys[0];
}

/** 「少走動」時每件事做的時間乘幾倍 */
export const CALM_FACTOR = 4;

/** 他清一處要多久：髒污會分幾次變淡（PixelHouseHome 的 ph-scrub 動畫一樣長） */
export const CHORE_MS = 12_000;

/**
 * 每件事做多久（毫秒）：睡覺 3～5 分鐘、泡澡 1.5～2 分鐘，其他 20～40 秒。
 * calm（設定的「少走動」）：再乘 4 倍，一兩分鐘才換一件事，比較省電。
 */
export function dwellMs(act: string, rand: () => number = Math.random, calm = false): number {
  if (act === "soak") return 90_000 + rand() * 30_000;
  // 打掃：清完就走（「少走動」也一樣，不會站在那裡一直掃）
  if (act.startsWith("clean:")) return CHORE_MS;
  // 吃你做的菜：吃完就說感想
  if (act === "eat-dish") return 14_000;
  // 收曬好的衣服：收完就走
  if (act === "take-laundry") return 7_000;
  const base = act === "sleep" ? 180_000 + rand() * 120_000 : 20_000 + rand() * 20_000;
  return calm ? base * CALM_FACTOR : base;
}

/** 一段路：走到 (x, y)。怎麼找路在 housePath.ts */
export type Leg = Spot;

/** 房間在橫條裡排第幾間 */
export function stripIndex(room: RoomId): number {
  return STRIP_ROOMS.indexOf(room);
}

/**
 * 手指放開後停在哪一間：照放開時的速度往前估一點，停在最靠近的那間，最多比開始滑的那間多一間。
 * 一間房大約就是一個畫面，不對齊的話會停在兩間中間、兩間都只看到一半。
 *
 * @param center 畫面中間在橫條上的位置（px）
 * @param vel 放開時手指的速度（px/ms，往右是正的）
 */
export function snapRoomIndex(center: number, vel: number, startIdx: number, roomPx: number, count: number = STRIP_ROOMS.length): number {
  if (roomPx <= 0) return startIdx;
  const clampIdx = (i: number) => Math.min(Math.max(i, 0), count - 1);
  // 照滑動慢下來的方式估會滑多遠（每 16ms 剩 0.94）
  const projected = center - vel * (16 / (1 - 0.94));
  let idx = clampIdx(Math.floor(projected / roomPx));
  // 輕輕一撥就要換間，不用拖過半個畫面
  if (idx === startIdx && Math.abs(vel) > 0.3) idx = startIdx - Math.sign(vel);
  return clampIdx(Math.min(Math.max(idx, startIdx - 1), startIdx + 1));
}

// ===== 住的是誰 =====

interface ChatLike {
  characterId?: string;
  isGroupChat?: boolean;
  updatedAt?: number;
}

/** 第一次用：最近聊過的那位（不算群聊） */
export function pickDefaultResident(chats: ReadonlyArray<ChatLike>): string | null {
  let best: ChatLike | null = null;
  for (const c of chats) {
    if (c.isGroupChat || !c.characterId) continue;
    if (!best || (c.updatedAt || 0) > (best.updatedAt || 0)) best = c;
  }
  return best?.characterId ?? null;
}

// ===== 他現在的狀態 =====

export type ResidentStatus = "home" | "sleep" | "busy" | "away" | "date";

/** 跟聊天裡的真實狀態連動：在睡、在忙、暫離、出門約會 */
export function residentStatus(
  away: CharAway | undefined,
  dateOngoing: boolean,
): ResidentStatus {
  if (dateOngoing) return "date";
  if (away && !away.endedAt && !away.pausedAt) {
    if (away.kind === "sleep") return "sleep";
    if (away.kind === "busy") return "busy";
    return "away";
  }
  return "home";
}
