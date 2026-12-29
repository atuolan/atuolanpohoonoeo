/**
 * 做菜小遊戲的規則：六種步驟，每一種是一個小狀態機。這裡不碰畫面、不碰手指（畫圖在 draw.ts、手指在 HouseCook.vue），好測。
 *
 * 座標是遊戲畫面的格子（130×120，一格＝房間的一格）。每一步大約六到九秒，結束時有 0～1 的分數。
 */
import type { BitId, StepDef } from "../houseKitchen";

export const VIEW_W = 130;
export const VIEW_H = 120;

export interface Input {
  /** 手指按著 */
  down: boolean;
  /** 這一格剛按下去 */
  tap: boolean;
  x: number;
  y: number;
}

/** 畫面和他的反應要用的事件 */
export type Cue = "perfect" | "good" | "bad" | "burn" | "spill" | "cut" | "flip" | "land";
export interface StepEvent {
  cue: Cue;
  x: number;
  y: number;
}

export interface Step {
  readonly def: StepDef;
  t: number;
  done: boolean;
  /** 0～1 */
  score: number;
  /** 進度條：0～1 */
  progress: number;
  events: StepEvent[];
  tick(dt: number, input: Input): void;
}

const clamp = (v: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v));
export type Rand = () => number;

abstract class Base implements Step {
  t = 0;
  done = false;
  score = 0;
  progress = 0;
  events: StepEvent[] = [];
  abstract readonly def: StepDef;
  protected cue(cue: Cue, x: number, y: number) {
    this.events.push({ cue, x, y });
  }
  tick(dt: number, input: Input) {
    if (this.done) return;
    this.t += dt;
    this.step(dt, input);
    this.score = clamp(this.score);
  }
  protected abstract step(dt: number, input: Input): void;
}

// ===== 切 =====

/** 大食材的寬、高、虛線在哪（從食材左邊算） */
export const CUT_INFO: Record<string, { w: number; h: number; marks: number[] }> = {
  tomato: { w: 48, h: 36, marks: [15, 25, 35] },
  scallion: { w: 84, h: 18, marks: [20, 32, 44, 56, 68] },
  potato: { w: 58, h: 34, marks: [14, 25, 36, 47] },
  carrot: { w: 82, h: 26, marks: [22, 34, 46, 58, 69] },
  lemon: { w: 52, h: 32, marks: [14, 25, 36] },
};
export const CHOP_PERFECT = 2;
export const CHOP_GOOD = 5;
const CHOP_ROUNDS = 2;

export class Chop extends Base {
  round = 0;
  knife = 0;
  /** 菜刀往下壓：1 → 0 */
  drop = 0;
  /** 這一輪切在哪（從食材左邊算） */
  cuts: number[] = [];
  /** 每條虛線的分數；null = 還沒 */
  marks: (number | null)[] = [];
  /** 這一輪開始前等一下 */
  wait = 0.5;
  private got: number[] = [];
  readonly info: { w: number; h: number; marks: number[] };
  constructor(readonly def: Extract<StepDef, { kind: "chop" }>) {
    super();
    this.info = CUT_INFO[def.item];
    this.reset();
  }
  get left() {
    return Math.round((VIEW_W - this.info.w) / 2);
  }
  private reset() {
    this.knife = -10;
    this.cuts = [];
    this.marks = this.info.marks.map(() => null);
  }
  protected step(dt: number, input: Input) {
    this.drop = Math.max(0, this.drop - dt * 7);
    if (this.wait > 0) {
      this.wait -= dt;
      return;
    }
    const { w, marks } = this.info;
    const cx = this.left + this.knife;
    // 第二輪快一點
    this.knife += dt * (w + 20) * (this.round ? 0.4 : 0.31);
    if (input.tap && this.drop < 0.35) {
      this.drop = 1;
      const at = this.knife;
      if (at > 2 && at < w - 2) {
        this.cuts.push(at);
        this.cue("cut", cx, 0);
        let best = -1;
        marks.forEach((m, i) => {
          if (this.marks[i] === null && Math.abs(m - at) <= CHOP_GOOD + 3 && (best < 0 || Math.abs(m - at) < Math.abs(marks[best] - at))) best = i;
        });
        const off = best < 0 ? 99 : Math.abs(marks[best] - at);
        if (best >= 0) this.marks[best] = off <= CHOP_PERFECT ? 1 : off <= CHOP_GOOD ? 0.72 : 0.4;
        else this.got.push(0.2);
        this.cue(off <= CHOP_PERFECT ? "perfect" : off <= CHOP_GOOD ? "good" : "bad", cx, 0);
      }
    }
    marks.forEach((m, i) => {
      if (this.marks[i] === null && this.knife > m + CHOP_GOOD + 3) {
        this.marks[i] = 0;
        this.cue("bad", this.left + m, 0);
      }
    });
    this.progress = clamp((this.round + clamp(this.knife / (w + 6))) / CHOP_ROUNDS);
    if (this.knife < w + 12) return;
    this.got.push(...this.marks.map((m) => m ?? 0));
    this.score = this.got.reduce((a, b) => a + b, 0) / this.got.length;
    if (++this.round >= CHOP_ROUNDS) this.done = true;
    else {
      this.reset();
      this.wait = 0.7;
    }
  }
}

