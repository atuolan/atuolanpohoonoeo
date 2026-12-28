/**
 * 動作庫：每個動作是一串關鍵姿勢（毫秒 → 姿勢），中間的樣子用漸變補出來。
 * 動畫的基本功都在這裡：動之前先往反方向縮一下（預備）、停下來時多過頭一點再回來（緩衝）、
 * 耳朵和尾巴比身體慢半拍、停留的時間比移動的時間長（才看得清楚姿勢）。
 *
 * 尾巴的數字是「比平常多幾度」：每種動物平常的尾巴不一樣，同一個動作可以共用。
 */
import { pose, type Pose, type PosePatch, type Rig } from "./rig";

export type Kind = "cat" | "dog" | "ferret";
export type View = Pose["view"];

/** 身體特徵：同一個動作在不同動物身上的幅度 */
export interface Traits {
  kind: Kind;
  /** 趴到地上要往下幾格 */
  drop: number;
  /** 垂耳（跑的時候會飛起來） */
  floppy: boolean;
  /** 走路時腳前後擺幾格 */
  stride: number;
}

export type Ease = "in" | "out" | "io" | "lin" | "hold" | "back";
export interface Key {
  t: number;
  p: PosePatch;
  /** 從上一格過來的方式 */
  e?: Ease;
}
export interface Clip {
  view: View;
  /** 關鍵姿勢；最後一格的時間就是長度 */
  keys: Key[];
  /** 一秒幾格 */
  fps?: number;
  /** 疊在上面的小動作（抖、嚼、晃），t 是秒、u 是 0～1 */
  add?: (t: number, u: number) => PosePatch;
}

const ease: Record<Ease, (t: number) => number> = {
  lin: (t) => t,
  in: (t) => t * t,
  out: (t) => 1 - (1 - t) * (1 - t),
  io: (t) => (t < 0.5 ? 2 * t * t : 1 - (2 - 2 * t) ** 2 / 2),
  hold: (t) => (t >= 1 ? 1 : 0),
  // 過頭一點再回來
  back: (t) => 1 + 2.2 * (t - 1) ** 3 + 1.2 * (t - 1) ** 2,
};

const NUM = ["y", "x", "rear", "front", "arch", "len", "breath"] as const;

/** 兩個姿勢之間（同一種畫面）：數字漸變，眼睛嘴巴這種在一半的時候換 */
export function mix(a: Pose, b: Pose, t: number): Pose {
  if (t <= 0) return a;
  if (t >= 1 || a.view !== b.view) return b;
  const l = (x: number, y: number) => x + (y - x) * t;
  const s = <T>(x: T, y: T) => (t < 0.5 ? x : y);
  const out = { ...b } as Pose;
  for (const k of NUM) out[k] = l(a[k], b[k]);
  for (const k of ["nh", "nf", "fh", "ff"] as const) out[k] = { x: l(a[k].x, b[k].x), y: l(a[k].y, b[k].y) };
  const h = a.head;
  const g = b.head;
  out.head = {
    x: l(h.x, g.x),
    y: l(h.y, g.y),
    rot: l(h.rot, g.rot),
    lookX: l(h.lookX, g.lookX),
    lookY: l(h.lookY, g.lookY),
    earL: l(h.earL, g.earL),
    earR: l(h.earR, g.earR),
    eyes: s(h.eyes, g.eyes),
    mouth: s(h.mouth, g.mouth),
  };
  out.tail = { base: l(a.tail.base, b.tail.base), curl: l(a.tail.curl, b.tail.curl), tip: l(a.tail.tip, b.tail.tip), sway: l(a.tail.sway, b.tail.sway), phase: b.tail.phase };
  out.paw = { on: s(a.paw.on, b.paw.on), x: l(a.paw.x, b.paw.x), y: l(a.paw.y, b.paw.y) };
  if (!a.paw.on) out.paw = { ...b.paw, y: b.paw.y * t };
  out.flip = s(a.flip, b.flip);
  return out;
}

/** 疊加：數字相加，眼睛嘴巴有寫就換 */
export function plus(a: Pose, q: PosePatch): Pose {
  const out = { ...a, head: { ...a.head }, tail: { ...a.tail } };
  for (const k of NUM) if (q[k]) out[k] += q[k]!;
  for (const k of ["nh", "nf", "fh", "ff"] as const) if (q[k]) out[k] = { x: a[k].x + (q[k]!.x ?? 0), y: a[k].y + (q[k]!.y ?? 0) };
  if (q.head) {
    for (const k of ["x", "y", "rot", "lookX", "lookY", "earL", "earR"] as const) if (q.head[k]) out.head[k] += q.head[k]!;
    if (q.head.eyes) out.head.eyes = q.head.eyes;
    if (q.head.mouth) out.head.mouth = q.head.mouth;
  }
  if (q.tail) {
    for (const k of ["base", "curl", "tip", "sway"] as const) if (q.tail[k]) out.tail[k] += q.tail[k]!;
    if (q.tail.phase !== undefined) out.tail.phase = q.tail.phase;
  }
  if (q.paw) out.paw = { ...a.paw, ...q.paw };
  if (q.flip !== undefined) out.flip = q.flip;
  return out;
}

/** 每種畫面平常的尾巴（加在動作寫的數字上） */
export function restTail(rig: Rig, view: View): [number, number, number] {
  const d = rig.def;
  if (view === "side") return d.side.tail.rest;
  if (view === "sit") return d.sit.tail?.rest ?? [0, 0, 0];
  if (view === "eat") return d.eat.tail?.rest ?? [0, 0, 0];
  if (view === "belly") return [186, -8, 0];
  return [0, 0, 0];
}

export function resolve(rig: Rig, view: View, p: PosePatch): Pose {
  const out = pose({ ...p, view });
  const [b, c, t] = restTail(rig, view);
  out.tail.base += b;
  out.tail.curl += c;
  out.tail.tip += t;
  return out;
}

/** 動作在第幾毫秒的樣子 */
export function sample(rig: Rig, clip: Clip, ms: number): Pose {
  const { keys } = clip;
  const end = keys[keys.length - 1].t || 1;
  let i = 0;
  while (i < keys.length - 1 && keys[i + 1].t <= ms) i++;
  const a = keys[i];
  const b = keys[Math.min(i + 1, keys.length - 1)];
  const A = resolve(rig, clip.view, a.p);
  let out = A;
  if (b !== a) out = mix(A, resolve(rig, clip.view, b.p), ease[b.e ?? "io"](Math.min(1, Math.max(0, (ms - a.t) / (b.t - a.t)))));
  if (clip.add) out = plus(out, clip.add(ms / 1000, Math.min(1, ms / end)));
  return out;
}

