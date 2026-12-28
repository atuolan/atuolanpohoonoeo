/**
 * 小屋裡怎麼走：每件家具在地上佔一塊（椅背再高，佔的只有腳邊那一塊），走路時繞開，不會穿過沙發。
 * 人走在家具後面還是前面，由佔的那一塊決定；畫的時候誰蓋住誰在 houseDepth.ts。
 *
 * 只在要出發的時候算一次（格子找路，再把轉彎拉直），走的時候不算。
 */
import { ROOM_W, STRIP_ROOMS, type RoomId } from "./houseData";
import { stripIndex, type ItemBox, type Leg, type Spot } from "./houseLogic";

/** 不能踩的一塊（房間格子） */
export interface Block {
  x0: number;
  x1: number;
  y0: number;
  y1: number;
}

/** 家具站在地上的那一塊有多深（往畫面裡面幾格）、左右縮進幾格。沒列的照高度估 */
const FOOT: Record<string, { depth: number; inset?: number }> = {
  sofa: { depth: 15 },
  bed: { depth: 32 },
  "bed-shelf": { depth: 8 },
  lamp: { depth: 5, inset: 2 },
  "coffee-table": { depth: 11 },
  table: { depth: 13 },
  "chair-left": { depth: 9 },
  "chair-right": { depth: 9 },
  beanbag: { depth: 12, inset: 1 },
  "tv-cabinet": { depth: 8 },
  "laundry-basket": { depth: 9, inset: 2 },
  "towel-stand": { depth: 8 },
  bin: { depth: 5, inset: 1 },
  dumbbell: { depth: 4 },
  "floor-box": { depth: 5 },
};

/** 很矮，直接跨過去的 */
const STEP_OVER = new Set(["dumbbell", "cat-yarn", "cat-flower"]);

/** 桌腳之間鑽得過去的（只有寵物；他要繞） */
const CRAWL = new Set(["table"]);

/** 這件家具在地上佔的那一塊 */
export function footOf(it: ItemBox & { id: string }): Block {
  const f = FOOT[it.id];
  const depth = Math.min(f?.depth ?? Math.min(Math.max(Math.round(it.h * 0.35), 3), 12), it.h);
  const inset = f?.inset ?? 0;
  const base = it.y + it.h;
  return { x0: it.x + inset, x1: it.x + it.w - inset, y0: base - depth, y1: base };
}

/** 腳邊多寬（房間格子，從中間往旁邊算）：只算腳，頭髮和尾巴可以蓋在家具上 */
const HALF = 4;
export type Walker = "pet" | "person";

/** 站在地上的家具 → 這個人不能踩的地方（已經把他的寬度算進去，所以找路時人可以當成一個點） */
export function blocksFor(who: Walker, standing: ReadonlyArray<ItemBox & { id: string }>): Block[] {
  return standing
    .filter((it) => !STEP_OVER.has(it.id) && !(who === "pet" && CRAWL.has(it.id)))
    .map(footOf)
    .map((b) => ({ x0: b.x0 - HALF, x1: b.x1 + HALF, y0: b.y0, y1: b.y1 + 1 }));
}

/** 腳可以踩到的最上面、最下面那一列 */
export const WALK_TOP = 160;
export const WALK_BOTTOM = 276;
const CELL = 4;
const EDGE = 5;

const inside = (b: Block, x: number, y: number) => x > b.x0 && x < b.x1 && y > b.y0 && y < b.y1;

/** 線段有沒有穿過這一塊（只擦到邊不算） */
export function crosses(b: Block, ax: number, ay: number, bx: number, by: number): boolean {
  // 找一條路會問上萬次：先用範圍擋掉，也不要在這裡建陣列
  if ((ax <= b.x0 && bx <= b.x0) || (ax >= b.x1 && bx >= b.x1) || (ay <= b.y0 && by <= b.y0) || (ay >= b.y1 && by >= b.y1)) return false;
  const dx = bx - ax;
  const dy = by - ay;
  let t0 = 0;
  let t1 = 1;
  if (dx) {
    const u = (b.x0 - ax) / dx;
    const v = (b.x1 - ax) / dx;
    t0 = Math.max(t0, Math.min(u, v));
    t1 = Math.min(t1, Math.max(u, v));
  }
  if (dy) {
    const u = (b.y0 - ay) / dy;
    const v = (b.y1 - ay) / dy;
    t0 = Math.max(t0, Math.min(u, v));
    t1 = Math.min(t1, Math.max(u, v));
  }
  return t1 - t0 > 1e-6;
}

type Pt = { x: number; y: number };

