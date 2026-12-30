/**
 * 打開小屋時，牠們跑到螢幕前面、貼在玻璃上迎接你。
 * 這裡是整場的內容（不碰畫面元件，好測）：誰站哪裡、怎麼探頭、怎麼撲上來、貼著的時候做什麼、
 * 你摸牠、點鼻子、跟肉球擊掌、擦掉霧氣時怎麼反應、最後怎麼滑下去。畫面在 HouseGlass.vue。
 *
 * 每個動的地方都是彈簧（目標改了就追過去），所以動作接動作不會跳，停下來會晃一下。
 */
import type { PetSpecies } from "../houseCat";
import { drawFace, drawGlider, drawSnake, faceOf, glassPalette, padAt, restPose, snakeX, type FaceDef, type GlassEyes, type GlassMouth, type GlassPose } from "./glassFace";
import { inkTable } from "./index";
import { clear, grid, type Grid } from "./raster";

export interface GlassGuest {
  id: string;
  species: PetSpecies;
  color: string;
  palette: Record<string, string>;
  /** 親密度：熟的會冒愛心 */
  affinity: number;
}

export type GlassCue =
  | { kind: "slap" | "five" | "boop" | "heart"; id: string; x: number; y: number }
  | { kind: "say"; id: string; x: number; y: number; text: string }
  /** 這隻下去了（在哪一欄），可以回房間了 */
  | { kind: "gone"; id: string; x: number };

export interface GlassOptions {
  w: number;
  h: number;
  /** 晚上、他在睡：安靜一點，眼睛半開 */
  sleepy?: boolean;
  /** 減少動態：不撲、不震，慢慢冒出來 */
  gentle?: boolean;
  rand?: () => number;
  /** 沒人理的話貼多久（毫秒） */
  stayMs?: number;
}

/** 剛打開沒人理時貼多久；你一碰就重新算 */
export const STAY_MS = 6500;
const TOUCH_STAY_MS = 4200;

// ===== 彈簧 =====

class Spring {
  v = 0;
  to: number;
  constructor(
    public p: number,
    public stiff = 170,
    public damp = 20,
  ) {
    this.to = p;
  }
  step(dt: number) {
    // 分小步走，畫面掉格時也不會飛出去
    for (let left = dt; left > 0; left -= 0.008) {
      const d = Math.min(0.008, left);
      this.v += (-this.stiff * (this.p - this.to) - this.damp * this.v) * d;
      this.p += this.v * d;
    }
  }
  set(p: number) {
    this.p = this.to = p;
    this.v = 0;
  }
}

// ===== 貼著的時候會做的事 =====

type MoveName = "blink" | "slowBlink" | "tilt" | "knead" | "rub" | "call" | "pant" | "lick" | "huff" | "sniff" | "chew" | "wiggle" | "yawn" | "mlem" | "glance" | "slide" | "flick";

interface Move {
  ms: number;
  /** u = 做到哪（0～1），t = 做了多久（毫秒） */
  run: (a: Guest, u: number, t: number, s: GlassScene) => void;
}

const wave = (u: number) => Math.sin(Math.PI * u);

