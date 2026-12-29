import { describe, expect, it } from "vitest";
import { CAUGHT_MAX, DIARY_LINES, firstLine, hasUnread, Sneak, SNEAK_SEC } from "./houseDiary";

const DT = 1 / 60;
function seeded(seed: number) {
  let s = seed;
  return () => ((s = (Math.imul(s, 1103515245) + 12345) & 0x7fffffff) / 0x7fffffff);
}
function play(hold: (s: Sneak, seen: number) => boolean, seed = 5) {
  const s = new Sneak(seeded(seed));
  let since = 0;
  while (!s.end && s.t < 120) {
    since = s.look === "away" ? 0 : since + DT;
    s.tick(DT, hold(s, since));
  }
  return s;
}

describe("偷看日記", () => {
  it("看到他要回頭就放手的人（反應 0.35 秒）不會被抓，半分鐘內看得到", () => {
    for (const seed of [1, 7, 42, 99]) {
      const s = play((g, seen) => g.look === "away" || seen < 0.35, seed);
      expect(s.end).toBe("sneaked");
      expect(s.caught).toBe(0);
      expect(s.t).toBeGreaterThan(SNEAK_SEC);
      expect(s.t).toBeLessThan(35);
    }
  });
  it("一直按著不放：被抓三次他就投降，不會卡住", () => {
    for (const seed of [1, 7, 42]) {
      const s = play(() => true, seed);
      expect(s.end === "gaveUp" ? s.caught === CAUGHT_MAX : s.caught < CAUGHT_MAX).toBe(true);
      expect(s.t).toBeLessThan(60);
    }
  });
  it("完全沒按不會自己打開", () => {
    const s = play(() => false);
    expect(s.end).toBeNull();
    expect(s.slide).toBe(0);
  });
  it("有沒有新的一篇", () => {
    expect(hasUnread([], 0)).toBe(false);
    expect(hasUnread([{ createdAt: 5 }], 5)).toBe(false);
    expect(hasUnread([{ createdAt: 5 }, { createdAt: 9 }], 5)).toBe(true);
  });
  it("清單上的第一句：去掉記號，太長會截", () => {
    expect(firstLine("# 今天\n\n**下雨**了")).toBe("今天 下雨了");
    expect(firstLine("字".repeat(80)).length).toBe(35);
  });
  it("話都很短", () => {
    for (const l of [...DIARY_LINES.turning, ...DIARY_LINES.caught, ...DIARY_LINES.after, ...DIARY_LINES.unaware, ...DIARY_LINES.ask, DIARY_LINES.gaveUp]) expect(l.length, l).toBeLessThanOrEqual(14);
  });
});
