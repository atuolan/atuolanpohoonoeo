/**
 * 貼在螢幕上的大臉：正面、貼近鏡頭的樣子，跟房間裡的小圖用同一套花色（houseCat.ts 的字母）。
 * 不是把小圖放大（小圖的頭只有 27 格寬，放大會糊），是每一格直接用算的：
 * 先把畫面上的格子換回「還沒變形的臉」的座標，再問那個位置是什麼顏色。
 * 所以壓扁、歪頭、鼻子頂到玻璃、眼睛跟著手指，怎麼動花紋都不會破。
 */
import type { PetSpecies } from "../houseCat";
import { SHARED_INK } from "./index";
import { clear, code, grid, outline, over, type Grid } from "./raster";

export type GlassEyes = "open" | "wide" | "half" | "shut" | "happy" | "squeeze";
export type GlassMouth = "shut" | "open" | "pant" | "lick" | "yawn" | "mlem" | "chew";

export interface GlassPaw {
  /** 肉球在哪（格，以臉的中心為準） */
  x: number;
  y: number;
  /** 0 = 還沒碰到玻璃（只看得到一小團），1 = 整個貼上來、指頭張開 */
  press: number;
}

export interface GlassPose {
  /** 臉的中心在哪一格 */
  x: number;
  y: number;
  /** 放大倍數（1 = 頭大約 56 格寬） */
  k: number;
  /** 歪頭（弧度） */
  tilt: number;
  /** 臉壓在玻璃上多用力 0～1.3 */
  press: number;
  /** 鼻子往哪邊頂（-1～1） */
  pushX: number;
  pushY: number;
  /** 看哪裡（-1～1） */
  lookX: number;
  lookY: number;
  eyes: GlassEyes;
  mouth: GlassMouth;
  /** 嘴巴張多大、舌頭伸多長 0～1 */
  open: number;
  /** 耳朵：1 = 豎起來，-1 = 往後貼 */
  earL: number;
  earR: number;
  paws: [GlassPaw, GlassPaw];
}

/** 沒在動的樣子；hand = 手貼在哪 */
export const restPose = (hand: [number, number] = [30, 21]): GlassPose => ({
  x: 0,
  y: 0,
  k: 1,
  tilt: 0,
  press: 0,
  pushX: 0,
  pushY: 0,
  lookX: 0,
  lookY: 0,
  eyes: "open",
  mouth: "shut",
  open: 0,
  earL: 0,
  earR: 0,
  paws: [
    { x: -hand[0], y: hand[1], press: 0 },
    { x: hand[0], y: hand[1], press: 0 },
  ],
});

// ===== 顏色 =====

function hex(c: string): [number, number, number] {
  return [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16)) as [number, number, number];
}
function mix(a: string, b: string, t: number): string {
  const p = hex(a);
  const q = hex(b);
  return `#${p.map((v, i) => Math.round(v + (q[i] - v) * t).toString(16).padStart(2, "0")).join("")}`;
}
const light = (c: string) => hex(c).reduce((s, v) => s + v, 0) / 765;

/** 大臉多用到的顏色：D 毛的暗面、G 白毛的暗面、E 眼睛下面的亮光、P 肉球、Q 肉球的暗面、H 鼻子的反光、N 鼻子 */
export function glassPalette(species: PetSpecies, palette: Record<string, string>): Record<string, string> {
  const o = palette.o;
  const main = palette.b ?? palette.s ?? palette.t ?? palette.w;
  const fur = species === "dog" ? (palette.t ?? palette.s ?? palette.d ?? palette.w) : main;
  const iris = species === "dog" ? o : (palette.e ?? o);
  const pad = species === "cat" ? palette.p : species === "dog" ? mix(palette.r, o, 0.12) : (palette.p ?? palette.n ?? "#F29CA3");
  const nose = species === "dog" ? mix(o, "#000000", 0.1) : (palette.n ?? palette.p ?? o);
  return {
    ...SHARED_INK,
    ...palette,
    D: mix(fur, o, 0.16),
    G: mix(palette.w, o, 0.1),
    E: mix(iris, light(iris) > 0.3 ? "#FFFFFF" : "#C98A5A", 0.36),
    P: pad,
    Q: mix(pad, o, 0.22),
    N: nose,
    H: mix(nose, "#FFFFFF", light(nose) < 0.35 ? 0.42 : 0.5),
    i: "#FFFFFF",
  };
}

// ===== 畫圖的小工具 =====

const C = Object.fromEntries([..."owbskpfgtdmhlvrneDGEPQHNiTMRc"].map((ch) => [ch, code(ch)])) as Record<string, number>;

/** 橢圓：1 以內是裡面 */
const ell = (x: number, y: number, cx: number, cy: number, rx: number, ry: number) => ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2;

type Tri = [number, number, number, number, number, number];
/** 三角形裡面離邊多遠（負的 = 外面），用來做圓角和耳朵裡面那一塊 */
function triIn(t: Tri, x: number, y: number): number {
  let d = Infinity;
  const s = Math.sign((t[2] - t[0]) * (t[5] - t[1]) - (t[3] - t[1]) * (t[4] - t[0])) || 1;
  for (let i = 0; i < 3; i++) {
    const ax = t[i * 2];
    const ay = t[i * 2 + 1];
    const j = ((i + 1) % 3) * 2;
    const ex = t[j] - ax;
    const ey = t[j + 1] - ay;
    d = Math.min(d, (s * (ex * (y - ay) - ey * (x - ax))) / Math.hypot(ex, ey));
  }
  return d;
}