const MOVES: Record<MoveName, Move> = {
  blink: { ms: 170, run: (a) => (a.eyes = "shut") },
  slowBlink: { ms: 1700, run: (a, u) => (a.eyes = u < 0.2 || u > 0.8 ? "half" : "shut") },
  tilt: {
    ms: 1500,
    run(a, u) {
      a.tilt.to = u < 0.82 ? 0.2 * a.lean : 0;
      a.earL.to = a.lean < 0 ? 1 : 0.2;
      a.earR.to = a.lean > 0 ? 1 : 0.2;
      if (u < 0.15) a.eyes = "wide";
    },
  },
  knead: {
    ms: 2100,
    run(a, u, t) {
      if (u < 0.9) a.eyes = "happy";
      a.paws.forEach((w, i) => {
        const up = Math.sin(t / 150 + i * Math.PI);
        w.press.to = u > 0.93 ? 1 : 0.78 + up * 0.38;
        w.dy = u > 0.93 ? 0 : -up * 3.2;
      });
      a.pushY.to = 0.25;
    },
  },
  rub: {
    ms: 2000,
    run(a, u) {
      a.eyes = "happy";
      const x = Math.sin(u * Math.PI * 2) * a.lean;
      a.pushX.to = x;
      a.dx = x * 6;
      a.tilt.to = x * 0.2;
      a.press.to = 1.25;
      a.earL.to = a.earR.to = -0.5;
    },
  },
  call: {
    ms: 620,
    run(a, u, _t, s) {
      if (!a.said) {
        a.said = true;
        s.say(a, s.sleepy ? LINES[a.g.species].soft : pick(LINES[a.g.species].hello, s.rand));
        if (!s.sleepy && a.dog) a.y.v -= 120;
      }
      a.mouth = "open";
      a.open.to = u < 0.7 ? 1 : 0;
      a.earL.to = a.earR.to = 0.8;
      a.pushY.to = -0.4;
    },
  },
  pant: {
    ms: 2600,
    run(a, u, t, s) {
      a.mouth = "pant";
      a.open.to = u > 0.94 ? 0 : 0.72 + Math.sin(t / 62) * 0.3;
      a.earL.to = a.earR.to = 0.35 + Math.sin(t / 62) * 0.12;
      a.dx = Math.sin(t / 95) * 1.6;
      a.press.to = 0.75;
      if (a.every(t, 240)) s.puff(a.mouthX(), a.mouthY(), 13 * a.k.p, 0.34);
    },
  },
  lick: {
    ms: 2300,
    run(a, u, t, s) {
      a.mouth = "lick";
      const lap = (u * 3) % 1;
      a.open.to = u > 0.96 ? 0 : wave(lap) * 1.05;
      a.eyes = lap < 0.75 ? "happy" : "open";
      a.pushY.to = 0.5 - wave(lap) * 1.3;
      a.press.to = 1.1;
      if (lap > 0.3 && lap < 0.6 && a.every(t, 60)) s.smear(a.mouthX(), a.mouthY() - 14 * a.open.p * a.k.p, 6 * a.k.p);
    },
  },
  huff: {
    // 哈一大口氣，再伸手在霧上蓋一個印子
    ms: 2500,
    run(a, u, t, s) {
      if (u < 0.34) {
        a.mouth = "open";
        a.open.to = 0.85;
        a.eyes = "half";
        a.press.to = 0.5;
        if (a.every(t, 110)) s.puff(a.mouthX(), a.mouthY() + 2, (9 + u * 44) * a.k.p, 0.42);
        return;
      }
      a.open.to = 0;
      const i = a.lean > 0 ? 1 : 0;
      const w = a.paws[i];
      if (u < 0.5) {
        w.press.to = 0;
        w.reach = [a.mouthX() + a.lean * 10 * a.k.p, a.mouthY() - 2];
        a.eyes = "wide";
      } else if (u < 0.72) {
        w.press.to = 1.15;
        if (!a.stamped) {
          a.stamped = true;
          s.stamp(w.x.p, w.y.p, a.f.arm[1] * a.k.p, 0);
        }
      } else {
        w.reach = null;
        w.press.to = 1;
        a.eyes = "happy";
      }
    },
  },
  sniff: {
    ms: 1300,
    run(a, u, t, s) {
      a.pushX.to = Math.sin(u * Math.PI * 2.4) * 0.85;
      a.pushY.to = -0.3 + Math.sin(t / 45) * 0.25;
      a.dx = a.pushX.to * 5;
      a.press.to = 1.1;
      if (a.every(t, 210)) s.puff(a.mouthX(), a.noseY(), 5 * a.k.p, 0.4);
    },
  },
  chew: {
    ms: 1700,
    run(a, u, t) {
      a.mouth = "chew";
      a.open.to = u > 0.9 ? 0 : 0.5 + Math.sin(t / 48) * 0.5;
      a.pushY.to = Math.sin(t / 48) * 0.18;
    },
  },
  wiggle: {
    ms: 1100,
    run(a, _u, t) {
      a.tilt.to = Math.sin(t / 70) * 0.13;
      a.dx = Math.sin(t / 70) * 3;
      a.eyes = "happy";
      a.earL.to = Math.sin(t / 70);
      a.earR.to = -Math.sin(t / 70);
    },
  },
  yawn: {
    ms: 2000,
    run(a, u) {
      a.mouth = "yawn";
      a.open.to = u < 0.16 ? 0.2 : u < 0.72 ? 1 : 0;
      a.eyes = u > 0.12 && u < 0.86 ? "shut" : "half";
      a.earL.to = a.earR.to = u < 0.72 ? -0.8 : 0;
      a.press.to = 0.35;
      a.pushY.to = -0.6 * wave(u);
    },
  },
  mlem: {
    ms: 620,
    run(a, u) {
      a.mouth = "mlem";
      a.open.to = u < 0.7 ? 1 : 0;
    },
  },
  glance: {
    ms: 1300,
    run(a, u) {
      a.lookX.to = u < 0.75 ? a.lean : 0;
      a.pushX.to = u < 0.75 ? a.lean * 0.3 : 0;
    },
  },
  /** 蜜袋鼯：肚子貼著玻璃慢慢往下滑，再自己爬回來 */
  slide: {
    ms: 3000,
    run(a, u, t, s) {
      if (u < 0.6) {
        a.dy = (u / 0.6) * 20;
        a.eyes = u > 0.25 ? "wide" : "open";
        if (a.every(t, 170)) s.smear(a.x.p, a.y.p + 14, 9);
      } else {
        a.dy = 20 * (1 - (u - 0.6) / 0.4);
        a.tilt.to = Math.sin(t / 80) * 0.12;
      }
    },
  },
  flick: {
    ms: 900,
    run(a, u, t) {
      a.mouth = "open";
      a.open.to = u < 0.85 ? 0.6 + Math.sin(t / 34) * 0.5 : 0;
      a.tilt.to = Math.sin(u * Math.PI * 2) * 0.12;
    },
  },
};

const HABITS: Record<PetSpecies, Partial<Record<MoveName, number>>> = {
  cat: { slowBlink: 4, knead: 3, rub: 3, call: 1.6, tilt: 1.5, huff: 1.5, mlem: 1, blink: 3, glance: 1.5 },
  dog: { pant: 5, lick: 3.4, tilt: 3, call: 1.4, wiggle: 2, huff: 1.4, blink: 2, sniff: 1.5 },
  ferret: { sniff: 5, wiggle: 3.4, tilt: 2, call: 1.4, blink: 2, glance: 2, mlem: 1 },
  hamster: { chew: 4, sniff: 4, blink: 2, tilt: 1.4, call: 1, wiggle: 1 },
  guineaPig: { chew: 4, call: 2.2, sniff: 3, blink: 2.4, wiggle: 1.6 },
  glider: { slide: 4, blink: 3, tilt: 2, call: 1.2, glance: 2 },
  snake: { flick: 5, blink: 1, glance: 2, tilt: 2 },
};
const SLEEPY: Partial<Record<MoveName, number>> = { yawn: 3, slowBlink: 5, tilt: 1, huff: 1.4, glance: 0.8 };

const LINES: Record<PetSpecies, { hello: string[]; soft: string; purr: string; boop: string }> = {
  cat: { hello: ["喵～", "喵！", "喵嗚～"], soft: "…喵", purr: "呼嚕呼嚕", boop: "喵？" },
  dog: { hello: ["汪！", "汪汪！", "嗷嗚～"], soft: "…嗚", purr: "哈、哈", boop: "嗚？" },
  ferret: { hello: ["咕咕！", "咕咕咕！"], soft: "…咕", purr: "咕咕咕", boop: "咕？" },
  hamster: { hello: ["吱！", "吱吱～"], soft: "…吱", purr: "吱～", boop: "吱？" },
  guineaPig: { hello: ["嗶嗶！", "噗咿～"], soft: "…嗶", purr: "咕嚕嚕", boop: "嗶！" },
  glider: { hello: ["嘰！", "嘰嘰！"], soft: "…嘰", purr: "嘰～", boop: "嘰？" },
  snake: { hello: ["嘶～"], soft: "…嘶", purr: "嘶～", boop: "嘶？" },
};

