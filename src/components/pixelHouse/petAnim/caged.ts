/**
 * 住籠子的動物（倉鼠、天竺鼠、蜜袋鼯、蛇）：沒有原圖可以切，直接用程式畫每一格。
 * 每隻自己有一套生活：跑滾輪、洗臉、塞頰囊、挖木屑、啃草、高興得原地跳、滑翔、盤起來……做完一件換一件。
 * 畫布是籠子的兩倍細（52×40，一格 0.5 個房間格子），夾在籠子的後面和前面中間。
 */
import type { CagePose } from "../houseCat";
import type { CagedSpecies } from "../petArt";
import { SHARED_INK } from "./index";
import { clear, code, disc, get, grid, limb, mirror, outline, over, put, tidy, type Grid } from "./raster";

export const CAGE_PX = { w: 52, h: 40 };
export type CageCue = "hello" | "pet" | "treat" | "beep" | "bite";

const [B, D, W_, E, N, C, S, H] = ["b", "d", "w", "e", "n", "c", "s", "h"].map(code);
const WHITE = code("W");
const [Z1, Z2, Z3, Z4, Z5, Z6, Z7, Z8] = ["1", "2", "3", "4", "5", "6", "7", "8"].map(code);
const TAU = Math.PI * 2;
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const ease = (t: number) => t * t * (3 - 2 * t);
const frac = (v: number) => v - Math.floor(v);

function shade(hex: string, k: number): string {
  const n = parseInt(hex.slice(1), 16);
  const f = (v: number) => clamp(Math.round(k < 1 ? v * k : v + (255 - v) * (k - 1)), 0, 255);
  return "#" + [n >> 16, (n >> 8) & 255, n & 255].map((v) => f(v).toString(16).padStart(2, "0")).join("");
}
/** 花色的調色盤，加上暗一點的毛和籠子裡的東西（滾輪、木屑、牧草、麵包蟲） */
export function cagedPalette(palette: Record<string, string>): Record<string, string> {
  return {
    ...SHARED_INK,
    d: shade(palette.b ?? "#888888", 0.86),
    ...palette,
    "1": "#7FB3D8",
    "2": "#4F86B0",
    "3": "#B98B5E",
    "4": "#4A3328",
    "5": "#F1DDB0",
    "6": "#D9BC84",
    "7": "#6E9A3C",
    "8": "#E8B45A",
  };
}

// ===== 共用的小工具 =====

/** 把 g 裡符合條件的字母換掉（肚子變白、背變深） */
function tint(g: Grid, from: number, to: number, inside: (x: number, y: number) => boolean) {
  for (let y = 0; y < g.h; y++) for (let x = 0; x < g.w; x++) if (g.d[y * g.w + x] === from && inside(x, y)) g.d[y * g.w + x] = to;
}
const oval = (g: Grid, x: number, y: number, rx: number, ry: number, c: number) => disc(g, x, y, rx, c, { ry });
function eye(g: Grid, x: number, y: number, shut: boolean, big = false) {
  x = Math.round(x);
  y = Math.round(y);
  if (shut) {
    put(g, x, y + 1, C);
    put(g, x + 1, y + 1, C);
    return;
  }
  for (let j = 0; j < (big ? 3 : 2); j++) for (let i = 0; i < 2; i++) put(g, x + i, y + j, E);
  put(g, x, y, WHITE);
}
/** 整張轉任意角度（先轉 90 度的倍數，剩下的用錯切，不會糊）。src 還沒有外框：轉完修邊再補，線才乾淨 */
function spinOver(src: Grid, cx: number, cy: number, ang: number): Grid {
  const dst = grid(src.w, src.h);
  const q = Math.round(ang / (Math.PI / 2));
  const r = ang - (q * Math.PI) / 2;
  const tan = Math.tan(r / 2);
  const sin = Math.sin(r);
  const m = ((q % 4) + 4) % 4;
  for (let y = 0; y < src.h; y++)
    for (let x = 0; x < src.w; x++) {
      const c = src.d[y * src.w + x];
      if (!c) continue;
      let dx = x - cx;
      let dy = y - cy;
      if (m === 1) [dx, dy] = [-dy, dx];
      else if (m === 2) [dx, dy] = [-dx, -dy];
      else if (m === 3) [dx, dy] = [dy, -dx];
      dx -= Math.round(tan * dy);
      dy += Math.round(sin * dx);
      dx -= Math.round(tan * dy);
      put(dst, Math.round(cx + dx), Math.round(cy + dy), c);
    }
  tidy(dst);
  outline(dst);
  return dst;
}

interface Act {
  name: string;
  ms: number;
  /** 走到哪 */
  to?: number;
}

/** 一隻籠子裡的動物：step() 畫好現在這一格放在 g，回傳多久之後畫下一格 */
export abstract class CagedPet {
  readonly g = grid(CAGE_PX.w, CAGE_PX.h);
  protected tmp = grid(CAGE_PX.w, CAGE_PX.h);
  /** 這十分鐘大概在做什麼（houseCat 的 cagedPose 決定） */
  pose: CagePose = "sit";
  /** 系統設定「減少動態」：只畫一個不動的樣子 */
  still = false;
  /** 開始叫（天竺鼠嗶嗶叫）時通知畫面冒字 */
  onVoice: ((text: string) => void) | null = null;
  protected x = 26;
  protected dir: 1 | -1 = 1;
  protected act: Act = { name: "", ms: 0 };
  protected queue: Act[] = [];
  protected t0 = 0;
  protected last = 0;
  protected now = 0;
  private blinkAt = 0;

  constructor(protected rand: () => number = Math.random) {}

  /** 有人理牠：馬上反應 */
  cue(what: CageCue) {
    this.queue = this.react(what);
    this.act = { name: "", ms: 0 };
  }

  step(now: number): number {
    if (!this.last) this.t0 = this.last = now;
    const dt = Math.min(0.12, (now - this.last) / 1000);
    this.last = this.now = now;
    while (now - this.t0 >= this.act.ms) {
      const next = this.queue.shift() ?? this.pick();
      // 太久沒畫（剛滑回來）：從現在開始算
      this.t0 = now - this.t0 - this.act.ms > 400 ? now : this.t0 + this.act.ms;
      this.act = next;
      this.begin(next);
      if (next.ms <= 0) break;
    }
    clear(this.g);
    if (this.still) {
      this.paint({ name: this.calm(), ms: 1e9 }, 0.5, 0);
      return 1e9;
    }
    const ms = now - this.t0;
    const wait = this.paint(this.act, ms / 1000, dt);
    return wait;
  }

  protected begin(_a: Act) {}
  /** 下一件事 */
  protected abstract pick(): Act;
  protected abstract react(what: CageCue): Act[];
  /** 減少動態時畫哪個樣子 */
  protected abstract calm(): string;
  /** 畫；s = 這件事做了幾秒。回傳多久之後畫下一格 */
  protected abstract paint(a: Act, s: number, dt: number): number;

  protected any(list: [name: string, weight: number, ms: number, more?: number][]): Act {
    let r = this.rand() * list.reduce((n, l) => n + l[1], 0);
    for (const [name, w, ms, more = 0] of list) {
      r -= w;
      if (r < 0) return { name, ms: ms + this.rand() * more };
    }
    return { name: list[0][0], ms: list[0][2] };
  }
  /** 走過去：回傳現在走到哪（0～1 之間還在走） */
  protected walkTo(to: number, speed: number, dt: number): boolean {
    const d = to - this.x;
    if (Math.abs(d) < 0.4) {
      this.x = to;
      return true;
    }
    this.dir = d > 0 ? 1 : -1;
    this.x += this.dir * Math.min(Math.abs(d), speed * dt);
    return false;
  }
  /** 現在在眨眼嗎（隨機間隔） */
  protected blink(): boolean {
    if (this.now > this.blinkAt + 140) this.blinkAt = this.now + 1400 + this.rand() * 3600;
    return this.now >= this.blinkAt;
  }
}

