/**
 * 寵物怎麼移動：這趟用走的、小跑還是狂奔，起步慢慢加速、停下來慢慢減速，跳上跳下窗台、沙發。
 * 只算數字（純函式），位置的補間交給 CSS；腳步照同一個速度算，所以腳不會在地上滑。
 */
import { JUMP_DOWN, JUMP_UP, type Gait, type Kind } from "./petAnim/clips";
import { stripIndex, type Spot } from "./houseLogic";
import { ROOM_W } from "./houseData";

/** 一段路；jump = 跳上（up）跳下（down）家具，on = 跳到哪件上面 */
export type PetLeg = Spot & { jump?: "up" | "down"; on?: string };

/** 速度（房間格子／秒） */
export const GAIT_SPEED: Record<Kind, Record<Gait, number>> = {
  cat: { walk: 19, trot: 36, run: 64 },
  dog: { walk: 21, trot: 38, run: 66 },
  ferret: { walk: 17, trot: 32, run: 62 },
};

/** 起步、煞車各花幾秒（速度越快要越長的距離） */
const RAMP_S = 0.16;

export type MoveEase = "linear" | "in" | "out";
export const EASE_CSS: Record<MoveEase, string> = {
  linear: "linear",
  // 剛好是 t²、1-(1-t)²：跟腳步算的加速一樣
  in: "cubic-bezier(0.333, 0, 0.667, 0.333)",
  out: "cubic-bezier(0.333, 0.667, 0.667, 1)",
};
const EASE: Record<MoveEase, (t: number) => number> = { linear: (t) => t, in: (t) => t * t, out: (t) => 1 - (1 - t) * (1 - t) };

export interface Seg {
  to: Spot;
  ms: number;
  ease: MoveEase;
  /** 開始、結束的速度（房間格子／秒） */
  v0: number;
  v1: number;
  dx: number;
  jump?: "up" | "down";
  on?: string;
}

const sx = (s: Spot) => stripIndex(s.room) * ROOM_W + s.x;
export const spotDist = (a: Spot, b: Spot) => Math.hypot(sx(b) - sx(a), b.y - a.y);

/** 這趟多遠 */
export function routeLength(from: Spot, legs: Spot[]): number {
  let n = 0;
  let at = from;
  for (const l of legs) {
    n += spotDist(at, l);
    at = l;
  }
  return n;
}

/** 用哪種步態：近的用走的，遠的小跑；急著要去（被叫、追東西）用跑的；沒精神只用走的 */
export function chooseGait(kind: Kind, dist: number, opts: { eager?: boolean; tired?: boolean } = {}): Gait {
  if (opts.tired) return "walk";
  if (opts.eager) return dist > 26 ? "run" : "trot";
  if (dist < 34) return "walk";
  // 雪貂：長一點的路都用彈跳著跑的
  if (kind === "ferret" && dist > 50) return "run";
  return "trot";
}

/** 把整條路切成一段一段：開頭加速、中間等速、最後減速 */
export function paceRoute(from: Spot, legs: PetLeg[], speed: number): Seg[] {
  const out: Seg[] = [];
  const parts: { a: Spot; b: PetLeg; d: number }[] = [];
  let at = from;
  for (const l of legs) {
    parts.push({ a: at, b: l, d: spotDist(at, l) });
    at = l;
  }
  const real = parts.filter((p) => p.d >= 1);
  real.forEach((p, i) => {
    const dx = sx(p.b) - sx(p.a);
    const to: Spot = { room: p.b.room, x: p.b.x, y: p.b.y };
    if (p.b.jump) {
      out.push({ to, ms: (p.b.jump === "up" ? JUMP_UP : JUMP_DOWN).fly, ease: p.b.jump === "up" ? "out" : "in", v0: 0, v1: 0, dx, jump: p.b.jump, ...(p.b.on ? { on: p.b.on } : {}) });
      return;
    }
    const first = i === 0 || !!real[i - 1].b.jump;
    const last = i === real.length - 1 || !!real[i + 1].b.jump;
    const ramp = Math.min(speed * RAMP_S, p.d / (first && last ? 2 : 1));
    // 同一段裡的中途點（跨房間的那一段兩頭是同一個位置，照終點那間算）
    const mid = (u: number): Spot => ({ room: p.b.room, x: p.b.x - dx * (1 - u), y: p.a.y + (p.b.y - p.a.y) * u });
    let u0 = 0;
    const u1 = last ? 1 - ramp / p.d : 1;
    if (first) {
      u0 = ramp / p.d;
      out.push({ to: u0 >= 1 ? to : mid(u0), ms: Math.round((2000 * ramp) / speed), ease: "in", v0: 0, v1: speed, dx });
    }
    if (u1 - u0 > 0.001) out.push({ to: u1 >= 1 ? to : mid(u1), ms: Math.round((1000 * p.d * (u1 - u0)) / speed), ease: "linear", v0: speed, v1: speed, dx });
    if (last) out.push({ to, ms: Math.round((2000 * ramp) / speed), ease: "out", v0: speed, v1: 0, dx });
  });
  return out;
}

/** 走到一半的時候實際在哪（被點、被抱起來時要停在眼睛看到的地方） */
export function segSpot(from: Spot, seg: Seg, elapsed: number): Spot {
  const u = EASE[seg.ease](Math.min(1, Math.max(0, elapsed / Math.max(1, seg.ms))));
  return { room: seg.to.room, x: seg.to.x - (sx(seg.to) - sx(from)) * (1 - u), y: from.y + (seg.to.y - from.y) * u };
}