/** 點到線段多遠 */
function seg(x: number, y: number, ax: number, ay: number, bx: number, by: number): number {
  const ex = bx - ax;
  const ey = by - ay;
  const t = Math.max(0, Math.min(1, ((x - ax) * ex + (y - ay) * ey) / (ex * ex + ey * ey || 1)));
  return Math.hypot(x - ax - ex * t, y - ay - ey * t);
}

type Ink = (x: number, y: number) => number;

/** 把一塊畫到格子上：fn 拿到的是臉的座標（已經轉正、除掉倍數） */
function paint(g: Grid, p: GlassPose, box: [number, number, number, number], fn: Ink, tilt = p.tilt) {
  const cos = Math.cos(tilt);
  const sin = Math.sin(tilt);
  const pts = [0, 1, 2, 3].map((i) => {
    const x = box[i & 1 ? 2 : 0] * p.k;
    const y = box[i & 2 ? 3 : 1] * p.k;
    return [p.x + x * cos - y * sin, p.y + x * sin + y * cos];
  });
  const x0 = Math.max(0, Math.floor(Math.min(...pts.map((q) => q[0]))));
  const x1 = Math.min(g.w - 1, Math.ceil(Math.max(...pts.map((q) => q[0]))));
  const y0 = Math.max(0, Math.floor(Math.min(...pts.map((q) => q[1]))));
  const y1 = Math.min(g.h - 1, Math.ceil(Math.max(...pts.map((q) => q[1]))));
  for (let y = y0; y <= y1; y++)
    for (let x = x0; x <= x1; x++) {
      const dx = (x + 0.5 - p.x) / p.k;
      const dy = (y + 0.5 - p.y) / p.k;
      const c = fn(dx * cos + dy * sin, dy * cos - dx * sin);
      if (c) g.d[y * g.w + x] = c;
    }
}

// ===== 每一種的臉 =====

export interface FaceDef {
  /** 頭的半寬、半高；下半臉多胖 */
  rx: number;
  ry: number;
  jowl: number;
  /** 眼睛：離中間多遠、高度、大小 */
  eye: [x: number, y: number, rx: number, ry: number];
  nose: [y: number, rx: number, ry: number];
  /** 臉上每個位置的顏色 */
  coat: Ink;
  /** 白毛的字母（嘴邊兩團、壓在玻璃上那塊） */
  muzzle: number;
  ears: "point" | "prick" | "flop" | "round" | "petal";
  ear: [outer: number, inner: number, tip?: number];
  /** 身體：半寬、兩邊的顏色、胸口的顏色 */
  body: [half: number, side: number, chest: number];
  /** 手：粗細、肉球多大、顏色 */
  arm: [r: number, paw: number, c: number];
  /** 手貼在玻璃上的位置（離臉的中心） */
  hand: [x: number, y: number];
  whiskers: boolean;
  blush?: number;
}

const catCoat: Ink = (x, y) => {
  const ax = Math.abs(x);
  if (y > 6.5 + (ax / 28) ** 2 * 3) return C.w;
  if (y > -15 && ax < 1 + (y + 15) * 0.42) return C.w;
  if (y < -9 && (ax < 1.5 || (Math.abs(ax - 6) < 1.5 && y < -11.5))) return C.s;
  if (ax > 19 + Math.abs(y + 3) * 1.6 || ax > 20 + Math.abs(y - 3.5) * 1.8) return C.s;
  return C.b;
};

/** 垂耳狗：兩邊有色塊、中間一道白 */
const patchCoat =
  (main: number): Ink =>
  (x, y) => {
    const ax = Math.abs(x);
    if (ax < 4 + Math.max(0, y + 8) * 0.42) return C.w;
    if (y > 5 + (ax / 27) ** 2 * 4) return C.w;
    return main;
  };

/** 立耳狗：頭頂有顏色、額頭一個尖，眉毛和臉頰白 */
const capCoat =
  (main: number, edge = 0): Ink =>
  (x, y) => {
    const ax = Math.abs(x);
    const b = ax > 17 ? -8 + (ax - 17) * 2.6 : -8 + 10 * Math.exp(-((ax / 4) ** 2)) + 3 * Math.exp(-(((ax - 17) / 3) ** 2));
    if (y < b) return main;
    if (edge && y < b + 3) return edge;
    return C.w;
  };

const corgiCoat: Ink = (x, y) => {
  const ax = Math.abs(x);
  if (ax < 3 + Math.max(0, y + 4) * 0.5) return C.w;
  if (y > 7 + (ax / 27) ** 2 * 5) return C.w;
  return C.s;
};

