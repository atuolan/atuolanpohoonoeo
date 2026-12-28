/**
 * 寵物可以待在哪：哪些家具上面坐得下、從哪裡跳上去、地上哪裡不會被家具整隻擋住。
 */
import { PERCH_FLOOR_Y } from "./houseCat";
import { ROOM_W, type ItemZone, type RoomId } from "./houseData";
import { coveredBy, footOf, nearestFree, WALK_TOP, type Block } from "./housePath";
import type { ItemBox, Spot } from "./houseLogic";

/** 一件家具現在的樣子（位置、前後） */
export interface PlacedItem extends ItemBox {
  id: string;
  zone: ItemZone;
  depth: number;
  /** 放在哪件家具上面 */
  on?: string;
}

/** 家具上面可以踩的地方（從家具的左上角算，房間格子）：腳可以在 x0～x1、y0～y1 */
export interface Support {
  x0: number;
  x1: number;
  y0: number;
  y1: number;
  /** 很高：只有貓跳得上去 */
  high?: boolean;
}

export const SUPPORTS: Record<string, Support> = {
  sofa: { x0: 13, x1: 65, y0: 20, y1: 23 },
  bed: { x0: 12, x1: 50, y0: 32, y1: 50 },
  beanbag: { x0: 11, x1: 19, y0: 13, y1: 15 },
  /** 窗台：盆栽和花瓶中間那一小塊；左右邊邊在窗簾後面 */
  window: { x0: 8, x1: 42, y0: 50, y1: 50, high: true },
  fridge: { x0: 10, x1: 20, y0: 1, y1: 1, high: true },
  "coffee-table": { x0: 8, x1: 36, y0: 3, y1: 3 },
  table: { x0: 14, x1: 78, y0: 4, y1: 5 },
};
/** 有窗台的房間（廚房、浴室的窗戶小，窗台站不下） */
const SILL_ROOMS: RoomId[] = ["living", "bedroom"];

export function supportOf(room: RoomId, id: string): Support | null {
  if (id === "window" && !SILL_ROOMS.includes(room)) return null;
  return SUPPORTS[id] ?? null;
}

/** 從家具上面放手：腳在 (x, y) 的時候會落在哪件家具上面；沒有就是掉到地上 */
export function supportAt(room: RoomId, x: number, y: number, items: ReadonlyArray<PlacedItem>, canHigh: boolean): { id: string; x: number; y: number } | null {
  let best: { id: string; x: number; y: number; depth: number } | null = null;
  for (const it of items) {
    const s = supportOf(room, it.id);
    if (!s || (s.high && !canHigh)) continue;
    const x0 = it.x + s.x0;
    const x1 = it.x + s.x1;
    if (x < x0 - 6 || x > x1 + 6 || y < it.y + s.y0 - 9 || y > it.y + Math.max(s.y1 + 5, it.h * 0.75)) continue;
    if (!best || it.depth > best.depth) best = { id: it.id, x: Math.min(Math.max(x, x0), x1), y: Math.min(Math.max(y, it.y + s.y0), it.y + s.y1), depth: it.depth };
  }
  return best && { id: best.id, x: best.x, y: best.y };
}

/** 上下這件家具時站在地上的哪裡：正前方，那裡被擋住就找旁邊最近的 */
export function groundBy(room: RoomId, it: ItemBox, x: number, blocks: Block[]): Spot {
  return nearestFree(room, { x, y: Math.max(it.y + it.h + 3, PERCH_FLOOR_Y) }, blocks);
}

/** 被前面的家具蓋住超過這麼多就算「看不到」 */
export const HIDDEN = 0.34;

/** 想待在地上的 (x, y)：那裡放了家具、或是會被前面的家具蓋住一大半，就換到旁邊看得到的地方 */
export function openSpot(room: RoomId, at: { x: number; y: number }, w: number, h: number, items: ReadonlyArray<PlacedItem>, blocks: Block[]): Spot {
  const half = Math.min(w / 2, 10);
  return nearestFree(room, at, blocks, (x, y) => x >= half && x <= ROOM_W - half && coveredBy({ x, y }, w, h, items) <= HIDDEN);
}

// ===== 躲起來 =====

/** 可以躲的地方：在哪件家具後面（或窗簾後面），站哪 */
export interface HideSpot extends Spot {
  /** 躲在哪一件後面（點這件就找到） */
  host: string;
  /** 在哪件家具上面（窗簾後面 = 窗台） */
  on?: string;
  /** 「沙發後面」 */
  where: string;
}

/** 躲得算好的：遮住七成到九成五，剩耳朵、尾巴露在外面 */
const HIDE_MIN = 0.62;
const HIDE_MAX = 0.96;
/** 頭頂露出幾格 */
const PEEK = 4;

/**
 * 這間現在有哪些地方躲得住（照現在的擺設算，家具搬了、被蓋住了就跟著變）。w、h = 牠多大（房間格子）
 */
export function hideSpots(room: RoomId, items: ReadonlyArray<PlacedItem & { name: string }>, blocks: Block[], w: number, h: number, canHigh: boolean): HideSpot[] {
  const out: HideSpot[] = [];
  for (const it of items) {
    if (it.zone !== "floor" || it.depth < WALK_TOP + 12 || it.on || it.h < 12) continue;
    const foot = footOf(it);
    // 在它後面、頭頂剛好露出一點點
    const y = Math.round(Math.max(WALK_TOP, Math.min(foot.y0 - 1, it.y + h - PEEK)));
    let best: { x: number; score: number } | null = null;
    for (let x = Math.max(it.x + 3, w / 2); x <= Math.min(it.x + it.w - 3, ROOM_W - w / 2); x += 3) {
      if (blocks.some((b) => x > b.x0 && x < b.x1 && y > b.y0 && y < b.y1)) continue;
      const c = coveredBy({ x, y }, w, h, items);
      if (c < HIDE_MIN || c > HIDE_MAX) continue;
      const score = Math.abs(c - 0.84);
      if (!best || score < best.score) best = { x, score };
    }
    if (best) out.push({ room, x: best.x, y, host: it.id, where: it.id === "table" ? `${it.name}底下` : `${it.name}後面` });
  }
  // 貓：窗台邊邊，一半在窗簾後面
  const win = items.find((i) => i.id === "window");
  const curtain = items.find((i) => i.id === "curtains");
  if (canHigh && win && curtain && supportOf(room, "window") && Math.abs(curtain.x - win.x) < 8) out.push({ room, x: win.x + 9, y: win.y + 50, on: "window", host: "curtains", where: "窗簾後面" });
  return out;
}