export const clipMs = (c: Clip) => c.keys[c.keys.length - 1].t;

// ===== 走、小跑、狂奔 =====

const TAU = Math.PI * 2;
export const frac = (x: number) => x - Math.floor(x);

/** 一隻腳：duty = 踩在地上的時間比例；踩著時往後推，離地時抬起來往前甩 */
function step(ph: number, duty: number, A: number, H: number) {
  const f = frac(ph);
  if (f < duty) return { x: A - (2 * A * f) / duty, y: 0 };
  const s = (f - duty) / (1 - duty);
  const k = s * s * (3 - 2 * s);
  return { x: -A + 2 * A * k, y: H * Math.sin(Math.PI * Math.min(1, s * 1.05)) };
}

export type Gait = "walk" | "trot" | "run";

/** 一步（四隻腳各動一次）走幾格：移動的速度要照這個算，腳才不會在地上滑 */
export function strideLen(t: Traits, gait: Gait): number {
  if (gait === "walk") return (2 * t.stride) / 0.62;
  if (gait === "trot") return (2 * (t.stride + 1.5)) / 0.46;
  return (2 * (t.stride + 4)) / 0.3;
}

/** 走路的第幾分之幾（0～1）是什麼樣子 */
export function gaitPose(t: Traits, gait: Gait, ph: number, joy = 0): PosePatch {
  const A = t.stride;
  const c2 = Math.cos(TAU * 2 * ph);
  if (gait === "walk") {
    // 四拍：後腳、同一邊的前腳、另一邊後腳、另一邊前腳
    const nh = step(ph, 0.62, A, 3);
    const nf = step(ph - 0.25, 0.62, A, 3);
    const fh = step(ph - 0.5, 0.62, A, 3);
    const ff = step(ph - 0.75, 0.62, A, 3);
    const bob = 0.55 * c2;
    const hip = 0.6 * Math.sin(TAU * 2 * ph);
    return {
      nh, nf, fh, ff,
      y: 0.4 + bob,
      rear: hip,
      front: -hip,
      arch: t.kind === "ferret" ? 1.6 + 1.6 * Math.sin(TAU * ph) : 0,
      len: t.kind === "ferret" ? -Math.sin(TAU * ph) : 0,
      // 頭比身體慢一點、幅度小（貓的頭幾乎不動，狗會點頭）
      head: { y: t.kind === "cat" ? -bob * 0.8 : 0.5 * Math.cos(TAU * 2 * (ph - 0.12)), earL: t.floppy ? 0.9 * Math.sin(TAU * 2 * (ph - 0.2)) : 0, earR: t.floppy ? 0.9 * Math.sin(TAU * 2 * (ph - 0.2)) : 0 },
      tail: { sway: t.kind === "dog" ? 14 + joy * 16 : t.kind === "cat" ? 9 : 5, phase: t.kind === "dog" ? frac(ph * 2) : ph },
    };
  }
  if (gait === "trot") {
    // 兩拍：對角的兩隻腳一起，中間有一瞬間騰空
    const B = A + 1.5;
    const nh = step(ph, 0.46, B, 4);
    const ff = step(ph - 0.02, 0.46, B, 4);
    const fh = step(ph - 0.5, 0.46, B, 4);
    const nf = step(ph - 0.52, 0.46, B, 4);
    const up = 1 - Math.cos(TAU * 2 * (ph - 0.02));
    return {
      nh, nf, fh, ff,
      y: up,
      arch: t.kind === "ferret" ? 2.4 * Math.sin(TAU * 2 * ph) + 1.5 : 0,
      head: { y: 0.6 * Math.cos(TAU * 2 * (ph - 0.2)), earL: t.floppy ? 2 * Math.cos(TAU * 2 * (ph - 0.25)) : -0.6, earR: t.floppy ? 2 * Math.cos(TAU * 2 * (ph - 0.25)) : -0.6, mouth: joy > 0.5 && t.kind === "dog" ? "tongue" : "shut" },
      tail: { base: t.kind === "cat" ? 8 : -6, sway: t.kind === "dog" ? 16 + joy * 14 : 10, phase: frac(ph * 2 - 0.1) },
    };
  }
  // 狂奔：後腳一起蹬 → 身體拉長騰空 → 前腳落地 → 收起來（背拱起）騰空
  const B = A + 4;
  const nh = step(ph, 0.3, B, 5);
  const fh = step(ph - 0.08, 0.3, B, 5);
  const nf = step(ph - 0.5, 0.3, B, 5);
  const ff = step(ph - 0.58, 0.3, B, 5);
  // 0.4 前後 = 拉長、0.9 前後 = 收起來
  const long = Math.cos(TAU * (ph - 0.4));
  const pitch = Math.sin(TAU * (ph - 0.15));
  return {
    nh, nf, fh, ff,
    y: 1.5 + 1.5 * Math.cos(TAU * 2 * (ph - 0.42)),
    rear: -1.6 * pitch,
    front: 1.6 * pitch,
    arch: 1.2 - 2.4 * long,
    len: 2.2 * long,
    head: {
      x: 1,
      y: 0.8 * pitch,
      rot: 3 * pitch,
      earL: t.floppy ? -2 - 1.8 * Math.sin(TAU * (ph - 0.3)) : -1.6,
      earR: t.floppy ? -1.5 - 1.5 * Math.sin(TAU * (ph - 0.3)) : -1.4,
      mouth: t.kind === "dog" ? "tongue" : "shut",
    },
    tail: { base: t.kind === "cat" ? 40 : 14, curl: t.kind === "cat" ? 10 : -40, sway: 14, phase: frac(ph - 0.2) },
  };
}

// ===== 姿勢之間的過場、小動作 =====

/** 有位移的跳躍：先蹲多久（lead）、在空中多久（fly）；外面照這個時間移動牠 */
export const LEAP = { lead: 110, fly: 260 };
export const JUMP_UP = { lead: 420, fly: 330 };
export const JUMP_DOWN = { lead: 430, fly: 300 };

