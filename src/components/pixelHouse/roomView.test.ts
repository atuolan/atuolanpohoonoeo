import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { NIGHT_ITEMS, STRIP_ROOMS, type RoomId } from "./houseData";
import { stackItems, type DepthItem } from "./houseLogic";
import type { PlacedItem } from "./houseSpots";
import { lampOn, lampsOf, lit } from "./roomLight";
import { SEASONS } from "./houseLaundry";
import { flyerCells, glassOf, panOf, VIEW_H, VIEW_W, viewFile, viewOffsets, viewPos } from "./roomView";

const ROOT = resolve(__dirname, "../../../public/pixel-house");
const size = (p: string) => {
  const b = readFileSync(p);
  return [b.readUInt32BE(16), b.readUInt32BE(20)];
};
function items(r: RoomId): PlacedItem[] {
  const list = (JSON.parse(readFileSync(`${ROOT}/${r}/layout.json`, "utf-8")) as { items: DepthItem[] }).items;
  const { depth, on } = stackItems(r, list.map((i) => ({ ...i, zone: "wall" as const })));
  return list.map((i) => ({ ...i, zone: "wall" as const, depth: depth[i.id], on: on[i.id] }));
}

describe("窗外的風景", () => {
  it("白天、黃昏、晚上的圖都有，大小對；隔牆三張、拉上的浴簾也有", () => {
    for (const s of ["day", "dusk", "night"]) for (const q of SEASONS) expect(size(`${ROOT}/view/${viewFile(s, q)}`)).toEqual([VIEW_W, VIEW_H * 3]);
    for (const n of [1, 2, 3]) expect(size(`${ROOT}/view/post-${n}.png`)).toEqual([26, 282]);
    expect(size(`${ROOT}/bath/items/curtain-closed.png`)).toEqual(size(`${ROOT}/bath/items/curtain.png`));
    for (const c of ["blue", "green", "yellow", "purple"]) expect(existsSync(`${ROOT}/skins/bath/curtain/${c}-closed.png`)).toBe(true);
  });

  it("玻璃在窗戶裡面，風景夠高", () => {
    for (const r of STRIP_ROOMS) {
      expect(NIGHT_ITEMS[r]).toContain("window");
      const win = items(r).find((i) => i.id === "window")!;
      const g = glassOf(r, win);
      expect(g.x > win.x && g.y > win.y && g.x + g.w < win.x + win.w && g.y + g.h < win.y + win.h).toBe(true);
      expect(g.h).toBeLessThanOrEqual(VIEW_H);
    }
  });

  it("滑動時越遠的越跟著你走，停在這間的時候在固定的地方", () => {
    expect(panOf("living", 195)).toBe(0);
    expect(panOf("living", 65)).toBe(-130);
    expect(panOf("bath", 0)).toBe(-130);
    const home = viewOffsets("bedroom", 0);
    const moved = viewOffsets("bedroom", 60);
    const shift = home.map((h, i) => h - moved[i]);
    expect(shift[0]).toBeGreaterThan(shift[1]);
    expect(shift[1]).toBeGreaterThan(shift[2]);
    expect(shift[2]).toBeGreaterThan(0);
    for (const r of STRIP_ROOMS) for (const p of [-130, -7, 0, 88, 130]) for (const o of viewOffsets(r, p, 900)) expect(o >= 0 && o < VIEW_W).toBe(true);
  });

  it("每扇窗戶都露出完整的一層，不會看到圖裡下面那一層", () => {
    for (const r of STRIP_ROOMS) {
      const h = glassOf(r, items(r).find((i) => i.id === "window")!).h;
      for (const i of [0, 1, 2]) {
        const top = -Number(viewPos(r, [0, 0, 0], i).split(" ")[1].replace("px", ""));
        expect(top).toBeGreaterThanOrEqual(i * VIEW_H);
        expect(top + h).toBeLessThanOrEqual((i + 1) * VIEW_H);
      }
    }
  });

  it("小鳥拍翅膀、流星拖尾巴，左右飛都會畫", () => {
    const bird = (n: number, dir: 1 | -1) => flyerCells({ kind: "bird", x: 10, y: 8, dir, n }, "day");
    expect(bird(0, 1).map((c) => `${c.x},${c.y}`)).not.toEqual(bird(1, 1).map((c) => `${c.x},${c.y}`));
    expect(Math.min(...bird(0, 1).map((c) => c.x))).toBe(10);
    expect(Math.max(...bird(0, -1).map((c) => c.x))).toBe(10);
    expect(flyerCells({ kind: "star", x: 10, y: 8, dir: 1, n: 0 }, "night")).toHaveLength(7);
  });
});

describe("晚上的燈", () => {
  const him = { home: true, asleep: false, room: "bedroom" as RoomId };
  it("他在哪間就開哪間，客廳留一盞；睡了全關；白天不開", () => {
    expect(STRIP_ROOMS.filter((r) => lampOn(r, "night", him))).toEqual(["living", "bedroom"]);
    expect(STRIP_ROOMS.filter((r) => lampOn(r, "night", { ...him, asleep: true }))).toEqual([]);
    expect(STRIP_ROOMS.filter((r) => lampOn(r, "night", { ...him, home: false }))).toEqual(["living"]);
    expect(STRIP_ROOMS.some((r) => lampOn(r, "day", him))).toBe(false);
  });
  it("每間開燈都有光；燈跟著家具搬；沒開燈只剩螢幕", () => {
    for (const r of STRIP_ROOMS) expect(lampsOf(r, items(r), { scene: "night", on: true, screen: null }).length, r).toBeGreaterThan(0);
    const L = items("living");
    const at = (list: PlacedItem[]) => lampsOf("living", list, { scene: "night", on: true, screen: null })[0].x;
    expect(at(L.map((i) => (i.id === "lamp" ? { ...i, x: i.x - 40 } : i)))).toBe(at(L) - 40);
    expect(lampsOf("living", L, { scene: "night", on: false, screen: null })).toEqual([]);
    expect(lampsOf("living", L, { scene: "night", on: false, screen: "tv" }).length).toBeGreaterThan(0);
  });
  it("越遠越暗，超出範圍照不到", () => {
    const l = { x: 50, y: 50, rx: 40, ry: 20, power: 1, color: [255, 255, 255] as [number, number, number] };
    expect(lit(l, 50, 50)).toBe(1);
    expect(lit(l, 70, 50)).toBeLessThan(lit(l, 60, 50));
    expect(lit(l, 50, 71)).toBe(0);
  });
});
