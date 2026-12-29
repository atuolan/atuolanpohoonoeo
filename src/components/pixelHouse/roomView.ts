/**
 * 窗外的風景：天空、遠山、近處的小鎮分三層（scripts/pixel-house/draw/view.py 畫的，左右接得起來）。
 *
 * 滑動房間時，越遠的越像跟著你走：窗框動了 10 格，天空只差 2 格沒跟上、近處幾乎黏在窗戶上。
 * 用背景圖的位置來挪，不用畫布（畫布會自成一個圖層，害上面的家具也被拆開，見 roomShade.ts）。
 * 只有滑動時才變，停下來就不動。
 */
import type { Season } from "./houseLaundry";
import { ROOM_W, STRIP_ROOMS, type RoomId, type Scene } from "./houseData";
import type { ItemBox } from "./houseLogic";

/** 風景一輪多寬、一層多高（格） */
export const VIEW_W = 160;
export const VIEW_H = 48;
/** 天空、遠山、近處：房間滑 1 格，窗戶裡的它跟著走幾格（1 = 永遠停在畫面上同一個地方） */
export const VIEW_FOLLOW = [0.24, 0.15, 0.07];
/** 每間的窗戶對到風景的哪一段：四扇窗看到不一樣的地方 */
const VIEW_AT: Record<RoomId, number> = { kitchen: 132, living: 8, bedroom: 84, bath: 48 };
/** 小窗戶裁掉上面幾列（露出屋頂和山，不要只有草地） */
const VIEW_TOP: Record<RoomId, number> = { kitchen: 20, living: 3, bedroom: 3, bath: 23 };

/** 玻璃在窗戶圖的哪裡（draw/common.py 的 glass_of）；浴室的小窗沒有窗台 */
export function glassOf(room: RoomId, win: ItemBox): ItemBox {
  return room === "bath" ? { x: win.x + 3, y: win.y + 3, w: win.w - 6, h: win.h - 6 } : { x: win.x + 5, y: win.y + 3, w: win.w - 10, h: win.h - 9 };
}

/** 這個時間、這一季的風景圖：夏天就是原本那張 */
export const viewFile = (scene: string, season: Season) => `${scene}${season === "summer" ? "" : `-${season}`}.png`;

/** 畫面中間離這間房的中間幾格（滑動時從 -130 走到 130）；太遠了看不到就停在邊上 */
export function panOf(room: RoomId, center: number): number {
  const d = center - (STRIP_ROOMS.indexOf(room) + 0.5) * ROOM_W;
  return Math.min(Math.max(d, -ROOM_W), ROOM_W);
}

/** 三層各自從風景的第幾格開始畫。pan = panOf()，drift = 雲飄了幾格 */
export function viewOffsets(room: RoomId, pan: number, drift = 0): number[] {
  return VIEW_FOLLOW.map((k, i) => {
    const x = Math.round(VIEW_AT[room] - k * pan) + (i === 0 ? Math.round(drift) : 0);
    return ((x % VIEW_W) + VIEW_W) % VIEW_W;
  });
}

/** 飛過窗外的東西：白天是小鳥，晚上是流星 */
export interface Flyer {
  kind: "bird" | "star";
  /** 玻璃裡的位置（格） */
  x: number;
  y: number;
  dir: 1 | -1;
  /** 第幾格動作 */
  n: number;
}
const BIRD = [
  ["b...b", ".b.b.", "..b.."],
  [".....", "bb.bb", "..b.."],
  [".....", "..b..", "bb.bb"],
];

/** 第幾層的背景圖位置（元素大小 = 玻璃，1px = 1 格）；圖往右一直接下去 */
export const viewPos = (room: RoomId, offsets: number[], i: number) => `${-offsets[i]}px ${-(i * VIEW_H + VIEW_TOP[room])}px`;

/** 小鳥、流星這一格要塗哪些點 */
export function flyerCells(f: Flyer, scene: Scene): { x: number; y: number; color: string }[] {
  const x0 = Math.round(f.x);
  const y0 = Math.round(f.y);
  if (f.kind === "star") {
    return Array.from({ length: 7 }, (_, i) => ({ x: x0 - i * f.dir, y: y0 - Math.floor(i / 2), color: i < 2 ? "#ffffff" : i < 4 ? "#fff4c8" : "#aab6e6b3" }));
  }
  const color = scene === "dusk" ? "#5d4a58" : "#4a5a6c";
  return BIRD[[0, 1, 2, 1][f.n % 4]].flatMap((row, j) => [...row].flatMap((c, i) => (c === "b" ? [{ x: x0 + i * f.dir, y: y0 + j, color }] : [])));
}