// ===== 倉鼠 =====

const HAM_FLOOR = 30;
const WHEEL = { x: 37, y: 17, r: 10.6 };
const HAM_HOME = 14;

class Hamster extends CagedPet {
  private wheel = 0;
  private spin = 0;
  /** 頰囊塞了多少 0～1 */
  private cheek = 0;
  /** 從滾輪下來、上去的高度 */
  private lift = 0;
  private phase = 0;
  /** 這次翻身翻過去了沒 */
  private turned = false;
  private crumbs: { x: number; y: number; vx: number; vy: number; c: number }[] = [];

  protected calm() {
    return this.pose === "sleep" ? "sleep" : "sit";
  }
  protected react(what: CageCue): Act[] {
    const go: Act = { name: "walk", ms: 2600, to: HAM_HOME };
    if (what === "treat") return [go, { name: "eat", ms: 3600 }, { name: "stuff", ms: 900 }, { name: "groom", ms: 2200 }];
    if (what === "pet") return [go, { name: "love", ms: 2600 }];
    if (what === "bite") return [{ name: "startle", ms: 500 }, { name: "walk", ms: 1500, to: 8 }, { name: "hide", ms: 3000 }];
    return [go, { name: "hello", ms: 2800 }];
  }
  protected pick(): Act {
    const at = Math.abs(this.x - WHEEL.x) < 1;
    if (this.pose === "sleep") return at ? { name: "walk", ms: 4000, to: 11 } : this.any([["sleep", 5, 9000, 11000], ["dream", 3, 1500, 900], ["turn", 1.4, 1500]]);
    if (this.pose === "run") {
      if (!at) {
        this.queue.push({ name: "run", ms: 6000 + this.rand() * 6000 });
        return { name: "walk", ms: 4000, to: WHEEL.x };
      }
      return this.any([["run", 5, 5000, 7000], ["loop", 1.2, 1900], ["peek", 1.5, 1600], ["walk", 1, 3500]]);
    }
    if (at) return { name: "walk", ms: 4000, to: HAM_HOME };
    if (this.pose === "eat") return this.any([["eat", 5, 3800, 2500], ["stuff", 2, 900], ["dig", 2, 2200], ["groom", 1.5, 2600], ["walk", 1.4, 3000]]);
    return this.any([["sit", 4, 2200, 2500], ["groom", 3, 2600, 1200], ["hello", 1.5, 2400], ["dig", 2, 2000], ["walk", 2.5, 3000], ["yawn", 1, 1300]]);
  }
  protected begin(a: Act) {
    if (a.name === "walk" && a.to === undefined) a.to = this.pose === "run" ? HAM_HOME : 9 + this.rand() * 12;
    if (a.name === "groom" || a.name === "love") this.cheek = Math.max(0, this.cheek - 0.5);
    if (a.name === "turn") this.turned = false;
  }

  protected paint(a: Act, s: number, dt: number): number {
    const running = a.name === "run";
    // 滾輪：跑的時候加速，不跑了慢慢停
    const want = running ? 8 * Math.min(1, s / 0.9) : a.name === "loop" ? 8 : 0;
    this.spin += (want - this.spin) * Math.min(1, dt * (running ? 5 : 1.6));
    if (Math.abs(this.spin) < 0.12 && !want) this.spin = 0;
    this.wheel += this.spin * dt;
    this.drawWheel();
    const onWheel = a.name === "run" || a.name === "peek" || a.name === "loop";
    this.lift += ((onWheel ? 6 : 0) - this.lift) * Math.min(1, dt * 14);
    if (onWheel) {
      this.x = WHEEL.x;
      this.dir = 1;
    }
    const y = HAM_FLOOR - this.lift;
    clear(this.tmp);
    let wait = 90;
    switch (a.name) {
      case "walk": {
        const done = this.walkTo(a.to ?? HAM_HOME, this.pose === "sleep" ? 12 : 20, dt);
        // 快到滾輪：跳上去
        if (Math.abs(this.x - WHEEL.x) < 7) this.lift = Math.max(this.lift, (1 - Math.abs(this.x - WHEEL.x) / 7) * 6);
        this.phase += dt * 5;
        this.side(HAM_FLOOR - this.lift, done ? 0 : 2, {});
        if (done) this.act.ms = 0;
        wait = 60;
        break;
      }
      case "run":
        this.phase += dt * Math.max(1, this.spin * 0.62);
        this.side(y + (Math.sin(this.phase * TAU) > 0.3 ? -1 : 0), 3.4 * Math.min(1, this.spin / 5), { headY: Math.sin(this.phase * TAU) * 0.7 });
        wait = 55;
        break;
      case "loop": {
        // 跑到一半停下來，被滾輪帶著轉一整圈
        const k = clamp((s - 0.25) / 1.2, 0, 1);
        this.side(y, 0, { wide: s > 0.2 && s < 1.6, crouch: 1 });
        if (k > 0 && k < 1) {
          this.tmpDetails?.();
          this.tmpDetails = null;
          this.tmp = spinOver(this.tmp, WHEEL.x, WHEEL.y, k * TAU);
        }
        wait = 55;
        break;
      }
      case "peek":
        this.side(y, 0, { headY: Math.sin(s * 9) * 0.8 - 0.5, blink: this.blink() });
        break;
      case "sleep":
        this.curl(s);
        wait = 260;
        break;
      case "dream":
        this.curl(s, true);
        break;
      case "turn": {
        // 翻身：撐起來一點、換一邊，再捲回去
        if (s > 0.7 && !this.turned) {
          this.turned = true;
          this.dir = this.dir > 0 ? -1 : 1;
        }
        if (s < 0.3 || s > 1.15) this.curl(s);
        else this.side(HAM_FLOOR + 1, 0, { crouch: 2, headY: s < 0.7 ? 1 : 2, blink: true });
        break;
      }
      case "dig": {
        this.phase += dt * 4.5;
        this.side(HAM_FLOOR, 0, { crouch: 1.5, headY: 2.5, headX: 1, dig: this.phase });
        if (frac(this.phase) < 0.3 && this.crumbs.length < 14)
          this.crumbs.push({ x: this.x + this.dir * 6, y: HAM_FLOOR - 1, vx: -this.dir * (12 + this.rand() * 16), vy: -(14 + this.rand() * 18), c: this.rand() < 0.5 ? Z5 : Z6 });
        wait = 60;
        break;
      }
      case "hide":
        this.side(HAM_FLOOR + 3, 0, { crouch: 2, blink: this.blink() });
        break;
      case "startle":
        this.side(HAM_FLOOR - Math.round(Math.sin(clamp(s / 0.4, 0, 1) * Math.PI) * 6), 0, { wide: true });
        wait = 45;
        break;
      default:
        this.front(a.name, s);
        wait = a.name === "sit" ? 130 : 80;
    }
    // 在滾輪上轉圈的那張已經補過外框了
    if (this.tmpDetails) outline(this.tmp);
    this.tmpDetails?.();
    this.tmpDetails = null;
    over(this.g, this.tmp);
    // 挖出來的木屑
    this.crumbs = this.crumbs.filter((c) => c.y < HAM_FLOOR + 1);
    for (const c of this.crumbs) {
      c.vy += 90 * dt;
      c.x += c.vx * dt;
      c.y += c.vy * dt;
      put(this.g, Math.round(c.x), Math.round(c.y), c.c);
    }
    if (this.spin) wait = Math.min(wait, 70);
    return wait;
  }

  /** 外框補好之後才畫的東西（眼睛、鼻子、爪子） */
  private tmpDetails: (() => void) | null = null;

