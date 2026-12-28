/**
 * 像素動畫的畫布：一格一個字母（跟 petArt.ts 的圖同一套字母，顏色最後才照花色查）。
 * 動物拆成部位（頭、身體、尾巴、腳），每一格把部位擺好、補外框，組成一張圖。
 * 外框一律重新算：部位先去掉外框，擺好之後空白的地方貼著毛就是外框，所以怎麼動都不會破、也不會變粗。
 */

/** 一格的字母（charCode），0 = 透明 */
export interface Grid {
  w: number;
  h: number;
  d: Uint8Array;
}

/** 部位：一格一格的清單（x、y、字母），座標是原圖的座標 */
export interface Part {
  x: Int16Array;
  y: Int16Array;
  c: Uint8Array;
  n: number;
}

export type Cell = [x: number, y: number, c: number];

export const O = 111; // "o"：外框
export const code = (s: string) => s.charCodeAt(0);

export function grid(w: number, h: number): Grid {
  return { w, h, d: new Uint8Array(w * h) };
}

export function clear(g: Grid) {
  g.d.fill(0);
}

export function put(g: Grid, x: number, y: number, c: number) {
  if (x >= 0 && y >= 0 && x < g.w && y < g.h) g.d[y * g.w + x] = c;
}

export function get(g: Grid, x: number, y: number): number {
  return x >= 0 && y >= 0 && x < g.w && y < g.h ? g.d[y * g.w + x] : 0;
}

/** 字串陣列 → 格子 */
export function fromRows(rows: string[]): Grid {
  const w = Math.max(...rows.map((r) => r.length));
  const g = grid(w, rows.length);
  rows.forEach((r, y) => {
    for (let x = 0; x < r.length; x++) if (r[x] !== "." && r[x] !== " ") g.d[y * w + x] = r.charCodeAt(x);
  });
  return g;
}

export function toRows(g: Grid): string[] {
  return Array.from({ length: g.h }, (_, y) => Array.from({ length: g.w }, (_, x) => (g.d[y * g.w + x] ? String.fromCharCode(g.d[y * g.w + x]) : ".")).join(""));
}

export function part(cells: Cell[]): Part {
  const n = cells.length;
  const p: Part = { x: new Int16Array(n), y: new Int16Array(n), c: new Uint8Array(n), n };
  cells.forEach(([x, y, c], i) => {
    p.x[i] = x;
    p.y[i] = y;
    p.c[i] = c;
  });
  return p;
}

/** 每列的範圍：[第幾列, 從哪欄, 到哪欄（含）]；同一列可以有好幾段 */
export type Span = [y: number, x0: number, x1: number];

/** 「第幾列到第幾列、從哪欄到哪欄」一次寫一塊 */
export function spans(...blocks: [y0: number, y1: number, x0: number, x1: number][]): Span[] {
  return blocks.flatMap(([y0, y1, x0, x1]) => Array.from({ length: y1 - y0 + 1 }, (_, i): Span => [y0 + i, x0, x1]));
}

export function inSpans(list: Span[], x: number, y: number): boolean {
  return list.some(([sy, a, b]) => sy === y && x >= a && x <= b);
}

/**
 * 從原圖切一塊下來，去掉外框（貼著透明或範圍外面的「o」）。
 * 五官、耳朵的線這些在裡面的「o」會留著。
 */
export function cut(art: Grid, inside: (x: number, y: number) => boolean, keep?: (x: number, y: number) => boolean): Cell[] {
  const has = (x: number, y: number) => get(art, x, y) !== 0 && inside(x, y);
  const out: Cell[] = [];
  for (let y = 0; y < art.h; y++)
    for (let x = 0; x < art.w; x++) {
      if (!has(x, y)) continue;
      const c = get(art, x, y);
      if (c === O && !keep?.(x, y)) {
        let edge = false;
        for (let dy = -1; dy <= 1 && !edge; dy++) for (let dx = -1; dx <= 1; dx++) if (!has(x + dx, y + dy)) edge = true;
        if (edge) continue;
      }
      out.push([x, y, c]);
    }
  return out;
}

/** 補外框：空白的格子上下左右有毛就畫外框（從有毛的格子往外找，空白的一大片直接跳過） */
export function outline(g: Grid, c = O) {
  const { w, h, d } = g;
  const n = w * h;
  for (let y = 0, i = 0; y < h; y++)
    for (let x = 0; x < w; x++, i++) {
      if (d[i] < 2) continue;
      if (x > 0 && !d[i - 1]) d[i - 1] = 1;
      if (x < w - 1 && !d[i + 1]) d[i + 1] = 1;
      if (y > 0 && !d[i - w]) d[i - w] = 1;
      if (y < h - 1 && !d[i + w]) d[i + w] = 1;
    }
  for (let i = 0; i < n; i++) if (d[i] === 1) d[i] = c;
}

/**
 * 把被圍起來的小洞補起來（兩隻腳交會時中間的小三角形）：不超過 max 格的才補。
 * 用過的暫存留著重複用，不會每一格都要一塊新的記憶體。
 */
