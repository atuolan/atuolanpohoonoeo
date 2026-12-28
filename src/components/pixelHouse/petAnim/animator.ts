/**
 * 一隻動物的動畫控制：外面只說「要坐著」「要走路」「打個呵欠」「有人在摸頭」，
 * 這裡自己排過場、眨眼、呼吸、挑小動作、讓眼睛追著東西看，算出現在是什麼姿勢。
 *
 * 不碰畫面、沒有自己的計時器：step(現在幾毫秒) 算一格，回傳多久之後才需要算下一格
 * （睡著時半秒才一格，走路時一秒十幾格），由外面共用的計時器叫。
 */
import { clipMs, frac, gaitPose, makeClips, mix, plus, resolve, sample, strideLen, type Clip, type ClipName, type Gait, type Kind, type Traits } from "./clips";
import type { Pose, PosePatch, Rig } from "./rig";

export type Posture = "stand" | "sit" | "loaf" | "sleep" | "belly" | "eat" | "hang" | "move";

/** 摸到哪裡 */
export type Region = "ears" | "head" | "chin" | "back" | "belly" | "paw" | "tail";

export interface Touch {
  region: Region;
  /** 手指在牠的左邊還是右邊（-1～1） */
  side: number;
}

/** 過場怎麼接：從一種姿勢到另一種要先播哪幾段 */
const EDGES: Partial<Record<Posture, Partial<Record<Posture, ClipName[]>>>> = {
  stand: { sit: ["sitDown", "sitLand"], loaf: ["lieDown"], eat: ["eatIn"], move: [], hang: [] },
  sit: { stand: ["sitRise", "standUp"] },
  loaf: { stand: ["loafUp"], sleep: ["dozeOff", "sleepIn"], belly: ["rollIn", "bellyLand"] },
  sleep: { loaf: ["wakeOut", "wakeUp"] },
  belly: { loaf: ["bellyOut", "rollUp"] },
  eat: { stand: ["eatOut"] },
  move: { stand: [] },
  hang: { stand: ["land"] },
};

function route(from: Posture, to: Posture): Posture[] {
  const prev = new Map<Posture, Posture | null>([[from, null]]);
  const q: Posture[] = [from];
  while (q.length) {
    const p = q.shift()!;
    if (p === to) break;
    for (const n of Object.keys(EDGES[p] ?? {}) as Posture[]) {
      if (prev.has(n) || (n === "hang" && to !== "hang") || (n === "move" && to !== "move")) continue;
      prev.set(n, p);
      q.push(n);
    }
  }
  const out: Posture[] = [];
  for (let p: Posture | null = to; p && p !== from; p = prev.get(p) ?? null) out.unshift(p);
  return out;
}

/** 平常自己會做的小動作：姿勢 → 動作 → 機會。同一個不會連著做兩次 */
const IDLES: Record<Kind, Partial<Record<Posture, Partial<Record<ClipName, number>>>>> = {
  cat: {
    sit: { lookAround: 3, groom: 3, swish: 3, earFlick: 3, earFlickL: 2, slowBlink: 2, yawn: 1, scratch: 1, meow: 0.7, tilt: 0.6, sneeze: 0.2 },
    stand: { sniff: 2, stretch: 1, swishStand: 1 },
    loaf: { loafLook: 3, loafYawn: 1 },
    sleep: { dream: 1 },
    belly: { bellyBat: 1 },
  },
  dog: {
    sit: { lookAround: 3, tilt: 2.4, pant: 3, earFlick: 2, earFlickL: 2, scratch: 1.6, yawn: 1, bark: 0.6, sneeze: 0.4 },
    stand: { sniff: 3, shake: 1, playBow: 1, stretch: 1, spin: 0.4 },
    loaf: { loafLook: 3, loafYawn: 1 },
    sleep: { dream: 1 },
    belly: { bellyBat: 1 },
  },
  ferret: {
    sit: { earFlick: 2, yawn: 1, sneeze: 0.8, tilt: 1 },
    stand: { sniff: 4, periscope: 3, shake: 1, stretch: 1 },
    loaf: { loafLook: 2, loafYawn: 1 },
    sleep: { dream: 1 },
    belly: { bellyBat: 1 },
  },
};