// ===== 打蛋、拌麵糊：畫圈 =====

export const BOWL = { x: 65, y: 58, rx: 40, ry: 17 };
export const MIX_SLOW = 4;
export const MIX_FAST = 15;

export class Mix extends Base {
  /** 打蛋器在哪、轉到哪（弧度）、多快（弧度／秒，平均過的） */
  x = BOWL.x;
  y = BOWL.y;
  angle = 0;
  speed = 0;
  spills = 0;
  private last: number | null = null;
  private hot = 0;
  constructor(readonly def: Extract<StepDef, { kind: "mix" }>) {
    super();
  }
  protected step(dt: number, input: Input) {
    let w = 0;
    if (input.down) {
      const dx = (input.x - BOWL.x) / BOWL.rx;
      const dy = (input.y - BOWL.y) / BOWL.ry;
      const r = Math.hypot(dx, dy);
      const k = Math.min(1, r) / (r || 1);
      this.x = BOWL.x + dx * k * BOWL.rx * 0.78;
      this.y = BOWL.y + dy * k * BOWL.ry * 0.7;
      const a = Math.atan2(dy, dx);
      if (this.last !== null && r > 0.15) {
        let d = a - this.last;
        if (d > Math.PI) d -= Math.PI * 2;
        if (d < -Math.PI) d += Math.PI * 2;
        this.angle += d;
        w = Math.abs(d) / Math.max(dt, 0.001);
      }
      this.last = a;
    } else this.last = null;
    this.speed += (Math.min(w, 40) - this.speed) * clamp(dt * 7);
    // 太快會噴出來
    if (this.speed > MIX_FAST) {
      this.hot += dt;
      if (this.hot > 0.35) {
        this.hot = 0;
        this.spills++;
        this.cue("spill", this.x, this.y);
      }
    } else this.hot = Math.max(0, this.hot - dt);
    const ok = this.speed >= MIX_SLOW && this.speed <= MIX_FAST;
    this.progress = clamp(this.progress + dt * (ok ? 1 / 5 : this.speed > 1 ? 1 / 12 : 0));
    if (this.progress < 1 && this.t < 14) return;
    this.done = true;
    // 拖太久、噴太多會扣
    this.score = this.progress * (1 - Math.min(0.6, this.spills * 0.14) - clamp((this.t - 8) / 14, 0, 0.35));
    this.cue(this.score > 0.84 ? "perfect" : this.score > 0.55 ? "good" : "bad", BOWL.x, BOWL.y);
  }
}

// ===== 翻炒 =====

export const PAN = { x: 51, y: 69, rx: 38, ry: 23 };
const FRY_TIME = 8.5;

export interface FryBit {
  id: BitId;
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** 熟了多少（0～1） */
  cook: number;
  /** 貼著鍋底不動多久了（1 = 焦掉） */
  char: number;
  burnt: boolean;
}

