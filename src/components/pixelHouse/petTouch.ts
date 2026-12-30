/**
 * 手指碰到牠的哪裡（純函式）。u：0 = 尾巴那頭、1 = 頭那頭；v：0 = 最上面、1 = 腳底。
 * 坐著是正面、走路是側面、翻肚子是躺平，同一個位置是不同的地方。
 */
import type { Block } from "./housePath";
import type { Posture, Region } from "./petAnim/animator";

export function regionAt(posture: Posture, u: number, v: number): Region {
  if (posture === "belly") return u > 0.58 ? (v < 0.75 ? "chin" : "head") : "belly";
  if (posture === "sleep") return u > 0.5 ? "head" : "back";
  if (posture === "sit") {
    if (u < 0.24 && v > 0.45) return "tail";
    if (v < 0.24) return "ears";
    if (v < 0.46) return "head";
    if (v < 0.64) return "chin";
    return v > 0.86 ? "paw" : "back";
  }
  // 側面：趴著的時候整隻比較低
  const y = posture === "loaf" ? v - 0.16 : v;
  if (y > 0.86) return "paw";
  if (u > 0.46) return y < 0.24 ? "ears" : y > 0.6 ? "chin" : "head";
  if (u < 0.17 && y < 0.6) return "tail";
  return "back";
}

/** 算「點了一下」：手機上手指點下去多少會滑一點，短短的一下、沒滑多遠都算 */
export function isTap(ms: number, far: number): boolean {
  return far < 7 || (ms < 350 && far < 20);
}

/** 一下子滑很遠（要換房間，不是在摸牠） */
export function isSwipe(dx: number, dy: number, ms: number): boolean {
  return ms < 260 && Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy) * 2;
}

// ===== 球 =====

export interface Ball {
  /** 房間裡的左右、地板上的前後、離地多高（房間格子） */
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
}

/** 球可以滾的地方（房間前面那塊空地） */
export const BALL_AREA = { x0: 8, x1: 122, y0: 168, y1: 272 };
const GRAVITY = 300;

/** 手指甩出去的速度（房間格子／秒）→ 球的速度：往上甩 = 丟得高、丟得遠 */
export function throwBall(x: number, y: number, z: number, vx: number, vy: number): Ball {
  const cap = (v: number, m: number) => Math.min(m, Math.max(-m, v));
  const up = Math.max(0, -vy);
  return { x, y, z, vx: cap(vx * 0.55, 150), vy: cap(-up * 0.18 + Math.max(0, vy) * 0.1, 60), vz: Math.min(130, 40 + up * 0.3) };
}

/** 球飛得比這高就越過家具，不會撞到（房間格子） */
const CLEAR_Z = 16;

/** 過了 dt 秒：落下、彈、滾、撞牆、撞到家具彈開。回傳還在動嗎 */
export function stepBall(b: Ball, dt: number, blocks: ReadonlyArray<Block> = []): boolean {
  const px = b.x;
  const py = b.y;
  b.vz -= GRAVITY * dt;
  b.x += b.vx * dt;
  b.y += b.vy * dt;
  b.z += b.vz * dt;
  if (b.z <= 0) {
    b.z = 0;
    b.vz = b.vz < -30 ? -b.vz * 0.5 : 0;
    // 每碰一次地就慢一點；貼地滾的時候慢慢停
    const k = b.vz ? 0.74 : Math.exp(-2.4 * dt);
    b.vx *= k;
    b.vy *= k;
  }
  const A = BALL_AREA;
  if (b.x < A.x0 || b.x > A.x1) {
    b.x = Math.min(A.x1, Math.max(A.x0, b.x));
    b.vx *= -0.6;
  }
  if (b.y < A.y0 || b.y > A.y1) {
    b.y = Math.min(A.y1, Math.max(A.y0, b.y));
    b.vy *= -0.5;
  }
  if (b.z < CLEAR_Z) {
    const inside = (k: Block, x: number, y: number) => x > k.x0 && x < k.x1 && y > k.y0 && y < k.y1;
    for (const k of blocks) {
      if (!inside(k, b.x, b.y)) continue;
      if (inside(k, px, py)) {
        // 從上面掉下來，落在家具上：往前滾下來
        b.y = Math.min(A.y1, b.y + 60 * dt);
        b.vy = Math.max(b.vy, 26);
      } else if (px <= k.x0 || px >= k.x1) {
        b.x = px;
        b.vx *= -0.6;
      } else {
        b.y = py;
        b.vy *= -0.5;
      }
    }
  }
  const still = b.z === 0 && !b.vz && Math.hypot(b.vx, b.vy) < 4;
  if (still) b.vx = b.vy = 0;
  return !still;
}