/** 玩得正開心：一個接一個 */
const FUN: Record<Kind, Partial<Record<ClipName, number>>> = {
  cat: { pounce: 3, hop: 2, spin: 1, swishStand: 1, sniff: 1 },
  dog: { playBow: 3, spin: 2, hop: 3, shake: 1, sniff: 1 },
  ferret: { warDance: 5, hop: 2, pounce: 1, periscope: 1 },
};

/** 每種姿勢多久自己動一下（毫秒，最短～最長） */
const IDLE_GAP: Record<Posture, [number, number]> = {
  sit: [2200, 6500],
  stand: [1500, 4200],
  loaf: [4000, 9000],
  sleep: [6000, 16000],
  belly: [600, 1800],
  eat: [1e9, 1e9],
  hang: [1e9, 1e9],
  move: [1e9, 1e9],
};

export interface Mood {
  /** 開心 0～1（尾巴搖多快、會不會吐舌頭） */
  joy: number;
  /** 想睡 0～1（打呵欠、打瞌睡變多） */
  sleepy: number;
  /** 餓（會叫） */
  hungry: boolean;
  /** 沒精神、生病：小動作很少，頭低低的 */
  listless: boolean;
}

const BLINK: [number, "half" | "shut"][] = [[55, "half"], [140, "shut"], [200, "half"]];

/** 這個動作要在什麼姿勢做 */
export function postureOf(name: ClipName, clip: Clip): Posture {
  if (name === "loafLook" || name === "loafYawn") return "loaf";
  return clip.view === "sit" ? "sit" : clip.view === "lie" ? "sleep" : clip.view === "belly" ? "belly" : clip.view === "eat" ? "eat" : "stand";
}

interface Item {
  name: ClipName;
  clip: Clip;
  /** 播完變成什麼姿勢 */
  to: Posture;
  /** 什麼時候開始（-1 = 還沒輪到） */
  start: number;
  /** 過場，還是小動作 */
  trans: boolean;
}

/** 轉身要多久 */
const TURN_MS = { side: 150, sit: 260 };

export class PetAnimator {
  readonly clips: ReturnType<typeof makeClips>;
  posture: Posture = "sit";
  gait: Gait = "walk";
  mood: Mood = { joy: 0.4, sleepy: 0, hungry: false, listless: false };
  /** 看哪裡：左右 -1～1（1 = 畫面右邊）、上下 -1（上）～1（下）；null = 不特別看 */
  look: { x: number; y: number } | null = null;
  touch: Touch | null = null;
  /** 嘴裡叼著球 */
  carrying = false;
  /** 自己挑小動作（外面在指揮的時候關掉） */
  idle = true;
  /** 玩得正開心：小動作換成又跑又跳，一個接一個 */
  fun = false;
  /** 多久做一次小動作：乘幾倍（很久沒人理牠、「少走動」時放慢，省電） */
  slow = 1;
  /** 系統設定「減少動態」：只留走路和換姿勢，其他都不動 */
  still = false;
  /** 播到某個動作時通知外面（叫一聲冒對話框、打噴嚏…） */
  onCue: ((name: ClipName) => void) | null = null;

  private queue: Item[] = [];
  private last: Pose | null = null;
  private from: Pose | null = null;
  private fromAt = 0;
  private fromMs = 130;
  private now = 0;
  private lastAt = 0;
  private phase = 0;
  /** 速度（圖的格／秒）：從 v0 在 rampMs 裡變成 v1 */
  private v0 = 0;
  private v1 = 0;
  private rampAt = 0;
  private rampMs = 0;
  private blinkAt = 0;
  private idleAt = 0;
  private recent: string[] = [];
  private lx = 0;
  private ly = 0;
  private touchK = 0;
  private lastTouch: Touch | null = null;
  /** 面向：1 = 右 */
  private dir: 1 | -1 = 1;
  private turnTo: 1 | -1 = 1;
  private turnAt = -1;
  /** 被抱著：往旁邊盪（格）和盪的速度、往下拉長多少 */
  private swing = 0;
  private swingV = 0;
  private drag = 0;
  /** 待在這裡時會輪流換的姿勢 */
  private shifts: [Posture, number][] = [];
  private shiftAt = 0;

  constructor(
    readonly rig: Rig,
    readonly traits: Traits,
    private rand: () => number = Math.random,
  ) {
    this.clips = makeClips(traits);
  }

  get facing(): 1 | -1 {
    return this.turnTo;
  }