export class Fry extends Base {
  bits: FryBit[] = [];
  x = 88;
  y = 92;
  down = false;
  private warned = 0;
  constructor(
    readonly def: Extract<StepDef, { kind: "fry" }>,
    rand: Rand = Math.random,
  ) {
    super();
    const n = 13;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + rand() * 0.4;
      const r = i % 2 ? 0.75 : 0.35;
      this.bits.push({ id: def.bits[i % def.bits.length], x: PAN.x + Math.cos(a) * PAN.rx * r, y: PAN.y + Math.sin(a) * PAN.ry * r, vx: 0, vy: 0, cook: 0, char: rand() * 0.2, burnt: false });
    }
  }
  protected step(dt: number, input: Input) {
    const px = this.x;
    const py = this.y;
    this.down = input.down;
    if (input.down) {
      this.x = input.x;
      this.y = input.y;
    }
    const mx = clamp((this.x - px) / Math.max(dt, 0.001), -260, 260);
    const my = clamp((this.y - py) / Math.max(dt, 0.001), -260, 260);
    const moving = input.down && Math.hypot(mx, my) > 12;
    let smoke: FryBit | null = null;
    for (const b of this.bits) {
      if (moving) {
        // 鍋鏟掃過的那一條線附近都會被撥開
        const len = Math.hypot(this.x - px, this.y - py) || 1;
        const k = clamp(((b.x - px) * (this.x - px) + (b.y - py) * (this.y - py)) / (len * len));
        const dx = b.x - (px + (this.x - px) * k);
        const dy = (b.y - (py + (this.y - py) * k)) * 1.5;
        const d = Math.hypot(dx, dy);
        if (d < 14) {
          const f = 1 - d / 14;
          // 鍋鏟碰到了：就算卡在鍋邊沒動，也算翻過
          b.char = Math.max(0, b.char - dt * 5);
          b.vx += (mx * 0.3 + (dx / (d || 1)) * 46) * f;
          b.vy += (my * 0.3 + (dy / (d || 1)) * 30) * f;
        }
      }
      // 鍋邊是斜的：太靠邊會自己滑回來，不會全部擠在角落
      const out = Math.hypot((b.x - PAN.x) / PAN.rx, (b.y - PAN.y) / PAN.ry);
      if (out > 0.72) {
        b.vx -= ((b.x - PAN.x) / PAN.rx) * (out - 0.72) * 420 * dt;
        b.vy -= ((b.y - PAN.y) / PAN.ry) * (out - 0.72) * 300 * dt;
      }
      // 兩塊疊在一起就互相推開一點
      for (const o of this.bits) {
        const ox = b.x - o.x;
        const oy = (b.y - o.y) * 1.4;
        const od = Math.hypot(ox, oy);
        if (o === b || od > 8 || od < 0.01) continue;
        b.vx += (ox / od) * (8 - od) * 9 * dt;
        b.vy += (oy / od) * (8 - od) * 6 * dt;
      }
      const slow = Math.exp(-dt * 6);
      b.vx *= slow;
      b.vy *= slow;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      // 不要跑出鍋子
      const ex = (b.x - PAN.x) / PAN.rx;
      const ey = (b.y - PAN.y) / PAN.ry;
      const e = Math.hypot(ex, ey);
      if (e > 1) {
        b.x = PAN.x + (ex / e) * PAN.rx;
        b.y = PAN.y + (ey / e) * PAN.ry;
        b.vx *= -0.4;
        b.vy *= -0.4;
      }
      b.cook = clamp(b.cook + dt / (FRY_TIME * 0.75));
      if (b.burnt) continue;
      if (Math.hypot(b.vx, b.vy) > 7) b.char = Math.max(0, b.char - dt * 2.6);
      else b.char += dt * 0.28;
      if (b.char >= 1) {
        b.burnt = true;
        this.cue("bad", b.x, b.y);
      } else if (b.char > 0.7) smoke = b;
    }
    if (smoke && this.t - this.warned > 2.5) {
      this.warned = this.t;
      this.cue("burn", smoke.x, smoke.y);
    }
    this.progress = clamp(this.t / FRY_TIME);
    if (this.t < FRY_TIME) return;
    this.done = true;
    const bad = this.bits.filter((b) => b.burnt).length / this.bits.length;
    this.score = 1 - bad * 1.25;
    this.cue(this.score > 0.84 ? "perfect" : this.score > 0.55 ? "good" : "bad", PAN.x, PAN.y);
  }
}

// ===== 煎：看顏色翻面 =====

/** 一面煎多久會剛好 */
const FLIP_SEC = 3.1;
export const FLIP_PERFECT: [number, number] = [0.86, 1.16];
export const FLIP_GOOD: [number, number] = [0.66, 1.36];
/** 條子最右邊代表多熟 */
export const FLIP_MAX = 1.6;

export function flipScore(heat: number): number {
  if (heat >= FLIP_PERFECT[0] && heat <= FLIP_PERFECT[1]) return 1;
  if (heat >= FLIP_GOOD[0] && heat <= FLIP_GOOD[1]) return 0.7;
  return heat < FLIP_GOOD[0] ? 0.35 : 0.2;
}