const pugCoat: Ink = (x, y) => {
  const ax = Math.abs(x);
  if (ell(ax, y, 0, 11, 16, 11) < 1 || ell(ax, y, 12.5, 2, 8, 8) < 1) return C.m;
  if (y < -8 && Math.abs(y + 11.5 - ax * 0.22) < 0.8 && ax < 9) return C.d;
  if (y < -11 && Math.abs(y + 15.5 - ax * 0.3) < 0.8 && ax < 6) return C.d;
  if (ax > 21 && y > 0) return C.d;
  return C.w;
};

const ferretCoat: Ink = (x, y) => {
  const ax = Math.abs(x);
  if (y < -10.5 + ax * 0.12) return y < -14 ? C.m : C.h;
  if (ell(ax, y, 10.5, 0.5, 7, 5.2) < 1) return C.l;
  if (ax > 19) return C.h;
  return C.w;
};

const hamsterCoat: Ink = (x, y) => {
  const ax = Math.abs(x);
  if (y < -8 && ax < 1.6) return C.s;
  if (y > 3 - ax * 0.12 || ell(ax, y, 16, 8, 11, 10) < 1) return C.w;
  if (ell(ax, y, 7, -9, 2.6, 2) < 1) return C.w;
  return C.b;
};

const guineaCoat: Ink = (x, y) => {
  if (Math.abs(x) < 4.5 + Math.max(0, y) * 0.35) return C.w;
  return x < 0 ? C.b : y > 12 ? C.w : C.b;
};

const CAT: FaceDef = { rx: 27, ry: 22.5, jowl: 2.2, eye: [12.5, 2.5, 5.2, 6], nose: [9.5, 2.9, 2], coat: catCoat, muzzle: C.w, ears: "point", ear: [C.k, C.p], body: [21, C.b, C.w], arm: [7.5, 9, C.f], hand: [30, 21], whiskers: true, blush: C.r };
const FLOP: FaceDef = { rx: 26, ry: 23.5, jowl: 1.5, eye: [11.5, 1.5, 4.4, 5.2], nose: [8, 5, 3.6], coat: patchCoat(C.s), muzzle: C.w, ears: "flop", ear: [C.s, C.k], body: [21, C.s, C.w], arm: [8, 9.8, C.w], hand: [31, 21], whiskers: false, blush: C.r };
const PRICK: FaceDef = { ...FLOP, rx: 26, jowl: 2.8, coat: capCoat(C.s), ears: "prick", ear: [C.s, C.w] };
const FERRET: FaceDef = { rx: 21.5, ry: 17, jowl: 0, eye: [9.8, 0, 3, 3.4], nose: [7.2, 2.8, 2], coat: ferretCoat, muzzle: C.w, ears: "round", ear: [C.w, C.p], body: [15, C.b, C.v], arm: [5, 7, C.d], hand: [22, 19], whiskers: true };
const HAMSTER: FaceDef = { rx: 23.5, ry: 19.5, jowl: 4, eye: [10.5, -1, 3.5, 3.9], nose: [5.5, 1.9, 1.3], coat: hamsterCoat, muzzle: C.w, ears: "round", ear: [C.b, C.n], body: [25, C.b, C.w], arm: [3.4, 4.8, C.n], hand: [18, 21], whiskers: true };
const GUINEA: FaceDef = { rx: 21.5, ry: 22, jowl: 2.5, eye: [14, -1, 3.6, 4], nose: [7.5, 3, 1.8], coat: guineaCoat, muzzle: C.w, ears: "petal", ear: [C.b, C.n], body: [25, C.b, C.w], arm: [4, 5.4, C.n], hand: [18, 23], whiskers: false };

const DOGS: Record<string, FaceDef> = {
  husky: PRICK,
  redShiba: PRICK,
  blackShiba: { ...PRICK, coat: capCoat(C.s, C.t) },
  corgi: { ...PRICK, coat: corgiCoat },
  beagle: { ...FLOP, coat: patchCoat(C.t), ear: [C.t, C.k], body: [21, C.b, C.w] },
  pug: { ...FLOP, rx: 26.5, ry: 22.5, jowl: 3, coat: pugCoat, muzzle: C.m, ear: [C.d, C.k], body: [22, C.d, C.w] },
};

export function faceOf(species: PetSpecies, color: string): FaceDef {
  if (species === "dog") return DOGS[color] ?? FLOP;
  if (species === "ferret") return FERRET;
  if (species === "hamster") return HAMSTER;
  if (species === "guineaPig") return GUINEA;
  if (species === "glider") return GLIDER_FACE;
  if (species === "snake") return SNAKE_FACE;
  return CAT;
}

/** 頭的外形：1 以內是頭 */
function headIn(f: FaceDef, p: GlassPose, x: number, y: number): number {
  const rx = f.rx * (1 + 0.05 * p.press) + (f.jowl + 3.4 * p.press) * Math.max(0, Math.min(1, (y + 8) / 16));
  const ry = f.ry * (1 - 0.05 * p.press);
  // 下巴壓在玻璃上，底部變平
  return Math.abs(x / rx) ** (y > 0 ? 2.4 : 2.1) + Math.abs(y / ry) ** (y > 0 ? 2.5 : 2);
}