  /** 直接變成這個姿勢（剛打開畫面、切回來的時候，不播過場） */
  set(posture: Posture, facing: 1 | -1 = this.turnTo) {
    this.queue = [];
    this.shifts = [];
    this.posture = posture;
    this.last = this.from = null;
    this.idleAt = 0;
    this.dir = this.turnTo = facing;
    this.turnAt = -1;
  }

  /** 正在播的動作（沒有就是 null） */
  get playing(): ClipName | null {
    return this.queue[0]?.name ?? null;
  }

  /** 排完之後會是什麼姿勢 */
  get goal(): Posture {
    return this.queue.length ? this.queue[this.queue.length - 1].to : this.posture;
  }

  /** 轉身：頭先轉、身體跟上 */
  face(dir: 1 | -1, now: number) {
    if (dir === this.turnTo) return;
    this.turnTo = dir;
    if (this.still || this.posture === "sleep" || this.posture === "belly" || this.posture === "hang") {
      this.dir = dir;
      this.turnAt = -1;
    } else this.turnAt = now;
  }

  /** 走路的速度（圖的格／秒）；rampMs = 花多久變成這個速度 */
  setSpeed(from: number, to: number, rampMs: number, now: number) {
    this.v0 = from;
    this.v1 = to;
    this.rampAt = now;
    this.rampMs = rampMs;
  }

  private speedAt(now: number): number {
    const u = this.rampMs > 0 ? Math.min(1, Math.max(0, (now - this.rampAt) / this.rampMs)) : 1;
    return this.v0 + (this.v1 - this.v0) * u;
  }

  /** 換姿勢：自動接上過場。回傳過場要多久（毫秒），走路要等這麼久才開始移動 */
  want(to: Posture, now: number): number {
    this.shifts = [];
    return this.go(to, now);
  }

  /** 待在這裡：手邊的做完之後換成第一個姿勢，之後照機會輪流換 */
  settle(list: [Posture, number][], now: number): number {
    const ms = this.go(list[0][0], now, true);
    this.shifts = list;
    this.shiftAt = now + ms + this.gap(14_000, 32_000);
    return ms;
  }

  private gap(lo: number, hi: number): number {
    return (lo + (hi - lo) * this.rand()) * this.slow;
  }

  /** after = 等排著的都做完再換；不是的話馬上換（小動作不等它做完） */
  private go(to: Posture, now: number, after = false): number {
    this.now = now;
    this.catchUp(now);
    if (after && this.queue.length) {
      this.route(to);
      return this.left();
    }
    if (this.queue.length && this.queue[0].trans && this.goal === to) return this.left();
    if (!this.queue.length && this.posture === to) return 0;
    // 本來就是這個姿勢，只是在做小動作：讓牠做完
    if (this.posture === to && this.goal === to) return 0;
    // 過場已經做到後半（換了一種畫面）就讓它做完再接；其他的直接接下去（漸變過去）
    const cur = this.queue[0];
    if (cur?.trans && cur.to !== this.posture) this.queue = [cur];
    else if (cur) {
      this.queue = [];
      this.blend(130);
    }
    this.route(to);
    return this.left();
  }

  /** 把過場接在後面 */
  private route(to: Posture) {
    for (const p of route(this.goal, to)) {
      const names = EDGES[this.goal]?.[p] ?? [];
      if (this.still) {
        this.queue = [];
        this.become(p);
        continue;
      }
      if (!names.length) {
        if (this.queue.length) this.queue[this.queue.length - 1].to = p;
        else this.become(p);
        continue;
      }
      names.forEach((n, i) => this.push(n, i === names.length - 1 ? p : this.goal, true));
    }
  }

  /** 做一個動作：姿勢不對會先換姿勢。回傳全部做完要多久 */
  perform(name: ClipName, now: number): number {
    const clip = this.clips[name] as Clip | undefined;
    if (!clip || this.still) return 0;
    this.now = now;
    this.catchUp(now);
    if (this.queue[0] && !this.queue[0].trans) this.queue = [];
    const need = postureOf(name, clip);
    if (this.goal !== need) this.go(need, now);
    this.push(name, need, false);
    return this.left();
  }

  /** 接在後面再做一個 */
  then(name: ClipName): number {
    const clip = this.clips[name] as Clip | undefined;
    if (!clip || this.still) return this.left();
    const need = postureOf(name, clip);
    this.route(need);
    this.push(name, need, false);
    return this.left();
  }

