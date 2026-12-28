/**
 * 四隻腳的動物（貓、狗、雪貂）的骨架：把使用者畫的圖切成頭、身體，腳和尾巴用同一套粗細、顏色畫出來，
 * 照「姿勢」（一組數字）擺好。姿勢之間可以慢慢過去（數字漸變），所以坐下、站起來、趴下都有中間的樣子。
 *
 * 六種畫面：
 * - side：側面（走、跑、站、側坐、趴、撲、伸懶腰），從 walk-a 切
 * - sit：正面坐著，從 sit 切
 * - lie：蜷著睡，從 sleep 切
 * - eat：低頭吃，從 eat 切
 * - belly：翻肚子（身體上下翻、正面的頭躺下來）
 * - hang：被抱起來懸空（正面的頭，身體長長地垂著）
 */
import { clear, code, cut, disc, fillHoles, fromRows, get, grid, limb, mirror, O, outline, over, part, put, rotated, tidy, type Cell, type Grid, type Part, type Span } from "./raster";

/** 眼睛：a 平常、half 半閉、shut 閉著（一條線）、happy 開心（彎彎的）、wide 睜大 */
export type Eyes = "open" | "half" | "shut" | "happy" | "wide";
/** 嘴巴：shut 照原圖、open 張嘴（叫）、yawn 打呵欠、tongue 吐舌頭、lick 舔 */
export type Mouth = "shut" | "open" | "yawn" | "tongue" | "lick";

/** 一隻腳：x 往前（格）、y 抬高（格）；相對於站好時的位置 */
export interface Foot {
  x: number;
  y: number;
}

export interface HeadPose {
  x: number;
  y: number;
  /** 轉幾度（＋ = 低頭／往右歪） */
  rot: number;
  eyes: Eyes;
  mouth: Mouth;
  /** 眼睛看哪（-1～1）；正面的頭是整張臉轉過去（-3～3） */
  lookX: number;
  lookY: number;
  /** 耳朵：0 平常、負的往後壓、正的豎直（格） */
  earL: number;
  earR: number;
}

export interface TailPose {
  /** 根部的角度（度；0 = 往右、90 = 往上、180 = 往左） */
  base: number;
  /** 尾巴尖比根部多彎幾度（＋ = 往前捲） */
  curl: number;
  /** 尾巴尖那一半再多彎幾度 */
  tip: number;
  /** 左右甩：幅度（度）和現在的相位（0～1），越往尾巴尖越晚動 */
  sway: number;
  phase: number;
}

export interface Pose {
  view: "side" | "sit" | "lie" | "eat" | "belly" | "hang";
  /** 整隻往上（格） */
  y: number;
  x: number;
  /** 身體後半、前半往下（格） */
  rear: number;
  front: number;
  /** 拱背（＋ = 背拱起來） */
  arch: number;
  /** 身體拉長（格） */
  len: number;
  /** 吸氣：背多高（格） */
  breath: number;
  head: HeadPose;
  tail: TailPose;
  /** 近的後腳、近的前腳、遠的後腳、遠的前腳 */
  nh: Foot;
  nf: Foot;
  fh: Foot;
  ff: Foot;
  /** 坐著時抬起來的前腳：0 = 放著；x、y 是腳掌的位置（相對肩膀） */
  paw: { on: number; x: number; y: number };
  /** 左右翻 */
  flip: boolean;
  /** 嘴裡叼著的東西（球） */
  hold?: "ball";
  /** 有自己的跑步圖的（雪貂）：跑到一圈的哪裡（0～1） */
  run?: number;
}

export const headPose = (p: Partial<HeadPose> = {}): HeadPose => ({ x: 0, y: 0, rot: 0, eyes: "open", mouth: "shut", lookX: 0, lookY: 0, earL: 0, earR: 0, ...p });
export const tailPose = (p: Partial<TailPose> = {}): TailPose => ({ base: 0, curl: 0, tip: 0, sway: 0, phase: 0, ...p });

export type PosePatch = Partial<Omit<Pose, "head" | "tail" | "paw">> & { head?: Partial<HeadPose>; tail?: Partial<TailPose>; paw?: Partial<Pose["paw"]> };

export function pose(p: PosePatch = {}): Pose {
  const f = () => ({ x: 0, y: 0 });
  return {
    view: "side",
    x: 0,
    y: 0,
    rear: 0,
    front: 0,
    arch: 0,
    len: 0,
    breath: 0,
    flip: false,
    nh: f(),
    nf: f(),
    fh: f(),
    ff: f(),
    ...p,
    head: headPose(p.head),
    tail: tailPose(p.tail),
    paw: { on: 0, x: 0, y: 0, ...p.paw },
  };
}

// ===== 每一套圖怎麼切 =====

export interface EyeDef {
  /** 眼睛在原圖的範圍 */
  x: number;
  y: number;
  w: number;
  h: number;
  /** 閉眼時從哪邊的毛補過來（左邊或右邊那格） */
  from: "l" | "r";
  /** 閉眼那條線從哪開始、多長（沒寫就跟眼睛一樣寬） */
  shut?: [x: number, y: number, w: number];
}