/** 臉貼玻璃：靠近鼻子的地方被放大、往旁邊擠開。回傳還沒變形的位置 */
function unpress(f: FaceDef, p: GlassPose, x: number, y: number): [number, number] {
  const cx = p.pushX * 7;
  const cy = f.nose[0] + p.pushY * 5;
  const dx = x - cx;
  const dy = y - cy;
  const s = 1 + 0.5 * p.press * Math.exp(-(dx * dx + dy * dy * 1.3) / 210);
  return [cx + dx / s - p.pushX * 2.4 * p.press, cy + dy / (s * (1 - 0.06 * p.press)) - p.pushY * 1.6 * p.press];
}

const tmp = new Map<string, Grid>();
function scratch(g: Grid, key: string): Grid {
  const k = `${key}:${g.w}x${g.h}`;
  let t = tmp.get(k);
  if (!t) tmp.set(k, (t = grid(g.w, g.h)));
  clear(t);
  return t;
}

/** 一隻（坐著的、站著趴在玻璃上的都是這個）；body = 身體要不要畫到畫面最下面 */
export function drawFace(g: Grid, f: FaceDef, p: GlassPose) {
  drawBody(g, f, p);
  drawHead(g, f, p);
  drawPaws(g, f, p);
}

function drawBody(g: Grid, f: FaceDef, p: GlassPose) {
  const t = scratch(g, "layer");
  const [half, side, chest] = f.body;
  const top = f.ry * 0.5;
  const bottom = (g.h - p.y) / p.k + 2;
  // 身體不跟著歪頭：肩膀在頭下面，越下面越寬一點
  paint(t, p, [-half - 6, top, half + 6, bottom], (x, y) => {
    const w = half * (0.82 + 0.3 * Math.min(1, (y - top) / 34));
    const ax = Math.abs(x);
    if (ax > w) return 0;
    if (ax < w * 0.6 - Math.max(0, 6 - (y - top)) * 0.4) return y < f.ry + 5 ? C.G : chest;
    return y < f.ry + 5 ? C.D : side;
  }, 0);
  outline(t);
  over(g, t);
}

function earTri(f: FaceDef, side: number, perk: number): Tri {
  // 豎起來往上長一點；往後貼時耳尖往外、往下倒
  const back = Math.max(0, -perk);
  const up = Math.max(0, perk);
  if (f.ears === "prick") return [side * 28, -3, side * 4, -20, side * (21.5 + back * 9), -41 - up * 2 + back * 15];
  return [side * 28.5, -4, side * 4, -20, side * (23.5 + back * 9), -43 - up * 2 + back * 16];
}

function drawEars(t: Grid, f: FaceDef, p: GlassPose) {
  for (const side of [-1, 1]) {
    const perk = side < 0 ? p.earL : p.earR;
    if (f.ears === "point" || f.ears === "prick") {
      const tri = earTri(f, side, perk);
      const [outer, inner] = f.ear;
      paint(t, p, [Math.min(tri[0], tri[2], tri[4]) - 2, tri[5] - 2, Math.max(tri[0], tri[2], tri[4]) + 2, -6], (x, y) => {
        const d = triIn(tri, x, y);
        if (d < (f.ears === "prick" ? 0.9 : 0.6)) return 0;
        // 耳朵裡面：靠中間那側多留一點毛
        const inIt = triIn([tri[0] - side * 4.5, tri[1], tri[2] + side * 4.2, tri[3], tri[4] - side * 0.6, tri[5] + 8] as Tri, x, y);
        if (inIt > 0) return y > -17 && Math.abs(x) < 15 ? f.muzzle : inner;
        return outer;
      });
    } else if (f.ears === "round") {
      const [r, ox, oy] = f === FERRET ? [6.4, 15.5, -12.5] : f === GLIDER_FACE ? [6.6, 12.5, -13.5] : [7.6, 16.5, -17];
      const cx = side * ox;
      const cy = oy - Math.max(0, perk) * 1.5 + Math.max(0, -perk) * 4;
      paint(t, p, [cx - r - 1, cy - r - 1, cx + r + 1, cy + r + 1], (x, y) => {
        const d = ell(x, y, cx, cy, r, r * (1 - Math.max(0, -perk) * 0.35));
        if (d > 1) return 0;
        return ell(x, y, cx, cy + 1.2, r * 0.62, r * 0.6) < 1 ? f.ear[1] : f.ear[0];
      });
    }
  }
}

/** 垂下來的耳朵：掛在頭的兩側，蓋在臉上面 */
function drawFlops(g: Grid, f: FaceDef, p: GlassPose) {
  if (f.ears !== "flop" && f.ears !== "petal") return;
  for (const side of [-1, 1]) {
    const perk = side < 0 ? p.earL : p.earR;
    const t = scratch(g, "layer");
    const petal = f.ears === "petal";
    const ax = side * (petal ? 17 : 20.5);
    const ay = petal ? -12 : -17;
    const len = petal ? 14 : 29;
    // 甩起來時往外翻
    const a = (petal ? 0.9 : 0.4) + perk * 0.5;
    const s = Math.sin(a) * side;
    const c = Math.cos(a);
    const wide = petal ? 6.5 : 9;
    paint(t, p, [ax - len - 8, ay - len - 8, ax + len + 8, ay + len + 8], (x, y) => {
      const dx = x - ax;
      const dy = y - ay;
      const along = (dx * s + dy * c) / len;
      const across = dx * c - dy * s;
      if (along < -0.14 || along > 1) return 0;
      const u = Math.max(0, along);
      const w = wide * Math.sqrt(Math.max(0, Math.sin(Math.PI * Math.min(1, 0.2 + u * 0.76)))) * (0.72 + 0.4 * u);
      if (Math.abs(across) > w) return 0;
      if (petal) return along > 0.25 && Math.abs(across) < w * 0.5 ? f.ear[1] : f.ear[0];
      return along > 0.42 + across * side * -0.018 ? f.ear[1] : f.ear[0];
    });
    outline(t);
    over(g, t);
  }
}