  private drawWheel() {
    const g = this.g;
    const { x: cx, y: cy, r } = WHEEL;
    for (let k = 0; k < 3; k++) {
      const ang = this.wheel + (k * Math.PI) / 3;
      for (let i = -r + 2; i <= r - 2; i += 0.5) put(g, Math.round(cx + Math.cos(ang) * i), Math.round(cy + Math.sin(ang) * i), Z2);
    }
    for (let y = Math.floor(cy - r); y <= cy + r; y++)
      for (let x = Math.floor(cx - r); x <= cx + r; x++) {
        const d = Math.hypot(x - cx, y - cy);
        if (d > r || d < r - 3) continue;
        put(g, x, y, d > r - 1 || d < r - 2.4 ? Z4 : Z1);
      }
    // 踏板：跟著轉，看得出來在滾
    for (let k = 0; k < 10; k++) {
      const ang = this.wheel + (k * TAU) / 10;
      put(g, Math.round(cx + Math.cos(ang) * (r - 1.6)), Math.round(cy + Math.sin(ang) * (r - 1.6)), Z2);
    }
    disc(g, cx, cy, 1.4, Z3);
  }

  /** 側面。stride = 腳步多大（0 = 站著） */
  private side(Y: number, stride: number, o: { headX?: number; headY?: number; crouch?: number; blink?: boolean; wide?: boolean; dig?: number }) {
    const g = this.tmp;
    Y = Math.round(Y);
    const X = Math.round(this.x);
    const flip = this.dir < 0;
    // 一律先朝右畫，再左右翻：翻的中心在畫布中間，所以先換算位置
    const cx = flip ? g.w - 1 - X : X;
    const c = Math.round(o.crouch ?? 0);
    const hx = Math.round(o.headX ?? 0);
    const hy = Math.round((o.headY ?? 0) + c * 0.6);
    const foot = (p: number, base: number): [number, number] => {
      const a = (this.phase + p) * TAU;
      return [cx + base + Math.cos(a) * stride, Y - Math.max(0, Math.sin(a)) * (stride * 0.55)];
    };
    const legs = (off: number, l: number) => {
      const [bx, by] = foot(0.5 + off, -5);
      const [fx, fy] = foot(off, 3.5);
      limb(g, [[cx - 4, Y - 3, 1.2], [bx, by, 0.9]], l);
      if (o.dig !== undefined) {
        const a = (o.dig + off) * TAU;
        limb(g, [[cx + 4, Y - 4, 1], [cx + 7 + Math.cos(a) * 2.5, Y - 1 + Math.sin(a) * 1.4, 0.9]], l);
      } else limb(g, [[cx + 3, Y - 3, 1.1], [fx, fy, 0.9]], l);
    };
    legs(0.12, D);
    oval(g, cx - 1.5, Y - 6 + c, 7.6, 5.4 - c * 0.3, B);
    oval(g, cx + 5 + hx, Y - 7 + hy, 5, 4.6, B);
    tint(g, B, D, (x, y) => y <= Y - 10 + c && x < cx + 1);
    oval(g, cx - 0.5, Y - 2.6, 6.4, 2.2, W_);
    oval(g, cx + 8 + hx, Y - 5 + hy, 2.6, 2.4, W_);
    if (this.cheek > 0.1) oval(g, cx + 5.5 + hx, Y - 4 + hy, 2.4 + this.cheek * 1.8, 2 + this.cheek * 1.6, W_);
    disc(g, cx + 2.5 + hx, Y - 12 + hy, 1.9, B);
    legs(0, W_);
    disc(g, cx - 9.4, Y - 4.4, 0.8, N);
    if (flip) mirror(g);
    const m = (x: number) => (flip ? g.w - 1 - x : x);
    this.tmpDetails = () => {
      put(g, m(cx + 2 + hx), Y - 12 + hy, N);
      put(g, m(cx + 3 + hx), Y - 12 + hy, N);
      const ex = cx + 6 + hx;
      const ey = Y - 9 + hy;
      if (o.blink) {
        put(g, m(ex), ey + 1, C);
        put(g, m(ex + 1), ey + 1, C);
      } else {
        for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) put(g, m(ex + i), ey + j, E);
        put(g, m(ex + 1), ey, WHITE);
        if (o.wide) put(g, m(ex + 2), ey, E);
      }
      put(g, m(cx + 10 + hx), Y - 7 + hy, N);
    };
  }

  /** 縮成一球睡 */
  private curl(s: number, twitch = false) {
    const g = this.tmp;
    const X = Math.round(this.x);
    const Y = HAM_FLOOR + 1;
    const up = Math.sin(s * 1.7) > 0.2 ? 1 : 0;
    oval(g, X, Y - 5 - up * 0.5, 8.4, 5 + up * 0.5, B);
    tint(g, B, D, (_x, y) => y < Y - 8);
    const d = this.dir;
    oval(g, X + d * 3, Y - 2.5, 4.8, 2.6, W_);
    disc(g, X + d, Y - 9 - up + (twitch && Math.sin(s * 30) > 0 ? -1 : 0), 1.7, B);
    disc(g, X - d * 9, Y - 2, 0.8, N);
    this.tmpDetails = () => {
      put(g, X + d, Y - 9 - up, N);
      for (const [x, y] of [[4, -5], [5, -4], [6, -5]]) put(g, X + d * x, Y + y, C);
      put(g, X + d * 8, Y - 3 + (twitch && Math.sin(s * 22) > 0 ? -1 : 0), N);
    };
  }

  /** 正面：坐著、吃、洗臉、站起來打招呼、打呵欠 */
  private front(name: string, s: number) {
    const g = this.tmp;
    const X = Math.round(this.x);
    const Y = HAM_FLOOR;
    const breath = Math.sin(s * 5) > 0.5 ? 1 : 0;
    let tall = 0;
    let headX = 0;
    let headY = 0;
    let shut = this.blink();
    let happy = false;
    let paw: [number, number, number, number] = [-3, -4, 3, -4];
    let seed = 0;
    let mouth = false;
    if (name === "hello") {
      tall = Math.round(3 * ease(clamp(s / 0.25, 0, 1)));
      headX = Math.round(Math.sin(s * 2.4) * 1.4);
      headY = Math.sin(s * 14) > 0.4 ? -1 : 0;
      paw = [-5, -8 - tall, 5, -8 - tall];
    } else if (name === "eat") {
      const bite = Math.sin(s * 26) > 0;
      headY = bite ? 1 : 0;
      paw = [-1, -7, 1, -7];
      seed = Math.max(1, 4 - Math.floor((s / 3.4) * 4));
      this.cheek = Math.min(1, this.cheek + 0.004);
    } else if (name === "stuff") {
      const k = clamp(s / 0.7, 0, 1);
      this.cheek = Math.min(1, Math.max(this.cheek, k));
      paw = [-3 - k * 2, -8, 3 + k * 2, -8];
      shut = true;
    } else if (name === "groom") {
      // 洗臉：兩隻手從耳朵後面往前抹，左右輪流用力
      const k = frac(s * 2.2);
      const y = -12 + Math.round(k * 7);
      const side = Math.sin(s * 3.4) > 0 ? 1 : -1;
      headX = side;
      headY = k > 0.5 ? 1 : 0;
      paw = [-4 + (side < 0 ? -1 : 1), y, 4 + (side < 0 ? -1 : 1), y];
      shut = true;
    } else if (name === "love") {
      headX = Math.round(Math.sin(s * 5) * 1.5);
      happy = shut = true;
      paw = [-2, -5, 2, -5];
    } else if (name === "yawn") {
      const k = Math.sin(clamp(s / 1.2, 0, 1) * Math.PI);
      headY = -Math.round(k * 2);
      mouth = k > 0.4;
      shut = k > 0.3;
    }
    const top = -breath - tall;
    oval(g, X, Y - 6 + top / 2, 7.4, 6.4 + (breath + tall) / 2, B);
    oval(g, X + headX, Y - 9 + top + headY, 6.8, 5.2, B);
    tint(g, B, D, (_x, y) => y <= Y - 13 + top + headY);
    oval(g, X, Y - 3.4, 5.2, 3.6, W_);
    oval(g, X + headX, Y - 6.4 + top + headY, 4.4, 2.6, W_);
    if (this.cheek > 0.1) for (const k of [-1, 1]) oval(g, X + headX + k * (5 + this.cheek), Y - 7 + top + headY, 2 + this.cheek * 1.6, 2 + this.cheek * 1.2, W_);
    for (const k of [-1, 1]) disc(g, X + headX + k * 5, Y - 14 + top + headY, 2, B);
    this.tmpDetails = () => {
      const hx = X + headX;
      const hy = Y + top + headY;
      for (const k of [-1, 1]) {
        put(g, hx + k * 5, hy - 14, N);
        put(g, hx + k * 5, hy - 13, N);
      }
      if (happy) for (const k of [-4, 3]) [[k, -9], [k + 1, -10], [k + 2, -9]].forEach(([x, y]) => put(g, hx + x - (k > 0 ? 1 : 0), hy + y, C));
      else {
        eye(g, hx - 4, hy - 11, shut);
        eye(g, hx + 3, hy - 11, shut);
      }
      put(g, hx, hy - 8, N);
      if (mouth) disc(g, hx, hy - 5.5, 1.2, code("M"));
      // 腳、手（捧著東西）
      for (const k of [-1, 1]) {
        put(g, X + k * 4, Y, N);
        put(g, X + k * 3, Y, N);
      }
      if (seed) for (let j = 0; j < seed; j++) put(g, X, Y - 9 + 1 + j, S);
      for (const [x, y] of [[paw[0], paw[1]], [paw[2], paw[3]]]) {
        put(g, X + x, Y + y, N);
        if (name === "sit" || name === "yawn" || name === "love") {
          put(g, X + x, Y + y - 1, D);
          put(g, X + x + (x > 0 ? 1 : -1), Y + y - 1, D);
        } else {
          put(g, X + x + (x > 0 ? 1 : -1), Y + y, C);
          put(g, X + x, Y + y + 1, C);
        }
      }
    };
  }
}