  private push(name: ClipName, to: Posture, trans: boolean) {
    const clip = this.clips[name] as Clip;
    if (!this.queue.length) this.blend(110);
    this.queue.push({ name, clip, to, trans, start: this.queue.length ? -1 : this.now });
    if (this.queue.length === 1) this.onCue?.(name);
  }

  private left(): number {
    let ms = 0;
    this.queue.forEach((q, i) => (ms += clipMs(q.clip) - (i === 0 && q.start >= 0 ? this.now - q.start : 0)));
    return Math.max(0, ms);
  }

  /** 播完的往下接 */
  private catchUp(now: number) {
    while (this.queue.length) {
      const q = this.queue[0];
      if (q.start < 0) q.start = now;
      const end = q.start + clipMs(q.clip);
      if (now < end) break;
      this.queue.shift();
      if (q.to !== this.posture) {
        this.posture = q.to;
        this.idleAt = 0;
      }
      if (this.queue[0]) {
        this.queue[0].start = end;
        this.onCue?.(this.queue[0].name);
      } else this.blend(110, end);
    }
  }

  private become(p: Posture) {
    if (p === this.posture) return;
    this.blend(p === "move" || this.posture === "move" ? 150 : 110);
    this.posture = p;
    this.idleAt = 0;
  }

  private blend(ms: number, at = this.now) {
    this.from = this.last;
    this.fromAt = at;
    this.fromMs = ms;
  }

  // ===== 抱起來 =====

  /** 被抓起來：不管在做什麼，馬上懸空 */
  grab(now: number) {
    this.now = now;
    this.queue = [];
    this.shifts = [];
    this.touch = null;
    this.look = null;
    this.posture = "hang";
    this.from = null;
    this.swing = 0;
    this.swingV = 0;
    this.drag = 2.5;
    if (this.turnAt >= 0) {
      this.dir = this.turnTo;
      this.turnAt = -1;
    }
  }

  /** 抱著移動：手往右，身體慢半拍往左盪；往上拉會變長 */
  pull(dx: number, dy: number) {
    this.swingV -= dx * 5;
    this.drag = Math.min(4, Math.max(-1, this.drag - dy * 0.5));
  }

  /** 放手之後落地（在空中的那段由外面移動） */
  drop(now: number): number {
    this.now = now;
    return this.go("stand", now);
  }

  /** 沒在做動作時的樣子：呼吸、尾巴、走路 */
  private base(now: number): Pose {
    const s = now / 1000;
    const { joy, listless } = this.mood;
    const dog = this.traits.kind === "dog";
    const ferret = this.traits.kind === "ferret";
    const res = (v: Pose["view"], p: PosePatch) => resolve(this.rig, v, p);
    // 狗開心時搖尾巴（一陣一陣，越開心越快越大）；貓的尾巴尖慢慢晃
    const wag = this.wagging(now) ? { sway: 12 + joy * 22, phase: frac(s * (0.9 + joy * 1.9)) } : this.traits.kind === "cat" ? { sway: 7, tip: Math.sin(s * 1.1) * 10, phase: frac(s * 0.28) } : dog ? {} : { sway: 3, phase: frac(s * 0.3) };
    const down = listless ? { y: -1, eyes: "half" as const } : {};
    const breath = (period: number, share: number) => (frac(s / period) < share ? 1 : 0);
    switch (this.posture) {
      case "move": {
        const g = gaitPose(this.traits, this.gait, this.phase, joy);
        // 雪貂狂奔用使用者畫的那 8 張
        return res("side", ferret && this.gait === "run" ? { run: this.phase } : listless ? { ...g, head: { ...g.head, y: -2, eyes: "half" } } : g);
      }
      case "stand":
        return res("side", { breath: breath(2.4, 0.45), tail: wag, head: down });
      case "sit":
        return res("sit", { breath: breath(3, 0.42), tail: wag, head: down });
      case "loaf": {
        const p = this.clips.loafLook.keys[0].p;
        return res("side", { ...p, breath: breath(3.2, 0.42), head: down, tail: { ...p.tail, ...wag, sway: (wag.sway ?? 0) * 0.6 } });
      }
      case "sleep":
        return res("lie", { breath: breath(3.8, 0.45) });
      case "belly":
        return res("belly", { head: { eyes: "happy" }, nf: { x: Math.sin(s * 2.1), y: 0 }, nh: { x: Math.sin(s * 1.7 + 1), y: 0 }, tail: { sway: 8, phase: frac(s * 0.6) } });
      case "eat": {
        // 吃幾口、停一下嚼一嚼
        const c = frac(s / 2.6);
        const bite = c < 0.62 ? (Math.sin(s * 17) > 0 ? -1 : 0) : c < 0.8 ? 1 : 0;
        return res("eat", { head: { y: bite, earL: c > 0.7 && c < 0.74 ? -1 : 0 }, tail: { ...wag } });
      }
      case "hang": {
        const kick = Math.sin(s * 9) * (this.traits.kind === "cat" ? 0.6 : 1);
        return res("hang", { len: this.drag, paw: { on: 0, x: this.swing, y: 0 }, head: { eyes: Math.abs(this.swing) > 3 ? "wide" : "open", rot: this.swing * 1.6 }, nh: { x: kick, y: Math.max(0, kick) }, fh: { x: -kick, y: Math.max(0, -kick) }, tail: { sway: 16, phase: frac(s * 0.8) } });
      }
    }
  }