export interface HeadDef {
  pose: "walk-a" | "sit" | "eat" | "sleep";
  mask: Span[];
  /** 轉頭的中心（脖子） */
  pivot: [number, number];
  eyes: EyeDef[];
  /** 嘴巴張開的位置（嘴的上緣中間） */
  mouth: [number, number];
  /** 正面：從第幾列開始算臉（上面是耳朵，轉臉時不動） */
  faceTop?: number;
  /** 耳朵：在哪個範圍（抖耳朵、壓耳朵動這幾格）；hang = 垂下來的耳朵（下面那頭晃，數字是晃幾格） */
  ears: { x0: number; x1: number; y0: number; y1: number; hang?: boolean }[];
  /** 頭疊在身體前面、有自己的外框時：第幾列到第幾列才畫那條線（其他地方跟背連在一起） */
  jaw?: [from: number, to: number];
}

export interface TailDef {
  /** 接在身體的哪裡 */
  at: [number, number];
  /** 每一格（從根部到尾巴尖）的字母 */
  stripe: string;
  /** 根部、中間、尾巴尖的粗細（半徑） */
  r: [number, number, number];
  /** 內側深色（狗）：字母、從哪到哪、往哪邊偏 */
  shade?: { c: string; from: number; to: number; side: number; r: number };
  /** 站著時的樣子 */
  rest: [base: number, curl: number, tip: number];
}

export interface SideDef {
  body: Span[];
  /** 頭移開時露出來的脖子 */
  neck: Span[];
  /** 脖子的顏色從哪邊補：正下方（沒寫）、背那邊 */
  neckFrom?: "l";
  hip: [number, number];
  shoulder: [number, number];
  /** 站好時近的腳在哪（x）；遠的腳往前幾格 */
  footH: number;
  footF: number;
  farDx: number;
  /** 腳底那一列 */
  ground: number;
  legR: [hip: number, ankle: number];
  near: string;
  far: string;
  /** 腳掌往前多長 */
  paw: number;
  tail: TailDef;
  /** 頭疊在身體前面，有下巴那條線（狗、雪貂） */
  headApart?: boolean;
}

/** 照原圖擺的畫面（正面坐、蜷著睡、低頭吃）：身體照原圖，頭、尾巴、前腳另外動 */
export interface FlatDef {
  pose: "sit" | "sleep" | "eat";
  /** 不屬於身體的地方（頭、尾巴）；沒寫頭就是整張一起 */
  head?: HeadDef;
  /** 頭疊在身體前面，有自己的外框（低頭吃的時候） */
  headApart?: boolean;
  tailMask?: Span[];
  neck?: Span[];
  /** 脖子的顏色從哪邊補：下面、左邊 */
  neckFrom?: "d" | "l";
  tail?: TailDef;
  /** 呼吸：這一列以上、這幾欄往上長一格 */
  rise: { y: number; x0: number; x1: number };
  /** 坐著：兩隻前腳的範圍（左、右）；右前腳抬起來時後面補什麼、肩膀在哪 */
  legs?: { l: Span[]; r: Span[]; back: string; shoulder: [number, number]; paw: string; hip: [number, number]; foot: Span[] };
  /** 沒有另外切頭的（睡覺）：耳朵在哪 */
  ears?: HeadDef["ears"];
  /** 尾巴跟身體連在一起、沒有另外切的（雪貂）：這一欄左邊的整片上下擺 */
  tailBend?: number;
}

export interface RigDef {
  /** 背、肚子、腳掌的字母（翻肚子、被抱起來時身體用畫的） */
  fur: { back: string; belly: string; paw: string };
  side: SideDef;
  sideHead: HeadDef;
  sit: FlatDef;
  lie: FlatDef;
  eat: FlatDef;
}

// ===== 準備：把圖切好（一種花色只做一次） =====

interface HeadParts {
  def: HeadDef;
  /** 查「這一格是什麼毛」（轉臉時花紋跟著移） */
  look: Map<number, number>;
  cx: number;
  hw: number;
  /** 沒有眼睛的頭 */
  base: Part;
  /** 眼睛那幾格（原圖） */
  eyes: Part[];
}

interface FlatParts {
  def: FlatDef;
  body: Part;
  neck: Part;
  legL: Part;
  legR: Part;
  foot: Part;
  head: HeadParts | null;
}

export interface Rig {
  def: RigDef;
  w: number;
  h: number;
  body: Part;
  neck: Part;
  sideHead: HeadParts;
  sit: FlatParts;
  lie: FlatParts;
  eat: FlatParts;
  /** 使用者畫的跑步圖（雪貂 8 張） */
  runs: Grid[];
  /** 畫的時候用的暫存 */
  main: Grid;
  tmp: Grid;
  tmp2: Grid;
}

/** 畫布四周多留的格數（尾巴翹高、跳起來、伸懶腰會超出原圖） */
export const PAD = { l: 14, r: 14, t: 16, b: 6 };