// ===== 天竺鼠 =====

const PIG_FLOOR = 29;
const HAY_X = 15;

class GuineaPig extends CagedPet {
  /** 這次轉身轉過去了沒 */
  private turned = false;
  private phase = 0;
  private details: (() => void) | null = null;
  protected x = 18;

  protected calm() {
    return this.pose === "sleep" ? "sleep" : "sit";
  }
  protected react(what: CageCue): Act[] {
    if (what === "treat") return [{ name: "wheek", ms: 900 }, { name: "veg", ms: 4200 }, { name: "pop", ms: 620 }, { name: "pop", ms: 620 }, { name: "pop", ms: 620 }];
    if (what === "pet") return [{ name: "love", ms: 3000 }];
    if (what === "beep") return [{ name: "wheek", ms: 1500 }, { name: "wheek", ms: 1500 }];
    return [{ name: "up", ms: 500 }, { name: "wheek", ms: 1100 }, { name: "up", ms: 900 }];
  }
  protected pick(): Act {
    if (this.pose === "sleep") return this.any([["sleep", 5, 9000, 12000], ["dream", 3, 1800, 900], ["yawn", 0.8, 1200], ["turn", 1, 900]]);
    if (this.pose === "popcorn") return this.any([["pop", 6, 620], ["zoom", 2, 2200], ["sit", 2, 900, 900], ["wheek", 1, 1200]]);
    if (this.pose === "eat") {
      if (Math.abs(this.x - HAY_X) > 2) return { name: "walk", ms: 4000, to: HAY_X };
      return this.any([["hay", 7, 4200, 3000], ["sit", 1.5, 1500, 1500], ["yawn", 0.6, 1200]]);
    }
    return this.any([["sit", 5, 2400, 2600], ["walk", 3, 4000], ["scratch", 1, 1300], ["yawn", 0.8, 1200], ["wheek", 0.6, 1100], ["up", 1.5, 1300]]);
  }
  protected begin(a: Act) {
    if ((a.name === "walk" || a.name === "zoom") && a.to === undefined) a.to = this.x > 24 ? 14 + this.rand() * 6 : 28 + this.rand() * 8;
    if (a.name === "hay" || a.name === "veg") this.dir = a.name === "hay" ? -1 : 1;
    if (a.name === "wheek") this.onVoice?.("嗶嗶！");
    if (a.name === "turn") this.turned = false;
  }

  protected paint(a: Act, s: number, dt: number): number {
    clear(this.tmp);
    let wait = 90;
    let ang = 0;
    let air = 0;
    const nose = Math.sin(s * 16) > 0.5 ? -1 : 0;
    switch (a.name) {
      case "walk":
      case "zoom": {
        const fast = a.name === "zoom";
        const done = this.walkTo(a.to ?? 20, fast ? 34 : 9, dt);
        this.phase += dt * (fast ? 5 : 2.4);
        this.body(PIG_FLOOR, { stride: done ? 0 : fast ? 2.6 : 1.5, waddle: Math.sin(this.phase * TAU * 2) > 0 ? 1 : 0, nose });
        if (done) this.act.ms = 0;
        wait = 60;
        break;
      }
      case "pop": {
        // 高興得原地跳起來：身體在空中甩一下，頭和屁股往反方向踢
        const k = clamp((s - 0.1) / 0.42, 0, 1);
        air = Math.sin(k * Math.PI) * 9;
        ang = Math.sin(k * TAU) * 0.42 * this.dir;
        this.body(PIG_FLOOR, { crouch: s < 0.1 || k >= 1 ? 1 : 0, kick: k > 0 && k < 1 ? 1 : 0, headY: Math.sin(k * TAU) * 2, wide: true });
        wait = 45;
        break;
      }
      case "wheek":
        this.body(PIG_FLOOR, { headY: -2 + (Math.sin(s * 22) > 0 ? -1 : 0), mouth: Math.sin(s * 11) > -0.3 });
        wait = 60;
        break;
      case "hay":
      case "veg": {
        // 一根草從嘴巴慢慢吸進去，吃完再抽一根
        const k = frac(s / 1.4);
        this.body(PIG_FLOOR, { headY: 1 + (Math.sin(s * 24) > 0 ? 1 : 0), straw: Math.round((1 - k) * (a.name === "veg" ? 8 : 9)), veg: a.name === "veg", blink: this.blink() });
        wait = 65;
        break;
      }
      case "love":
        this.body(PIG_FLOOR, { headY: -1 + Math.round(Math.sin(s * 3)), blink: true, crouch: 0.5 });
        break;
      case "up":
        this.body(PIG_FLOOR, { headY: -3, nose, blink: this.blink() });
        break;
      case "yawn": {
        const k = Math.sin(clamp(s / 1.1, 0, 1) * Math.PI);
        this.body(PIG_FLOOR, { headY: -k * 3, mouth: k > 0.4, blink: k > 0.3 });
        break;
      }
      case "scratch":
        this.body(PIG_FLOOR, { headY: 1, headX: -1, scratch: s, blink: true });
        wait = 60;
        break;
      case "sleep":
        this.body(PIG_FLOOR + 1, { crouch: 2, headY: 2, blink: true, breath: Math.sin(s * 1.5) > 0.1 ? 1 : 0 });
        wait = 300;
        break;
      case "dream":
        // 做夢：鼻子一直動、耳朵抖、腳輕輕踢
        this.body(PIG_FLOOR + 1, { crouch: 2, headY: 2, blink: true, nose, ear: Math.sin(s * 9) > 0.2, stride: s * 1.6, waddle: 0 });
        break;
      case "turn":
        // 睡到一半換個方向：站起來、轉身、再趴下
        if (s > 0.45 && !this.turned) {
          this.turned = true;
          this.dir = this.dir > 0 ? -1 : 1;
        }
        this.body(PIG_FLOOR, { crouch: Math.abs(s - 0.45) > 0.25 ? 1 : 0, headY: 1, blink: s < 0.4 || s > 0.65, stride: s * 2 });
        break;
      default:
        this.body(PIG_FLOOR, { nose, blink: this.blink(), breath: Math.sin(s * 4) > 0.4 ? 1 : 0, ear: Math.sin(s * 1.9) > 0.94 });
        wait = 120;
    }
    if (air) {
      this.details?.();
      this.details = null;
      const up = spinOver(this.tmp, Math.round(this.x), PIG_FLOOR - 7, ang);
      const dy = Math.round(air);
      for (let y = 0; y < up.h; y++) for (let x = 0; x < up.w; x++) if (up.d[y * up.w + x]) put(this.g, x, y - dy, up.d[y * up.w + x]);
      return wait;
    }
    outline(this.tmp);
    this.details?.();
    this.details = null;
    over(this.g, this.tmp);
    return wait;
  }

