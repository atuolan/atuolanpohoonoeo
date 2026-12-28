/**
 * 房間裡的影子和光：牆上的東西貼著牆的影子、家具底下的影子、白天從窗戶照進來的一塊陽光。
 * 有了影子，東西才像站在地上、掛在牆上，看得出離牆多遠。
 *
 * 每間房兩張小畫布（一格一點），擺設或時間變了才重畫一次，平常不動。
 */
import { ROOM_H, ROOM_W, type Scene } from "./houseData";
import { footOf } from "./housePath";
import type { PlacedItem } from "./houseSpots";

const cache = new Map<string, Promise<HTMLImageElement | null>>();
/**
 * 影子畫好轉成一般圖片再放進房間，不要直接放畫布：
 * 瀏覽器一定把畫布獨立成一個圖層，墊在最底下的畫布會害上面每件家具也各自變成一層（16 層變 65 層，滑房間重兩成）。
 */
function paper(w: number, h: number) {
  const cv = document.createElement("canvas");
  cv.width = w;
  cv.height = h;
  return { cv, ctx: cv.getContext("2d", { willReadFrequently: true }) };
}

/** 讀一張圖（讀過的留著）；讀不到就是 null，少一塊影子而已 */
export function loadImage(src: string): Promise<HTMLImageElement | null> {
  let p = cache.get(src);
  if (!p) {
    p = new Promise((done) => {
      const im = new Image();
      im.onload = () => done(im);
      im.onerror = () => done(null);
      im.src = src;
    });
    cache.set(src, p);
  }
  return p;
}

const INK = "#4a2c20";
/** 牆上的影子往右下偏幾格 */
const DX = 2;
const DY = 2;

/** 牆上的影子：把每件的形狀往右下挪一點，整片塗成同一個顏色（疊在一起也不會變更深） */
export async function wallShade(h: number, items: { it: PlacedItem; src: string }[]): Promise<string> {
  const imgs = await Promise.all(items.map(async (i) => ({ ...i, im: await loadImage(i.src) })));
  const { cv, ctx } = paper(ROOM_W, h);
  if (!ctx) return "";
  ctx.imageSmoothingEnabled = false;
  for (const { it, im } of imgs) if (im) ctx.drawImage(im, it.x + DX, it.y + DY, it.w, it.h);
  ctx.globalCompositeOperation = "source-in";
  ctx.fillStyle = INK;
  ctx.fillRect(0, 0, cv.width, cv.height);
  return cv.toDataURL();
}

/** 四個角缺一格的長方形 */
function pill(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number) {
  const c = Math.min(2, Math.floor(h / 2), Math.floor(w / 3));
  for (let i = 0; i < h; i++) {
    const cut = Math.max(0, c - i, c - (h - 1 - i));
    ctx.fillRect(x + cut, y + i, w - cut * 2, 1);
  }
}

/** 家具底下的影子：佔地的那一塊往右、往前多一點 */
export function floorShade(top: number, items: PlacedItem[], sun: { x: number; w: number } | null, scene: Scene, floorTop: number): string {
  const { cv, ctx } = paper(ROOM_W, ROOM_H - top);
  if (!ctx) return "";
  if (sun && scene !== "night") {
    // 陽光：窗戶的形狀斜斜地落在地上，中間是窗框的影子
    ctx.fillStyle = scene === "day" ? "rgba(255, 246, 205, 0.34)" : "rgba(255, 205, 140, 0.3)";
    const rows = 40;
    for (let i = 0; i < rows; i++) {
      if (i === 19 || i === 20) continue;
      const x = Math.round(sun.x + 6 + i * 0.6);
      const half = Math.floor((sun.w - 4) / 2);
      ctx.fillRect(x, floorTop - top + 4 + i, half, 1);
      ctx.fillRect(x + half + 2, floorTop - top + 4 + i, half, 1);
    }
  }
  ctx.fillStyle = INK;
  ctx.globalAlpha = 0.2;
  for (const it of items) {
    const f = footOf(it);
    const w = f.x1 - f.x0;
    if (it.y + it.h <= floorTop + 1) {
      // 靠牆的：影子從牆腳落到地板上
      pill(ctx, f.x0 + 1, floorTop - top, w + 1, 3);
      continue;
    }
    const d = Math.max(3, Math.round((f.y1 - f.y0) * 0.6));
    pill(ctx, f.x0, f.y1 - d - top, w + 3, d + 2);
  }
  return cv.toDataURL();
}