const pick = <T>(list: T[], rand: () => number) => list[Math.floor(rand() * list.length) % list.length];
function weighted(table: Partial<Record<MoveName, number>>, rand: () => number, not?: MoveName): MoveName {
  const list = (Object.entries(table) as [MoveName, number][]).filter(([k]) => k !== not);
  let n = rand() * list.reduce((s, [, w]) => s + w, 0);
  for (const [k, w] of list) if ((n -= w) <= 0) return k;
  return list[0][0];
}

// ===== 站哪裡 =====

export interface Seat {
  x: number;
  y: number;
  k: number;
  /** 越大越前面 */
  z: number;
  /** 手離臉多遠（擠的時候收進來一點） */
  hands: number;
}

/** 大家怎麼圍：會走的從下面圍上來，籠子裡的小隻站在前排縫裡，蜜袋鼯貼在上面，蛇從旁邊爬 */
export function seats(list: Pick<GlassGuest, "species">[], w: number, h: number): Seat[] {
  const walkers = list.filter((g) => ["cat", "dog", "ferret"].includes(g.species)).length;
  const small = list.filter((g) => g.species === "hamster" || g.species === "guineaPig").length;
  const out: Seat[] = [];
  let i = 0;
  let j = 0;
  let glide = 0;
  let snake = 0;
  // 前排有小隻：後面的站高一點，臉才不會被擋住
  const lift = small ? 26 : 0;
  for (const g of list) {
    if (g.species === "glider") {
      out.push({ x: w * [0.7, 0.3, 0.5][glide % 3], y: h * [0.36, 0.42, 0.27][glide % 3], k: walkers + small ? 0.95 : 1.2, z: 1, hands: 1 });
      glide++;
    } else if (g.species === "snake") {
      out.push({ x: [w - 15, 15, w - 34][snake % 3], y: h * [0.52, 0.57, 0.62][snake % 3], k: 1.05, z: 0, hands: 1 });
      snake++;
    } else if (g.species === "hamster" || g.species === "guineaPig") {
      const spots = walkers === 1 || walkers === 3 ? [0.24, 0.77, 0.5] : [0.5, 0.18, 0.82];
      out.push({ x: w * (walkers ? spots[j % 3] : (j + 0.5 + (small - 1) * 0) / small), y: h - (walkers ? 40 : 58), k: walkers ? 0.72 : small === 1 ? 1.25 : 0.95, z: 8 + j, hands: 1 });
      j++;
    } else {
      const f = g.species === "ferret" ? 0.94 : 1;
      if (walkers === 1) out.push({ x: w * 0.5, y: h - 84 - lift, k: 1.34 * f, z: 4, hands: 1 });
      else if (walkers === 2) out.push({ x: w * [0.27, 0.74][i], y: h - [84, 74][i] - lift, k: 1.08 * f, z: 3 + i, hands: 0.86 });
      else out.push({ x: w * [0.2, 0.81, 0.5][i], y: h - [97, 92, 66][i] - lift, k: [0.96, 0.96, 1.04][i] * f, z: [2, 3, 5][i], hands: 0.76 });
      i++;
    }
  }
  return out;
}

// ===== 一隻 =====

interface Paw {
  x: Spring;
  y: Spring;
  press: Spring;
  /** 踩奶的上下 */
  dy: number;
  /** 伸過去的位置（擊掌、蓋印子）；null = 在臉旁邊 */
  reach: [number, number] | null;
}

type Phase = "wait" | "peek" | "duck" | "leap" | "stay" | "leave" | "gone";

export class Guest {
  f: FaceDef;
  ink: Uint32Array;
  phase: Phase = "wait";
  /** 這個階段從什麼時候開始 */
  t0 = 0;
  x: Spring;
  y: Spring;
  k: Spring;
  tilt = new Spring(0, 150, 15);
  press = new Spring(0, 260, 15);
  pushX = new Spring(0, 130, 17);
  pushY = new Spring(0, 160, 17);
  lookX = new Spring(0, 320, 30);
  lookY = new Spring(0, 320, 30);
  open = new Spring(0, 420, 32);
  earL = new Spring(0, 210, 13);
  earR = new Spring(0, 210, 13);
  paws: [Paw, Paw];
  eyes: GlassEyes = "open";
  mouth: GlassMouth = "shut";
  /** 動作加上去的位移 */
  dx = 0;
  dy = 0;
  lean = 1;
  move: { name: MoveName; at: number } | null = null;
  last: MoveName | undefined;
  nextMove = 0;
  said = false;
  stamped = false;
  /** 被碰到的反應 */
  hurt = 0; // 瞇眼到什麼時候
  joy = 0; // 開心到什麼時候
  five: { i: 0 | 1; at: number; x: number; y: number; hit: boolean } | null = null;
  sneeze = 0;
  fives = 0;
  readonly dog: boolean;
  readonly glider: boolean;
  readonly snake: boolean;
  g0: Grid;
  key = "";
  ox = 0;
  oy = 0;
  private beat = 0;

  constructor(
    public g: GlassGuest,
    public seat: Seat,
    public delay: number,
    w: number,
    h: number,
  ) {
    this.f = faceOf(g.species, g.color);
    this.ink = inkTable(glassPalette(g.species, g.palette));
    this.dog = g.species === "dog";
    this.glider = g.species === "glider";
    this.snake = g.species === "snake";
    this.x = new Spring(seat.x, 120, 17);
    this.y = new Spring(h + 60, 190, 17);
    this.k = new Spring(seat.k, 240, 20);
    const paw = (side: number): Paw => ({ x: new Spring(seat.x + side * this.handX(), 300, 24), y: new Spring(h + 60, 300, 22), press: new Spring(0, 420, 24), dy: 0, reach: null });
    this.paws = [paw(-1), paw(1)];
    this.g0 = this.snake ? grid(46, Math.ceil(h - seat.y + 34)) : grid(Math.ceil(128 * seat.k), Math.ceil(58 * seat.k + (this.glider ? 70 * seat.k : h - seat.y + 14)));
    if (this.glider) this.y.set(seat.y - 70);
    void w;
  }