  private body(
    Y: number,
    o: { stride?: number; waddle?: number; crouch?: number; kick?: number; headX?: number; headY?: number; mouth?: boolean; blink?: boolean; nose?: number; straw?: number; veg?: boolean; breath?: number; ear?: boolean; scratch?: number; wide?: boolean },
  ) {
    const g = this.tmp;
    const flip = this.dir < 0;
    const X = Math.round(this.x);
    const cx = flip ? g.w - 1 - X : X;
    const c = o.crouch ?? 0;
    const hx = Math.round(o.headX ?? 0);
    const hy = Math.round((o.headY ?? 0) + c * 0.5);
    const w = o.waddle ?? 0;
    const b = o.breath ?? 0;
    const st = o.stride ?? 0;
    const foot = (p: number, base: number, l: number) => {
      const a = (this.phase + p) * TAU;
      const kick = o.kick ? (base < 0 ? -3 : 3) : 0;
      limb(g, [[cx + base, Y - 3, 1.3], [cx + base + 1 + Math.cos(a) * st + kick, Y - Math.max(0, Math.sin(a)) * st * 0.6 + (o.kick ? -1 : 0), 1]], l);
    };
    foot(0.5, -6, D);
    foot(0, 5, D);
    oval(g, cx - 3, Y - 7 + c - w * 0.5 - b * 0.5, 9.6, 6.4 - c * 0.4 + b * 0.5, B);
    oval(g, cx + 6 + hx, Y - 7 + hy, 6.6, 5.2, B);
    oval(g, cx + 10 + hx, Y - 5.5 + hy, 3.4, 3, B);
    // 腰上的白圈、額頭到鼻子的白線
    tint(g, B, S, (x, y) => Math.abs(x - (cx - 3 + (y - (Y - 7)) * 0.25)) < 3.6);
    tint(g, B, D, (x, y) => y > Y - 3 && x < cx + 4);
    tint(g, B, S, (x, y) => x > cx + 8 + hx && y < Y - 5 + hy && y > Y - 11 + hy && x - (cx + 8 + hx) > (Y - 5 + hy - y) * 0.5);
    foot(0, -7, B);
    foot(0.5, 4, B);
    if (o.scratch !== undefined) {
      const k = Math.sin(o.scratch * 34) * 1.6;
      limb(g, [[cx - 4, Y - 3, 1.4], [cx + 1, Y - 2, 1.2], [cx + 5 + k * 0.5, Y - 6 + k, 1]], B);
    }
    if (flip) mirror(g);
    const m = (x: number) => (flip ? g.w - 1 - x : x);
    this.details = () => {
      // 耳朵：垂著的一片，畫在頭上面
      const ey = Y - 11 + hy + (o.ear ? -1 : 0);
      for (const [x, y, l] of [[3, 0, C], [4, 0, C], [5, 0, C], [2, 1, C], [3, 1, N], [4, 1, N], [5, 1, C], [2, 2, C], [3, 2, N], [4, 2, C], [3, 3, C]] as const) put(g, m(cx + x + hx), ey + y, l);
      const ex = cx + 8 + hx;
      const eyY = Y - 9 + hy;
      if (o.blink) {
        put(g, m(ex), eyY + 1, C);
        put(g, m(ex + 1), eyY + 1, C);
      } else {
        for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) put(g, m(ex + i), eyY + j, E);
        put(g, m(ex + 1), eyY, WHITE);
        if (o.wide) put(g, m(ex), eyY - 1, E);
      }
      put(g, m(cx + 13 + hx), Y - 7 + hy + (o.nose ?? 0), N);
      if (o.mouth) {
        put(g, m(cx + 11 + hx), Y - 4 + hy, code("M"));
        put(g, m(cx + 12 + hx), Y - 4 + hy, code("M"));
        put(g, m(cx + 11 + hx), Y - 3 + hy, code("T"));
      }
      for (let i = 0; i < (o.straw ?? 0); i++) {
        put(g, m(cx + 13 + hx + i), Y - 4 + hy + Math.round(i * 0.35), H);
        if (o.veg && i > 3) {
          put(g, m(cx + 13 + hx + i), Y - 5 + hy + Math.round(i * 0.35), Z7);
          put(g, m(cx + 13 + hx + i), Y - 3 + hy + Math.round(i * 0.35), H);
        }
      }
    };
  }
}

// ===== 蜜袋鼯 =====

/** 爬到最上面抓著鐵絲的地方、下面的棲木、睡袋的開口（半格） */
const PERCH_UP = { x: 25, y: 13 };
const PERCH_LOW = { x: 13, y: 23 };
const POUCH = { x: 40, y: 10 };

class Glider extends CagedPet {
  private y = PERCH_LOW.y;
  protected x = PERCH_LOW.x;
  private from = { x: 0, y: 0 };
  /** 窩在他口袋裡（不是籠子的睡袋） */
  protected dozing = false;
  protected phase = 0;
  protected details: (() => void) | null = null;

  protected calm(): string {
    return this.pose === "pouch" ? "pouch" : "sit";
  }
  private inPouch() {
    return this.act.name === "pouch" || this.act.name === "peek" || this.act.name === "nose";
  }
  private low() {
    return Math.abs(this.x - PERCH_LOW.x) < 6 && Math.abs(this.y - PERCH_LOW.y) < 4;
  }
  protected react(what: CageCue): Act[] {
    if (this.pose === "pouch") return [{ name: "nose", ms: 500 }, { name: "peek", ms: what === "treat" ? 4200 : 2800 }, { name: "nose", ms: 400 }];
    const down: Act[] = this.low() ? [] : [{ name: "leap", ms: 900 }];
    if (what === "treat") return [...down, { name: "eat", ms: 4200 }, { name: "groom", ms: 1800 }];
    if (what === "pet") return [...down, { name: "love", ms: 2600 }];
    return [...down, { name: "sit", ms: 2200 }];
  }
  protected pick(): Act {
    if (this.pose === "pouch") return this.any([["pouch", 6, 5000, 7000], ["nose", 1, 1500, 1500], ["peek", 1, 2200, 1500]]);
    if (this.inPouch()) {
      this.x = PERCH_UP.x;
      this.y = PERCH_UP.y;
      return { name: "leap", ms: 900 };
    }
    if (!this.low()) return this.any([["leap", 4, 900], ["cling", 2, 1400, 1200], ["hang", 3, 2600, 1600]]);
    if (this.pose === "eat") return this.any([["eat", 5, 3600, 2000], ["groom", 2, 2200], ["sit", 2, 1600, 1500]]);
    return this.any([["climb", 4, 2600], ["sit", 2, 1400, 1600], ["groom", 1, 1800]]);
  }
  protected begin(a: Act) {
    this.from = { x: this.x, y: this.y };
    if (a.name === "leap") this.from = { x: PERCH_UP.x, y: PERCH_UP.y };
    if (a.name === "climb") this.phase = 0;
  }

