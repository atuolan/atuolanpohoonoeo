import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { ACTS, itemZone, STRIP_ROOMS, type RoomId } from "./houseData";
import { depthSteps, LAYER, zOf } from "./houseDepth";
import { stackItems, stripIndex, type DepthItem, type Leg, type Spot } from "./houseLogic";
import { blocksFor, coveredBy, crosses, footOf, nearestFree, planRoute, WALK_BOTTOM, WALK_TOP, type Block, type Walker } from "./housePath";
import { groundBy, HIDDEN, hideSpots, openSpot, supportAt, supportOf, SUPPORTS, type PlacedItem } from "./houseSpots";
import { CAT_ACTS, FRONT_SPOTS, WANDER_SPOTS } from "./houseCat";

/** 照預設的擺法（或搬過）把一間房擺好 */
function room(r: RoomId, moved: Record<string, [number, number]> = {}): (PlacedItem & { name: string })[] {
  const layout = JSON.parse(readFileSync(resolve(__dirname, `../../../public/pixel-house/${r}/layout.json`), "utf-8")) as { floor: { y: number }; items: (DepthItem & { name: string; empty?: boolean })[] };
  const items = layout.items
    .filter((i) => !i.empty)
    .map((i) => ({ ...i, zone: itemZone(r, i.id, i.y + i.h, layout.floor.y), x: moved[i.id]?.[0] ?? i.x, y: moved[i.id]?.[1] ?? i.y }));
  const { depth, on } = stackItems(r, items);
  return items.map((i) => ({ ...i, depth: depth[i.id], on: on[i.id] }));
}
const HOUSE = Object.fromEntries(STRIP_ROOMS.map((r) => [r, room(r)])) as Record<RoomId, (PlacedItem & { name: string })[]>;
const standing = (items: PlacedItem[]) => items.filter((i) => i.zone === "floor" && i.depth > 0 && !i.on);
const blocks = (who: Walker) => (r: RoomId) => blocksFor(who, standing(HOUSE[r]));

/** 這條路有沒有穿過家具（頭尾本來就在家具裡的那一段不算） */
function hits(from: Spot, legs: Leg[], of: (r: RoomId) => Block[]): number {
  let at = from;
  let n = 0;
  legs.forEach((l) => {
    const dx = (stripIndex(l.room) - stripIndex(at.room)) * 130;
    if (l.room === at.room) for (const b of of(l.room)) if (crosses({ x0: b.x0 + 0.1, x1: b.x1 - 0.1, y0: b.y0 + 0.1, y1: b.y1 - 0.1 }, at.x, at.y, l.x, l.y)) n++;
    expect(dx === 0 || Math.abs(l.x + dx - at.x) < 0.02).toBe(true);
    at = l;
  });
  return n;
}