export interface FlipItem {
  x: number;
  y: number;
  /** 還要等多久才下鍋 */
  wait: number;
  /** 現在貼著鍋底那一面多熟 */
  heat: number;
  /** 0 第一面、1 第二面、2 起鍋了 */
  side: 0 | 1 | 2;
  /** 第一面翻過來時多熟（翻面後看得到的那一面） */
  top: number;
  /** 在空中：0 → 1 */
  air: number;
  got: number[];
}

export class Flip extends Base {
  items: FlipItem[];
  private warned = false;
  constructor(readonly def: Extract<StepDef, { kind: "flip" }>) {
    super();
    const spots: [number, number][] = def.n === 3 ? [[31, 60], [71, 60], [51, 80]] : [[51, 58], [51, 81]];
    this.items = spots.slice(0, def.n).map(([x, y], i) => ({ x, y, wait: 0.3 + i * 0.9, heat: 0, side: 0, top: 0, air: 0, got: [] }));
  }
  protected step(dt: number, input: Input) {
    let hit: FlipItem | null = null;
    if (input.tap) {
      // 點到哪一片：取最近的（手指粗，範圍放寬）
      let best = 24;
      for (const it of this.items) {
        if (it.side === 2 || it.wait > 0 || it.air > 0) continue;
        const d = Math.hypot(it.x - input.x, (it.y - input.y) * 1.4);
        if (d < best) {
          best = d;
          hit = it;
        }
      }
    }
    for (const it of this.items) {
      if (it.wait > 0) {
        it.wait -= dt;
        if (it.wait <= 0) this.cue("land", it.x, it.y);
        continue;
      }
      if (it.air > 0) {
        it.air += dt / 0.46;
        if (it.air >= 1) {
          it.air = 0;
          it.heat = 0;
          this.cue("land", it.x, it.y);
        }
        continue;
      }
      if (it.side === 2) continue;
      it.heat = Math.min(FLIP_MAX, it.heat + dt / (it.side ? FLIP_SEC * 0.85 : FLIP_SEC));
      if (it.heat > FLIP_GOOD[1] && !this.warned) {
        this.warned = true;
        this.cue("burn", it.x, it.y);
      }
      if (it !== hit && it.heat < FLIP_MAX) continue;
      // 點了（或放到全焦）：翻面；第二面是起鍋
      const s = it === hit ? flipScore(it.heat) : 0;
      it.got.push(s);
      this.cue(s === 1 ? "perfect" : s >= 0.7 ? "good" : "bad", it.x, it.y);
      if (it.side === 0) {
        it.side = 1;
        it.top = it.heat;
        it.air = 0.001;
        this.cue("flip", it.x, it.y);
      } else it.side = 2;
    }
    const got = this.items.flatMap((i) => i.got);
    const total = this.items.length * 2;
    this.progress = got.length / total;
    if (got.length < total) return;
    this.done = true;
    this.score = got.reduce((a, b) => a + b, 0) / total;
  }
}

// ===== 煮：顧火候 =====

export const SIMMER_BAND = 0.15;
const SIMMER_NEED = 6;

export class Simmer extends Base {
  /** 現在的火候、綠色區的中間（0～1） */
  heat = 0.15;
  target = 0.5;
  spills = 0;
  inBand = false;
  private v = 0;
  private ok = 0;
  private counted = 0;
  constructor(
    readonly def: Extract<StepDef, { kind: "simmer" }>,
    private readonly phase = Math.random() * 6,
  ) {
    super();
  }
  protected step(dt: number, input: Input) {
    this.v += (input.down ? 1.5 : -1.25) * dt;
    this.v *= Math.exp(-dt * 2.4);
    this.heat += this.v * dt;
    if (this.heat < 0) {
      this.heat = 0;
      this.v = Math.max(0, this.v);
    }
    if (this.heat >= 1) {
      // 溢出來了
      this.heat = 0.72;
      this.v = -0.25;
      this.spills++;
      this.cue("spill", 65, 48);
    }
    this.target = 0.52 + Math.sin(this.t * 0.62 + this.phase) * 0.2;
    this.inBand = Math.abs(this.heat - this.target) <= SIMMER_BAND;
    // 一開始要先把火加上去，前一秒半不算
    if (this.t > 1.5) {
      this.counted += dt;
      if (this.inBand) this.ok += dt;
    }
    this.progress = clamp(this.ok / SIMMER_NEED);
    if (this.progress < 1 && this.t < 13) return;
    this.done = true;
    this.score = clamp(0.25 + 0.85 * (this.ok / Math.max(this.counted, 0.1))) * this.progress - this.spills * 0.12;
    this.cue(this.score > 0.84 ? "perfect" : this.score > 0.55 ? "good" : "bad", 65, 48);
  }
}