  protected paint(a: Act, s: number, dt: number): number {
    clear(this.tmp);
    let wait = 90;
    const k = clamp(s / (a.ms / 1000), 0, 1);
    switch (a.name) {
      case "pouch":
        this.tail(POUCH.x + 4, POUCH.y + 7, s, 0.7, 6);
        wait = 260;
        break;
      case "nose":
      case "doze":
      case "peek": {
        // 從睡袋探頭出來：只露出開口上面的部分
        // （在他口袋裡打瞌睡的時候一直露出半顆頭，慢慢點頭）
        const low = this.dozing ? 7 : 1;
        const up =
          a.name === "doze" ? low + (Math.sin(s * 1.6) > 0 ? 1 : 0) : a.name === "nose" ? 2 + (Math.sin(s * 9) > 0 ? 1 : 0) : Math.round((this.dozing ? 2 : 6) * ease(clamp(s / 0.35, 0, 1)) * ease(clamp((a.ms / 1000 - s) / 0.35, 0, 1))) + low;
        this.head(POUCH.x + Math.round(Math.sin(s * 1.6) * (a.name === "peek" ? 1.4 : 0)), POUCH.y + 9 - up, { blink: a.name === "doze" || (a.name === "peek" && this.blink()), nose: Math.sin(s * 13) > 0.4 });
        outline(this.tmp);
        this.details?.();
        for (let y = POUCH.y + 1; y < this.tmp.h; y++) this.tmp.d.fill(0, y * this.tmp.w, (y + 1) * this.tmp.w);
        over(this.g, this.tmp);
        this.details = null;
        // 口袋的邊
        if (this.dozing) for (let x = -5; x <= 5; x++) put(this.g, POUCH.x + x, POUCH.y + 1, code("o"));
        return a.name === "doze" ? 200 : 80;
      }
      case "climb": {
        // 沿著鐵絲往上爬：頭一直朝上，四隻手腳輪流抓，走一步停一下
        const path = [{ x: PERCH_LOW.x, y: PERCH_LOW.y - 3 }, { x: 13, y: 15 }, { x: 19, y: 12 }, PERCH_UP];
        const p = clamp(k + Math.sin(k * TAU * 4) * 0.025, 0, 1) * (path.length - 1);
        const i = Math.min(path.length - 2, Math.floor(p));
        const nx = mix(path[i].x, path[i + 1].x, p - i);
        const ny = mix(path[i].y, path[i + 1].y, p - i);
        this.phase += Math.hypot(nx - this.x, ny - this.y) / 6;
        const lean = clamp((nx - this.x) * 0.5, -0.5, 0.5);
        this.x = nx;
        this.y = ny;
        this.topView(nx, ny, -Math.PI / 2 + lean, 0.12, s);
        wait = 55;
        break;
      }
      case "cling":
        this.x = PERCH_UP.x;
        this.y = PERCH_UP.y;
        this.topView(PERCH_UP.x, PERCH_UP.y, -Math.PI / 2 + Math.round(Math.sin(s * 2.4)) * 0.16, 0.12, s);
        wait = 90;
        break;
      case "leap": {
        // 從上面跳出去，張開皮膜滑到下面，落地前收起來
        const crouch = s < 0.16;
        const u = clamp((s - 0.16) / 0.62, 0, 1);
        this.x = mix(this.from.x, PERCH_LOW.x, u);
        this.y = mix(this.from.y, PERCH_LOW.y - 4, u * u * 0.55 + u * 0.45) - Math.sin(u * Math.PI) * 2;
        if (crouch) this.topView(this.x, this.y + 1, -Math.PI / 2 - (s / 0.16) * 0.5, 0.12, s);
        else if (u >= 1) {
          this.y = PERCH_LOW.y;
          this.sit(PERCH_LOW.x, PERCH_LOW.y, { crouch: s < 0.86 ? 2 : 1, s });
        } else this.topView(this.x, this.y, Math.PI - 0.5 + (1 - clamp(u * 4, 0, 1)) * 0.9, Math.sin(clamp(u * 1.3, 0, 1) * Math.PI) * 0.65 + 0.35, s);
        wait = 40;
        break;
      }
      case "hang": {
        // 後腳勾著籠頂倒掛，晃來晃去看你：先照坐著畫，再上下翻
        const base = 22;
        this.sit(PERCH_UP.x, base, { s, blink: this.blink(), noTail: true });
        outline(this.tmp);
        this.details?.();
        this.details = null;
        const t = this.tmp;
        const sway = Math.sin(s * 2.6) * 2.4;
        clear(this.g);
        const back = grid(t.w, t.h);
        limb(back, [[PERCH_UP.x + 4, 5, 1.3], [PERCH_UP.x + 7 + sway * 0.4, 10, 1.4], [PERCH_UP.x + 7 + sway, 16, 1.1], [PERCH_UP.x + 6 + sway * 1.5, 20, 0.8]], (d) => (d > 9 ? S : B));
        outline(back);
        over(this.g, back);
        for (let y = 0; y < t.h; y++) {
          const to = base + 3 - y;
          const dx = Math.round((sway * 0.5 * to) / 16);
          for (let x = 0; x < t.w; x++) if (t.d[y * t.w + x]) put(this.g, x + dx, to, t.d[y * t.w + x]);
        }
        return 60;
      }
      default: {
        this.x = PERCH_LOW.x;
        this.y = PERCH_LOW.y;
        this.sit(PERCH_LOW.x, PERCH_LOW.y, { s, eat: a.name === "eat", groom: a.name === "groom", love: a.name === "love", blink: this.blink() });
        wait = a.name === "sit" ? 110 : 75;
      }
    }
    void dt;
    outline(this.tmp);
    this.details?.();
    this.details = null;
    over(this.g, this.tmp);
    return wait;
  }

  /** 長尾巴：慢慢甩 */
  private tail(x: number, y: number, s: number, k = 1, len = 12) {
    const a = Math.sin(s * 2.1) * 2.6 * k;
    limb(this.tmp, [[x, y, 1.3], [x + 1 + a * 0.3, y + len * 0.4, 1.4], [x + 1 + a, y + len * 0.75, 1.2], [x + a * 1.7, y + len, 0.8]], (d) => (d > len * 0.62 ? S : B));
  }

  /** 正面的頭：大眼睛、額頭一條黑線 */
  private head(X: number, Y: number, o: { blink?: boolean; nose?: boolean; tilt?: number }) {
    const g = this.tmp;
    for (const k of [-1, 1]) oval(g, X + k * 5.6, Y - 5.4, 2.5, 3, B);
    oval(g, X, Y, 6.6, 5, B);
    oval(g, X, Y + 3, 3.4, 2.2, W_);
    this.details = () => {
      for (const k of [-1, 1]) {
        put(g, X + k * 6, Y - 6, N);
        put(g, X + k * 6, Y - 5, N);
        put(g, X + k * 5, Y - 5, N);
      }
      for (let y = Y - 5; y < Y; y++) put(g, X, y, S);
      put(g, X - 1, Y - 5, S);
      put(g, X + 1, Y - 5, S);
      eye(g, X - 5, Y - 2, !!o.blink, true);
      eye(g, X + 4, Y - 2, !!o.blink, true);
      put(g, X, Y + 1 + (o.nose ? -1 : 0), N);
    };
  }

