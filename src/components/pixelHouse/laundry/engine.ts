/**
 * 洗衣小遊戲的規則（不碰畫面，好測）。跟做菜用同一塊 130×120 的小畫布。
 *
 * ① 丟進盆裡：衣服一件一件飛進來，混在裡面不能洗的（紅襪子、手機、鴨子、寵物）要點掉
 * ② 搓：髒的地方來回搓到不見，口袋裡會掉出東西
 * ③ 擰乾：左右來回拉，水擰得越乾越快曬乾
 */
import type { Input } from "../cook/engine";

export type { Input };
export type StepKind = "sort" | "scrub" | "wring";
export type GoodKind = "shirt" | "pants" | "sock" | "towel";
export type BadKind = "red" | "phone" | "duck" | "pet";
export type FlyKind = GoodKind | BadKind;
export const BAD: readonly BadKind[] = ["red", "phone", "duck", "pet"];
export const isBad = (k: FlyKind): k is BadKind => (BAD as readonly string[]).includes(k);

export type Cue = "throw" | "saved" | "oops" | "splash" | "leak" | "rub" | "clean" | "find" | "squeeze";
export interface StepEvent {
  cue: Cue;
  x: number;
  y: number;
  what?: FlyKind;
}

const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));

/** 盆口的中間 */
export const TUB = { x: 65, y: 92, w: 96 };
/** 飛一趟幾秒 */
export const FLY_SEC = 1.75;
/** 點到多近算點到 */
export const TAP_R = 17;

export interface Fly {
  what: FlyKind;
  from: 1 | -1;
  t: number;
  x: number;
  y: number;
  spin: number;
  state: "in" | "out" | "gone";
  vx: number;
  vy: number;
}

/** ① 丟進盆裡 */
export class Sort {
  readonly kind = "sort";
  t = 0;
  done = false;
  events: StepEvent[] = [];
  flies: Fly[] = [];
  /** 漏進盆裡的 */
  leaked: BadKind[] = [];
  /** 不小心點掉的好衣服 */
  tossed = 0;
  landed = 0;
  private readonly queue: FlyKind[];
  readonly total: number;
  private wait = 0.5;
  constructor(bads: readonly BadKind[], private readonly rand: () => number = Math.random) {
    const good: FlyKind[] = ["shirt", "pants", "sock", "towel", "shirt", "sock"];
    // 第一件一定是好的，先讓人看懂；其他打散
    const rest = [...good.slice(1), ...bads].map((k) => [rand(), k] as const).sort((a, b) => a[0] - b[0]).map((r) => r[1]);
    this.queue = [good[0], ...rest];
    this.total = this.queue.length;
  }
  get progress() {
    return clamp((this.total - this.queue.length - this.flies.filter((f) => f.state === "in").length) / this.total);
  }
  get score() {
    return clamp(1 - this.leaked.length * 0.34 - this.tossed * 0.12);
  }
  tick(dt: number, input: Input) {
    if (this.done) return;
    this.t += dt;
    this.wait -= dt;
    if (this.wait <= 0 && this.queue.length) {
      const what = this.queue.shift()!;
      const from = this.rand() < 0.5 ? 1 : -1;
      this.flies.push({ what, from, t: 0, x: 0, y: 0, spin: this.rand() * 4, state: "in", vx: 0, vy: 0 });
      // 越後面越快
      this.wait = 0.98 - 0.3 * (1 - this.queue.length / this.total);
      this.events.push({ cue: "throw", x: from > 0 ? 8 : 122, y: 96, what });
    }
    if (input.tap) this.tap(input.x, input.y);
    for (const f of this.flies) {
      f.spin += dt * 3;
      if (f.state === "in") {
        f.t += dt / FLY_SEC;
        const k = Math.min(1, f.t);
        const x0 = f.from > 0 ? 4 : 126;
        f.x = x0 + (TUB.x - x0) * k;
        // 拋物線：從籃子飛到上面，再掉進盆裡
        f.y = 100 + (TUB.y - 100) * k - 4 * 70 * k * (1 - k);
        if (k >= 1) {
          f.state = "gone";
          this.landed++;
          if (isBad(f.what)) {
            this.leaked.push(f.what);
            this.events.push({ cue: "leak", x: f.x, y: TUB.y, what: f.what });
          } else this.events.push({ cue: "splash", x: f.x, y: TUB.y, what: f.what });
        }
      } else if (f.state === "out") {
        f.vy += 260 * dt;
        f.x += f.vx * dt;
        f.y += f.vy * dt;
        if (f.y > 150 || f.x < -30 || f.x > 160) f.state = "gone";
      }
    }
    this.flies = this.flies.filter((f) => f.state !== "gone");
    if (!this.queue.length && !this.flies.some((f) => f.state === "in")) this.done = true;
  }
  private tap(x: number, y: number) {
    let best: Fly | null = null;
    let near = TAP_R;
    for (const f of this.flies) {
      const d = Math.hypot(f.x - x, f.y - y);
      // 重疊時先算不能洗的：手指比較粗，不要點錯
      if (f.state === "in" && d - (isBad(f.what) ? 5 : 0) < near) {
        near = d - (isBad(f.what) ? 5 : 0);
        best = f;
      }
    }
    if (!best) return;
    best.state = "out";
    best.vx = best.from > 0 ? -70 : 70;
    best.vy = -90;
    if (isBad(best.what)) this.events.push({ cue: "saved", x: best.x, y: best.y, what: best.what });
    else {
      this.tossed++;
      this.events.push({ cue: "oops", x: best.x, y: best.y, what: best.what });
    }
  }
}