/** 這個點踩得到嗎；踩不到就回傳最近的一個踩得到的地方 */
export function nearestFree(room: RoomId, at: Pt, blocks: Block[], ok: (x: number, y: number) => boolean = () => true): Spot {
  const good = (x: number, y: number) => !blocks.some((b) => inside(b, x, y)) && ok(x, y);
  const x0 = Math.min(Math.max(at.x, EDGE), ROOM_W - EDGE);
  const y0 = Math.min(Math.max(at.y, WALK_TOP), WALK_BOTTOM);
  if (good(x0, y0)) return { room, x: x0, y: y0 };
  let best: Spot | null = null;
  let bestD = Infinity;
  for (let y = WALK_TOP; y <= WALK_BOTTOM; y += 2) {
    for (let x = EDGE; x <= ROOM_W - EDGE; x += 3) {
      const d = Math.hypot(x - at.x, y - at.y);
      if (d < bestD && good(x, y)) {
        best = { room, x, y };
        bestD = d;
      }
    }
  }
  return best ?? { room, x: x0, y: y0 };
}

/**
 * 從 from 走到 to：直直走得到就直直走，不然繞開家具。四間排成一條，走到房間邊上接著隔壁。
 * from、to 可以在家具裡面（坐在椅子上、站在浴缸裡），最後一小段直接走過去。
 * 整個被家具圍住、找不到路的時候直直走。
 */
export function planRoute(from: Spot, to: Spot, blocksOf: (room: RoomId) => Block[] = () => []): Leg[] {
  const ia = stripIndex(from.room);
  const ib = stripIndex(to.room);
  const first = Math.min(ia, ib);
  const rooms = STRIP_ROOMS.slice(first, Math.max(ia, ib) + 1);
  const shift = (room: RoomId) => (stripIndex(room) - first) * ROOM_W;
  const blocks = rooms.flatMap((r) => blocksOf(r).map((b) => ({ ...b, x0: b.x0 + shift(r), x1: b.x1 + shift(r) })));
  const a = { x: from.x + shift(from.room), y: from.y };
  const b = { x: to.x + shift(to.room), y: to.y };
  const pts = walk(a, b, blocks, rooms.length * ROOM_W);
  return splitRooms(a, pts, rooms, ib >= ia);
}

/** 一串點 → 一段一段的路；跨過房間邊界的地方切開，隔壁房間的邊上是同一個點 */
function splitRooms(from: Pt, pts: Pt[], rooms: RoomId[], right: boolean): Leg[] {
  const legs: Leg[] = [];
  let at = from;
  let i = right ? 0 : rooms.length - 1;
  const push = (room: number, p: Pt) => legs.push({ room: rooms[room], x: Math.round((p.x - room * ROOM_W) * 100) / 100, y: Math.round(p.y * 100) / 100 });
  for (const p of pts) {
    const end = Math.min(rooms.length - 1, Math.max(0, right ? Math.ceil(p.x / ROOM_W) - 1 : Math.floor(p.x / ROOM_W)));
    while (i !== end) {
      const edge = right ? (i + 1) * ROOM_W : i * ROOM_W;
      const u = p.x === at.x ? 1 : (edge - at.x) / (p.x - at.x);
      const q = { x: edge, y: at.y + (p.y - at.y) * u };
      push(i, q);
      i += right ? 1 : -1;
      push(i, q);
      at = q;
    }
    push(i, p);
    at = p;
  }
  return legs;
}