  /** 蹲在棲木上（正面） */
  private sit(x: number, y: number, o: { s: number; crouch?: number; eat?: boolean; groom?: boolean; love?: boolean; blink?: boolean; noTail?: boolean }) {
    const g = this.tmp;
    const X = Math.round(x);
    const Y = Math.round(y);
    const c = o.crouch ?? 0;
    if (!o.noTail) this.tail(X + 3, Y - 1, o.s);
    const breath = Math.sin(o.s * 6) > 0.4 ? 1 : 0;
    oval(g, X, Y - 4 + c * 0.5, 5.2, 4.4 - c * 0.4, B);
    oval(g, X, Y - 3.4 + c * 0.5, 2.8, 3.2 - c * 0.4, W_);
    let hx = 0;
    let hy = -breath + c;
    if (o.eat) hy = Math.sin(o.s * 24) > 0 ? 1 : 0;
    if (o.groom) {
      hx = Math.sin(o.s * 3) > 0 ? 1 : -1;
      hy = 1;
    }
    if (o.love) hx = Math.round(Math.sin(o.s * 4) * 1.5);
    if (!o.eat && !o.groom && !o.love && !c) hx = Math.round(Math.sin(o.s * 0.9) * 1.6);
    this.head(X + hx, Y - 11 + hy, { blink: o.blink || o.groom || o.love, nose: Math.sin(o.s * 13) > 0.5 });
    const face = this.details;
    this.details = () => {
      face?.();
      const paw = o.groom ? -9 + Math.round(frac(o.s * 2.4) * 4) : -5;
      if (o.eat) {
        // 抱著一條麵包蟲，越吃越短
        const n = Math.max(1, 5 - Math.floor(o.s / 0.8));
        for (let i = 0; i < n; i++) put(g, X - 2 + i, Y - 6 + (i % 2), Z8);
      }
      for (const k of [-1, 1]) {
        put(g, X + k * (o.groom ? 3 : 2) + (o.groom ? hx : 0), Y + paw, N);
        put(g, X + k * (o.groom ? 4 : 3) + (o.groom ? hx : 0), Y + paw, C);
        put(g, X + k * 3, Y, N);
        put(g, X + k * 2, Y, N);
      }
    };
  }

  /** 從背後看（爬籠子、滑翔）：ang = 頭朝哪，spread = 皮膜張多開 */
  private topView(x: number, y: number, ang: number, spread: number, s: number) {
    const g = this.tmp;
    const cos = Math.cos(ang);
    const sin = Math.sin(ang);
    const at = (f: number, l: number): [number, number] => [x + cos * f - sin * l, y + sin * f + cos * l];
    const step = Math.sin(this.phase * TAU) * 1.6 * (1 - spread);
    const reach = 5.2 + spread * 4.4;
    const hands = [at(4 + spread * 1.5 + step, -reach), at(4 + spread * 1.5 - step, reach), at(-4 - spread * 2 - step, reach * 0.95), at(-4 - spread * 2 + step, -reach * 0.95)];
    // 尾巴
    const sway = Math.sin(s * 7) * 1.5;
    limb(g, [[...at(-5, 0), 1.3], [...at(-10, sway * 0.5), 1.4], [...at(-15, sway), 0.9]], (d) => (d > 6.5 ? S : B));
    // 皮膜：手腳之間撐開的一片
    if (spread > 0.4) {
      for (let py = 0; py < g.h; py++)
        for (let px = 0; px < g.w; px++) {
          let inside = true;
          for (let i = 0; i < 4 && inside; i++) {
            const [ax, ay] = hands[i];
            const [bx, by] = hands[(i + 1) % 4];
            if ((bx - ax) * (py - ay) - (by - ay) * (px - ax) < 0) inside = false;
          }
          if (inside) g.d[py * g.w + px] = D;
        }
      tint(g, D, W_, (px, py) => get(g, px - 1, py) === 0 || get(g, px + 1, py) === 0);
    }
    for (const [i, h] of hands.entries()) limb(g, [[...at(i < 2 ? 3 : -3, i === 0 || i === 3 ? -2 : 2), 1.2], [h[0], h[1], 0.9]], B);
    limb(g, [[...at(-4, 0), 3], [...at(3, 0), 3.2]], B);
    disc(g, ...at(7, 0), 3.6, B);
    for (const l of [-1, 1]) disc(g, ...at(7.4, l * 3.8), 1.6, B);
    this.details = () => {
      for (let f = -5; f <= 9; f += 0.5) {
        const [px, py] = at(f, 0);
        put(g, Math.round(px), Math.round(py), S);
      }
      for (const l of [-1, 1]) {
        const [px, py] = at(8, l * 2);
        put(g, Math.round(px), Math.round(py), E);
      }
      for (const h of hands) put(g, Math.round(h[0]), Math.round(h[1]), N);
      const [nx, ny] = at(10.5, 0);
      put(g, Math.round(nx), Math.round(ny), N);
    };
  }
}

/** 跑到他身上的蜜袋鼯：晚上蹲在肩上東張西望，白天窩在口袋裡睡，偶爾探頭 */
export class GliderRider extends Glider {
  /** 畫布上的哪一點要對到他身上（半格）：肩膀＝腳底，口袋＝開口 */
  readonly at: { x: number; y: number };
  constructor(
    readonly where: "shoulder" | "pocket",
    rand?: () => number,
  ) {
    super(rand);
    this.at = where === "shoulder" ? PERCH_LOW : POUCH;
    this.pose = where === "shoulder" ? "sit" : "pouch";
    this.dozing = where === "pocket";
  }
  protected override pick(): Act {
    if (this.where === "shoulder") return this.any([["sit", 6, 2500, 3500], ["groom", 2, 1800, 800], ["love", 0.8, 1800]]);
    return this.any([["doze", 4, 4000, 6000], ["peek", 2, 2400, 1800]]);
  }
  protected override calm() {
    return this.where === "shoulder" ? "sit" : "doze";
  }
}

// ===== 蛇 =====

const SNAKE_LEN = 46;
/** 樹枝的兩端（半格） */
const BRANCH = [{ x: 17, y: 23 }, { x: 35, y: 13 }];

class Snake extends CagedPet {
  /** 頭走過的路：身體就跟在後面，所以怎麼轉彎都是連著的 */
  private trail: { x: number; y: number }[] = [];
  private path: { x: number; y: number }[] = [];
  private flick = 0;
  private where: "coil" | "ground" | "branch" = "coil";
  private wide = 0;

  constructor(rand?: () => number) {
    super(rand);
    this.trail = this.coilPath();
  }
  protected calm() {
    return "rest";
  }
  protected react(what: CageCue): Act[] {
    if (what === "pet") return [{ name: "look", ms: 1200 }, { name: "taste", ms: 1600 }, { name: "look", ms: 1600 }];
    if (what === "treat") return [{ name: "look", ms: 900 }, { name: "strike", ms: 700 }, { name: "gulp", ms: 2600 }];
    return [{ name: "look", ms: 700 }, { name: "taste", ms: 1800 }];
  }
  protected pick(): Act {
    if (this.pose === "coil") {
      if (this.where !== "coil") return { name: "coil", ms: 60000 };
      return this.any([["rest", 7, 5000, 7000], ["taste", 2, 1500], ["look", 1, 2500]]);
    }
    if (this.where === "coil") return { name: "ground", ms: 60000 };
    return this.any([["taste", 2, 1400], ["rest", 2, 2500, 3500], [this.where === "branch" ? "ground" : "branch", 3, 60000], ["ground", 1.5, 60000]]);
  }
  protected begin(a: Act) {
    const head = this.trail[this.trail.length - 1];
    if (a.name === "coil") {
      this.path = [...this.wave(head, { x: 9, y: 31 }), ...this.coilPath()];
      this.where = "coil";
    } else if (a.name === "ground") {
      const right = head.x < 24;
      this.path = this.wave(head, { x: right ? 44 : 7, y: 30 + this.rand() * 2 });
      this.where = "ground";
    } else if (a.name === "branch") {
      const foot = { x: BRANCH[0].x - 2, y: 30 };
      this.path = [...this.wave(head, foot), { x: BRANCH[0].x - 1, y: 26 }, ...this.wave({ x: BRANCH[0].x, y: BRANCH[0].y - 2 }, { x: BRANCH[1].x + 2, y: BRANCH[1].y - 2 }, 1)];
      this.where = "branch";
    }
  }