export interface Stain {
  x: number;
  y: number;
  r: number;
  /** 0～3：咖啡、草、番茄醬、墨水 */
  tone: number;
  /** 1 → 0 */
  left: number;
}
export interface Bubble {
  x: number;
  y: number;
  r: number;
  vx: number;
  vy: number;
  /** 還有幾秒破；Infinity 是貼在衣服上的泡沫 */
  life: number;
}
/** 衣服在畫面上的範圍 */
export const CLOTH = { x: 27, y: 30, w: 76, h: 62 };
/** 這麼快搓完就是滿分，之後慢慢扣 */
export const SCRUB_PAR = 15;
const RUB_R = 11;

/** ② 搓 */
export class Scrub {
  readonly kind = "scrub";
  t = 0;
  done = false;
  events: StepEvent[] = [];
  stains: Stain[] = [];
  bubbles: Bubble[] = [];
  /** 口袋裡的東西掉出來了 */
  found = false;
  /** 正在搓多用力（0～1），衣服跟著動 */
  rub = 0;
  dx = 0;
  private last: { x: number; y: number } | null = null;
  private gone = 0;
  private foam = 0;
  constructor(private readonly rand: () => number = Math.random, n = 7) {
    const cols = 3;
    // 分格放，不會擠在一起；都落在衣服身體上（不在袖子外面的空白）
    const cells = Array.from({ length: 9 }, (_, i) => i).map((i) => [rand(), i] as const).sort((a, b) => a[0] - b[0]).slice(0, n).map((c) => c[1]);
    for (const c of cells) {
      this.stains.push({
        x: CLOTH.x + 20 + (c % cols) * 18 + (rand() - 0.5) * 7,
        y: CLOTH.y + 13 + Math.floor(c / cols) * 18 + (rand() - 0.5) * 7,
        r: 4 + rand() * 3,
        tone: Math.floor(rand() * 4),
        left: 1,
      });
    }
  }
  get progress() {
    return clamp(1 - this.stains.reduce((s, v) => s + v.left, 0) / this.stains.length);
  }
  get score() {
    return clamp(1 - Math.max(0, this.t - SCRUB_PAR) * 0.03, 0.4);
  }
  tick(dt: number, input: Input) {
    this.t += dt;
    for (const b of this.bubbles) {
      if (b.life === Infinity) continue;
      b.life -= dt;
      b.x += (b.vx + Math.sin(this.t * 3 + b.r) * 4) * dt;
      b.y += b.vy * dt;
    }
    this.bubbles = this.bubbles.filter((b) => b.life > 0 && b.y > -8);
    this.rub = Math.max(0, this.rub - dt * 3);
    if (this.done) return;
    if (!input.down) {
      this.last = null;
      return;
    }
    const p = { x: input.x, y: input.y };
    const from = this.last ?? p;
    this.last = p;
    const d = Math.min(24, Math.hypot(p.x - from.x, p.y - from.y));
    if (d < 0.4) return;
    this.dx = clamp((p.x - from.x) / 4, -2, 2);
    this.rub = Math.min(1, this.rub + d * 0.03);
    this.foam += d;
    if (this.foam > 7) {
      this.foam = 0;
      this.events.push({ cue: "rub", x: p.x, y: p.y });
      this.puff(p.x, p.y);
    }
    for (const s of this.stains) {
      if (s.left <= 0 || Math.hypot(s.x - p.x, s.y - p.y) > RUB_R + s.r * 0.5) continue;
      s.left = Math.max(0, s.left - d / 150);
      if (s.left > 0) continue;
      this.gone++;
      this.events.push({ cue: "clean", x: s.x, y: s.y });
      if (this.gone === 4) {
        this.found = true;
        this.events.push({ cue: "find", x: 78, y: 60 });
      }
    }
    if (this.gone === this.stains.length) this.done = true;
  }
  private puff(x: number, y: number) {
    const r = 1.5 + this.rand() * 3;
    // 有些黏在衣服上變成泡沫，有些飄上去
    if (this.bubbles.length < 60) this.bubbles.push({ x: x + (this.rand() - 0.5) * 14, y: y + (this.rand() - 0.5) * 10, r, vx: 0, vy: 0, life: this.rand() < 0.45 ? Infinity : 0.8 + this.rand() });
    if (this.rand() < 0.5 && this.bubbles.length < 60) this.bubbles.push({ x, y, r: r + 1.5, vx: (this.rand() - 0.5) * 16, vy: -14 - this.rand() * 14, life: 1.6 + this.rand() * 1.6 });
  }
}