  handX() {
    return this.f.hand[0] * this.seat.k * this.seat.hands;
  }
  /** 臉現在在哪（含動作的位移） */
  mouthX() {
    return this.x.p + this.pushX.p * 5 * this.k.p;
  }
  mouthY() {
    return this.y.p + (this.f.nose[0] + 6) * this.k.p;
  }
  noseY() {
    return this.y.p + (this.f.nose[0] + this.pushY.p * 3) * this.k.p;
  }
  /** 每隔 ms 做一次（呼氣、舔） */
  every(t: number, ms: number): boolean {
    const n = Math.floor(t / ms);
    if (n === this.beat) return false;
    this.beat = n;
    return true;
  }
  start(name: MoveName, now: number, rand: () => number) {
    this.move = { name, at: now };
    this.last = name;
    this.lean = rand() < 0.5 ? -1 : 1;
    this.said = this.stamped = false;
    this.beat = -1;
  }
  go(phase: Phase, now: number) {
    this.phase = phase;
    this.t0 = now;
  }
}

// ===== 整場 =====

interface Bit {
  kind: "heart" | "star" | "drop";
  x: number;
  y: number;
  vx: number;
  vy: number;
  at: number;
  ms: number;
}

const HEART = [".##.##.", "#######", "#######", ".#####.", "..###..", "...#..."];
const STAR = ["..#..", "..#..", "##.##", "..#..", "..#.."];
/** 4×4 的網點：霧用網點畫，才跟像素畫同一種味道 */
const DOTS = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + 0.5) / 16);
const abgr = (hex: string) => {
  const n = parseInt(hex.slice(1), 16);
  return (0xff000000 | ((n & 0xff) << 16) | (n & 0xff00) | (n >> 16)) >>> 0;
};
const HEART_INK = abgr("#E8627A");
const HEART_EDGE = abgr("#6B2436");
const STAR_INK = abgr("#FFF3C4");
const DROP_INK = abgr("#EAF6FF");

export class GlassScene {
  readonly w: number;
  readonly h: number;
  readonly sleepy: boolean;
  readonly gentle: boolean;
  readonly rand: () => number;
  guests: Guest[];
  /** 玻璃上的霧、水痕：0～1 */
  fog: Float32Array;
  private foggy = false;
  private bits: Bit[] = [];
  private born = -1;
  private last = -1;
  /** 沒人理的話什麼時候下去 */
  private until = 0;
  private stayMs: number;
  private leaving = false;
  /** 手指現在在哪；held = 正在摸誰 */
  private finger: { x: number; y: number; at: number; down: boolean } | null = null;
  private held: { a: Guest; heart: number; moved: number; x: number; y: number; purr: boolean } | null = null;
  private dirty = true;

  constructor(
    list: GlassGuest[],
    opt: GlassOptions,
    private emit: (cue: GlassCue) => void = () => {},
  ) {
    this.w = opt.w;
    this.h = opt.h;
    this.sleepy = !!opt.sleepy;
    this.gentle = !!opt.gentle;
    this.rand = opt.rand ?? Math.random;
    this.stayMs = opt.stayMs ?? STAY_MS;
    this.fog = new Float32Array(this.w * this.h);
    const spots = seats(list, this.w, this.h);
    // 狗最急，貓慢慢來，籠子裡的最後
    const eager: Record<PetSpecies, number> = { dog: 0, ferret: 180, cat: 320, hamster: 760, guineaPig: 820, glider: 620, snake: 240 };
    this.guests = list.map((g, i) => new Guest(g, spots[i], eager[g.species] + i * 110 + this.rand() * 160, this.w, this.h));
    this.guests.sort((a, b) => a.seat.z - b.seat.z);
  }

  /** 全部都下去了 */
  get done() {
    return this.guests.every((a) => a.phase === "gone") && !this.foggy && !this.bits.length;
  }
  /** 有誰還在玻璃上 */
  get busy() {
    return this.guests.some((a) => a.phase !== "gone");
  }

  say(a: Guest, text: string) {
    this.emit({ kind: "say", id: a.g.id, x: a.x.p, y: a.y.p - (a.snake ? 14 : a.f.ry + 20) * a.k.p, text });
  }

  // ----- 玻璃上的東西 -----

  /** 呼一口氣 */
  puff(cx: number, cy: number, r: number, amount: number) {
    this.disc(cx, cy, r, r * 0.8, (d, v) => Math.min(0.95, v + amount * (1 - d) ** 0.8));
  }
  /** 舔過、滑過的水痕 */
  smear(cx: number, cy: number, r: number) {
    this.disc(cx, cy, r, r * 0.9, (d, v) => Math.max(v, 0.36 * (1 - d * 0.5)));
  }
  /** 擦掉 */
  wipe(cx: number, cy: number, r = 6.5) {
    this.disc(cx, cy, r, r, () => 0);
  }
  /** 蓋一個肉球印（to = 0：在霧上印出透明的腳印；大於 0：在玻璃上留下霧霧的腳印） */
  stamp(cx: number, cy: number, r: number, to: number) {
    this.disc(cx, cy, r * 1.2, r * 1.2, (_d, v, dx, dy) => (padAt(dx, dy, r * 1.08, 1) ? to : v));
  }
  private disc(cx: number, cy: number, rx: number, ry: number, f: (d: number, v: number, dx: number, dy: number) => number) {
    for (let y = Math.max(0, Math.floor(cy - ry)); y <= Math.min(this.h - 1, cy + ry); y++)
      for (let x = Math.max(0, Math.floor(cx - rx)); x <= Math.min(this.w - 1, cx + rx); x++) {
        const d = ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2;
        if (d > 1) continue;
        const i = y * this.w + x;
        this.fog[i] = f(d, this.fog[i], x - cx, y - cy);
      }
    this.foggy = this.dirty = true;
  }

  private burst(kind: Bit["kind"], x: number, y: number, n: number, now: number) {
    for (let i = 0; i < n; i++) {
      const a = kind === "heart" ? -Math.PI / 2 + (this.rand() - 0.5) * 1.3 : (i / n) * Math.PI * 2 + this.rand() * 0.5;
      const v = kind === "heart" ? 20 + this.rand() * 12 : kind === "star" ? 46 + this.rand() * 26 : 60 + this.rand() * 50;
      this.bits.push({ kind, x: x + (this.rand() - 0.5) * 6, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, at: now + (kind === "heart" ? i * 90 : 0), ms: kind === "heart" ? 1100 : kind === "star" ? 330 : 420 });
    }
  }

