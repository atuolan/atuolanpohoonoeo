import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { GENRES } from "./houseMovie";
import { peakFrame, TV_FRAMES, TV_GLASS, TV_SHOWS, tvShow } from "./houseTv";

const png = (file: string) => {
  const b = readFileSync(resolve(process.cwd(), "public/pixel-house/living", file));
  return { w: b.readUInt32BE(16), h: b.readUInt32BE(20) };
};

describe("電視", () => {
  it("每一種電影都有畫面；圖的大小對得上，玻璃在電視裡面", () => {
    for (const g of GENRES) expect(TV_SHOWS).toContain(g.id);
    expect(png("tv-shows.png")).toEqual({ w: TV_GLASS.w * TV_FRAMES, h: TV_GLASS.h * TV_SHOWS.length });
    const tv = png("items/tv.png");
    expect(TV_GLASS.x + TV_GLASS.w).toBeLessThan(tv.w);
    expect(TV_GLASS.y + TV_GLASS.h).toBeLessThan(tv.h);
  });

  it("他嚇到的那一刻，恐怖片跳到鬼臉；不是重頭戲就照原本的放", () => {
    expect(peakFrame("horror", "scare")).toBe(6);
    expect(peakFrame("horror", "laugh")).toBeNull();
    expect(peakFrame("comedy", "laugh")).toBe(4);
    expect(peakFrame("tear", "peek")).toBeNull();
    expect(peakFrame(undefined, "scare")).toBeNull();
    for (const g of GENRES) expect((Object.keys(g.beats) as (keyof typeof g.beats)[]).some((k) => peakFrame(g.id, k) !== null)).toBe(true);
  });

  it("看電影播那一種，播完跑演職員表；他在看電視、打電動才亮", () => {
    const base = { watching: false, over: false, genre: undefined, act: undefined };
    expect(tvShow(base)).toBeNull();
    expect(tvShow({ ...base, act: "sofa" })).toBeNull();
    expect(tvShow({ ...base, act: "tv" })).toBe("show");
    expect(tvShow({ ...base, act: "game" })).toBe("game");
    expect(tvShow({ watching: true, over: false, genre: "tear", act: "movie" })).toBe("tear");
    expect(tvShow({ watching: true, over: true, genre: "tear", act: "movie" })).toBe("end");
  });
});