/** 找一條不穿過 blocks 的路，回傳轉彎的點（不含起點、含終點） */
function walk(a: Pt, b: Pt, blocks: Block[], width: number): Pt[] {
  const inA = blocks.filter((k) => inside(k, a.x, a.y));
  const inB = blocks.filter((k) => inside(k, b.x, b.y));
  // 起點、終點本來就在某件家具裡（坐在椅子上）：那件不擋這兩頭
  const free = (p: Pt, q: Pt, skip: Block[] = []) => !blocks.some((k) => !skip.includes(k) && crosses(k, p.x, p.y, q.x, q.y));
  if (free(a, b, inA.length && inB.length ? inA.filter((k) => inB.includes(k)) : [])) return [b];

  const cols = Math.floor((width - EDGE * 2) / CELL) + 1;
  const rows = Math.floor((WALK_BOTTOM - WALK_TOP) / CELL) + 1;
  const X = (c: number) => EDGE + (c % cols) * CELL;
  const Y = (c: number) => WALK_TOP + Math.floor(c / cols) * CELL;
  const shut = new Uint8Array(cols * rows);
  // 每件家具只塗它蓋到的那幾格
  for (const k of blocks) {
    for (let cy = Math.max(0, Math.floor((k.y0 - WALK_TOP) / CELL)); cy < rows && WALK_TOP + cy * CELL < k.y1; cy++) {
      for (let cx = Math.max(0, Math.floor((k.x0 - EDGE) / CELL)); cx < cols && EDGE + cx * CELL < k.x1; cx++) {
        if (inside(k, EDGE + cx * CELL, WALK_TOP + cy * CELL)) shut[cy * cols + cx] = 1;
      }
    }
  }

  /** 進出家具的那個點：最近、走得到的一格 */
  const door = (p: Pt, own: Block[]): number => {
    let best = -1;
    let bestD = Infinity;
    // 從最近的那一列往上下找：很快就有一個近的，後面大多不用再檢查
    const row = Math.min(rows - 1, Math.max(0, Math.round((p.y - WALK_TOP) / CELL)));
    for (let k = 0; k < rows * 2; k++) {
      const cy = row + (k % 2 ? (k + 1) / 2 : -k / 2);
      if (cy < 0 || cy >= rows || Math.abs(WALK_TOP + cy * CELL - p.y) > bestD) continue;
      for (let c = cy * cols; c < (cy + 1) * cols; c++) {
        if (shut[c]) continue;
        const d = Math.hypot(X(c) - p.x, Y(c) - p.y);
        // 一樣近的挑編號小的（結果固定）
        if ((d < bestD || (d === bestD && c < best)) && free(p, { x: X(c), y: Y(c) }, own)) {
          best = c;
          bestD = d;
        }
      }
    }
    return best;
  };
  const start = door(a, inA);
  const goal = door(b, inB);
  if (start < 0 || goal < 0) return [b];

  const cost = new Float32Array(shut.length).fill(Infinity);
  const prev = new Int32Array(shut.length).fill(-1);
  const heap: { c: number; f: number }[] = [];
  const add = (c: number, f: number) => {
    let i = heap.push({ c, f }) - 1;
    while (i > 0) {
      const up = (i - 1) >> 1;
      if (heap[up].f <= heap[i].f) break;
      [heap[up], heap[i]] = [heap[i], heap[up]];
      i = up;
    }
  };
  const take = () => {
    const top = heap[0];
    const last = heap.pop()!;
    if (heap.length) {
      heap[0] = last;
      for (let i = 0; ; ) {
        const l = i * 2 + 1;
        const m = l + 1 < heap.length && heap[l + 1].f < heap[l].f ? l + 1 : l;
        if (m >= heap.length || heap[m].f >= heap[i].f) break;
        [heap[m], heap[i]] = [heap[i], heap[m]];
        i = m;
      }
    }
    return top;
  };
  const guess = (c: number) => Math.hypot(X(c) - X(goal), Y(c) - Y(goal));
  cost[start] = 0;
  add(start, guess(start));
  while (heap.length) {
    const { c, f } = take();
    if (c === goal) break;
    if (f > cost[c] + guess(c) + 1e-3) continue;
    const cx = c % cols;
    const cy = Math.floor(c / cols);
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        const nx = cx + dx;
        const ny = cy + dy;
        if ((!dx && !dy) || nx < 0 || ny < 0 || nx >= cols || ny >= rows) continue;
        const n = ny * cols + nx;
        // 斜著走時旁邊兩格也要空著，不會切過家具的角
        if (shut[n] || (dx && dy && (shut[cy * cols + nx] || shut[ny * cols + cx]))) continue;
        const g = cost[c] + CELL * (dx && dy ? Math.SQRT2 : 1);
        if (g < cost[n] - 1e-4) {
          cost[n] = g;
          prev[n] = c;
          add(n, g + guess(n));
        }
      }
    }
  }
  if (cost[goal] === Infinity) return [b];

  const cells: Pt[] = [];
  for (let c = goal; c >= 0; c = prev[c]) cells.push({ x: X(c), y: Y(c) });
  cells.reverse();
  // 拉直：從現在這點看得到的最遠那個轉彎
  const pts = [a, ...cells, b];
  const out: Pt[] = [];
  let i = 0;
  while (i < pts.length - 1) {
    // 頭尾在家具裡的時候，那件只能從進出的那一格穿過（坐進沙發是從正面，不是從扶手跨過去）
    let j = pts.length - 1;
    while (j > i + 1 && !free(pts[i], pts[j])) j--;
    out.push(pts[j]);
    i = j;
  }
  return out;
}

/** 站在 (x, y)、身體 w×h 的東西被前面的家具蓋住幾成 */
export function coveredBy(at: Pt, w: number, h: number, items: ReadonlyArray<ItemBox & { depth: number }>): number {
  let shown = 0;
  let all = 0;
  const front = items.filter((i) => i.depth > at.y && i.x < at.x + w / 2 && i.x + i.w > at.x - w / 2 && i.y < at.y);
  for (let y = at.y - h + 1; y < at.y; y += 2) {
    for (let x = at.x - w / 2 + 1; x < at.x + w / 2; x += 2) {
      all++;
      if (!front.some((i) => x >= i.x && x < i.x + i.w && y >= i.y && y < i.y + i.h)) shown++;
    }
  }
  return all ? 1 - shown / all : 0;
}