// ===== 調味：倒到線 =====

export const SEASON_MAX = 1.25;

export class Season extends Base {
  round = 0;
  amount = 0;
  target = 0.7;
  pouring = false;
  /** 放開之後多久沒再按就算倒好了 */
  rest = 0;
  wait = 0.4;
  private flow = 0;
  private got: number[] = [];
  constructor(
    readonly def: Extract<StepDef, { kind: "season" }>,
    private readonly rand: Rand = Math.random,
  ) {
    super();
    this.next();
  }
  private next() {
    this.amount = 0;
    this.flow = 0;
    this.rest = 0;
    this.target = 0.55 + this.rand() * 0.35;
  }
  get shaker() {
    return this.def.with[Math.min(this.round, this.def.with.length - 1)];
  }
  protected step(dt: number, input: Input) {
    if (this.wait > 0) {
      this.wait -= dt;
      this.pouring = false;
      return;
    }
    this.pouring = input.down;
    if (input.down) {
      this.flow = Math.min(0.62, this.flow + dt * 0.5);
      this.amount = Math.min(SEASON_MAX, this.amount + this.flow * dt);
      this.rest = 0;
    } else {
      this.flow = 0;
      if (this.amount > 0.03) this.rest += dt;
    }
    const n = this.def.with.length;
    this.progress = clamp((this.round + clamp(this.amount / this.target)) / n);
    // 倒好了：放開快一秒；一直沒倒、倒滿了也算
    if (this.rest < 0.85 && this.amount < SEASON_MAX && this.t < 9 * n) return;
    const off = Math.abs(this.amount - this.target);
    const s = off <= 0.05 ? 1 : off <= 0.12 ? 0.75 : off <= 0.25 ? 0.4 : 0.15;
    this.got.push(s);
    this.cue(s === 1 ? "perfect" : s >= 0.75 ? "good" : "bad", 65, 62);
    this.round++;
    if (this.round >= n) {
      this.done = true;
      this.progress = 1;
      this.score = this.got.reduce((a, b) => a + b, 0) / n;
    } else {
      this.next();
      this.wait = 0.6;
    }
  }
}

export type AnyStep = Chop | Mix | Fry | Flip | Simmer | Season;

export function makeStep(def: StepDef, rand: Rand = Math.random): AnyStep {
  switch (def.kind) {
    case "chop":
      return new Chop(def);
    case "mix":
      return new Mix(def);
    case "fry":
      return new Fry(def, rand);
    case "flip":
      return new Flip(def);
    case "simmer":
      return new Simmer(def, rand() * 6);
    case "season":
      return new Season(def, rand);
  }
}

// ===== 寵物伸手偷吃 =====

/** 一道菜最多一次：從下面伸出一隻手，點牠就縮回去；沒理牠會偷走一塊 */
export class Paw {
  /** out 伸出來、hold 停在食物旁邊、back 縮回去、gone 結束 */
  stage: "out" | "hold" | "back" | "gone" = "out";
  /** 伸出來多少（0～1） */
  reach = 0;
  stolen = false;
  private t = 0;
  constructor(readonly x: number) {}
  /** 手掌在哪（給點擊判斷和畫圖） */
  get y() {
    return VIEW_H + 4 - this.reach * 42;
  }
  hits(x: number, y: number) {
    return this.stage !== "back" && this.stage !== "gone" && Math.abs(x - this.x) < 15 && y > this.y - 10;
  }
  shoo() {
    if (this.stage === "back" || this.stage === "gone") return;
    this.stage = "back";
  }
  /** 回傳 true：這一下偷走了 */
  tick(dt: number): boolean {
    this.t += dt;
    if (this.stage === "out") {
      this.reach = clamp(this.reach + dt / 1.5);
      if (this.reach >= 1) {
        this.stage = "hold";
        this.t = 0;
      }
    } else if (this.stage === "hold" && this.t > 0.7) {
      this.stage = "back";
      this.stolen = true;
      return true;
    } else if (this.stage === "back") {
      this.reach -= dt / 0.28;
      if (this.reach <= 0) this.stage = "gone";
    }
    return false;
  }
}
export const PAW_PENALTY = 0.08;