describe("繞開家具走路", () => {
  it("沒有東西擋著就直直走；跨房間在邊上接起來", () => {
    expect(planRoute({ room: "living", x: 10, y: 170 }, { room: "living", x: 80, y: 170 })).toEqual([{ room: "living", x: 80, y: 170 }]);
    const legs = planRoute({ room: "bath", x: 85, y: 170 }, { room: "kitchen", x: 27, y: 180 });
    expect(legs.map((l) => l.room).filter((r, n, a) => r !== a[n - 1])).toEqual(["bath", "bedroom", "living", "kitchen"]);
    const enter = legs.findIndex((l) => l.room === "bedroom");
    expect(legs[enter - 1]).toMatchObject({ room: "bath", x: 0 });
    expect(legs[enter]).toMatchObject({ room: "bedroom", x: 130, y: legs[enter - 1].y });
    expect(legs[legs.length - 1]).toEqual({ room: "kitchen", x: 27, y: 180 });
  });

  it("從沙發後面走到前面：繞過沙發，不會穿過去", () => {
    const from: Spot = { room: "living", x: 46, y: 210 };
    const to: Spot = { room: "living", x: 46, y: 252 };
    for (const who of ["pet", "person"] as const) {
      const legs = planRoute(from, to, blocks(who));
      expect(legs.length).toBeGreaterThan(1);
      expect(hits(from, legs, blocks(who))).toBe(0);
      expect(legs[legs.length - 1]).toEqual(to);
    }
  });

  it("寵物鑽得過餐桌底下，他要繞", () => {
    const from: Spot = { room: "kitchen", x: 64, y: 215 };
    const to: Spot = { room: "kitchen", x: 64, y: 262 };
    expect(planRoute(from, to, blocks("pet"))).toEqual([to]);
    expect(planRoute(from, to, blocks("person")).length).toBeGreaterThan(1);
  });

  it("任兩個常去的地方之間都走得到，而且不穿過家具", () => {
    const spots = STRIP_ROOMS.flatMap((r) => [...WANDER_SPOTS[r], FRONT_SPOTS[r]].map(([x, y]) => ({ ...nearestFree(r, { x, y }, blocks("pet")(r)) })));
    for (const a of spots) for (const b of spots) if (a !== b) expect(hits(a, planRoute(a, b, blocks("pet")), blocks("pet"))).toBe(0);
  });

  it("他做每件事的地方都走得到：只有最後進去家具裡的那一小段會碰到家具", () => {
    const of = blocks("person");
    for (const a of Object.values(ACTS)) {
      const from: Spot = { room: "living", x: 100, y: 190 };
      const to: Spot = { room: a.room, x: a.x, y: Math.max(a.y, WALK_TOP) };
      const legs = planRoute(from, to, of);
      expect(legs[legs.length - 1]).toMatchObject({ room: to.room, x: to.x });
      expect(hits(from, legs.slice(0, -1), of)).toBe(0);
    }
  });

  it("坐進沙發：走到正前方再坐下，不會從扶手跨過去", () => {
    const of = blocks("person");
    const legs = planRoute({ room: "living", x: 100, y: 200 }, { room: "living", x: 47, y: 246 }, of);
    const door = legs[legs.length - 2];
    expect(door.y).toBeGreaterThan(247);
    expect(Math.abs(door.x - 47)).toBeLessThan(6);
  });

  it("整個被圍住就直直走，不會卡住", () => {
    const wall: Block[] = [{ x0: 40, x1: 60, y0: 150, y1: 290 }];
    const to: Spot = { room: "living", x: 100, y: 200 };
    expect(planRoute({ room: "living", x: 10, y: 200 }, to, () => wall)).toEqual([to]);
  });

  it("算一次不到幾毫秒（四間都走過）", () => {
    const from: Spot = { room: "kitchen", x: 20, y: 268 };
    const to: Spot = { room: "bath", x: 98, y: 272 };
    planRoute(from, to, blocks("pet"));
    const t = performance.now();
    for (let i = 0; i < 20; i++) planRoute(from, to, blocks("pet"));
    expect((performance.now() - t) / 20).toBeLessThan(40);
  });
});

describe("走路途中換前後", () => {
  it("往前走：踩到底線那一刻才跑到前面；往後走：離開底線就到後面", () => {
    const down = depthSteps(200, 260, 3000, "linear", [247, 300, 176]);
    expect(down).toEqual([{ at: 2350, depth: 247 }]);
    expect(zOf(down[0].depth)).toBeGreaterThanOrEqual(zOf(247));
    const up = depthSteps(260, 200, 3000, "linear", [247]);
    expect(up[0].at).toBe(650);
    expect(zOf(up[0].depth)).toBeLessThan(zOf(247));
  });
  it("加速、減速的時候，時間照實際走到的位置算", () => {
    // 加速：前半段走得慢 → 走到一半的時間超過一半
    expect(depthSteps(200, 220, 1000, "in", [210])[0].at).toBe(707);
    expect(depthSteps(200, 220, 1000, "out", [210])[0].at).toBe(293);
  });
  it("同一列走過去不用換", () => {
    expect(depthSteps(200, 200, 1000, "linear", [200])).toEqual([]);
  });
  it("牆上 < 地毯 < 影子 < 站著的 < 頭上的泡泡", () => {
    const order = [LAYER.wallShade, zOf(-1), zOf(0), LAYER.floorShade, LAYER.mark, zOf(91), zOf(160), zOf(282), LAYER.over, LAYER.held];
    expect([...order].sort((a, b) => a - b)).toEqual(order);
  });
});