const inside = (list: Span[]) => {
  const rows = new Map<number, [number, number][]>();
  for (const [y, a, b] of list) rows.set(y, [...(rows.get(y) ?? []), [a, b]]);
  return (x: number, y: number) => rows.get(y)?.some(([a, b]) => x >= a && x <= b) ?? false;
};

function makeHead(art: Record<string, string[]>, def: HeadDef): HeadParts {
  const g = fromRows(art[def.pose]);
  const eyes: Part[] = [];
  for (const e of def.eyes) {
    const cells: Cell[] = [];
    for (let y = e.y; y < e.y + e.h; y++) for (let x = e.x; x < e.x + e.w; x++) cells.push([x, y, get(g, x, y)]);
    eyes.push(part(cells));
    for (let y = e.y; y < e.y + e.h; y++) {
      const c = get(g, e.from === "l" ? e.x - 1 : e.x + e.w, y);
      for (let x = e.x; x < e.x + e.w; x++) put(g, x, y, c);
    }
  }
  const cells = cut(g, inside(def.mask));
  const look = new Map(cells.map(([x, y, c]) => [y * 256 + x, c]));
  const face = cells.filter(([, y]) => y >= (def.faceTop ?? 0));
  const x0 = Math.min(...face.map((c) => c[0]));
  const x1 = Math.max(...face.map((c) => c[0]));
  return { def, base: part(cells), eyes, look, cx: (x0 + x1) / 2, hw: (x1 - x0) / 2 };
}

function makeFlat(art: Record<string, string[]>, def: FlatDef): FlatParts {
  const g = fromRows(art[def.pose]);
  const inHead = inside(def.head?.mask ?? []);
  const inTail = inside(def.tailMask ?? []);
  const inL = inside(def.legs?.l ?? []);
  const inR = inside(def.legs?.r ?? []);
  const inFoot = inside(def.legs?.foot ?? []);
  const own = (x: number, y: number) => !inHead(x, y) && !inTail(x, y);
  const cells = cut(g, own);
  const isLeg = (x: number, y: number) => inL(x, y) || inR(x, y);
  const neck: Cell[] = [];
  for (const [y, a, b] of def.neck ?? [])
    for (let x = a; x <= b; x++) {
      let c = 0;
      for (let k = 0; k < 40 && !c; k++) {
        const [xx, yy] = def.neckFrom === "l" ? [x - k, y] : [x, y + k];
        if (own(xx, yy) && get(g, xx, yy) !== O) c = get(g, xx, yy);
      }
      if (c) neck.push([x, y, c]);
    }
  return {
    def,
    body: part(cells.filter(([x, y]) => !isLeg(x, y))),
    neck: part(neck),
    legL: part(cells.filter(([x, y]) => inL(x, y))),
    legR: part(cells.filter(([x, y]) => inR(x, y))),
    foot: part(cells.filter(([x, y]) => inFoot(x, y))),
    head: def.head ? makeHead(art, def.head) : null,
  };
}

export function makeRig(art: Record<string, string[]>, def: RigDef, runs: string[][] = []): Rig {
  const side = fromRows(art["walk-a"]);
  const w = side.w + PAD.l + PAD.r;
  const h = side.h + PAD.t + PAD.b;
  const inBody = inside(def.side.body);
  const body = cut(side, inBody);
  // 脖子：頭後面看不到的地方，照正下方身體的顏色補
  const neck: Cell[] = [];
  for (const [y, a, b] of def.side.neck)
    for (let x = a; x <= b; x++) {
      let c = 0;
      const back = def.side.neckFrom === "l";
      for (let yy = y; yy < side.h && !c; yy++) for (let xx = x; xx >= (back ? 0 : x) && !c; xx--) if (inBody(xx, yy) && get(side, xx, yy) !== O) c = get(side, xx, yy);
      if (c) neck.push([x, y, c]);
    }
  return { def, w, h, body: part(body), neck: part(neck), sideHead: makeHead(art, def.sideHead), sit: makeFlat(art, def.sit), lie: makeFlat(art, def.lie), eat: makeFlat(art, def.eat), runs: runs.map(fromRows), main: grid(w, h), tmp: grid(w, h), tmp2: grid(w, h) };
}

// ===== 畫 =====

const round = Math.round;
const rad = (d: number) => (d * Math.PI) / 180;

/** 身體每一欄上下移幾格：後半、前半各自往下，中間拱起來 */
function bodyShift(p: Pose, d: SideDef, x: number): number {
  const t = Math.min(1.15, Math.max(-0.15, (x - d.hip[0]) / (d.shoulder[0] - d.hip[0])));
  const u = Math.min(1, Math.max(0, t));
  return p.rear * (1 - u) + p.front * u - p.arch * 4 * u * (1 - u);
}

