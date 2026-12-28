/**
 * 窗外的風景：天空、遠山、近處的小鎮分三層（scripts/pixel-house/draw/view.py 畫的，左右接得起來）。
 *
 * 滑動房間時，越遠的越像跟著你走：窗框動了 10 格，天空只差 2 格沒跟上、近處幾乎黏在窗戶上。
 * 只有滑動時才重畫（一張不到 50×50 格的小畫布），停下來就不動。
 */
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

export function drawView(cv: HTMLCanvasElement, im: HTMLImageElement, room: RoomId, offsets: number[], flyer: Flyer | null, scene: Scene): void {
  const ctx = cv.getContext("2d");
  if (!ctx) return;
  ctx.imageSmoothingEnabled = false;
  ctx.clearRect(0, 0, cv.width, cv.height);
  offsets.forEach((from, i) => {
    // 山和小鎮在小鳥前面（牠從後面飛過去）
    if (i === 2 && flyer) drawFlyer(ctx, flyer, scene);
    for (let x = -from; x < cv.width; x += VIEW_W) ctx.drawImage(im, 0, i * VIEW_H + VIEW_TOP[room], VIEW_W, VIEW_H - VIEW_TOP[room], x, 0, VIEW_W, VIEW_H - VIEW_TOP[room]);
  });
}

function drawFlyer(ctx: CanvasRenderingContext2D, f: Flyer, scene: Scene) {
  if (f.kind === "star") {
    for (let i = 0; i < 7; i++) {
      ctx.fillStyle = i < 2 ? "#ffffff" : i < 4 ? "#fff4c8" : "rgba(170, 182, 230, 0.7)";
      ctx.fillRect(Math.round(f.x) - i * f.dir, Math.round(f.y) - Math.floor(i / 2), 1, 1);
    }
    return;
  }
  ctx.fillStyle = scene === "dusk" ? "#5d4a58" : "#4a5a6c";
  BIRD[[0, 1, 2, 1][f.n % 4]].forEach((row, j) => {
    for (let i = 0; i < row.length; i++) if (row[i] === "b") ctx.fillRect(Math.round(f.x) + (f.dir > 0 ? i : -i), Math.round(f.y) + j, 1, 1);
  });
}