  // ----- 手指 -----

  private hit(x: number, y: number): { a: Guest; what: "paw" | "nose" | "face"; i: 0 | 1 } | null {
    for (let n = this.guests.length - 1; n >= 0; n--) {
      const a = this.guests[n];
      if (a.phase !== "stay") continue;
      const k = a.k.p;
      if (!a.glider && !a.snake)
        for (const i of [0, 1] as const) {
          const w = a.paws[i];
          const r = Math.max(7.5, a.f.arm[1] * k * 1.05);
          if (Math.hypot(x - w.x.p, y - w.y.p) < r) return { a, what: "paw", i };
        }
      const headY = a.glider ? a.y.p - 18 * k : a.y.p;
      const nx = a.x.p + a.pushX.p * 5 * k;
      const ny = headY + a.f.nose[0] * k;
      if (Math.hypot(x - nx, (y - ny) * 1.1) < Math.max(6, a.f.nose[1] * k * 1.7)) return { a, what: "nose", i: 0 };
      const [rx, ry] = a.snake ? [15, 14] : a.glider ? [34 * k, 40 * k] : [(a.f.rx + a.f.jowl + 3) * k, (a.f.ry + 6) * k];
      if (((x - a.x.p) / rx) ** 2 + ((y - a.y.p) / ry) ** 2 < 1) return { a, what: "face", i: 0 };
      // 肚子、胸口也算摸到
      if (!a.snake && !a.glider && y > a.y.p && Math.abs(x - a.x.p) < a.f.body[0] * k) return { a, what: "face", i: 0 };
    }
    return null;
  }

  /** 碰到誰了嗎（沒碰到就不攔，讓小屋自己處理） */
  down(x: number, y: number, now: number): boolean {
    this.finger = { x, y, at: now, down: true };
    const on = this.hit(x, y);
    if (!on) return false;
    const { a } = on;
    this.touched(now);
    if (on.what === "paw") {
      if (!a.five) {
        a.move = null;
        a.five = { i: on.i, at: now, x, y, hit: false };
      }
    } else if (on.what === "nose") this.boop(a, now);
    else {
      this.held = { a, heart: now + 260, moved: 0, x, y, purr: false };
      a.joy = now + 700;
      a.move = null;
    }
    this.dirty = true;
    return true;
  }

  drag(x: number, y: number, now: number) {
    const f = this.finger;
    if (!f?.down) return;
    const far = Math.hypot(x - f.x, y - f.y);
    if (this.foggy) for (let i = 0; i <= far; i += 3) this.wipe(f.x + ((x - f.x) * i) / (far || 1), f.y + ((y - f.y) * i) / (far || 1));
    const h = this.held;
    if (h) {
      h.moved += far;
      h.x = x;
      h.y = y;
      h.a.joy = now + 900;
      if (h.moved > 10 && !h.purr) {
        h.purr = true;
        this.say(h.a, LINES[h.a.g.species].purr);
      }
      if (h.moved > 16 && now > h.heart) {
        h.heart = now + 620;
        h.moved = 11;
        this.love(h.a, now);
      }
    }
    this.finger = { x, y, at: now, down: true };
    this.touched(now);
  }

  up(now: number) {
    if (this.finger) this.finger = { ...this.finger, at: now, down: false };
    const h = this.held;
    // 只是點一下臉：應你一聲
    if (h && h.moved < 6 && h.a.phase === "stay") {
      h.a.start("call", now, this.rand);
      if (h.a.g.affinity >= 30) this.love(h.a, now);
    }
    this.held = null;
  }

  private love(a: Guest, now: number) {
    this.burst("heart", a.x.p, a.y.p - (a.snake ? 12 : a.f.ry + 6) * a.k.p, 2, now);
    this.emit({ kind: "heart", id: a.g.id, x: a.x.p, y: a.y.p });
  }

  /** 點鼻子：縮一下、瞇眼；有的會打噴嚏 */
  private boop(a: Guest, now: number) {
    a.move = null;
    a.hurt = now + 260;
    a.press.v += 9;
    a.pushY.v -= 9;
    a.tilt.v += (this.rand() - 0.5) * 3;
    a.earL.v -= 9;
    a.earR.v -= 9;
    this.emit({ kind: "boop", id: a.g.id, x: a.x.p, y: a.noseY() });
    if (this.rand() < 0.4 && !a.snake) a.sneeze = now + 620;
    else {
      this.say(a, LINES[a.g.species].boop);
      a.nextMove = now + 260;
      a.last = undefined;
    }
  }

  private touched(now: number) {
    this.leaving = false;
    this.until = Math.max(this.until, now + TOUCH_STAY_MS);
  }

  /** 請大家下去（點了別的地方、換房間、打開選單） */
  leave(now: number) {
    this.leaving = true;
    this.until = now;
  }

  /** 看得到、點得到的地方（給畫面放看不見的按鈕，其他地方照樣點得到小屋） */
  zones(): { id: string; x: number; y: number; w: number; h: number }[] {
    return this.guests
      .filter((a) => a.phase === "stay")
      .map((a) => {
        const k = a.seat.k;
        if (a.snake) return { id: a.g.id, x: snakeX(a.seat.x, a.seat.y) - 15, y: a.seat.y - 14, w: 30, h: 30 };
        if (a.glider) return { id: a.g.id, x: a.seat.x - 34 * k, y: a.seat.y - 38 * k, w: 68 * k, h: 84 * k };
        const half = Math.max(a.f.rx + a.f.jowl + 4, a.f.hand[0] * a.seat.hands + a.f.arm[1]) * k;
        const top = a.seat.y - (a.f.ry + 14) * k;
        return { id: a.g.id, x: a.seat.x - half, y: top, w: half * 2, h: this.h - top };
      });
  }

  // ----- 每一格 -----