function stampBody(g: Grid, rig: Rig, p: Pose, cells: Part) {
  const d = rig.def.side;
  const mid = (d.hip[0] + d.shoulder[0]) / 2;
  const L = round(p.len);
  for (let i = 0; i < cells.n; i++) {
    const x = cells.x[i];
    const dy = round(bodyShift(p, d, x));
    // 拉長：中間往前的整塊往前推，中間那欄補滿；縮短：前半往後疊
    const front = x > mid;
    const dx = front ? L : 0;
    const X = PAD.l + round(p.x) + x + dx;
    const Y = PAD.t - round(p.y) + cells.y[i] + dy;
    put(g, X, Y, cells.c[i]);
    if (L > 0 && x === Math.floor(mid)) {
      const dy2 = round(bodyShift(p, d, x + 1));
      for (let k = 1; k <= L; k++) put(g, X + k, PAD.t - round(p.y) + cells.y[i] + round(dy + ((dy2 - dy) * k) / (L + 1)), cells.c[i]);
    }
    // 吸氣：背上面那幾列往上長一格
    if (p.breath > 0 && cells.y[i] < d.hip[1] - 3 && x > d.hip[0] - 1 && x < d.shoulder[0] - 5) for (let k = 1; k <= round(p.breath); k++) if (!get(g, X, Y - k)) put(g, X, Y - k, cells.c[i]);
  }
}

/** 一隻腳：從髖／肩到腳掌，粗到細，腳掌往前伸平貼地 */
function drawLeg(g: Grid, rig: Rig, p: Pose, which: "nh" | "nf" | "fh" | "ff") {
  const d = rig.def.side;
  const hind = which[1] === "h";
  const near = which[0] === "n";
  const f = p[which];
  const j = hind ? d.hip : d.shoulder;
  const ox = PAD.l + round(p.x);
  const oy = PAD.t - round(p.y);
  const far = near ? 0 : d.farDx;
  const jx = ox + j[0] + far + (hind ? 0 : round(p.len));
  const jy = oy + j[1] + round(bodyShift(p, d, j[0]));
  // 腳掌（整數位置：每一格的形狀都一樣，不會抖）
  const fx = ox + (hind ? d.footH : d.footF) + far + round(f.x) + (hind ? 0 : round(p.len));
  const full = d.ground - j[1] + 1.5;
  // 跳起來時腳跟著離地（腳不會被拉長去碰地板）
  const fy = Math.min(PAD.t + d.ground - round(f.y), round(jy + full + 1.5));
  const c = code(near ? d.near : d.far);
  const [r0, r1] = d.legR;
  // 膝蓋：後腳往後彎、前腳抬起來時往前彎
  const reach = Math.hypot(fx - jx, fy - jy);
  const bend = Math.max(0, full - reach) * 0.6 + (hind ? 0.6 : 0);
  const kx = (jx + fx) / 2 + (hind ? -bend : bend * 0.6);
  const ky = (jy + fy) / 2;
  // 伸得比站著長：變細一點，不會像一根粗棍子
  const thin = Math.max(0.72, Math.min(1, full / Math.max(1, reach)));
  limb(g, [[jx, jy, r0 * thin], [kx, ky, ((r0 + r1) / 2) * thin], [fx - 0.3, fy - 1.5, Math.max(1.5, r1 * thin)]], c, { floor: fy });
  // 腳掌：平平的兩列
  const len = d.paw + (f.y > 0.5 ? -1 : 0);
  for (let x = -2; x <= len; x++) {
    put(g, fx + x, fy, c);
    if (x < len || len < 2) put(g, fx + x, fy - 1, c);
  }
}

export function tailPoints(d: TailDef, t: TailPose, ax: number, ay: number): number[][] {
  const n = d.stripe.length;
  const pts: number[][] = [];
  let x = ax;
  let y = ay;
  for (let i = 0; i <= n; i++) {
    const s = i / n;
    const r = s < 0.5 ? d.r[0] + (d.r[1] - d.r[0]) * s * 2 : d.r[1] + (d.r[2] - d.r[1]) * (s - 0.5) * 2;
    pts.push([x, y, r]);
    const wave = Math.sin((t.phase - s * 0.35) * Math.PI * 2) * t.sway * (0.25 + s);
    const a = rad(t.base - t.curl * s - (s > 0.5 ? t.tip * (s - 0.5) * 2 : 0) + wave);
    x += Math.cos(a);
    y -= Math.sin(a);
  }
  return pts;
}

function drawTail(g: Grid, d: TailDef, t: TailPose, ax: number, ay: number, floor = Infinity) {
  const pts = tailPoints(d, t, ax, ay);
  // 垂下來碰到地板就貼著地，不會插進去
  for (const p of pts) p[1] = Math.min(p[1], floor - p[2]);
  const n = d.stripe.length;
  limb(g, pts, (s) => d.stripe.charCodeAt(Math.min(n - 1, Math.max(0, Math.floor(s)))));
  if (d.shade) {
    const { c, from, to, side, r } = d.shade;
    const sh: number[][] = [];
    for (let i = round(from * n); i <= round(to * n); i++) {
      const a = pts[Math.max(0, i - 1)];
      const b = pts[Math.min(n, i + 1)];
      const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      // 往尾巴的一側偏
      sh.push([pts[i][0] + ((b[1] - a[1]) / l) * side, pts[i][1] - ((b[0] - a[0]) / l) * side, r]);
    }
    limb(g, sh, code(c));
  }
}

