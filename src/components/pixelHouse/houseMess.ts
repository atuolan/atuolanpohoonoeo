/**
 * 髒亂的小互動，只有算的部分：寵物（和他）踩過水之後留下的濕腳印。
 *
 * 省電：不看「現在走到哪」，每走一段的時候一次算好這段會在哪裡留下腳印、過多久出現，
 * 之後全部交給 CSS 的 animation-delay；沒有踩到水就什麼都不做。
 */
import type { RoomId } from "./houseData";
import type { Spot } from "./houseLogic";
import { segSpot, type Seg } from "./petMove";

export type WetInk = "water" | "milk" | "soap" | "pee";
export interface WetSpot {
  room: RoomId;
  x: number;
  y: number;
  w: number;
  h: number;
  ink: WetInk;
}

export interface WetPrint {
  room: RoomId;
  x: number;
  y: number;
  ink: WetInk;
  /** 從現在起多久（毫秒）踩下去 */
  delay: number;
  /** 0～1：越走越淡 */
  wet: number;
}

/** 腳上還有多濕：還能留幾個腳印、下一步是左腳還右腳、離上一個腳印走了多遠 */
export interface WetFeet {
  left: number;
  ink: WetInk;
  side: 1 | -1;
  gone: number;
}
export const dryFeet = (): WetFeet => ({ left: 0, ink: "water", side: 1, gone: 0 });

/** 踩一次水留幾個腳印、每隔幾格一個 */
export const PRINTS = 7;
const STRIDE = 6;
/** 左右腳離中間幾格 */
const SPREAD = 1.5;

const isIn = (s: WetSpot, p: Spot) => p.room === s.room && p.x > s.x && p.x < s.x + s.w && p.y > s.y && p.y < s.y + s.h;

/** 走這一段會留下哪些腳印（跳起來的那段不留，但腳還是濕的） */
export function wetPrints(from: Spot, seg: Seg, spots: readonly WetSpot[], feet: WetFeet): { prints: WetPrint[]; feet: WetFeet } {
  if (seg.jump || (!feet.left && !spots.length)) return { prints: [], feet };
  const start = segSpot(from, seg, 0);
  const dist = Math.hypot(seg.to.x - start.x, seg.to.y - start.y);
  if (dist < 1) return { prints: [], feet };
  const now = { ...feet };
  const prints: WetPrint[] = [];
  const steps = Math.ceil(dist);
  // 腳印左右分開：垂直走的方向
  const nx = -(seg.to.y - start.y) / dist;
  const ny = (seg.to.x - start.x) / dist;
  let last = start;
  for (let i = 1; i <= steps; i++) {
    const at = (seg.ms * i) / steps;
    const p = segSpot(from, seg, at);
    now.gone += Math.hypot(p.x - last.x, p.y - last.y);
    last = p;
    const hit = spots.find((s) => isIn(s, p));
    if (hit) {
      now.left = PRINTS;
      now.ink = hit.ink;
      now.gone = 0;
      continue;
    }
    if (!now.left || now.gone < STRIDE) continue;
    prints.push({ room: p.room, x: p.x + nx * SPREAD * now.side, y: p.y + ny * SPREAD * now.side, ink: now.ink, delay: at, wet: now.left / PRINTS });
    now.side = now.side > 0 ? -1 : 1;
    now.gone = 0;
    now.left--;
  }
  return { prints, feet: now };
}