  /** 走到現在；回傳多久之後要再來（毫秒） */
  step(now: number): number {
    if (this.born < 0) {
      this.born = now;
      this.last = now;
    }
    const dt = Math.min(0.1, Math.max(0, (now - this.last) / 1000));
    this.last = now;
    for (const a of this.guests) this.act(a, now, dt);
    if (!this.leaving && this.until && now > this.until && !this.held) this.leaving = true;
    this.air(now, dt);
    const lively = this.guests.some((a) => a.phase !== "stay" && a.phase !== "gone" && a.phase !== "wait") || this.held || this.bits.length || this.guests.some((a) => a.five || a.hurt > now);
    return lively ? 33 : 55;
  }

  private act(a: Guest, now: number, dt: number) {
    const { seat, f } = a;
    const t = now - a.t0;
    const k = seat.k;
    a.eyes = this.sleepy ? "half" : "open";
    a.mouth = a.open.p > 0.08 ? a.mouth : "shut";
    a.dx = a.dy = 0;
    let baseY = seat.y;
    // 每一格先回到放鬆的樣子，下面的動作再改
    a.tilt.to = a.pushX.to = a.pushY.to = a.open.to = 0;
    a.earL.to = a.earR.to = 0;
    a.lookX.to = a.lookY.to = 0;
    a.k.to = k;
    a.press.to = a.phase === "stay" ? (this.sleepy ? 0.7 : 0.95) : 0;
    for (const w of a.paws) {
      w.dy = 0;
      w.press.to = a.phase === "stay" ? 1 : 0;
      if (!a.move || a.move.name !== "huff") w.reach = null;
    }
    const low = this.h + (f.ry + 30) * k;

    switch (a.phase) {
      case "wait":
        a.y.set(a.glider ? seat.y - 60 : low);
        for (const w of a.paws) w.y.set(low + 20);
        if (now - this.born < a.delay) return;
        a.go(a.glider || this.gentle || a.snake ? "leap" : a.dog ? "duck" : "peek", now);
        if (a.glider) {
          // 從遠遠的地方飛過來：很小、很高
          a.k.set(0.16);
          a.x.set(this.w * (seat.x > this.w / 2 ? 0.2 : 0.8));
          a.y.set(seat.y - 46);
        }
        return;
      case "peek": {
        // 先露出耳朵和眼睛，看左邊、看右邊、看到你
        baseY = this.h - 9 * k;
        a.y.stiff = 150;
        a.lookX.to = t < 300 ? -1 : t < 560 ? 1 : 0;
        a.lookY.to = t < 560 ? 0.2 : -0.6;
        a.earL.to = t < 300 ? 0.9 : 0.1;
        a.earR.to = t > 300 ? 0.9 : 0.1;
        if (t > 560) a.eyes = "wide";
        if (t > 860) a.go("duck", now);
        break;
      }
      case "duck":
        baseY = this.h + 16 * k;
        a.y.stiff = 420;
        a.earL.to = a.earR.to = -0.6;
        if (t > 130) {
          a.go("leap", now);
          a.y.stiff = 210;
          a.y.damp = 17;
          for (const [i, w] of a.paws.entries()) {
            w.x.set(a.x.p + (i ? 1 : -1) * a.handX());
            w.y.set(a.y.p);
          }
        }
        break;
      case "leap": {
        a.eyes = "wide";
        a.earL.to = a.earR.to = a.glider ? -0.6 : -0.9;
        if (a.glider) {
          a.k.to = k * 1.12;
          a.k.stiff = 60;
          a.k.damp = 9;
          a.x.to = seat.x;
          a.tilt.to = (seat.x > this.w / 2 ? 1 : -1) * 0.24 * (1 - Math.min(1, t / 420));
          if (a.k.p > k * 0.97) this.slap(a, now);
        } else if (a.snake) {
          // 慢慢爬上來
          a.y.stiff = 9;
          a.y.damp = 6;
          a.eyes = "open";
          a.mouth = "open";
          a.open.to = Math.sin(t / 40) > 0.2 ? 1 : 0;
          if (a.y.p < seat.y + 3) {
            a.y.stiff = 60;
            a.y.damp = 14;
            a.go("stay", now);
            this.arrived(a, now);
          }
        } else {
          if (this.gentle) {
            a.y.stiff = 40;
            a.y.damp = 13;
          } else a.k.to = k * 1.07;
          if (a.y.p < seat.y + 4) this.slap(a, now);
        }
        break;
      }
      case "stay":
        this.stay(a, now);
        if (this.leaving && now > this.until + (this.guests.indexOf(a) * 130) % 500 && !(this.held?.a === a)) {
          a.move = null;
          a.five = null;
          a.go("leave", now);
          // 走之前在玻璃上留下手印
          if (!a.glider && !a.snake) for (const w of a.paws) this.stamp(w.x.p, w.y.p, f.arm[1] * k, 0.75);
        }
        break;
      case "leave": {
        if (a.glider) {
          // 往後一蹬，滑翔走
          a.k.stiff = 40;
          a.k.damp = 12;
          a.k.to = 0;
          a.x.to = this.w * (seat.x > this.w / 2 ? 0.3 : 0.7);
          baseY = seat.y + 40;
          a.tilt.to = 0.3;
          if (a.k.p < 0.16) this.gone(a, now);
          break;
        }
        if (a.snake) {
          a.y.stiff = 14;
          a.y.damp = 6;
          baseY = this.h + 40;
        } else if (t < 520) {
          // 臉還貼著，慢慢往下滑（手被拉長）
          baseY = seat.y + (t / 520) ** 2 * 26 * k;
          a.press.to = 1.1;
          a.pushY.to = -1;
          a.eyes = this.sleepy ? "half" : "open";
          a.lookY.to = -1;
          a.earL.to = a.earR.to = -0.7;
          for (const w of a.paws) {
            w.press.to = 1;
            w.dy = (t / 520) ** 2 * 12 * k;
          }
          if (a.every(t, 70)) for (const w of a.paws) this.smear(w.x.p, w.y.p, f.arm[1] * 0.45 * k);
        } else {
          a.y.stiff = 130;
          baseY = low;
          for (const w of a.paws) w.press.to = t < 640 ? 1 : 0;
          if (t > 640) for (const w of a.paws) w.dy = low + 30 - seat.y;
        }
        if (a.y.p > low - 6 || (a.snake && a.y.p > this.h + 14)) this.gone(a, now);
        break;
      }
      case "gone":
        return;
    }

    a.y.to = baseY + a.dy;
    if (!a.glider || a.phase === "stay") a.x.to = seat.x + a.dx;
    a.paws.forEach((w, i) => {
      const side = i ? 1 : -1;
      const [hx, hy] = f.hand;
      const up = a.phase === "leap" ? -10 : 0;
      w.x.to = w.reach ? w.reach[0] : seat.x + side * hx * k * seat.hands;
      w.y.to = w.reach ? w.reach[1] : (a.phase === "stay" || a.phase === "leave" ? seat.y : a.y.p) + (hy + up) * k + w.dy;
      w.x.step(dt);
      w.y.step(dt);
      w.press.step(dt);
    });
    for (const s of [a.x, a.y, a.k, a.tilt, a.press, a.pushX, a.pushY, a.lookX, a.lookY, a.open, a.earL, a.earR]) s.step(dt);
    this.dirty = true;
  }