/** 頭：轉角度、抖耳朵、眼睛嘴巴 */
function drawHead(g: Grid, H: HeadParts, h: HeadPose, ox: number, oy: number): (x: number, y: number) => [number, number] {
  const { def } = H;
  // 轉太少只會讓耳朵尖長毛邊：小於 5 度就不轉
  const rot = Math.abs(h.rot) < 5 ? 0 : h.rot;
  const a = rad(rot);
  const tan = Math.tan(a / 2);
  const sin = Math.sin(a);
  const [px, py] = def.pivot;
  const at = (x: number, y: number): [number, number] => {
    const [rx, ry] = rot ? rotated(x, y, px, py, tan, sin) : [x, y];
    return [ox + rx + round(h.x), oy + ry - round(h.y)];
  };
  const ear = [h.earL, h.earR];
  const face = def.faceTop;
  const turn = h.lookX;
  const tilt = h.lookY;
  for (let i = 0; i < H.base.n; i++) {
    let x = H.base.x[i];
    let y = H.base.y[i];
    let c = H.base.c[i];
    // 正面的臉轉向一邊：頭的形狀不變，花紋往那邊移（中間移得多、邊邊移得少，像一顆球在轉）
    if (face !== undefined && y >= face && (turn || tilt)) {
      const k = (x - H.cx) / H.hw;
      const s = round(turn * (1 - k * k * 0.7));
      c = H.look.get((y - round(tilt)) * 256 + x - s) ?? H.look.get(y * 256 + x - s) ?? c;
    }
    def.ears.forEach((e, k) => {
      const v = ear[k];
      if (!v || e.hang || x < e.x0 || x > e.x1 || y < e.y0 || y > e.y1) return;
      // 越靠耳朵尖動越多：往後壓 = 往左倒、變矮
      const s = (e.y1 + 1 - y) / (e.y1 - e.y0 + 1);
      x += round(v * s);
      if (v < 0) y += round(-v * s * 0.8);
    });
    const [X, Y] = at(x, y);
    put(g, X, Y, c);
  }
  // 垂耳：下面那頭晃過去，再蓋一次
  def.ears.forEach((e, k) => {
    const v = ear[k];
    if (!v || !e.hang) return;
    for (let i = 0; i < H.base.n; i++) {
      const x = H.base.x[i];
      const y = H.base.y[i];
      if (x < e.x0 || x > e.x1 || y < e.y0 || y > e.y1) continue;
      const s = (y - e.y0) / (e.y1 - e.y0);
      const [X, Y] = at(x + round(v * s * s), y - round(Math.abs(v) * s * 0.4));
      put(g, X, Y, H.base.c[i]);
    }
  });
  if (rot) tidy(g);
  return at;
}

function drawFace(g: Grid, H: HeadParts, h: HeadPose, at: (x: number, y: number) => [number, number]) {
  const { def } = H;
  const lx = round(h.lookX);
  const ly = round(h.lookY);
  def.eyes.forEach((e, k) => {
    const cells = H.eyes[k];
    const [X, Y] = at(e.x, e.y);
    const X0 = X + lx;
    const Y0 = Y + ly;
    if (h.eyes === "open" || h.eyes === "wide") {
      for (let i = 0; i < cells.n; i++) put(g, X0 + cells.x[i] - e.x, Y0 + cells.y[i] - e.y, cells.c[i]);
      if (h.eyes === "wide") for (let x = 0; x < e.w; x++) put(g, X0 + x, Y0 + e.h, cells.c[cells.n - 1]);
      return;
    }
    const [sx, sy, sw] = e.shut ?? [e.x, e.y + e.h - 2, e.w];
    const x = X0 + sx - e.x;
    const y = Y0 + sy - e.y;
    if (h.eyes === "half") {
      for (let i = 0; i < cells.n; i++) if (cells.y[i] - e.y >= e.h - 2) put(g, X0 + cells.x[i] - e.x, Y0 + cells.y[i] - e.y, cells.c[cells.n - 1]);
      return;
    }
    if (h.eyes === "shut" || sw < 2) for (let i = 0; i < sw; i++) put(g, x + i, y, O);
    else {
      // 開心：兩端低、中間高
      for (let i = 0; i < sw; i++) put(g, x + i, y + (i === 0 || i === sw - 1 ? 0 : -1), O);
      if (sw === 2) put(g, x, y - 1, O);
    }
  });
  if (h.mouth !== "shut") {
    const [mx, my] = at(def.mouth[0], def.mouth[1]);
    const M = code("M");
    const T = code("T");
    if (h.mouth === "open") {
      put(g, mx, my, M);
      put(g, mx + 1, my, M);
      put(g, mx, my + 1, T);
      put(g, mx + 1, my + 1, T);
    } else if (h.mouth === "yawn") {
      for (let y = 0; y < 4; y++) for (let x = y === 0 || y === 3 ? 0 : -1; x <= (y === 0 || y === 3 ? 1 : 2); x++) put(g, mx + x, my + y, y >= 2 ? T : M);
    } else {
      put(g, mx, my, T);
      put(g, mx + 1, my, T);
      put(g, mx, my + 1, T);
      if (h.mouth === "tongue") {
        put(g, mx + 1, my + 1, T);
        put(g, mx, my + 2, T);
      }
    }
  }
}