function drawHead(g: Grid, f: FaceDef, p: GlassPose) {
  const t = scratch(g, "head");
  drawEars(t, f, p);
  outline(t);
  const h = scratch(g, "layer");
  const box: [number, number, number, number] = [-f.rx - 8, -f.ry - 2, f.rx + 8, f.ry + 3];
  const [ex, ey] = f.eye;
  const press = Math.min(1.2, p.press);
  // 臉頰的毛：兩邊各兩撮
  const tufts = f.ears === "point" || f.ears === "prick";
  paint(h, p, box, (x, y) => {
    const d = headIn(f, p, x, y);
    if (d > 1) {
      if (!tufts) return 0;
      const ax = Math.abs(x) - f.rx * (1 + 0.05 * p.press) - f.jowl * 0.7 - 3 * p.press;
      const y1 = y - 5;
      const y2 = y - 11;
      if (ax < 3.4 - Math.abs(y1 - ax * 0.7) * 1.5 || ax < 2.4 - Math.abs(y2 - ax * 0.7) * 1.4) return f.coat(x, y);
      return 0;
    }
    const [u, v] = unpress(f, p, x, y);
    let c = f.coat(u, v);
    // 下巴和臉的邊邊暗一點，看起來是圓的
    if (d > 0.86 && y > 4) c = c === C.w || c === f.muzzle ? C.G : C.D;
    // 嘴邊兩團肉：壓在玻璃上變平、變亮，邊邊有一圈暗的
    const m = ell(Math.abs(u), v, 5.2, f.nose[0] + 4.6, 6.4 + press * 1.4, 4.6);
    if (press > 0.25 && m > 1 && m < 1.32 && v > f.nose[0] + 2 && (c === C.w || c === f.muzzle)) c = C.G;
    if (f.blush && ell(Math.abs(u), v, ex + 6.5, ey + 8.6, 4.2, 2.2) < 1) c = f.blush;
    return c;
  });
  outline(h);
  over(t, h);
  drawFlops(t, f, p);
  drawMuzzle(t, f, p);
  drawEyes(t, f, p);
  if (f.whiskers) drawWhiskers(t, f, p);
  over(g, t);
}

function drawEyes(t: Grid, f: FaceDef, p: GlassPose) {
  const [ex, ey, rx, ry] = f.eye;
  const cat = f === CAT;
  for (const side of [-1, 1]) {
    // 眼睛跟著臉被擠開
    const cx = side * ex * (1 + 0.1 * p.press) + p.pushX * 1.6 * p.press + p.lookX * 1.1;
    const cy = ey - 0.8 * p.press + p.pushY * p.press + p.lookY * 0.8;
    const big = p.eyes === "wide" ? 1.14 : 1;
    const line = f === GLIDER_FACE ? C.G : C.o;
    const w = rx * big;
    const h = ry * big;
    paint(t, p, [cx - w - 3, cy - h - 3, cx + w + 3, cy + h + 3], (x, y) => {
      const dx = (x - cx) * side;
      const dy = y - cy;
      if (p.eyes === "happy") return Math.abs(dy - (dx * dx) / (w * 1.5) + 0.6) < 1 && Math.abs(dx) < w ? line : 0;
      if (p.eyes === "shut") return Math.abs(dy + (dx * dx) / (w * 1.9) - 1.8) < 1 && Math.abs(dx) < w ? line : 0;
      if (p.eyes === "squeeze") return Math.abs(Math.abs(dy) - (dx + w * 0.62) * 0.62) < 1.05 && dx > -w * 0.75 && dx < w * 0.8 ? line : 0;
      const d = ell(dx, dy, 0, 0, w, h);
      if (d > 1) return 0;
      const lid = p.eyes === "half" ? -h * 0.12 : -h * 2;
      if (dy < lid) return Math.abs(dy - lid) < 1.2 ? C.o : f.coat(side * ex + dx * side, ey - ry - 1) || C.D;
      const lx = dx * side - p.lookX * w * 0.2;
      const ly = dy - p.lookY * h * 0.18;
      if (ell(lx, ly, -w * 0.3, -h * 0.36, w * 0.36, h * 0.32) < 1 && p.eyes !== "half") return C.i;
      if (ell(lx, ly, w * 0.36, h * 0.4, w * 0.2, h * 0.17) < 1) return C.i;
      if (d > 0.76) return C.o;
      if (cat) return ell(lx, ly, 0, 0, w * (p.eyes === "wide" ? 0.6 : 0.46), h * 0.74) < 1 ? C.o : dy > h * 0.3 ? C.E : C.e;
      return dy > h * 0.42 && Math.abs(dx) < w * 0.62 ? C.E : C.o;
    });
  }
}