let seen = new Uint8Array(0);
let stack = new Int32Array(0);
/** seen 的記號：看過了、一定通到外面 */
const SEEN = 1;
const OUTSIDE = 2;
export function fillHoles(g: Grid, max: number, c: number) {
  const { w, h, d } = g;
  const n = w * h;
  if (seen.length < n) {
    seen = new Uint8Array(n);
    stack = new Int32Array(n);
  }
  seen.fill(0);
  // 從四邊往裡面走到碰到毛為止：這些一定是外面，不用一格一格擴散
  for (let y = 0; y < h; y++) {
    const from = y * w;
    const to = from + w - 1;
    for (let i = from; i <= to && !d[i]; i++) seen[i] = OUTSIDE;
    for (let i = to; i >= from && !d[i]; i--) seen[i] = OUTSIDE;
  }
  for (let x = 0; x < w; x++) {
    for (let i = x; i < n && !d[i]; i += w) seen[i] = OUTSIDE;
    for (let i = n - w + x; i >= 0 && !d[i]; i -= w) seen[i] = OUTSIDE;
  }
  for (let start = 0; start < n; start++) {
    if (d[start] || seen[start]) continue;
    let end = 1;
    let open = false;
    stack[0] = start;
    seen[start] = SEEN;
    // 還沒看過的一定不在最外圈，四邊都有鄰居
    for (let top = 0; top < end; top++) {
      for (let k = 0; k < 4; k++) {
        const i = stack[top] + (k === 0 ? -1 : k === 1 ? 1 : k === 2 ? -w : w);
        if (d[i]) continue;
        if (seen[i] === OUTSIDE) open = true;
        else if (!seen[i]) {
          seen[i] = SEEN;
          stack[end++] = i;
        }
      }
    }
    if (!open && end <= max) for (let k = 0; k < end; k++) d[stack[k]] = c;
  }
}

/** 轉過角度之後把邊邊修乾淨：凸出來的一格拿掉、凹進去的一格補起來 */
export function tidy(g: Grid) {
  const { w, h, d } = g;
  for (let y = 1; y < h - 1; y++)
    for (let x = 1; x < w - 1; x++) {
      const i = y * w + x;
      const l = d[i - 1];
      const r = d[i + 1];
      const u = d[i - w];
      const b = d[i + w];
      const n = (l ? 1 : 0) + (r ? 1 : 0) + (u ? 1 : 0) + (b ? 1 : 0);
      if (d[i] && n < 2) d[i] = 0;
      else if (!d[i] && n > 2) d[i] = l || r || u || b;
    }
}

/** 把一層蓋上去 */
export function over(dst: Grid, src: Grid) {
  for (let i = 0; i < src.d.length; i++) if (src.d[i]) dst.d[i] = src.d[i];
}

/** 沿著一串點畫粗線（腳、尾巴、脖子）：每個點有自己的粗細；字母可以照走了多遠換（尾巴的條紋） */
export function limb(g: Grid, pts: number[][], letter: number | ((s: number) => number), opt: { onlyEmpty?: boolean; floor?: number } = {}) {
  let s = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    const [x0, y0, r0] = pts[i];
    const [x1, y1, r1] = pts[i + 1];
    const len = Math.hypot(x1 - x0, y1 - y0);
    const n = Math.max(1, Math.ceil(len * 2));
    for (let k = 0; k <= n; k++) {
      const t = k / n;
      disc(g, x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, r0 + (r1 - r0) * t, typeof letter === "number" ? letter : letter(s + len * t), opt);
    }
    s += len;
  }
}

export function disc(g: Grid, cx: number, cy: number, r: number, c: number, opt: { onlyEmpty?: boolean; floor?: number; ry?: number } = {}) {
  const ry = opt.ry ?? r;
  const y0 = Math.max(0, Math.ceil(cy - ry));
  const y1 = Math.min(g.h - 1, Math.floor(cy + ry), opt.floor ?? g.h);
  for (let y = y0; y <= y1; y++) {
    const k = (y - cy) / ry;
    const half = r * Math.sqrt(Math.max(0, 1 - k * k));
    const x0 = Math.max(0, Math.ceil(cx - half));
    const x1 = Math.min(g.w - 1, Math.floor(cx + half));
    for (let x = x0; x <= x1; x++) {
      const i = y * g.w + x;
      if (opt.onlyEmpty && g.d[i]) continue;
      g.d[i] = c;
    }
  }
}

/** 轉角度（三次錯切）：每格都搬到新的整數位置，不會糊、不會破洞。px, py 是轉動的中心 */
export function rotated(x: number, y: number, px: number, py: number, tan: number, sin: number): [number, number] {
  let dx = x - px;
  let dy = y - py;
  dx -= Math.round(tan * dy);
  dy += Math.round(sin * dx);
  dx -= Math.round(tan * dy);
  return [px + dx, py + dy];
}

/** 左右翻 */
export function mirror(g: Grid) {
  for (let y = 0; y < g.h; y++) g.d.subarray(y * g.w, (y + 1) * g.w).reverse();
}