/** 頭蓋到身體上面：頭有自己的外框；下巴以上跟背連著的地方不畫線 */
function headOver(dst: Grid, head: Grid, jaw: [number, number] | undefined, dy: number) {
  outline(dst);
  outline(head);
  for (let i = 0; i < head.d.length; i++) {
    const c = head.d[i];
    if (!c) continue;
    if (jaw && c === O && dst.d[i] && dst.d[i] !== O && isRim(head, i)) {
      const y = Math.floor(i / head.w) - dy;
      if (y < jaw[0] || y > jaw[1]) continue;
    }
    dst.d[i] = c;
  }
}
const isRim = (g: Grid, i: number) => !g.d[i - 1] || !g.d[i + 1] || !g.d[i - g.w] || !g.d[i + g.w];

/** 叼著的球（顏色跟丟出去的那顆一樣） */
function holdBall(g: Grid, [x, y]: [number, number]) {
  disc(g, x, y, 2.3, code("R"));
  put(g, x - 1, y - 1, code("W"));
}

/** 使用者畫的跑步圖：整張搬過來，只跟著上下 */
function drawRun(rig: Rig, p: Pose) {
  const g = rig.runs[Math.floor(p.run! * rig.runs.length) % rig.runs.length];
  for (let y = 0; y < g.h; y++) for (let x = 0; x < g.w; x++) if (g.d[y * g.w + x]) put(rig.main, x + PAD.l + round(p.x), y + PAD.t - round(p.y), g.d[y * g.w + x]);
}

/** 側面 */
function drawSide(rig: Rig, p: Pose) {
  const { main, tmp, tmp2 } = rig;
  const d = rig.def.side;
  const ox = PAD.l + round(p.x);
  const oy = PAD.t - round(p.y);
  // 遠的兩隻腳
  for (const k of ["fh", "ff"] as const) {
    clear(tmp);
    drawLeg(tmp, rig, p, k);
    outline(tmp);
    over(main, tmp);
  }
  // 尾巴
  clear(tmp);
  const t = p.tail;
  drawTail(tmp, d.tail, t, ox + d.tail.at[0], oy + d.tail.at[1] + round(bodyShift(p, d, d.tail.at[0])), PAD.t + d.ground);
  outline(tmp);
  over(main, tmp);
  // 身體、近的腳、頭：同一塊，一起補外框
  clear(tmp);
  drawLeg(tmp, rig, p, "nh");
  drawLeg(tmp, rig, p, "nf");
  stampBody(tmp, rig, p, rig.neck);
  stampBody(tmp, rig, p, rig.body);
  // 兩隻腳交會時中間的小洞補成陰影色，不然會剩一個小三角形的框
  fillHoles(tmp, 26, code(d.far));
  // 腳疊在一起的時候：後腳的前緣畫一條線，看得出是兩隻腳
  const gap = d.footF + round(p.nf.x) + round(p.len) - d.footH - round(p.nh.x);
  if (gap < 7) {
    clear(tmp2);
    drawLeg(tmp2, rig, p, "nh");
    const belly = oy + d.hip[1] + 3 + round(bodyShift(p, d, d.hip[0]));
    for (let y = Math.max(0, belly); y < tmp.h; y++)
      for (let x = 1; x < tmp.w; x++) if (!get(tmp2, x, y) && get(tmp2, x - 1, y) && get(tmp, x, y)) put(tmp, x, y, O);
  }
  const H = rig.sideHead;
  const hy = round(bodyShift(p, d, H.def.pivot[0]));
  clear(tmp2);
  const at = drawHead(tmp2, H, p.head, ox + round(p.len), oy + hy);
  if (d.headApart) headOver(tmp, tmp2, H.def.jaw, at(H.def.pivot[0], 0)[1]);
  else {
    over(tmp, tmp2);
    outline(tmp);
  }
  drawFace(tmp, H, p.head, at);
  if (p.hold) holdBall(tmp, at(H.def.mouth[0] + 2, H.def.mouth[1] + 1));
  // 舌頭、下巴伸出去的地方補外框
  outline(tmp);
  over(main, tmp);
  fillHoles(main, 5, code(d.far));
}