function drawMuzzle(t: Grid, f: FaceDef, p: GlassPose) {
  const dog = f.ears === "flop" || f.ears === "prick";
  const press = Math.min(1.2, p.press);
  const [ny, nrx, nry] = f.nose;
  const nx = p.pushX * 5 * press;
  const y0 = ny + p.pushY * 3.4 * press - press * 0.5;
  const rx = nrx * (1 + 0.34 * press);
  const ry = nry * (1 - 0.08 * press);
  const my = y0 + ry + 1.4;
  const r = dog ? 4.4 : f === CAT ? 3.9 : 2.8;
  const open = p.mouth === "shut" ? 0 : p.open;
  const jaw = p.mouth === "yawn" ? 9 * open : p.mouth === "chew" ? 1.6 * open : p.mouth === "mlem" ? 0 : 5.4 * open;
  const mw = p.mouth === "yawn" ? 7 * open + 1 : r + 1 + open;
  const line = C.o;
  // 舌頭
  const licking = p.mouth === "lick";
  const tw = licking ? 7.6 : dog ? 4.6 : 3;
  const ty0 = my + (licking ? 1 : 1.6);
  const tl = licking ? 0 : p.mouth === "pant" ? 8.5 * open : p.mouth === "mlem" ? 4.6 * open : 0;
  paint(t, p, [nx - 16, y0 - 16, nx + 16, my + 22], (x, y) => {
    const dx = x - nx;
    const ax = Math.abs(dx);
    // 舔玻璃：整片舌頭攤平在玻璃上，由下往上刷
    if (licking && open > 0.05) {
      const cy = my + 6 - open * 15;
      const lick = ax < tw * (y < cy ? Math.sqrt(Math.max(0, 1 - ((y - cy) / 7) ** 2)) : 1 - Math.max(0, y - cy) * 0.012) && y > cy - 7 && y < my + 4;
      if (lick) return ax < 0.9 && y > cy - 2 ? C.R : ax > tw - 1.6 || y < cy - 5 ? C.R : C.T;
    }
    if (tl > 0) {
      const w = tw * (1 + 0.12 * press);
      const end = ty0 + tl;
      if (y > ty0 - 1.5 && ax < w && (y < end - w || ell(dx, y, 0, end - w, w, w) < 1)) return ax < 0.7 && y < end - 2 ? C.R : ell(dx, y, 0, end - w, w - 1.1, w - 1.1) < 1 || y < end - w ? (ax > w - 1.1 ? C.R : C.T) : C.R;
    }
    // 鼻子：壓扁變寬
    const tri = dog ? 0 : Math.max(0, (y - y0) / ry) * 0.5;
    const n = ell(dx, y, 0, y0, rx * (1 - tri), ry);
    if (n < 1) {
      if (dog) {
        if (ell(ax, y, rx * 0.42, y0 + ry * 0.36, rx * 0.17, ry * 0.26) < 1) return C.o;
        if (ell(dx, y, -rx * 0.2, y0 - ry * 0.48, rx * 0.4, ry * 0.2) < 1) return C.H;
      } else if (ell(dx, y, -rx * 0.25, y0 - ry * 0.4, rx * 0.34, ry * 0.3) < 1) return C.H;
      return C.N;
    }
    if (dog && n < 1.32) return C.o;
    // 嘴巴打開
    if (jaw > 0.6) {
      const m = ell(dx, y, 0, my + 1, mw, jaw + 1.2);
      if (y > my + 0.2 - (ax / mw) * 1.2 && m < 1) return p.mouth !== "chew" && ell(dx, y, 0, my + jaw + 1.4, mw * 0.72, jaw * 0.62) < 1 ? C.T : C.M;
      if (y > my && m < 1.4 + 0.5 / Math.max(1, jaw)) return line;
    }
    // 人中＋兩邊往上翹的嘴
    if (ax < 0.7 && y > y0 && y < my + 1) return line;
    const a = (ax - r) ** 2 + (y - my) ** 2;
    if (y > my - 0.6 && ax < r * 2.05 && a > (r - 0.8) ** 2 && a < (r + 0.55) ** 2) return line;
    return 0;
  });
}

function drawWhiskers(t: Grid, f: FaceDef, p: GlassPose) {
  const small = f !== CAT;
  const x0 = f.rx * 0.62;
  const x1 = f.rx * (small ? 1.12 : 1.22);
  const lines = [-1, 0, 1].slice(small ? 1 : 0);
  paint(t, p, [-x1 - 3, 0, x1 + 3, 26], (x, y) => {
    const ax = Math.abs(x);
    if (ax < x0 || ax > x1) return 0;
    const u = (ax - x0) / (x1 - x0);
    for (const i of lines) {
      // 壓在玻璃上往上翹
      const wy = f.nose[0] + 3 + i * 3.6 + u * i * 2.2 - u * u * 3.4 * p.press;
      if (Math.abs(y - wy) < 0.5) return f.muzzle === C.w ? C.G : C.g;
    }
    return 0;
  });
}