  /** 狗現在在搖尾巴嗎：玩、被摸的時候一直搖；平常搖一陣停一陣 */
  private wagging(now: number): boolean {
    const { joy, listless } = this.mood;
    if (this.still || this.traits.kind !== "dog" || listless || joy < 0.35) return false;
    return this.fun || this.touchK > 0.2 || !!this.look || frac(now / (9000 * this.slow)) < 0.3 + joy * 0.3;
  }

  /** 被摸時的樣子：k = 漸漸進入（0～1） */
  private petted(p: Pose, now: number): PosePatch | null {
    const t = this.touch ?? this.lastTouch;
    const k = this.touchK;
    if (!t || k <= 0.05) return null;
    const s = now / 1000;
    const cat = this.traits.kind === "cat";
    const stroke = Math.sin(s * 7);
    // 呼嚕呼嚕：整隻一格一格地微微震
    const purr = cat && k > 0.8 && Math.floor(s * 12) % 2 ? 1 : 0;
    const eyes = k > 0.4 ? ("happy" as const) : undefined;
    const lean = (Math.sign(t.side) || 1) * this.dir;
    if (p.view === "lie") return { head: { earL: stroke > 0.6 ? 1 : 0 } };
    if (p.view === "belly") return { head: { rot: stroke * 7 * k }, nf: { x: stroke * 2, y: Math.cos(s * 9) }, ff: { x: -stroke * 2, y: Math.sin(s * 9) }, nh: { x: Math.sin(s * 14) * 1.6, y: 0 }, tail: { sway: 14, phase: frac(s * 1.8) } };
    switch (t.region) {
      case "chin":
        // 抓下巴：頭往上抬
        return { head: { eyes, y: 1.4 * k, rot: -8 * k * (p.view === "side" ? 1 : lean), lookY: -1 * k, earL: this.traits.floppy ? 0 : -k, earR: this.traits.floppy ? 0 : -k }, x: purr };
      case "ears":
        return { head: { eyes, rot: (p.view === "side" ? -6 : lean * 11) * k, earL: stroke * 1.4 * k, earR: stroke * 1.4 * k, y: -0.6 * k } };
      case "paw":
        // 碰腳：縮一下
        return p.view === "sit" ? { ff: { x: 0, y: 2 * k }, head: { lookY: k, lookX: lean * k } } : { nf: { x: 0, y: 2 * k }, head: { y: -k } };
      case "tail":
        return cat
          ? { head: { lookX: -2 * k, eyes: "half", earL: -2 * k, earR: -2 * k }, tail: { sway: 34 * k, phase: frac(s * 2.6) } }
          : { head: { lookX: -2 * k }, tail: { sway: 20 * k, phase: frac(s * 3) } };
      case "back":
        // 摸背：屁股翹起來
        return p.view === "side" ? { rear: -1.4 * k * (0.6 + 0.4 * stroke), head: { eyes, y: 1 * k }, tail: { base: -14 * k } } : { head: { eyes, rot: lean * 7 * k }, breath: 0, x: purr };
      default:
        // 摸頭：頭跟著手被壓下去一點、又往上頂回來
        return { head: { eyes, y: (stroke > 0 ? -1 : 0.6) * k, rot: (p.view === "side" ? -6 : lean * 9) * k, earL: this.traits.floppy ? stroke * k : -1.4 * k, earR: this.traits.floppy ? stroke * k : -1.4 * k }, x: purr, tail: { base: 4 * k } };
    }
  }