/** 照原圖擺的畫面 */
function drawFlat(rig: Rig, F: FlatParts, p: Pose) {
  const { main, tmp, tmp2 } = rig;
  const d = F.def;
  const ox = PAD.l + round(p.x);
  const oy = PAD.t - round(p.y);
  const up = round(p.breath);
  const { y: ry, x0, x1 } = d.rise;
  const lift = (x: number, y: number) => (y < ry && x >= x0 && x <= x1 ? up : 0);
  const bend = d.tailBend ?? 0;
  const wag = bend ? (p.tail.sway / 8) * Math.sin(p.tail.phase * Math.PI * 2) + p.tail.curl / 10 : 0;
  // 睡著時抖耳朵：耳朵那幾格往上長一格
  const ear = (x: number, y: number) => {
    let v = 0;
    d.ears?.forEach((e, k) => {
      if (x >= e.x0 && x <= e.x1 && y >= e.y0 && y <= e.y1) v = round((k ? p.head.earR : p.head.earL) * ((e.y1 + 1 - y) / (e.y1 - e.y0 + 1)));
    });
    return v;
  };
  const stamp = (g: Grid, cells: Part, dx = 0, dy = 0) => {
    for (let i = 0; i < cells.n; i++) {
      const y0 = cells.y[i];
      const x = cells.x[i] + (d.ears ? ear(cells.x[i], y0) : 0);
      const y = y0 - (x < bend && wag ? round(wag * ((bend - x) / bend) ** 1.4) : 0);
      const k = lift(x, y);
      put(g, ox + x + dx, oy + y - k + dy, cells.c[i]);
      // 往上長：交界那一列補滿
      if (k > 0 && y === ry - 1) for (let n = 0; n < k; n++) put(g, ox + x + dx, oy + y - n + dy, cells.c[i]);
    }
  };
  if (d.tail) {
    clear(tmp);
    drawTail(tmp, d.tail, p.tail, ox + d.tail.at[0], oy + d.tail.at[1]);
    outline(tmp);
    over(main, tmp);
  }
  clear(tmp);
  stamp(tmp, F.neck);
  stamp(tmp, F.body);
  const L = d.legs;
  if (L) {
    // 抬起來的右前腳：原本的位置補成身體，另外畫一隻；沒抬的（踏踏）整隻往上縮一點
    const back = L.back ? code(L.back) : 0;
    if (p.paw.on) {
      if (back) for (let i = 0; i < F.legR.n; i++) put(tmp, ox + F.legR.x[i], oy + F.legR.y[i], back);
    } else stamp(tmp, F.legR, 0, -round(p.ff.y));
    stamp(tmp, F.legL, 0, -round(p.nf.y));
  }
  const H = F.head;
  if (H) {
    clear(tmp2);
    const headUp = lift(H.def.pivot[0], ry - 1);
    const at = drawHead(tmp2, H, p.head, ox, oy - headUp);
    if (d.headApart) headOver(tmp, tmp2, H.def.jaw, oy - headUp - round(p.head.y));
    else {
      over(tmp, tmp2);
      outline(tmp);
    }
    drawFace(tmp, H, p.head, at);
  }
  outline(tmp);
  over(main, tmp);
  if (L && p.paw.on) {
    clear(tmp);
    // 1 = 前腳（理毛、握手）；2 = 後腳（抓癢）
    const from = p.paw.on === 1 ? L.shoulder : L.hip;
    const sx = ox + from[0];
    const sy = oy + from[1] - lift(from[0], ry - 1);
    const tx = sx + p.paw.x;
    const ty = sy - p.paw.y;
    limb(tmp, [[sx, sy, 2.4], [(sx + tx) / 2 + (p.paw.on === 1 ? 1.4 : -2.4), (sy + ty) / 2 + 1, 2.3], [round(tx), round(ty), 2.3]], code(L.paw));
    outline(tmp);
    over(main, tmp);
  }
}

/** 正面的頭連臉一起畫在 tmp2。rim = false：先不補外框（之後要整顆轉，轉完再補） */
function frontHead(rig: Rig, h: HeadPose, x: number, y: number, rim = true) {
  const H = rig.sit.head!;
  clear(rig.tmp2);
  const at = drawHead(rig.tmp2, H, h, x - H.def.pivot[0], y - H.def.pivot[1]);
  if (rim) outline(rig.tmp2);
  drawFace(rig.tmp2, H, h, at);
  if (rim) outline(rig.tmp2);
}

/**
 * 翻肚子：側面的身體上下翻（花紋在下面、白肚子朝上），四隻腳縮著朝天，
 * 正面的頭往右躺 90 度。腳的 x、y 是晃動；rear、front 不用。
 */