  /** 啪！撞在玻璃上 */
  private slap(a: Guest, now: number) {
    a.go("stay", now);
    a.y.stiff = 190;
    a.y.damp = 15;
    a.k.stiff = 240;
    a.k.damp = 20;
    if (!this.gentle) {
      a.press.p = 0.9;
      a.press.v = 16;
      a.hurt = now + 210;
      for (const w of a.paws) w.press.v = 14;
      const r = a.glider ? 30 : a.handX();
      this.burst("star", a.x.p - r, a.y.p + 6, 4, now);
      this.burst("star", a.x.p + r, a.y.p + 6, 4, now);
    }
    this.puff(a.mouthX(), a.mouthY() - (a.glider ? 18 : 0), 11 * a.k.p, 0.5);
    this.emit({ kind: "slap", id: a.g.id, x: a.x.p, y: a.y.p });
    this.arrived(a, now);
  }

  private arrived(a: Guest, now: number) {
    a.nextMove = now + 380;
    a.last = undefined;
    a.said = false;
    // 最後一隻貼上來才開始算時間
    this.until = Math.max(this.until, now + this.stayMs);
    // 先打招呼
    a.start(this.sleepy ? "slowBlink" : "call", now + 330, this.rand);
  }

  private gone(a: Guest, now: number) {
    a.go("gone", now);
    this.dirty = true;
    this.emit({ kind: "gone", id: a.g.id, x: a.x.p });
  }

  private stay(a: Guest, now: number) {
    const m = a.move;
    if (m && now >= m.at) {
      const t = now - m.at;
      const def = MOVES[m.name];
      if (t < def.ms) def.run(a, t / def.ms, t, this);
      else {
        a.move = null;
        a.nextMove = now + 120 + this.rand() * 700;
      }
    } else if (!m && now > a.nextMove && !a.five && this.held?.a !== a && !a.sneeze) {
      a.start(weighted(this.sleepy ? SLEEPY : HABITS[a.g.species], this.rand, a.last), now, this.rand);
    }

    // 眼睛跟著手指
    const fg = this.finger;
    if (fg && now - fg.at < 1500) {
      a.lookX.to = Math.max(-1, Math.min(1, (fg.x - a.x.p) / 32));
      a.lookY.to = Math.max(-1, Math.min(1, (fg.y - a.y.p) / 32));
    }

    // 摸：臉跟著手指蹭過來
    const h = this.held;
    if (h?.a === a) {
      const k = a.k.p;
      const ux = Math.max(-1, Math.min(1, (h.x - a.x.p) / (24 * k)));
      const uy = Math.max(-1, Math.min(1, (h.y - a.y.p) / (22 * k)));
      a.pushX.to = ux;
      a.pushY.to = uy;
      a.dx = ux * 7;
      a.dy = uy * 3;
      a.tilt.to = ux * 0.17;
      a.press.to = 1.25;
      a.earL.to = ux < 0 ? -0.9 : 0.2;
      a.earR.to = ux > 0 ? -0.9 : 0.2;
    }
    if (a.joy > now) a.eyes = "happy";

    // 擊掌：手先縮回來，再往你的手指拍下去
    const v = a.five;
    if (v) {
      const t = now - v.at;
      const w = a.paws[v.i];
      if (t < 110) {
        w.press.to = 0;
        w.reach = [v.x, v.y - 5];
        a.eyes = "wide";
      } else {
        w.reach = [v.x, v.y];
        w.press.to = 1.15;
        a.eyes = "happy";
        a.earL.to = a.earR.to = 0.8;
        if (!v.hit) {
          v.hit = true;
          a.fives++;
          w.press.v = 14;
          a.y.v -= 40;
          this.burst("star", v.x, v.y, 7, now);
          this.emit({ kind: "five", id: a.g.id, x: v.x, y: v.y });
          if (a.fives % 3 === 0 && a.g.affinity >= 30) this.love(a, now);
        }
      }
      if (t > 520) a.five = null;
    }

    // 哈啾
    if (a.sneeze) {
      const t = now - (a.sneeze - 620);
      if (now < a.sneeze) {
        a.eyes = t > 200 ? "shut" : a.eyes;
        a.pushY.to = -1.2;
        a.press.to = 0.3;
        a.mouth = "yawn";
        a.open.to = 0.4;
      } else {
        a.sneeze = 0;
        a.press.v += 18;
        a.pushY.v += 14;
        a.hurt = now + 300;
        a.nextMove = now + 900;
        this.say(a, "哈啾！");
        this.puff(a.mouthX(), a.mouthY(), 17 * a.k.p, 0.8);
        this.burst("drop", a.mouthX(), a.mouthY(), 9, now);
      }
    }
    if (a.hurt > now) a.eyes = "squeeze";
  }