/** 這麼快擰乾就是滿分 */
export const WRING_PAR = 8;
/** 一下要拉多遠才算 */
export const PULL_MIN = 26;
export const PULLS = 9;

/** ③ 擰乾 */
export class Wring {
  readonly kind = "wring";
  t = 0;
  done = false;
  events: StepEvent[] = [];
  /** 還有多少水 1 → 0 */
  water = 1;
  /** 扭到哪（畫面用，-1～1） */
  twist = 0;
  /** 剛擠出水：1 → 0 */
  gush = 0;
  private dir = 0;
  private travel = 0;
  private lastX: number | null = null;
  private counted = false;
  get progress() {
    return clamp(1 - this.water);
  }
  get score() {
    return clamp(1 - Math.max(0, this.t - WRING_PAR) * 0.04, 0.4);
  }
  tick(dt: number, input: Input) {
    this.t += dt;
    this.gush = Math.max(0, this.gush - dt * 2.4);
    if (this.done) return;
    if (!input.down) {
      this.lastX = null;
      this.travel = 0;
      this.dir = 0;
      this.twist *= Math.max(0, 1 - dt * 4);
      return;
    }
    const dx = this.lastX === null ? 0 : input.x - this.lastX;
    this.lastX = input.x;
    this.twist = clamp(this.twist + dx / 46, -1, 1);
    if (Math.abs(dx) < 0.05) return;
    const dir = Math.sign(dx);
    if (dir !== this.dir) {
      // 換方向：重新算這一下
      this.dir = dir;
      this.travel = 0;
      this.counted = false;
    }
    this.travel += Math.abs(dx);
    if (this.counted || this.travel < PULL_MIN) return;
    this.counted = true;
    this.water = Math.max(0, this.water - 1 / PULLS);
    if (this.water < 0.02) this.water = 0;
    this.gush = 1;
    this.events.push({ cue: "squeeze", x: 65, y: 66 });
    if (this.water === 0) this.done = true;
  }
}

export type AnyStep = Sort | Scrub | Wring;