function drawBelly(rig: Rig, p: Pose) {
  const { main, tmp, tmp2 } = rig;
  const d = rig.def.side;
  const paw = code(rig.def.fur.paw);
  const ox = PAD.l + round(p.x);
  const base = PAD.t - round(p.y) + d.ground;
  const top = d.body.reduce((m, [y]) => Math.min(m, y), 99);
  const bottom = d.body.reduce((m, [y]) => Math.max(m, y), 0);
  // 尾巴攤在地上
  clear(tmp);
  drawTail(tmp, d.tail, p.tail, ox + d.hip[0] - 1, base - 3);
  outline(tmp);
  over(main, tmp);
  // 遠的腳（在身體後面）
  const legs = (keys: ("nh" | "nf" | "fh" | "ff")[], c: number) => {
    for (const k of keys) {
      const hind = k[1] === "h";
      const near = k[0] === "n";
      clear(tmp);
      const x = ox + (hind ? d.hip[0] + 1 : d.shoulder[0] - 3) + (near ? 0 : 5);
      const y = base - (bottom - top) + 2;
      const f = p[k];
      limb(tmp, [[x, y + 1, 2.4], [x + f.x * 0.5 + (hind ? -1 : 1), y - 3, 2], [round(x + f.x), round(y - 5 - f.y), 2]], c);
      outline(tmp);
      over(main, tmp);
    }
  };
  legs(["fh", "ff"], code(d.far));
  clear(tmp);
  const b = rig.body;
  for (let i = 0; i < b.n; i++) {
    const y = b.y[i];
    // 兩端圓一點
    put(tmp, ox + b.x[i], base - (y - top) + 0, b.c[i]);
  }
  outline(tmp);
  over(main, tmp);
  legs(["nh", "nf"], paw);
  // 頭：正面的頭轉 90 度（頭頂朝右）
  const H = rig.sit.head!;
  const cx = Math.floor(rig.w / 2);
  const cy = Math.floor(rig.h / 2) + 8;
  frontHead(rig, { ...p.head, x: 0, y: 0, rot: 0 }, cx, cy, false);
  clear(tmp);
  const a = rad(p.head.rot);
  const tan = Math.tan(a / 2);
  const sin = Math.sin(a);
  const hx = ox + d.shoulder[0] + 2 + round(p.head.x);
  const hy = base - round(H.hw) + 1 - round(p.head.y);
  for (let y = 0; y < rig.h; y++)
    for (let x = 0; x < rig.w; x++) {
      const c = tmp2.d[y * rig.w + x];
      if (!c) continue;
      const [X, Y] = rotated(-(y - cy), x - cx, 0, 0, tan, sin);
      put(tmp, hx + X, hy + Y, c);
    }
  outline(tmp);
  over(main, tmp);
}

/** 被抱起來：頭在上面，身體長長地垂著晃（paw.x = 往旁邊盪幾格，len = 拉多長） */
function drawHang(rig: Rig, p: Pose) {
  const { main, tmp, tmp2 } = rig;
  const { fur, side: d } = rig.def;
  const cx = Math.floor(rig.w / 2) + round(p.x);
  const H = rig.sit.head!;
  const neckY = H.def.pivot[1] + 2 - round(p.y);
  const L = 11 + p.len;
  const sway = p.paw.x;
  const back = code(fur.back);
  const belly = code(fur.belly);
  const paw = code(fur.paw);
  const at = (s: number): [number, number] => [cx + sway * s * s, neckY + L * s];
  // 尾巴垂著
  clear(tmp);
  const [bx, by] = at(1);
  drawTail(tmp, d.tail, { ...p.tail, base: p.tail.base || 250, curl: p.tail.base ? p.tail.curl : -30, tip: 0 }, bx - 3, by);
  outline(tmp);
  over(main, tmp);
  // 後腳
  clear(tmp);
  for (const [k, side] of [["nh", -1], ["fh", 1]] as const) {
    const f = p[k];
    limb(tmp, [[bx + side * 3, by, 2.6], [round(bx + side * 3.4 + sway * 0.35 + f.x), round(by + 5 - f.y), 2.1]], paw);
  }
  // 身體：背的顏色、中間白肚子
  const pts: number[][] = [];
  for (let i = 0; i <= 6; i++) pts.push([...at(i / 6), 5 + Math.sin((i / 6) * Math.PI) * 0.7 + (i / 6) * 0.6]);
  limb(tmp, pts, back);
  if (fur.belly !== fur.back) limb(tmp, pts.map(([x, y, r]) => [x, y, r - 2.2]), belly);
  outline(tmp);
  over(main, tmp);
  // 前腳往前伸
  clear(tmp);
  for (const [k, side] of [["nf", -1], ["ff", 1]] as const) {
    const f = p[k];
    const [ax, ay] = at(0.22);
    limb(tmp, [[ax + side * 4, ay, 2.1], [round(ax + side * 6.5 + f.x), round(ay + 4 - f.y), 2.1]], paw);
    outline(tmp);
  }
  over(main, tmp);
  frontHead(rig, p.head, cx, neckY + 2);
  over(main, tmp2);
}

/** 照姿勢畫一張，回傳畫布（下次畫會蓋掉，要留的話自己複製） */
export function draw(rig: Rig, p: Pose): Grid {
  clear(rig.main);
  if (p.run !== undefined && rig.runs.length) drawRun(rig, p);
  else if (p.view === "side") drawSide(rig, p);
  else if (p.view === "belly") drawBelly(rig, p);
  else if (p.view === "hang") drawHang(rig, p);
  else drawFlat(rig, rig[p.view], p);
  if (p.flip) mirror(rig.main);
  return rig.main;
}
