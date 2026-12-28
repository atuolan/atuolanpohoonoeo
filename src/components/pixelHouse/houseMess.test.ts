import { readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { DIRT, dirtAt, dirtStand } from "./houseChores";
import { itemZone, ROOM_H, ROOM_W, STRIP_ROOMS, type RoomId } from "./houseData";
import { stackItems, type DepthItem, type Spot } from "./houseLogic";
import { dryFeet, PRINTS, wetPrints, type WetSpot } from "./houseMess";
import { blocksFor, coveredBy, nearestFree } from "./housePath";
import type { PlacedItem } from "./houseSpots";
import { MESS_SIZE, MESS_SPOTS } from "./petHome";
import { paceRoute, type Seg } from "./petMove";

const PUB = resolve(__dirname, "../../../public/pixel-house");
const HOUSE = Object.fromEntries(
  STRIP_ROOMS.map((r) => {
    const layout = JSON.parse(readFileSync(resolve(PUB, r, "layout.json"), "utf-8")) as { floor: { y: number }; items: (DepthItem & { empty?: boolean })[] };
    const items = layout.items.filter((i) => !i.empty).map((i) => ({ ...i, zone: itemZone(r, i.id, i.y + i.h, layout.floor.y) }));
    const { depth, on } = stackItems(r, items);
    return [r, items.map((i) => ({ ...i, depth: depth[i.id], on: on[i.id] }))];
  }),
) as Record<RoomId, PlacedItem[]>;
/** PNG 的寬、高寫在檔頭第 16～23 個位元組 */
const pngSize = (name: string) => {
  const b = readFileSync(resolve(PUB, "mess", `${name}.png`));
  return { w: b.readUInt32BE(16), h: b.readUInt32BE(20) };
};

describe("髒亂的圖和位置", () => {
  it("圖的大小跟程式裡寫的一樣；沒有多出來沒用到的圖", () => {
    for (const d of DIRT) expect(pngSize(d.id), d.id).toEqual({ w: d.w, h: d.h });
    for (const [k, size] of Object.entries(MESS_SIZE)) expect(pngSize(k), k).toEqual(size);
    const used = [...DIRT.map((d) => d.id), ...Object.keys(MESS_SIZE), "tool-broom", "tool-cloth", "tool-mop", "tool-sponge"].map((n) => `${n}.png`);
    expect(readdirSync(resolve(PUB, "mess")).sort()).toEqual(used.sort());
  });

  it("每一處都跟著一件真的家具；搬家具會跟著走，但不會跑出房間", () => {
    for (const d of DIRT) {
      const host = HOUSE[d.room].find((i) => i.id === d.anchor);
      expect(host, d.id).toBeTruthy();
      const defaults = { [d.anchor]: { x: host!.x, y: host!.y } };
      expect(dirtAt(d, defaults, defaults)).toEqual({ x: d.x, y: d.y });
      expect(dirtAt(d, { [d.anchor]: { x: host!.x + 1, y: host!.y } }, defaults).x).toBe(Math.min(d.x + 1, ROOM_W - d.w));
      for (const [dx, dy] of [[-200, -300], [200, 300]]) {
        const p = dirtAt(d, { [d.anchor]: { x: host!.x + dx, y: host!.y + dy } }, defaults);
        expect(p.x >= 0 && p.x + d.w <= ROOM_W && p.y >= 0 && p.y + d.h <= ROOM_H, d.id).toBe(true);
      }
    }
  });

  it("床靠到最右邊：衣服堆換到床的左邊，他站得到", () => {
    const heap = DIRT.find((d) => d.id === "b-clothes")!;
    const at = dirtAt(heap, { bed: { x: 60, y: 190 } }, { bed: { x: 5, y: 182 } });
    expect(at).toEqual({ x: 60 - heap.w - 2, y: heap.y + 8 });
    for (const d of DIRT)
      for (const x of [0, 40, ROOM_W - d.w]) {
        const s = dirtStand(d, { x, y: d.y });
        expect(s.x >= 8 && s.x <= ROOM_W - 8 && s.y >= 158, d.id).toBe(true);
      }
    expect(dirtStand(heap, { x: heap.x, y: heap.y })).toEqual({ x: heap.stand[0], y: heap.stand[1] });
  });

  it("至少看得到一半：沙發後面的灰塵球只有腳被擋住", () => {
    for (const d of DIRT) {
      if (d.lies === "on") continue;
      const others = d.lies === "flat" ? HOUSE[d.room].filter((i) => i.id !== d.anchor) : HOUSE[d.room];
      expect(coveredBy({ x: d.x + d.w / 2, y: d.y + d.h }, d.w, d.h, others), d.id).toBeLessThan(0.5);
    }
    const sofa = HOUSE.living.find((i) => i.id === "sofa")!;
    const bunny = DIRT.find((d) => d.id === "l-dust-a")!;
    expect(bunny.y).toBeLessThan(sofa.y);
    expect(bunny.y + bunny.h).toBeGreaterThan(sofa.y);
  });

  it("他去清的時候站得到，而且就在旁邊", () => {
    const all = [...DIRT.map((d) => ({ id: d.id, room: d.room, x: d.x, y: d.y, w: d.w, h: d.h, stand: d.stand, back: d.pose === "back" })), ...MESS_SPOTS.map((m) => ({ ...m, ...MESS_SIZE.pee, back: false }))];
    for (const d of all) {
      const floor = HOUSE[d.room].filter((i) => i.zone === "floor" && i.depth > 0 && !i.on);
      const [x, y] = d.stand;
      // 洗碗站在流理台前面（本來就靠牆）
      if (!d.back) expect(nearestFree(d.room, { x, y }, blocksFor("person", floor)), d.id).toEqual({ room: d.room, x, y });
      const gap = Math.max(d.x - x, x - (d.x + d.w), 0);
      expect(gap, d.id).toBeLessThanOrEqual(16);
      if (!d.back) expect(gap, d.id).toBeGreaterThan(3);
    }
  });
});

describe("濕腳印", () => {
  const wet: WetSpot = { room: "bath", x: 30, y: 160, w: 20, h: 12, ink: "water" };
  const from: Spot = { room: "bath", x: 10, y: 166 };
  const walk = (to: Spot, at = from): Seg[] => paceRoute(at, [to], 30);

  it("踩過水之後才有腳印，左右腳輪流，越走越淡，走幾步就乾了", () => {
    let feet = dryFeet();
    const prints = [];
    let at = from;
    for (const s of walk({ room: "bath", x: 125, y: 166 })) {
      const got = wetPrints(at, s, [wet], feet);
      feet = got.feet;
      prints.push(...got.prints);
      at = s.to;
    }
    expect(prints).toHaveLength(PRINTS);
    expect(prints.every((p) => p.x > 50 && p.ink === "water")).toBe(true);
    expect(new Set(prints.map((p) => Math.sign(p.y - 166)))).toEqual(new Set([1, -1]));
    for (let i = 1; i < prints.length; i++) expect(prints[i].wet).toBeLessThan(prints[i - 1].wet);
    expect(feet.left).toBe(0);
  });

  it("沒踩到水就沒有；跳起來那一段不留，落地後繼續", () => {
    const [a] = walk({ room: "bath", x: 20, y: 200 });
    expect(wetPrints(from, a, [wet], dryFeet()).prints).toEqual([]);
    expect(wetPrints(from, a, [], dryFeet()).prints).toEqual([]);
    const damp = { ...dryFeet(), left: 3 };
    expect(wetPrints(from, { ...a, jump: "up" }, [wet], damp)).toEqual({ prints: [], feet: damp });
  });

  it("走到隔壁房間，腳還是濕的", () => {
    const edge: Spot = { room: "bedroom", x: 130, y: 166 };
    const seg: Seg = { to: { room: "bedroom", x: 60, y: 166 }, ms: 2000, ease: "linear", v0: 35, v1: 35, dx: -70 };
    const got = wetPrints(edge, seg, [wet], { ...dryFeet(), left: 4, ink: "milk" });
    expect(got.prints).toHaveLength(4);
    expect(got.prints.every((p) => p.room === "bedroom" && p.ink === "milk")).toBe(true);
    expect(got.prints[0].delay).toBeGreaterThan(0);
    expect(got.prints[3].delay).toBeLessThan(2000);
  });
});