/** 肉球：0 = 不是，1 = 指頭和大肉球，2 = 大肉球下面暗的那塊。dx、dy 離掌心多遠，r 手掌多大，pr 貼多用力 */
export function padAt(dx: number, dy: number, r: number, pr: number): 0 | 1 | 2 {
  const b = 0.55 + 0.45 * pr;
  for (let k = 0; k < 4; k++) {
    const a = (k - 1.5) * (0.44 + 0.13 * pr);
    if (ell(dx, dy, Math.sin(a) * r * 0.84, -Math.cos(a) * r * 0.74, r * 0.2 * b, r * 0.26 * b) < 1) return 1;
  }
  // 大肉球：下面分成三瓣
  const m = ell(dx, dy, 0, r * 0.2, r * 0.48 * b, r * 0.4 * b) < 1 || ell(Math.abs(dx), dy, r * 0.3, r * 0.42, r * 0.24 * b, r * 0.22 * b) < 1;
  return m ? (dy > r * 0.42 ? 2 : 1) : 0;
}

function drawPaws(g: Grid, f: FaceDef, p: GlassPose) {
  const [armR, pawR, color] = f.arm;
  const tiny = f === HAMSTER || f === GUINEA;
  p.paws.forEach((paw, i) => {
    const side = i ? 1 : -1;
    const t = scratch(g, "layer");
    const pr = Math.min(1.15, paw.press);
    const sx = side * f.body[0] * 0.8;
    const sy = Math.max(f.ry + 16, paw.y + 16);
    const r = pawR * (0.84 + 0.22 * pr);
    paint(t, p, [Math.min(paw.x, sx) - 14, paw.y - 16, Math.max(paw.x, sx) + 14, sy + 30], (x, y) => {
      // 手臂：從肩膀伸上來
      const arm = tiny ? seg(x, y, paw.x, paw.y + 3, side * f.body[0] * 0.86, paw.y + 13) : seg(x, y, paw.x, paw.y + 3, sx, sy + 26);
      const dx = x - paw.x;
      const dy = y - paw.y;
      let on = arm < armR && y > paw.y ? 1 : 0;
      if (tiny) {
        // 小手：四根小指頭張開
        if (ell(dx, dy, 0, 0, r * 0.62, r * 0.6) < 1) on = 2;
        for (let k = -1.5; k <= 1.5; k++) if (seg(dx, dy, 0, 0, k * r * 0.42 * (0.7 + 0.4 * pr), -r * (1.05 - Math.abs(k) * 0.12)) < 1.25) on = 2;
        return on === 2 ? C.P : on ? f.body[1] : 0;
      }
      if (ell(dx, dy, 0, 0, r, r * 0.94) < 1) on = 2;
      // 指頭：貼上來時張開
      for (let k = 0; k < 4; k++) {
        const a = (k - 1.5) * (0.44 + 0.13 * pr);
        if (ell(dx, dy, Math.sin(a) * r * 0.86, -Math.cos(a) * r * 0.74, r * 0.36, r * 0.42) < 1) on = 2;
      }
      if (!on) return 0;
      if (pr > 0.3 && on === 2) {
        const pad = padAt(dx, dy, r, pr);
        if (pad) return pad === 2 ? C.Q : C.P;
      }
      return color;
    }, 0);
    outline(t);
    over(g, t);
  });
}

// ===== 蜜袋鼯：整隻張開飛過來，肚子啪地貼在玻璃上 =====