  private air(now: number, dt: number) {
    if (this.foggy) {
      const { fog } = this;
      const loss = dt * (this.busy ? 0.17 : 0.5);
      let any = false;
      for (let i = 0; i < fog.length; i++)
        if (fog[i] > 0) {
          fog[i] -= loss;
          if (fog[i] > 0) any = true;
          else fog[i] = 0;
        }
      this.foggy = any;
      this.dirty = true;
    }
    if (this.bits.length) {
      this.bits = this.bits.filter((b) => now - b.at < b.ms);
      for (const b of this.bits) {
        if (now < b.at) continue;
        b.x += b.vx * dt;
        b.y += b.vy * dt;
        const drag = b.kind === "heart" ? 0.6 : 5;
        b.vx *= Math.exp(-drag * dt);
        b.vy = b.vy * Math.exp(-drag * dt) + (b.kind === "drop" ? 120 * dt : 0);
      }
      this.dirty = true;
    }
  }

  // ----- 畫 -----

  private paintGuest(a: Guest) {
    const g = a.g0;
    const cx = a.snake ? 23 : g.w >> 1;
    const cy = a.snake ? 17 : Math.round(58 * a.seat.k);
    a.ox = Math.round(a.snake ? a.seat.x : a.x.p) - cx;
    // 蛇的路是固定在玻璃上的，格子不跟著頭走
    a.oy = a.snake ? Math.round(a.seat.y) - cy : Math.round(a.y.p) - cy;
    const k = Math.max(0.12, a.k.p);
    const q = (v: number, n: number) => Math.round(v * n) / n;
    const pose: GlassPose = {
      ...restPose(a.f.hand),
      x: cx,
      y: a.snake ? Math.round(a.y.p) - a.oy : cy,
      k: q(k, 50),
      tilt: q(a.tilt.p, 40),
      press: q(Math.max(-0.1, Math.min(1.7, a.press.p)), 16),
      pushX: q(a.pushX.p, 8),
      pushY: q(a.pushY.p, 8),
      lookX: q(a.lookX.p, 4),
      lookY: q(a.lookY.p, 4),
      eyes: a.eyes,
      mouth: a.mouth,
      open: q(Math.max(0, Math.min(1.1, a.open.p)), 10),
      earL: q(a.earL.p, 8),
      earR: q(a.earR.p, 8),
    };
    pose.paws = a.paws.map((w) => ({ x: Math.round(w.x.p - a.ox - cx) / k, y: Math.round(w.y.p - a.oy - cy) / k, press: q(Math.max(0, w.press.p), 10) })) as GlassPose["paws"];
    // 樣子沒變就不重畫
    const key = JSON.stringify(pose);
    if (key === a.key) return;
    a.key = key;
    clear(g);
    if (a.glider) drawGlider(g, pose);
    else if (a.snake) drawSnake(g, pose, cx - 0, a.oy);
    else drawFace(g, a.f, pose);
  }

  /** 畫到 px（w×h，一格一個顏色）。跟上一次一樣就回傳 false，不用貼 */
  draw(px: Uint32Array, now: number): boolean {
    if (!this.dirty) return false;
    this.dirty = false;
    const { w, h } = this;
    px.fill(0);
    for (const a of this.guests) {
      if (a.phase === "wait" || a.phase === "gone") continue;
      this.paintGuest(a);
      const g = a.g0;
      const { ink } = a;
      const x0 = Math.max(0, -a.ox);
      const x1 = Math.min(g.w, w - a.ox);
      for (let y = Math.max(0, -a.oy); y < Math.min(g.h, h - a.oy); y++) {
        let i = y * g.w + x0;
        let o = (y + a.oy) * w + x0 + a.ox;
        for (let x = x0; x < x1; x++, i++, o++) {
          const c = g.d[i];
          if (c) px[o] = ink[c];
        }
      }
    }
    if (this.foggy) this.drawFog(px);
    for (const b of this.bits) this.drawBit(px, b, now);
    return true;
  }

  private drawFog(px: Uint32Array) {
    const { w, h, fog } = this;
    for (let y = 0, i = 0; y < h; y++)
      for (let x = 0; x < w; x++, i++) {
        const v = fog[i];
        if (v <= 0.03) continue;
        // 五階，中間用網點接
        const n = Math.floor(v * 4 + DOTS[(y & 3) * 4 + (x & 3)]);
        if (n <= 0) continue;
        const a = Math.min(4, n) * 0.17;
        const c = px[i];
        if (!c) px[i] = ((Math.round(a * 235) << 24) | 0xfffaf4) >>> 0;
        else {
          const r = c & 255;
          const g = (c >> 8) & 255;
          const b = (c >> 16) & 255;
          px[i] = (0xff000000 | (Math.round(b + (255 - b) * a) << 16) | (Math.round(g + (250 - g) * a) << 8) | Math.round(r + (244 - r) * a)) >>> 0;
        }
      }
  }

  private drawBit(px: Uint32Array, b: Bit, now: number) {
    const u = (now - b.at) / b.ms;
    if (u < 0) return;
    const { w, h } = this;
    const dot = (x: number, y: number, c: number) => {
      if (x >= 0 && y >= 0 && x < w && y < h) px[y * w + x] = c;
    };
    const X = Math.round(b.x + (b.kind === "heart" ? Math.sin(u * 7 + b.vx) * 2 : 0));
    const Y = Math.round(b.y);
    if (b.kind === "drop") {
      dot(X, Y, DROP_INK);
      dot(X, Y + 1, DROP_INK);
      return;
    }
    // 愛心快不見時用網點變淡
    const art = b.kind === "heart" ? HEART : STAR;
    if (b.kind === "star" && u > 0.6) return dot(X, Y, STAR_INK);
    const on = (x: number, y: number) => art[y]?.[x] === "#";
    const ox = X - (art[0].length >> 1);
    const oy = Y - (art.length >> 1);
    for (let y = -1; y <= art.length; y++)
      for (let x = -1; x <= art[0].length; x++) {
        if (u > 0.75 && DOTS[((y + 4) & 3) * 4 + ((x + 4) & 3)] < (u - 0.75) * 4) continue;
        if (on(x, y)) dot(ox + x, oy + y, b.kind === "star" ? STAR_INK : HEART_INK);
        else if (b.kind === "heart" && (on(x - 1, y) || on(x + 1, y) || on(x, y - 1) || on(x, y + 1))) dot(ox + x, oy + y, HEART_EDGE);
      }
  }
}