  private pickIdle(): ClipName | null {
    const table = this.fun && this.posture === "stand" ? FUN[this.traits.kind] : IDLES[this.traits.kind][this.posture];
    if (!table) return null;
    const { joy, sleepy, hungry, listless } = this.mood;
    const w = Object.entries(table)
      .filter(([k]) => k in this.clips && !this.recent.includes(k))
      .map(([k, v]) => {
        let m = v as number;
        if (k === "yawn" || k === "loafYawn") m *= 0.4 + sleepy * 5;
        if (k === "meow" || k === "bark") m *= hungry ? 6 : 1;
        if (k === "pant" || k === "playBow" || k === "spin" || k === "tilt") m *= 0.3 + joy * 1.6;
        if (listless) m *= k === "yawn" || k === "lookAround" ? 1 : 0;
        return [k as ClipName, m] as const;
      });
    if (this.posture === "sit" && sleepy > 0.5 && !this.recent.includes("nod")) w.push(["nod", 3 * sleepy]);
    if (this.posture === "sit" && this.traits.kind === "cat" && joy > 0.75 && !this.recent.includes("knead")) w.push(["knead", 1.4]);
    const total = w.reduce((a, [, v]) => a + v, 0);
    if (total <= 0) return null;
    let r = this.rand() * total;
    for (const [k, v] of w) if ((r -= v) <= 0) return k;
    return w[w.length - 1][0];
  }

  /** 算現在的姿勢。回傳多久之後要再算一次（毫秒） */
  step(now: number): { pose: Pose; next: number } {
    const dt = this.lastAt ? Math.min(250, Math.max(0, now - this.lastAt)) : 0;
    this.lastAt = this.now = now;
    this.catchUp(now);
    if (!this.still) this.wander(now);

    const q = this.queue[0];
    let fps: number;
    let p: Pose;
    if (q) {
      p = sample(this.rig, q.clip, now - q.start);
      fps = q.clip.fps ?? 14;
    } else {
      if (this.posture === "move") {
        const len = strideLen(this.traits, this.gait);
        const cycles = this.speedAt(now - dt / 2) / len;
        this.phase = frac(this.phase + (dt / 1000) * cycles);
        fps = this.traits.kind === "ferret" && this.gait === "run" ? cycles * 8 : Math.min(24, Math.max(10, cycles * 9));
      } else if (this.posture === "hang") {
        this.hangPhysics(dt / 1000);
        fps = 18;
      } else if (this.still) fps = 0.001;
      else fps = this.posture === "sleep" ? 2 : this.posture === "eat" ? 12 : this.wagging(now) ? 11 : this.posture === "belly" ? 8 : 5;
      p = this.base(this.still && this.posture !== "move" ? 0 : now);
    }
    if (this.carrying) p.hold = "ball";

    // 看東西：眼睛先到、頭再慢慢轉過去
    const looking = this.look && !this.touch && this.posture !== "sleep" && !this.still;
    const tx = looking ? this.look!.x * this.dir : 0;
    const ty = looking ? this.look!.y : 0;
    const k = 1 - Math.exp(-dt / 110);
    this.lx += (tx - this.lx) * k;
    this.ly += (ty - this.ly) * k;
    if (Math.abs(tx - this.lx) + Math.abs(ty - this.ly) > 0.06) fps = Math.max(fps, 16);
    if (Math.abs(this.lx) + Math.abs(this.ly) > 0.05 && (!q || q.name === "bat")) p = plus(p, this.lookPose(p));

    // 被摸
    if (this.touch) this.lastTouch = this.touch;
    this.touchK += ((this.touch ? 1 : 0) - this.touchK) * (1 - Math.exp(-dt / (this.touch ? 90 : 260)));
    if (this.touchK > 0.05) {
      const add = this.petted(p, now);
      if (add) p = plus(p, add);
      fps = Math.max(fps, 14);
    }

    // 眨眼：每 2～6 秒一次，偶爾連眨兩下
    if (!this.still) {
      if (!this.blinkAt) this.blinkAt = now + this.gap(1800, 6000);
      if (now >= this.blinkAt) {
        const d = now - this.blinkAt;
        const b = BLINK.find(([end]) => d < end);
        if (b) {
          if (p.head.eyes === "open") p = plus(p, { head: { eyes: b[1] } });
          fps = Math.max(fps, 18);
        } else this.blinkAt = this.rand() < 0.18 ? now + 160 : 0;
      }
    }

    // 從上一個姿勢漸變過來
    if (this.from) {
      const u = (now - this.fromAt) / this.fromMs;
      if (u >= 1 || this.from.view !== p.view || this.still) this.from = null;
      else {
        p = mix(this.from, p, u * (2 - u));
        fps = Math.max(fps, 18);
      }
    }
    this.last = p;

    // 轉身：頭先轉過去，身體在一半的時候翻面，再把頭帶回來
    if (this.turnAt >= 0) {
      const flat = p.view === "sit" || p.view === "eat";
      const u = (now - this.turnAt) / (flat ? TURN_MS.sit : TURN_MS.side);
      if (u >= 0.5) this.dir = this.turnTo;
      if (u >= 1) this.turnAt = -1;
      else {
        const amt = u < 0.5 ? u * 2 : 2 - u * 2;
        const lead = u < 0.5 ? -amt : amt;
        p = plus(p, flat ? { head: { lookX: lead * 3, rot: lead * 6 } } : { len: -5 * amt, arch: 1.4 * amt, head: { x: lead * 2.4 } });
        fps = Math.max(fps, 22);
      }
    }
    if (this.dir < 0) p = { ...p, flip: !p.flip };

    let next = 1000 / fps;
    if (!this.still) {
      if (this.blinkAt > now) next = Math.min(next, this.blinkAt - now + 1);
    } else if (this.queue.length || this.touch || this.touchK > 0.05) next = Math.min(next, 80);
    return { pose: p, next };
  }