/** paws[0]、paws[1] 是前面兩隻手，後腳照著擺；k 從小變大就是朝你飛過來 */
export function drawGlider(g: Grid, p: GlassPose) {
  const t = scratch(g, "head");
  const pr = Math.min(1.15, p.press);
  const wide = 30 + pr * 3;
  const tallTop = -13;
  const tallEnd = 26 + pr * 2;
  // 尾巴：在身體後面甩
  paint(t, p, [-26, 10, 26, 64], (x, y) => {
    const u = (y - 18) / 42;
    if (u < 0 || u > 1) return 0;
    const cx = Math.sin(u * 2.6 + p.lookX) * 9 * u + p.earL * 6 * u;
    return Math.abs(x - cx) < 4.6 - u * 1.6 ? (u > 0.72 ? C.s : C.b) : 0;
  });
  outline(t);
  const m = scratch(g, "layer");
  // 飛膜：四個角是手腳，邊邊往內收
  paint(m, p, [-wide - 8, tallTop - 10, wide + 8, tallEnd + 10], (x, y) => {
    const ax = Math.abs(x);
    const v = (y - tallTop) / (tallEnd - tallTop);
    const sag = Math.sin(Math.PI * Math.max(0, Math.min(1, v))) * (7.5 - pr * 2.5);
    const u = ax / wide;
    const top = tallTop + Math.sin(Math.PI * Math.min(1, u)) * (3 - pr);
    const end = tallEnd - Math.sin(Math.PI * Math.min(1, u * 1.02)) * (6 - pr * 2);
    // 手掌
    for (const [hx, hy, dir] of [[wide, tallTop + 1, -1], [wide - 2, tallEnd - 1, 1]] as const) {
      const dx = ax - hx;
      const dy = y - hy;
      if (ell(dx, dy, 0, 0, 3.4, 3.2) < 1) return C.P;
      for (let i = -1; i <= 1; i++) if (seg(dx, dy, 0, 0, 5.4 * Math.cos(i * 0.6 + 0.35), dir * 5.4 * Math.sin(i * 0.6 + 0.75)) < 1.15) return C.P;
    }
    if (ax > wide - sag || y < top || y > end) return 0;
    if (ell(x, y, 0, 6, 13.5 + pr * 1.5, 21) < 1) return Math.abs(y - 6) > 14 || ax > 11.5 ? C.G : C.w;
    if (ax > wide - sag - 2.4 || y > end - 2.2) return C.s;
    return (Math.round(ax - y * 0.4) % 7 === 0 && ax > 17) || ax < 16 ? C.D : C.b;
  });
  outline(m);
  over(t, m);
  // 頭：大眼睛、大耳朵、頭頂一條
  const f = GLIDER_FACE;
  const hp: GlassPose = { ...p, x: p.x + 18 * p.k * Math.sin(p.tilt), y: p.y - 18 * p.k * Math.cos(p.tilt) };
  over(g, t);
  drawHead(g, f, hp);
}
const GLIDER_FACE: FaceDef = {
  rx: 17.5,
  ry: 14,
  jowl: 0.5,
  eye: [8.6, -0.5, 4.3, 4.8],
  nose: [6.4, 2.2, 1.5],
  coat: (x, y) => {
    const ax = Math.abs(x);
    if (ax < 1.9 && y < 1) return C.s;
    if (ell(ax, y, 9, -0.5, 6.6, 6.4) < 1) return C.s;
    return y > 3 + ax * 0.05 ? C.w : C.b;
  },
  muzzle: C.w,
  ears: "round",
  ear: [C.b, C.n],
  body: [0, 0, 0],
  arm: [0, 0, 0],
  hand: [30, -13],
  whiskers: false,
};

// ===== 蛇：肚子貼著玻璃，彎彎曲曲往上爬 =====

/** 身體留在走過的路上（路固定在玻璃上），頭在最前面。回傳頭在哪一欄 */
export function snakeX(baseX: number, y: number): number {
  return baseX + Math.sin(y / 13) * 9;
}
export function drawSnake(g: Grid, p: GlassPose, baseX: number, oy = 0) {
  const t = scratch(g, "head");
  const half = 7 * p.k;
  for (let y = Math.max(0, Math.round(p.y)); y < g.h; y++) {
    const cx = snakeX(baseX, y + oy);
    const slope = Math.cos((y + oy) / 13) * (9 / 13);
    const neck = Math.min(1, 0.66 + (y - p.y) / 40);
    const w = half * neck * Math.sqrt(1 + slope * slope);
    for (let x = Math.max(0, Math.ceil(cx - w)); x <= Math.min(g.w - 1, cx + w); x++) {
      const u = (x - cx) / w;
      const along = y + oy + x * 0.35;
      let c = Math.abs(u) < 0.6 ? (Math.floor(along) % 4 === 0 ? C.G : C.w) : Math.sin(along / 5.2) > 0.15 ? C.s : C.b;
      if (u > 0.82 && c === C.b) c = C.D;
      t.d[y * g.w + x] = c;
    }
  }
  outline(t);
  const h = scratch(g, "layer");
  const press = p.press;
  const hp = { ...p, x: snakeX(baseX, p.y + oy), tilt: p.tilt - Math.cos((p.y + oy) / 13) * 0.35 };
  const rx = 10.5 * (1 + 0.1 * press);
  paint(h, hp, [-14, -12, 14, 11], (x, y) => {
    const ax = Math.abs(x);
    if (Math.abs(ax / rx) ** 2.3 + Math.abs(y / 9) ** 2.3 > 1) return 0;
    if (y > 3.4) return y > 7.4 ? C.G : C.w;
    if (ell(ax, y, 0, -7, 4.5, 4) < 1) return C.s;
    return C.b;
  });
  outline(h);
  over(t, h);
  // 舌頭：往玻璃上點一下
  if (p.open > 0.1)
    paint(t, hp, [-6, 2, 6, 18], (x, y) => {
      const end = 5 + 9 * p.open;
      if (y < 4.4 || y > end) return 0;
      const fork = Math.max(0, y - (end - 4)) * 0.75;
      return Math.abs(Math.abs(x) - fork) < 0.75 ? C.t : 0;
    });
  drawEyes(t, SNAKE_FACE, hp);
  paint(t, hp, [-9, 1, 9, 8], (x, y) => {
    const ax = Math.abs(x);
    if (Math.abs(y - (4.4 - (ax / 8) ** 2 * 1.6)) < 0.5 && ax < 8) return C.o;
    return ell(ax, y, 2, 0.4, 0.8, 0.7) < 1 ? C.o : 0;
  });
  over(g, t);
}
const SNAKE_FACE: FaceDef = { ...GLIDER_FACE, eye: [6.4, -2, 2.9, 3.2], coat: () => C.b };