describe("寵物待的地方", () => {
  it("到處逛、你面前、坐著睡覺的地方都看得到牠：不會整隻躲在家具後面", () => {
    for (const r of STRIP_ROOMS) {
      const floor = Object.values(CAT_ACTS).filter((a) => a.room === r && !a.on).map((a) => [a.x, a.y] as [number, number]);
      for (const [x, y] of [...WANDER_SPOTS[r], FRONT_SPOTS[r], ...floor]) {
        const at = openSpot(r, { x, y }, 24, 19, HOUSE[r], blocks("pet")(r));
        expect(coveredBy(at, 24, 19, HOUSE[r])).toBeLessThanOrEqual(HIDDEN);
        expect(at.y).toBeGreaterThanOrEqual(WALK_TOP);
        expect(at.y).toBeLessThanOrEqual(WALK_BOTTOM);
        // 預設的擺法下，挑的位置離原本不遠
        expect(Math.hypot(at.x - x, at.y - y)).toBeLessThan(16);
      }
    }
  });

  it("沙發、床、懶骨頭、窗台：睡覺的位置都在坐得下的範圍裡，跳上去之前站在它前面的空地", () => {
    for (const a of Object.values(CAT_ACTS)) {
      if (!a.on) continue;
      const it = HOUSE[a.room].find((i) => i.id === a.on)!;
      const s = supportOf(a.room, a.on)!;
      expect(a.x - it.x).toBeGreaterThanOrEqual(s.x0);
      expect(a.x - it.x).toBeLessThanOrEqual(s.x1);
      expect(a.y - it.y).toBeGreaterThanOrEqual(s.y0 - 2);
      expect(a.y - it.y).toBeLessThanOrEqual(s.y1 + 2);
      const g = groundBy(a.room, it, a.x, blocks("pet")(a.room));
      expect(coveredBy(g, 24, 19, HOUSE[a.room])).toBeLessThan(0.8);
      if (it.zone === "floor") expect(g.y).toBeGreaterThan(it.y + it.h);
    }
  });

  it("抱著牠放到沙發上：落在坐墊上；放到窗台只有貓可以；放到旁邊就是地上", () => {
    const L = HOUSE.living;
    expect(supportAt("living", 40, 232, L, false)).toMatchObject({ id: "sofa", x: 40, y: 234 });
    expect(supportAt("living", 40, 92, L, true)).toMatchObject({ id: "window", y: 91 });
    expect(supportAt("living", 40, 92, L, false)).toBeNull();
    expect(supportAt("living", 100, 200, L, true)).toBeNull();
    // 廚房的窗戶沒有窗台
    expect(supportAt("kitchen", 20, 82, HOUSE.kitchen, true)).toBeNull();
    for (const id of Object.keys(SUPPORTS)) expect(STRIP_ROOMS.some((r) => HOUSE[r].some((i) => i.id === id))).toBe(true);
  });

  it("家具搬到牠要坐的地方：換到旁邊", () => {
    const items = room("living", { sofa: [8, 175] });
    const bl = blocksFor("pet", standing(items));
    const at = openSpot("living", { x: 30, y: 192 }, 24, 19, items, bl);
    expect(bl.some((b) => at.x > b.x0 && at.x < b.x1 && at.y > b.y0 && at.y < b.y1)).toBe(false);
    expect(coveredBy(at, 24, 19, items)).toBeLessThanOrEqual(HIDDEN);
  });

  it("佔地只有腳邊那一塊：沙發椅背後面站得下", () => {
    const f = footOf(HOUSE.living.find((i) => i.id === "sofa")!);
    expect(f).toMatchObject({ y0: 232, y1: 247 });
  });

  it("躲得住的地方：每間都有，遮住大半但不會整隻不見，而且不在家具裡面", () => {
    for (const r of STRIP_ROOMS) {
      const list = hideSpots(r, HOUSE[r], blocks("pet")(r), 24, 19, true);
      expect(list.length, r).toBeGreaterThan(0);
      for (const h of list) {
        expect(HOUSE[r].some((i) => i.id === h.host)).toBe(true);
        if (h.on) continue;
        const c = coveredBy(h, 24, 19, HOUSE[r]);
        expect(c).toBeGreaterThan(0.6);
        expect(c).toBeLessThan(1);
        expect(blocks("pet")(r).some((b) => h.x > b.x0 && h.x < b.x1 && h.y > b.y0 && h.y < b.y1)).toBe(false);
      }
    }
    // 沙發後面一定有；窗簾後面只有貓
    const cat = hideSpots("living", HOUSE.living, blocks("pet")("living"), 24, 19, true).map((h) => h.host);
    expect(cat).toEqual(expect.arrayContaining(["sofa", "curtains"]));
    expect(hideSpots("living", HOUSE.living, blocks("pet")("living"), 26, 14, false).map((h) => h.host)).not.toContain("curtains");
  });
});