  /** 盤起來：從外圈繞進去，一圈比一圈小、比一圈高 */
  private coilPath() {
    const out: { x: number; y: number }[] = [];
    const turns = 2.35;
    for (let i = 0; i <= 90; i++) {
      const t = i / 90;
      const a = Math.PI * 0.9 + t * turns * TAU;
      out.push({ x: 17 + Math.cos(a) * mix(10, 3.4, t), y: 30 - t * 5.6 + Math.sin(a) * mix(3, 1.4, t) });
    }
    return out;
  }
  /** 彎彎曲曲爬過去 */
  private wave(a: { x: number; y: number }, b: { x: number; y: number }, amp = 1.7) {
    const d = Math.hypot(b.x - a.x, b.y - a.y);
    const n = Math.max(2, Math.round(d));
    const nx = -(b.y - a.y) / (d || 1);
    const ny = (b.x - a.x) / (d || 1);
    return Array.from({ length: n }, (_, i) => {
      const t = (i + 1) / n;
      const w = Math.sin(t * d * 0.42) * amp * Math.min(1, t * 4, (1 - t) * 4 + 0.15);
      return { x: a.x + (b.x - a.x) * t + nx * w, y: a.y + (b.y - a.y) * t + ny * w };
    });
  }

  /** 頭往前走 dist，把走過的路留下來 */
  private advance(dist: number): boolean {
    let head = this.trail[this.trail.length - 1];
    while (dist > 0 && this.path.length) {
      const p = this.path[0];
      const d = Math.hypot(p.x - head.x, p.y - head.y);
      if (d <= dist) {
        this.path.shift();
        dist -= d;
        if (d > 0.05) this.trail.push((head = p));
      } else {
        head = { x: head.x + ((p.x - head.x) * dist) / d, y: head.y + ((p.y - head.y) * dist) / d };
        this.trail.push(head);
        dist = 0;
      }
    }
    if (this.trail.length > 600) this.trail.splice(0, this.trail.length - 500);
    return !this.path.length;
  }

  protected paint(a: Act, s: number, dt: number): number {
    let wait = 90;
    let hx = 0;
    let hy = 0;
    let tongue = 0;
    let gape = false;
    const moving = a.name === "coil" || a.name === "ground" || a.name === "branch";
    if (moving) {
      // 一段快一段慢，像在推著走
      if (this.advance((a.name === "branch" ? 8 : 11) * (0.7 + 0.5 * Math.sin(s * 3.2)) * dt)) this.act.ms = 0;
      tongue = frac(s / 1.3) < 0.25 ? 1 + Math.round(Math.sin(s * 40) * 0.5 + 0.5) : 0;
      wait = 60;
    } else if (a.name === "taste") {
      tongue = frac(s * 1.4) < 0.55 ? 2 + (Math.sin(s * 44) > 0 ? 1 : 0) : 0;
      hy = -1;
      wait = 60;
    } else if (a.name === "look") {
      const k = ease(clamp(s / 0.4, 0, 1)) * ease(clamp((a.ms / 1000 - s) / 0.3, 0, 1));
      hy = -Math.round(k * 4);
      hx = Math.round(Math.sin(s * 2.2) * 2 * k);
      tongue = frac(s / 0.9) < 0.3 ? 2 : 0;
      wait = 70;
    } else if (a.name === "strike") {
      const k = s < 0.35 ? -ease(s / 0.35) * 0.5 : Math.max(0, 1 - (s - 0.35) / 0.3);
      hx = Math.round(k * 7);
      hy = -Math.round(2 + k * 2);
      gape = s > 0.35 && s < 0.5;
      wait = 40;
    } else if (a.name === "gulp") {
      hy = -2 + Math.round(Math.sin(s * 5));
      wait = 80;
    } else {
      this.flick = Math.sin(s * 1.6) > 0.3 ? 1 : 0;
      tongue = frac(s / 4.7) < 0.05 ? 2 : 0;
      wait = tongue ? 80 : 220;
    }
    this.wide = a.name === "gulp" ? 6 + s * 9 : 0;
    this.draw(hx, hy, tongue, gape, a.name === "rest" && this.pose === "coil" && frac(s / 9) > 0.35);
    return wait;
  }

  private draw(hx: number, hy: number, tongue: number, gape: boolean, sleepy: boolean) {
    const g = this.g;
    // 從頭往回量，每 0.6 格取一點
    const pts: { x: number; y: number; d: number }[] = [];
    const tr = this.trail;
    let d = 0;
    let next = 0;
    for (let i = tr.length - 1; i > 0 && d < SNAKE_LEN; i--) {
      const seg = Math.hypot(tr[i].x - tr[i - 1].x, tr[i].y - tr[i - 1].y);
      while (next <= d + seg && next < SNAKE_LEN) {
        const f = seg ? (next - d) / seg : 0;
        pts.push({ x: tr[i].x + (tr[i - 1].x - tr[i].x) * f, y: tr[i].y + (tr[i - 1].y - tr[i].y) * f, d: next });
        next += 0.6;
      }
      d += seg;
    }
    // 頭抬起來的時候，脖子跟著慢慢彎上去
    for (const p of pts) {
      const k = clamp(1 - p.d / 9, 0, 1);
      p.x += hx * k * k * 1;
      p.y += hy * k;
    }
    const radius = (at: number) => {
      const base = at < 4 ? 1.7 : at > SNAKE_LEN - 16 ? mix(0.5, 2.2, (SNAKE_LEN - at) / 16) : 2.2;
      // 吞下去的那一口慢慢往後移
      const bulge = this.wide && Math.abs(at - this.wide) < 3 ? 1 - Math.abs(at - this.wide) / 3 : 0;
      return base + bulge * 1.3 + (this.flick && at > 8 && at < 26 ? 0.25 : 0);
    };
    // 從尾巴畫到頭：每一段先畫外框再把前面幾段的顏色補回來，疊在上面的那圈才有線
    for (let i = pts.length - 1; i >= 0; i--) {
      const p = pts[i];
      disc(g, p.x, p.y, radius(p.d) + 1, code("o"));
      for (let k = Math.min(pts.length - 1, i + 5); k >= i; k--) {
        const q = pts[k];
        const band = frac(q.d / 6.4) < 0.42;
        disc(g, q.x, q.y, radius(q.d), band ? S : B);
        // 肚子那側亮一點
        if (radius(q.d) > 1.6) put(g, Math.round(q.x), Math.round(q.y + radius(q.d) - 0.4), W_);
      }
    }
    const head = pts[0];
    if (!head) return;
    const neck = pts[Math.min(pts.length - 1, 5)];
    // 頭只分左右（轉太斜像素會糊）
    const dir = head.x + (hx ? 0 : 0) >= neck.x - 0.4 ? 1 : -1;
    const X = Math.round(head.x);
    const Y = Math.round(head.y);
    disc(g, X + dir, Y - 0.5, 3.8, code("o"), { ry: 3.2 });
    disc(g, X + dir, Y - 0.5, 2.8, B, { ry: 2.2 });
    for (let i = 0; i < 3; i++) put(g, X + dir * i, Y + 1, W_);
    if (sleepy) put(g, X + dir * 2, Y - 1, C);
    else {
      put(g, X + dir * 2, Y - 2, E);
      put(g, X + dir * 2, Y - 1, E);
      put(g, X + dir, Y - 2, WHITE);
    }
    if (gape) disc(g, X + dir * 4, Y + 0.5, 1.4, code("M"));
    for (let i = 0; i < tongue; i++) put(g, X + dir * (5 + i), Y + (i === 2 ? 1 : 0), code("t"));
    if (tongue === 3) put(g, X + dir * 7, Y - 1, code("t"));
  }
}

export function makeCaged(species: CagedSpecies, rand?: () => number): CagedPet {
  if (species === "hamster") return new Hamster(rand);
  if (species === "guineaPig") return new GuineaPig(rand);
  if (species === "glider") return new Glider(rand);
  return new Snake(rand);
}