/** 常用的姿勢 */
export function poses(t: Traits) {
  const D = t.drop;
  const sitSide: PosePatch = { rear: D - 1, nh: { x: 4, y: 0 }, fh: { x: 4, y: 0 }, head: { y: 0 }, tail: { base: 38, curl: -10 } };
  const loaf: PosePatch = { rear: D, front: D, nh: { x: 3, y: 0 }, fh: { x: 3, y: 0 }, nf: { x: 5, y: 0 }, ff: { x: 5, y: 0 }, tail: { base: 46, curl: -20 } };
  const bow: PosePatch = { rear: -1, front: D - 1, nf: { x: 6, y: 0 }, ff: { x: 6, y: 0 }, head: { y: -1, rot: 4 }, tail: { base: -14 } };
  const crouch: PosePatch = { rear: D - 3, front: D - 2, nh: { x: 3, y: 0 }, fh: { x: 2, y: 0 }, nf: { x: 2, y: 0 }, ff: { x: 3, y: 0 }, head: { y: -2, x: 1, eyes: "wide", earL: t.floppy ? 0 : 1 }, tail: { base: 40, curl: -30 } };
  return { sitSide, loaf, bow, crouch };
}

export type ClipName = keyof ReturnType<typeof makeClips>;

/** 一種動物的全部動作 */
export function makeClips(t: Traits) {
  const { sitSide, loaf, bow, crouch } = poses(t);
  const D = t.drop;
  const dog = t.kind === "dog";
  const c = (view: View, keys: [number, PosePatch, Ease?][], add?: Clip["add"], fps = 14): Clip => ({ view, keys: keys.map(([k, p, e]) => ({ t: k, p, e })), add, fps });
  const headOf = (p: PosePatch, h: PosePatch["head"]): PosePatch => ({ ...p, head: { ...p.head, ...h } });

  const ferretSit =
    t.kind === "ferret"
      ? {
          sitDown: c("side", [[0, {}], [140, { rear: 1, front: 1, head: { y: -2 } }]]),
          sitLand: c("sit", [[0, { head: { y: 1 } }], [160, {}, "out"]]),
          sitRise: c("sit", [[0, {}], [90, { head: { y: -1 } }]]),
          standUp: c("side", [[0, { rear: 1, front: 1, head: { y: -2 } }], [170, {}, "out"]]),
        }
      : {};
  return {
    // ----- 過場 -----
    /** 站 → 坐（側面這一半；後面接 sitLand） */
    sitDown: c("side", [[0, {}], [110, { rear: 1, front: -0.6, head: { y: 1 }, nh: { x: 2, y: 0 }, fh: { x: 2, y: 0 } }], [300, sitSide, "in"], [350, headOf({ ...sitSide, rear: D }, { eyes: "half" })]]),
    sitLand: c("sit", [[0, { breath: -1, head: { eyes: "half", lookX: 2 } }], [90, { breath: -1, head: { eyes: "shut", lookX: 1 }, tail: { base: 8 } }], [210, { breath: 1, head: { lookX: 0 } }, "out"], [340, {}]]),
    /** 坐 → 站 */
    sitRise: c("sit", [[0, {}], [90, { breath: -1, head: { lookX: 1, eyes: "half" } }], [150, { breath: 0, head: { lookX: 2, eyes: "shut" } }]]),
    standUp: c("side", [[0, headOf(sitSide, { eyes: "half" })], [150, { rear: 2, front: 0.6, nh: { x: 3, y: 0 }, fh: { x: 2, y: 0 }, head: { y: -1 } }, "out"], [260, { rear: -1, nh: { x: 1, y: 0 } }], [360, {}]]),
    /** 站 → 趴（貓折前腳，狗先往前伸） */
    lieDown: c("side", [[0, {}], [160, { front: 2, rear: 1, nf: { x: 3, y: 0 }, ff: { x: 3, y: 0 }, head: { y: -1 } }], [360, { ...loaf, rear: D * 0.6 }, "in"], [430, { ...loaf, rear: D + 0.4, head: { y: -1, eyes: "half" } }], [560, loaf]]),
    /** 趴 → 站 */
    loafUp: c("side", [[0, loaf], [120, headOf(loaf, { y: -1 })], [330, { front: 1, rear: D * 0.5, nf: { x: 2, y: 0 }, ff: { x: 2, y: 0 }, nh: { x: 3, y: 0 }, fh: { x: 2, y: 0 } }, "out"], [450, { rear: -1 }], [540, {}]]),
    /** 趴 → 睡：眼皮越來越重、點一下頭、睡著 */
    dozeOff: c("side", [[0, loaf], [500, headOf(loaf, { eyes: "half", y: -1 })], [900, headOf(loaf, { eyes: "half", y: -2, rot: 8 })], [1000, headOf(loaf, { eyes: "open", y: 0 }), "out"], [1500, headOf(loaf, { eyes: "half", y: -1 })], [2200, headOf(loaf, { eyes: "shut", y: -2, rot: 9 })], [2500, headOf(loaf, { eyes: "shut", y: -3, rot: 10 })]], undefined, 10),
    sleepIn: c("lie", [[0, { breath: 0 }], [260, { breath: 0 }], [520, { breath: 1 }]], undefined, 8),
    /** 睡 → 醒：先抖耳朵，抬頭、眯著眼 */
    wakeOut: c("lie", [[0, { breath: 0 }], [150, { breath: 1, head: { earL: 1 } }], [260, { breath: 1, head: { earR: 1 } }], [420, { breath: 1 }]]),
    wakeUp: c("side", [[0, headOf(loaf, { eyes: "shut", y: -3, rot: 10 })], [260, headOf(loaf, { eyes: "shut", y: -2 })], [500, headOf(loaf, { eyes: "half", y: 1 })], [800, headOf(loaf, { eyes: "half" })], [900, headOf(loaf, { eyes: "shut" })], [1000, loaf]]),
    /** 站 → 低頭吃 */
    eatIn: c("side", [[0, {}], [120, { head: { y: 1 } }], [300, { front: 1.4, head: { y: -5, x: 1, rot: 16, eyes: "half" } }]]),
    eatOut: c("side", [[0, { front: 1.4, head: { y: -4, x: 1, rot: 14 } }], [200, { head: { y: 1.4, mouth: "lick" } }, "out"], [420, { head: { mouth: "lick" } }], [520, {}]]),
    /** 趴 → 翻肚子（側面這一半：先往前趴低，再整隻倒過去） */
    rollIn: c("side", [[0, loaf], [140, headOf({ ...loaf, x: -1 }, { y: -2, rot: 8 })], [280, headOf({ ...loaf, x: 1, arch: 1 }, { y: -2, rot: 12, eyes: "happy" }), "in"]]),
    bellyLand: c("belly", [[0, { y: 1, head: { rot: 26, eyes: "happy" }, nh: { x: -2, y: 2 }, nf: { x: 3, y: 2 }, fh: { x: -2, y: 2 }, ff: { x: 3, y: 2 } }], [130, { head: { rot: -14, eyes: "happy" }, nh: { x: 2, y: 0 }, nf: { x: -1, y: 0 } }, "out"], [280, { head: { rot: 6, eyes: "happy" } }], [380, { head: { eyes: "happy" } }]]),
    bellyOut: c("belly", [[0, { head: { eyes: "open" } }], [120, { head: { rot: -12 }, nh: { x: -2, y: 1 }, nf: { x: 2, y: 1 } }], [240, { y: 1, head: { rot: 22 } }, "in"]]),
    rollUp: c("side", [[0, headOf({ ...loaf, arch: 1 }, { y: -2, rot: 12 })], [160, loaf, "out"]]),

    /** 被放下來：腳先碰地、整隻壓低、彈回來 */
    land: c("side", [[0, { y: 5, nh: { x: 1, y: 3 }, nf: { x: 1, y: 3 }, head: { eyes: "wide" }, tail: { base: -30 } }], [90, { rear: D - 2, front: D - 3, nh: { x: 3, y: 0 }, fh: { x: 2, y: 0 }, nf: { x: 3, y: 0 }, ff: { x: 3, y: 0 }, head: { y: -2, eyes: "shut" } }, "in"], [230, { rear: -1, front: -1, head: { y: 1 } }, "out"], [340, {}]], undefined, 20),

    // ----- 坐著的小動作 -----
    /** 慢慢眨眼（貓：我喜歡你） */
    slowBlink: c("sit", [[0, {}], [350, { head: { eyes: "half" } }], [700, { head: { eyes: "shut", y: -0.6 } }], [1500, { head: { eyes: "shut", y: -0.6 } }], [1850, { head: { eyes: "half" } }], [2200, {}]], undefined, 10),
    /** 左右看看：先動眼睛和耳朵，頭再跟上 */
    lookAround: c("sit", [[0, {}], [120, { head: { earR: 1 } }], [320, { head: { lookX: 2.6, rot: 2 } }, "back"], [1200, { head: { lookX: 2.6, rot: 2 } }], [1320, { head: { lookX: 1, earL: 1, eyes: "half" } }], [1560, { head: { lookX: -2.6, rot: -2 } }, "back"], [2500, { head: { lookX: -2.6, rot: -2 } }], [2720, {}]]),
    /** 歪頭（你在說什麼？） */
    tilt: c("sit", [[0, {}], [90, { head: { rot: 4 } }], [260, { head: { rot: -15, earL: t.floppy ? -1 : 1, earR: 1 } }, "back"], [1150, { head: { rot: -15, earL: t.floppy ? -1 : 1, earR: 1 } }], [1400, { head: { rot: 13 } }, "back"], [2100, { head: { rot: 13 } }], [2300, {}]]),
    yawn: c("sit", [[0, {}], [200, { head: { eyes: "half", y: -1 } }], [520, { breath: 1, head: { eyes: "shut", mouth: "yawn", y: 1, rot: -7, earL: t.floppy ? 0 : -2, earR: t.floppy ? 0 : -1 } }, "out"], [1300, { breath: 1, head: { eyes: "shut", mouth: "yawn", y: 1, rot: -9, earL: t.floppy ? 0 : -2, earR: t.floppy ? 0 : -1 } }], [1420, { head: { eyes: "shut", y: -1 } }], [1600, { head: { eyes: "half", mouth: "lick" } }], [1900, {}]]),
    /** 舔前腳、洗臉（貓） */
    groom: c("sit", [
      [0, {}],
      [220, { paw: { on: 1, x: 3, y: 4 }, head: { eyes: "half", lookX: 1, lookY: 1, y: -1 } }, "out"],
      [1500, { paw: { on: 1, x: 3, y: 5 }, head: { eyes: "shut", lookX: 1, lookY: 1, y: -1 } }],
      [1700, { paw: { on: 1, x: 7, y: 15 }, head: { eyes: "shut", rot: 9, lookX: 1 } }],
      [1950, { paw: { on: 1, x: 5, y: 7 }, head: { eyes: "shut", lookX: 1, y: -1 } }],
      [2150, { paw: { on: 1, x: 7, y: 15 }, head: { eyes: "shut", rot: 9, lookX: 1 } }],
      [2400, { paw: { on: 1, x: 5, y: 7 }, head: { eyes: "shut", lookX: 1, y: -1 } }],
      [2600, { paw: { on: 1, x: 2, y: 3 }, head: { eyes: "half" } }],
      [2760, {}],
    ], (s) => (s > 0.3 && s < 1.5 ? { head: { mouth: frac(s * 3.4) < 0.5 ? "lick" : "shut", y: frac(s * 3.4) < 0.5 ? -1 : 0 } } : {})),
    /** 後腳抓癢 */
    scratch: c("sit", [[0, {}], [200, { paw: { on: 2, x: -1, y: 9 }, head: { rot: -12, eyes: "shut" } }, "out"], [1500, { paw: { on: 2, x: -1, y: 9 }, head: { rot: -14, eyes: "shut" } }], [1680, { head: { rot: 3 } }], [1800, {}]], (s) => (s > 0.2 && s < 1.5 ? { paw: { on: 2, x: -1 + Math.sin(s * 62) * 1.2, y: 10 + Math.cos(s * 62) * 1.8 }, head: { rot: Math.sin(s * 62) * 2 } } : {}), 20),
    /** 喵一聲 */
    meow: c("sit", [[0, {}], [110, { breath: -1, head: { y: -0.6 } }], [230, { breath: 1, head: { y: 1, mouth: "open", rot: -4 } }, "out"], [560, { breath: 1, head: { y: 1, mouth: "open", rot: -4 } }], [700, {}]]),
    /** 汪汪兩聲：每一聲整隻震一下 */
    bark: c("sit", [[0, {}], [90, { breath: -1, head: { eyes: "open" } }], [160, { breath: 1, head: { y: 1.4, mouth: "open", rot: -6, earL: t.floppy ? -2 : -1, earR: t.floppy ? 2 : 0 } }, "out"], [280, { breath: 0, head: { y: -0.6 } }], [380, { breath: -1 }], [450, { breath: 1, head: { y: 1.4, mouth: "open", rot: -6, earL: t.floppy ? -2 : -1, earR: t.floppy ? 2 : 0 } }, "out"], [580, {}], [760, {}]], (s) => ({ tail: { sway: 24, phase: frac(s * 3) } })),
    /** 踏踏（貓踩奶） */
    knead: c("sit", [[0, {}], [200, { head: { eyes: "happy", y: -1 } }], [2700, { head: { eyes: "happy", y: -1 } }], [2900, {}]], (s) => (s > 0.15 && s < 2.75 ? { nf: { x: 0, y: Math.max(0, Math.sin(s * 8.5)) * 2.6 }, ff: { x: 0, y: Math.max(0, -Math.sin(s * 8.5)) * 2.6 }, head: { rot: Math.sin(s * 8.5) * 3 } } : {})),
    /** 握手、擊掌 */
    highFive: c("sit", [[0, {}], [110, { breath: -1, head: { rot: 4 } }], [330, { paw: { on: 1, x: 8, y: 7 }, head: { rot: -8, eyes: "happy" } }, "back"], [1100, { paw: { on: 1, x: 8, y: 7 }, head: { rot: -8, eyes: "happy" } }], [1300, { paw: { on: 1, x: 3, y: 2 } }], [1420, {}]], (s) => (s > 0.4 && s < 1.1 ? { paw: { on: 1, x: 8, y: 7 + Math.sin(s * 22) * 1.6 }, tail: { sway: 26, phase: frac(s * 3) } } : {})),
    /** 伸手撥一下（貓玩逗貓棒、討摸） */
    bat: c("sit", [[0, {}], [120, { breath: -1, head: { eyes: "wide", lookY: -1 } }], [220, { paw: { on: 1, x: 8, y: 13 }, breath: 1, head: { eyes: "wide", lookX: 2, lookY: -1 } }, "out"], [330, { paw: { on: 1, x: 10, y: 5 }, head: { eyes: "wide", lookX: 2 } }], [430, { paw: { on: 1, x: 7, y: 12 }, breath: 1, head: { eyes: "wide", lookX: 2, lookY: -1 } }, "out"], [560, { paw: { on: 1, x: 10, y: 3 }, head: { eyes: "wide", lookX: 2 } }], [720, {}]], undefined, 18),
    /** 喘氣（狗：開心、玩累了） */
    pant: c("sit", [[0, {}], [150, { head: { mouth: "tongue", eyes: "happy" } }], [2900, { head: { mouth: "tongue", eyes: "happy" } }], [3050, {}]], (s) => ({ breath: Math.sin(s * 16) > 0 ? 1 : 0, tail: { sway: 26, phase: frac(s * 2.4) } })),
    sneeze: c("sit", [[0, {}], [260, { breath: 1, head: { y: 1, rot: -8, eyes: "half" } }], [420, { breath: 1, head: { y: 2, rot: -12, eyes: "shut" } }], [500, { breath: -1, head: { y: -2, rot: 14, eyes: "shut", mouth: "open", earL: -2, earR: -2 } }, "in"], [640, { breath: 0, head: { rot: -5, eyes: "shut" } }], [760, { head: { rot: 4, eyes: "half" } }], [900, {}]], undefined, 18),
    /** 抖耳朵 */
    earFlick: c("sit", [[0, {}], [50, { head: { earR: t.floppy ? 2 : -2 } }, "hold"], [120, {}, "hold"], [190, { head: { earR: t.floppy ? 2 : -2 } }, "hold"], [260, {}, "hold"]], undefined, 20),
    earFlickL: c("sit", [[0, {}], [50, { head: { earL: t.floppy ? -2 : -2 } }, "hold"], [130, {}, "hold"]], undefined, 20),
    /** 尾巴掃一掃 */
    swish: c("sit", [[0, {}], [300, { tail: { base: 6 } }], [2200, { tail: { base: 6 } }], [2500, {}]], (s, u) => ({ tail: { sway: 34 * Math.sin(Math.PI * u), phase: frac(s * 0.9) } })),
    /** 打瞌睡：頭慢慢掉，驚醒 */
    nod: c("sit", [[0, {}], [500, { head: { eyes: "half" } }], [1500, { head: { eyes: "shut", y: -2, rot: 8, lookY: 1 } }], [1620, { breath: 1, head: { eyes: "wide", y: 1, earL: 1, earR: 1 } }, "out"], [2100, { head: { eyes: "open" } }], [2300, { head: { lookX: -2 } }], [2900, { head: { lookX: -2, eyes: "half" } }], [3100, {}]], undefined, 12),

    // ----- 站著的動作 -----
    swishStand: c("side", [[0, {}], [1900, {}]], (s, u) => ({ tail: { sway: 30 * Math.sin(Math.PI * u), phase: frac(s * 0.8) }, head: { lookX: 0, y: s > 0.6 && s < 1.3 ? 1 : 0 } })),
    /** 伸懶腰：前腳往前壓低、屁股翹高 → 重心往前、後腳往後蹬 */
    stretch: c("side", [
      [0, {}],
      [160, { rear: 0.6, head: { y: 1 } }],
      [520, headOf({ ...bow, x: -2 }, { eyes: "shut", y: 0, rot: -6 }), "io"],
      [1250, headOf({ ...bow, x: -3, front: D }, { eyes: "shut", y: 0, rot: -10, mouth: "yawn" })],
      [1600, { x: 1, front: -1, head: { y: 1 } }],
      [1900, { x: 4, rear: 2, front: -1, nh: { x: -9, y: 0 }, fh: { x: -7, y: 0 }, head: { y: 2, rot: -8, eyes: "shut" }, tail: { base: 20 } }, "io"],
      [2350, { x: 4, rear: 2, front: -1, nh: { x: -10, y: 0 }, fh: { x: -8, y: 0 }, head: { y: 2, rot: -10, eyes: "shut" }, tail: { base: 24 } }],
      [2600, {}],
    ], undefined, 12),
    /** 邀你玩：前半趴低、屁股翹高狂搖，再彈起來 */
    playBow: c("side", [[0, {}], [100, { y: 1 }], [230, headOf(bow, { eyes: "happy", mouth: dog ? "tongue" : "shut" }), "back"], [1300, headOf(bow, { eyes: "happy", mouth: dog ? "tongue" : "shut" })], [1400, { ...bow, front: D }], [1520, { y: 5, nh: { x: -2, y: 2 }, fh: { x: -2, y: 2 }, nf: { x: 2, y: 3 }, ff: { x: 2, y: 3 } }, "out"], [1660, { rear: 1, front: 1 }, "in"], [1780, {}]], (s) => ({ tail: { sway: 34, phase: frac(s * 3.2) }, x: s > 0.25 && s < 1.3 ? Math.sin(s * 20) * 0.7 : 0 }), 16),
    /** 甩身體：從頭開始往後傳 */
    shake: c("side", [[0, {}], [120, { rear: 0.6, front: 0.6, head: { y: -1, eyes: "shut" } }], [950, { rear: 0.6, front: 0.6, head: { y: -1, eyes: "shut" } }], [1100, {}]], (s, u) => {
      if (s < 0.1 || s > 0.98) return {};
      const a = Math.sin(Math.PI * u);
      return { x: Math.sin(s * 46) * 1.1 * a, head: { rot: Math.sin(s * 46 + 1) * 13 * a, earL: Math.sin(s * 46 - 0.8) * 3 * a, earR: Math.sin(s * 46 - 0.8) * 3 * a }, tail: { sway: 40 * a, phase: frac(s * 7.3) }, arch: Math.sin(s * 46 + 2) * a };
    }, 24),
    /** 聞地上：頭低低的，鼻子一點一點 */
    sniff: c("side", [[0, {}], [260, { front: 1.6, head: { y: -5, x: 2, rot: 14, eyes: "half" } }], [1900, { front: 1.6, head: { y: -5, x: 3, rot: 14, eyes: "half" } }], [2100, { head: { y: 1 } }, "back"], [2700, { head: { y: 1 } }], [2850, {}]], (s) => (s > 0.3 && s < 1.9 ? { head: { y: Math.sin(s * 21) > 0.2 ? 1 : 0, x: Math.sin(s * 2.2) * 1.2 } } : {})),
    /** 撲：蹲低、屁股扭一扭 → 蹬出去 → 落地 */
    pounce: c("side", [
      [0, {}],
      [220, crouch, "out"],
      [1050, { ...crouch, x: -2, rear: D - 2.4 }],
      [1130, { x: 1, y: 2, len: 2, rear: 2, front: -3, nh: { x: -6, y: 0 }, fh: { x: -7, y: 0 }, nf: { x: 5, y: 4 }, ff: { x: 6, y: 5 }, head: { rot: -8, eyes: "wide" }, tail: { base: 40 } }, "in"],
      [1230, { x: 5, y: 8, len: 3, nh: { x: -8, y: 3 }, fh: { x: -9, y: 3 }, nf: { x: 8, y: 4 }, ff: { x: 8, y: 5 }, head: { rot: -4, eyes: "wide", earL: -2, earR: -2 }, tail: { base: 30, curl: 20 } }, "out"],
      [1340, { x: 9, y: 4, front: 2, rear: -3, nf: { x: 7, y: 0 }, ff: { x: 8, y: 0 }, nh: { x: -3, y: 4 }, fh: { x: -4, y: 4 }, head: { rot: 8, eyes: "wide" }, tail: { base: -10 } }, "in"],
      [1420, { x: 10, rear: 2, front: D - 2, nf: { x: 5, y: 0 }, ff: { x: 6, y: 0 }, nh: { x: 4, y: 0 }, fh: { x: 3, y: 0 }, head: { y: -2, rot: 6, eyes: "wide" } }],
      [1900, { x: 10, rear: 1, front: D - 2, nf: { x: 5, y: 0 }, ff: { x: 6, y: 0 }, nh: { x: 3, y: 0 }, fh: { x: 2, y: 0 }, head: { y: -2, rot: 8, eyes: "wide" } }],
      [2150, { x: 10 }],
    ], (s) => (s > 0.3 && s < 1.05 ? { rear: Math.sin(s * 26) * 1.2, x: Math.sin(s * 26) * 0.6, tail: { sway: 30, phase: frac(s * 2.4) } } : {}), 20),
    /** 開心跳一下 */
    hop: c("side", [[0, {}], [90, { rear: 2, front: 2, head: { y: -1, eyes: "happy" } }], [200, { y: 7, nh: { x: -3, y: 1 }, fh: { x: -2, y: 1 }, nf: { x: 3, y: 3 }, ff: { x: 4, y: 3 }, head: { eyes: "happy", rot: -6, earL: t.floppy ? -3 : -1, earR: t.floppy ? 3 : -1 } }, "out"], [310, { y: 1, head: { eyes: "happy" } }, "in"], [380, { rear: 2, front: 2, head: { y: -1, eyes: "happy" } }], [470, { head: { eyes: "happy" } }], [520, {}]], (s) => ({ tail: { sway: 30, phase: frac(s * 3) } }), 20),
    /** 追尾巴：原地轉兩圈 */
    spin: c("side", [[0, {}], [160, { rear: 1, head: { x: -2, y: -1, eyes: "wide" } }], [1700, { rear: 1, head: { x: -2, y: -1, eyes: "wide" } }], [1850, { head: { rot: 8, eyes: "half" } }], [2050, { head: { rot: -8, eyes: "half" } }], [2200, {}]], (s) => (s > 0.16 && s < 1.7 ? { ...gaitPose(t, "trot", frac(s * 2.6)), flip: frac(s * 1.3) >= 0.5, tail: { base: -20, sway: 20, phase: frac(s * 3) } } : {}), 18),
    /** 抬頭站著被摸：頭往上頂，眼睛瞇起來 */
    lean: c("side", [[0, {}], [200, { rear: -1, head: { y: 2, rot: -10, eyes: "happy" }, tail: { base: -20 } }], [900, { rear: -1, x: 1, head: { y: 2, rot: -12, eyes: "happy" }, tail: { base: -24 } }], [1200, {}]]),

    /** 撲過去（蹲好之後那一段；往前的位移由外面移動，腳離地的時間照 LEAP） */
    stalk: c("side", [[0, crouch], [700, crouch]], (s) => ({ rear: Math.sin(s * 26) * 1.2, x: Math.sin(s * 26) * 0.7, tail: { sway: 30, phase: frac(s * 2.4) } }), 18),
    leap: c("side", [
      [0, { ...crouch, x: -1 }],
      [LEAP.lead, { y: 2, len: 2, rear: 2, front: -3, nh: { x: -6, y: 0 }, fh: { x: -7, y: 0 }, nf: { x: 5, y: 4 }, ff: { x: 6, y: 5 }, head: { rot: -8, eyes: "wide" }, tail: { base: 40 } }, "in"],
      [LEAP.lead + LEAP.fly * 0.5, { y: 9, len: 3, nh: { x: -8, y: 3 }, fh: { x: -9, y: 3 }, nf: { x: 8, y: 4 }, ff: { x: 8, y: 5 }, head: { rot: -4, eyes: "wide", earL: -2, earR: -2 }, tail: { base: 30, curl: 20 } }, "out"],
      [LEAP.lead + LEAP.fly, { y: 1, front: 2, rear: -3, nf: { x: 7, y: 0 }, ff: { x: 8, y: 0 }, nh: { x: -3, y: 4 }, fh: { x: -4, y: 4 }, head: { rot: 8, eyes: "wide" }, tail: { base: -10 } }, "in"],
      [LEAP.lead + LEAP.fly + 90, { rear: 2, front: D - 2, nf: { x: 5, y: 0 }, ff: { x: 6, y: 0 }, nh: { x: 4, y: 0 }, fh: { x: 3, y: 0 }, head: { y: -3, rot: 8, eyes: "wide" } }],
      [LEAP.lead + LEAP.fly + 420, { rear: 1, front: D - 2, nf: { x: 5, y: 0 }, ff: { x: 6, y: 0 }, nh: { x: 3, y: 0 }, fh: { x: 2, y: 0 }, head: { y: -3, rot: 8, eyes: "wide" } }],
      [LEAP.lead + LEAP.fly + 560, {}],
    ], undefined, 24),
    /** 跳上去：抬頭瞄準、蹲低 → 整隻拉長往上 → 站穩 */
    jumpUp: c("side", [
      [0, {}],
      [140, { head: { y: 2, rot: -10, eyes: "wide" } }],
      [JUMP_UP.lead - 40, { ...crouch, head: { ...crouch.head, y: 1, rot: -10 } }],
      [JUMP_UP.lead + 50, { len: 1, rear: 3, front: -5, nh: { x: -2, y: 0 }, fh: { x: -3, y: 0 }, nf: { x: 5, y: 7 }, ff: { x: 6, y: 8 }, head: { y: 2, rot: -12, eyes: "wide" }, tail: { base: 40 } }, "in"],
      [JUMP_UP.lead + JUMP_UP.fly * 0.7, { rear: 2, front: -4, nh: { x: -3, y: 1 }, fh: { x: -4, y: 1 }, nf: { x: 5, y: 5 }, ff: { x: 6, y: 5 }, head: { y: 1, rot: -4, eyes: "wide", earL: -1, earR: -1 }, tail: { base: 46 } }],
      [JUMP_UP.lead + JUMP_UP.fly, { rear: -2, front: 1, nh: { x: 3, y: 4 }, fh: { x: 4, y: 4 }, nf: { x: 2, y: 0 }, ff: { x: 3, y: 0 }, tail: { base: -20 } }],
      [JUMP_UP.lead + JUMP_UP.fly + 90, { rear: D - 3, front: D - 3, nh: { x: 3, y: 0 }, fh: { x: 2, y: 0 }, head: { y: -2 } }, "in"],
      [JUMP_UP.lead + JUMP_UP.fly + 260, {}, "out"],
    ], undefined, 24),
    /** 跳下來：探頭看看 → 前腳先伸下去 → 前腳著地、後腳跟上、壓低緩衝 */
    jumpDown: c("side", [
      [0, {}],
      [180, { front: 2, rear: -1, nf: { x: 2, y: 0 }, ff: { x: 3, y: 0 }, head: { y: -4, x: 2, rot: 14 } }],
      [JUMP_DOWN.lead, { front: 4, rear: -1, nf: { x: 5, y: 0 }, ff: { x: 6, y: 0 }, head: { y: -4, x: 2, rot: 14 } }],
      [JUMP_DOWN.lead + JUMP_DOWN.fly * 0.5, { len: 2, front: 3, rear: -3, nf: { x: 6, y: 1 }, ff: { x: 7, y: 1 }, nh: { x: -5, y: 2 }, fh: { x: -6, y: 2 }, head: { eyes: "wide", earL: -1, earR: -1 }, tail: { base: -20 } }],
      [JUMP_DOWN.lead + JUMP_DOWN.fly, { front: 2, rear: -4, nf: { x: 3, y: 0 }, ff: { x: 4, y: 0 }, nh: { x: 0, y: 6 }, fh: { x: -1, y: 6 }, head: { rot: 6 }, tail: { base: -30 } }],
      [JUMP_DOWN.lead + JUMP_DOWN.fly + 100, { rear: D - 2, front: D - 2, nh: { x: 4, y: 0 }, fh: { x: 3, y: 0 }, nf: { x: 3, y: 0 }, ff: { x: 3, y: 0 }, head: { y: -2, eyes: "shut" } }, "in"],
      [JUMP_DOWN.lead + JUMP_DOWN.fly + 300, {}, "out"],
    ], undefined, 24),
    /** 蹭：整隻靠過去，從臉頰蹭到尾巴，尾巴翹直直 */
    rub: c("side", [[0, {}], [200, { x: 1, head: { y: 1, rot: -8, eyes: "half" }, tail: { base: -18, curl: -20 } }], [620, { x: 4, rear: -0.6, head: { x: 1, y: 1, rot: 12, eyes: "happy", earR: t.floppy ? 0 : -1 }, tail: { base: -24, curl: -26 } }], [1150, { x: 5, rear: -1, head: { x: 1, y: 2, rot: -12, eyes: "happy" }, tail: { base: -24, curl: -26 } }], [1700, { x: 3, rear: -0.6, head: { x: 1, y: 1, rot: 12, eyes: "happy" }, tail: { base: -20, curl: -20 } }], [2200, { x: 1, head: { y: 1, rot: -8, eyes: "happy" }, tail: { base: -18, curl: -20 } }], [2500, {}]], (s) => ({ tail: { sway: 12, phase: frac(s * 1.2) } })),
    /** 挖一挖（貓砂、地板） */
    dig: c("side", [[0, {}], [200, { front: 2, head: { y: -3, x: 1, rot: 12, eyes: "half" } }], [1500, { front: 2, head: { y: -3, x: 1, rot: 12, eyes: "half" } }], [1700, {}]], (s) => (s > 0.2 && s < 1.5 ? { nf: { x: 3 - 7 * frac(s * 3.6), y: frac(s * 3.6) < 0.35 ? 3 : 0 }, ff: { x: 3 - 7 * frac(s * 3.6 + 0.5), y: frac(s * 3.6 + 0.5) < 0.35 ? 3 : 0 }, head: { y: Math.sin(s * 22) * 0.6 } } : {}), 18),
    /** 低頭叼起來 */
    nab: c("side", [[0, {}], [130, { front: 1.6, head: { y: -5, x: 2, rot: 14 } }, "in"], [230, { front: 1.6, head: { y: -5, x: 2, rot: 14 } }], [350, { front: -1, head: { y: 2, rot: -8, eyes: "happy" } }, "back"], [460, {}]], undefined, 20),
    /** 上廁所：半蹲、尾巴翹起來、一臉認真 */
    squat: c("side", [[0, {}], [300, { rear: D - 1.5, front: -0.4, nh: { x: 3, y: 0 }, fh: { x: 3, y: 0 }, head: { y: 1 }, tail: { base: -10, curl: -30 } }], [900, { rear: D - 1.5, front: -0.4, nh: { x: 3, y: 0 }, fh: { x: 3, y: 0 }, head: { y: 1, eyes: "half" }, tail: { base: -10, curl: -30 } }], [2100, { rear: D - 1.5, front: -0.4, nh: { x: 3, y: 0 }, fh: { x: 3, y: 0 }, head: { y: 1, eyes: "shut" }, tail: { base: -14, curl: -30 } }], [2350, { rear: -1 }], [2500, {}]], (s) => (s > 0.9 && s < 2.1 ? { x: Math.sin(s * 40) > 0.4 ? 0.6 : 0, tail: { tip: Math.sin(s * 9) * 14 } } : {}), 10),

    // ----- 趴著、睡著 -----
    /** 抓到了：抱著後腳狂踢 */
    bunnyKick: c("belly", [[0, { head: { eyes: "wide" } }], [1500, { head: { eyes: "wide" } }], [1800, { head: { eyes: "happy" } }]], (s) => (s < 1.5 ? { nf: { x: 4, y: 1 }, ff: { x: 4, y: 1 }, nh: { x: 1 + Math.sin(s * 40) * 3, y: 1 }, fh: { x: 1 - Math.sin(s * 40) * 3, y: 1 }, head: { rot: -10 + Math.sin(s * 13) * 8 }, tail: { sway: 26, phase: frac(s * 2.4) } } : {}), 22),
    loafYawn: c("side", [[0, loaf], [260, headOf(loaf, { eyes: "half", y: -1 })], [560, headOf(loaf, { eyes: "shut", mouth: "yawn", y: 2, rot: -12, earL: t.floppy ? 0 : -2 }), "out"], [1300, headOf(loaf, { eyes: "shut", mouth: "yawn", y: 2, rot: -14, earL: t.floppy ? 0 : -2 })], [1450, headOf(loaf, { eyes: "half" })], [1700, loaf]]),
    loafLook: c("side", [[0, loaf], [200, headOf(loaf, { y: 1, rot: -6 }), "back"], [1100, headOf(loaf, { y: 1, rot: -6 })], [1300, headOf(loaf, { y: -1, rot: 4 })], [1900, headOf(loaf, { y: -1, rot: 4 })], [2100, loaf]]),
    /** 睡夢中抖耳朵、動一下 */
    dream: c("lie", [[0, { breath: 1 }], [60, { breath: 1, head: { earL: 1 } }, "hold"], [130, { breath: 1 }, "hold"], [200, { breath: 1, head: { earL: 1 } }, "hold"], [270, { breath: 1 }, "hold"], [700, { breath: 0 }]], undefined, 20),
    /** 翻肚子時腳在空中撥 */
    bellyBat: c("belly", [[0, { head: { eyes: "happy" } }], [1900, { head: { eyes: "happy" } }]], (s) => ({ nf: { x: Math.sin(s * 11) * 2, y: Math.cos(s * 11) * 1.4 }, ff: { x: Math.sin(s * 11 + 2.4) * 2, y: Math.cos(s * 11 + 2.4) * 1.4 }, nh: { x: Math.sin(s * 7) * 1.4, y: 0 }, fh: { x: Math.sin(s * 7 + 2) * 1.4, y: 0 }, head: { rot: Math.sin(s * 5.5) * 9 }, tail: { sway: 14, phase: frac(s * 1.4) } })),

    // ----- 雪貂 -----
    /** 站起來張望（像潛望鏡） */
    periscope: c("side", [[0, {}], [140, { rear: 3, front: 2, nh: { x: 3, y: 0 }, fh: { x: 3, y: 0 } }], [360, { rear: 6, front: -5, nh: { x: 3, y: 0 }, fh: { x: 3, y: 0 }, nf: { x: 1, y: 7 }, ff: { x: 0, y: 6 }, head: { y: 4, rot: -8 } }, "back"], [1000, { rear: 6, front: -5, nh: { x: 3, y: 0 }, fh: { x: 3, y: 0 }, nf: { x: 1, y: 7 }, ff: { x: 0, y: 6 }, head: { y: 4, rot: 6 } }], [1700, { rear: 6, front: -5, nh: { x: 3, y: 0 }, fh: { x: 3, y: 0 }, nf: { x: 1, y: 7 }, ff: { x: 0, y: 6 }, head: { y: 5, rot: -10 } }], [2000, { front: 2, rear: 1, nf: { x: 3, y: 0 }, ff: { x: 2, y: 0 }, head: { y: -1 } }, "in"], [2150, {}]]),
    /** 戰舞：拱著背左右亂跳、甩頭，開心到不行 */
    warDance: c("side", [[0, {}], [3000, {}]], (s) => {
      const b = frac(s * 2.4);
      const up = Math.sin(Math.PI * b);
      const n = Math.floor(s * 2.4);
      const dir = [1, -1, -1, 1, 1, -1, 1][n % 7];
      return {
        x: dir * (b - 0.5) * 7,
        y: up * 6,
        arch: 2 + up * 4,
        len: -1 - up * 2,
        rear: n % 2 ? up * 2 : 0,
        front: n % 2 ? 0 : up * 2,
        nh: { x: 3 * up, y: up * 2 },
        fh: { x: 2 * up, y: up * 3 },
        nf: { x: -2 * up, y: up * 3 },
        ff: { x: -3 * up, y: up * 2 },
        head: { rot: n % 2 ? 16 * up : -14 * up, eyes: "happy", mouth: up > 0.5 ? "open" : "shut" },
        tail: { base: -40, sway: 30, phase: frac(s * 3) },
        flip: n % 4 >= 2,
      };
    }, 18),
    ...ferretSit,
  } satisfies Record<string, Clip>;
}