  /** 沒人指揮時自己找事做：小動作、換個姿勢 */
  private wander(now: number) {
    if (!this.idleAt) {
      const [lo, hi] = this.fun ? [250, 1100] : IDLE_GAP[this.posture];
      this.idleAt = now + (this.fun ? lo + (hi - lo) * this.rand() : this.gap(lo, hi) * (this.mood.listless ? 2.5 : 1));
    }
    if (!this.idle || this.queue.length || this.touch || this.posture === "move" || this.posture === "hang") return;
    if (this.shifts.length > 1 && now >= this.shiftAt) {
      const others = this.shifts.filter(([p]) => p !== this.posture);
      let r = this.rand() * others.reduce((n, [, w]) => n + w, 0);
      const pick = others.find(([, w]) => (r -= w) <= 0) ?? others[0];
      this.shiftAt = now + this.go(pick[0], now) + this.gap(14_000, 32_000);
      return;
    }
    if (now < this.idleAt) return;
    const name = this.pickIdle();
    this.idleAt = 0;
    if (!name) return;
    this.push(name, this.posture, false);
    this.recent = [name, ...this.recent].slice(0, 2);
  }

  /** 懸空：像鐘擺一樣盪，慢慢停下來 */
  private hangPhysics(dt: number) {
    for (let i = 0; i < 4; i++) {
      const h = dt / 4;
      this.swingV += (-90 * this.swing - 5 * this.swingV) * h;
      this.swing = Math.min(7, Math.max(-7, this.swing + this.swingV * h));
    }
    this.drag += (1 - this.drag) * (1 - Math.exp(-dt * 5));
  }

  private lookPose(p: Pose): PosePatch {
    const { lx, ly } = this;
    if (p.view === "sit" && this.traits.kind !== "ferret") return { head: { lookX: lx * 2.8, lookY: ly * 1.3, rot: Math.abs(lx) > 0.75 ? lx * 6 : 0, y: ly < -0.6 ? 1 : 0 } };
    if (p.view === "belly" || p.view === "hang") return { head: { lookX: lx * 2, lookY: ly } };
    // 側面：看上面抬頭、看下面低頭；看後面只有眼睛轉
    return { head: { lookX: Math.max(-1, Math.min(1, lx)) * 0.9, y: -ly * 2.2, rot: ly * 9 } };
  }
}
