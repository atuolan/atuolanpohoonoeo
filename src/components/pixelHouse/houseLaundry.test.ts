import { describe, expect, it } from "vitest";
import { checkSeason, dryMs, emptyCloset, FOLD_PAY, hangItems, LAUNDRY_DAILY_CAP, LAUNDRY_LINES, nextNote, NOTES, parseLaundry, PINK, SEASON_LINES, seasonOf, starsOf, waitText, wearSet, type SeasonSet } from "./houseLaundry";
import { defaultOutfit } from "./wardrobeLogic";
import { isBad, Scrub, Sort, Wring, type AnyStep, type Input } from "./laundry/engine";

const DT = 1 / 60;
function seeded(seed: number) {
  let s = seed;
  return () => ((s = (Math.imul(s, 1103515245) + 12345) & 0x7fffffff) / 0x7fffffff);
}
function play<T extends AnyStep>(st: T, act: (st: T, i: Input) => void, max = 90): T {
  const input: Input = { down: false, tap: false, x: 65, y: 60 };
  while (!st.done && st.t < max) {
    input.tap = false;
    act(st, input);
    st.tick(DT, input);
  }
  return st;
}

describe("① 丟進盆裡", () => {
  const bads = ["red", "phone", "pet"] as const;
  it("看到不能洗的，0.6 秒後點它：都攔得下來、滿分", () => {
    for (const seed of [1, 7, 42, 99]) {
      const st = play(new Sort(bads, seeded(seed)), (s, i) => {
        const f = s.flies.find((v) => v.state === "in" && isBad(v.what) && v.t * 1.75 > 0.6);
        if (f) Object.assign(i, { tap: true, x: f.x, y: f.y });
      });
      expect(st.done).toBe(true);
      expect(st.leaked).toEqual([]);
      expect(st.score).toBe(1);
      expect(st.t).toBeLessThan(14);
    }
  });
  it("都不點：全部漏進去，還是會結束", () => {
    const st = play(new Sort(bads, seeded(3)), () => {});
    expect([...st.leaked].sort()).toEqual(["pet", "phone", "red"]);
    expect(st.score).toBe(0);
  });
  it("一直亂點會把好衣服也點掉", () => {
    const st = play(new Sort(bads, seeded(3)), (s, i) => {
      const f = s.flies[0];
      if (f) Object.assign(i, { tap: true, x: f.x, y: f.y });
    });
    expect(st.tossed).toBe(6);
    expect(st.score).toBeLessThan(0.4);
  });
});

describe("② 搓、③ 擰乾", () => {
  it("一般人的速度來回搓，十五秒內搓得完", () => {
    for (const seed of [2, 8, 31]) {
      const st = play(new Scrub(seeded(seed)), (s, i) => {
        const v = s.stains.find((a) => a.left > 0)!;
        // 每秒來回三趟、左右 10 格
        Object.assign(i, { down: true, x: v.x + Math.sin(s.t * 19) * 10, y: v.y });
      });
      expect(st.done).toBe(true);
      expect(st.found).toBe(true);
      expect(st.score).toBeGreaterThan(0.9);
      expect(st.t).toBeGreaterThan(4);
    }
  });
  it("按著不動不會變乾淨；髒的地方都在衣服上", () => {
    const st = play(new Scrub(seeded(5)), (_s, i) => Object.assign(i, { down: true, x: 60, y: 60 }), 5);
    expect(st.progress).toBe(0);
    for (const s of st.stains) {
      expect(s.x).toBeGreaterThan(40);
      expect(s.x).toBeLessThan(90);
      expect(s.y).toBeGreaterThan(34);
      expect(s.y).toBeLessThan(92);
    }
  });
  it("左右來回拉九下就擰乾；同一邊一直拉、只抖一下都不算", () => {
    const ok = play(new Wring(), (s, i) => Object.assign(i, { down: true, x: 65 + Math.sin(s.t * 7) * 30 }));
    expect(ok.done).toBe(true);
    expect(ok.score).toBe(1);
    const small = play(new Wring(), (s, i) => Object.assign(i, { down: true, x: 65 + Math.sin(s.t * 20) * 8 }), 5);
    expect(small.water).toBe(1);
    const one = play(new Wring(), (s, i) => Object.assign(i, { down: true, x: s.t * 20 }), 5);
    expect(one.water).toBeGreaterThan(0.85);
  });
});

describe("曬衣服", () => {
  it("冬天比夏天慢、沒擰乾更慢", () => {
    expect(dryMs("winter", 1)).toBeGreaterThan(dryMs("summer", 1));
    expect(dryMs("spring", 0.4)).toBeGreaterThan(dryMs("spring", 1));
    expect(dryMs("summer", 1)).toBe(2 * 3600_000);
  });
  it("還要多久", () => {
    expect(waitText(30_000)).toBe("1 分鐘");
    expect(waitText(90 * 60_000)).toBe("1 個半小時");
    expect(waitText(125 * 60_000)).toBe("2 個小時");
  });
  it("星星和金幣：一天的上限剛好兩次三顆星", () => {
    expect(starsOf([1, 1, 0.9])).toBe(3);
    expect(starsOf([0.66, 1, 0.5])).toBe(2);
    expect(starsOf([])).toBe(1);
    expect(FOLD_PAY[3] * 2).toBe(LAUNDRY_DAILY_CAP);
  });
  it("混到紅襪子全部變粉紅，毛巾不變", () => {
    const pink = hangItems({ shirt: "#ffffff", jacket: "#222222", pants: "#333333" }, true);
    expect(pink.filter((i) => i.kind === "shirt" || i.kind === "jacket").every((i) => i.color === PINK)).toBe(true);
    expect(pink.find((i) => i.kind === "towel")?.color).toBeNull();
    expect(hangItems({ shirt: "#ffffff", jacket: null, pants: "#333333" }, false)).toHaveLength(5);
  });
  it("小紙條先給沒看過的", () => {
    expect(nextNote([0, 1, 2, 3, 4, 5, 6], () => 0)).toBe(7);
    expect(nextNote(NOTES.map((_, i) => i), () => 0)).toBe(0);
  });
});

describe("換季", () => {
  const set: SeasonSet = { outfit: { ...defaultOutfit("boy"), owned: ["boy/shirt/02"] }, skins: null };
  it("幾月是哪一季", () => {
    const at = (m: number) => seasonOf(new Date(2026, m - 1, 10));
    expect([1, 2, 3, 5, 6, 8, 9, 11, 12].map(at)).toEqual(["winter", "winter", "spring", "spring", "summer", "summer", "autumn", "autumn", "winter"]);
  });
  it("第一次只記住；換季才換上存好的那一套；關掉自動只提醒", () => {
    const first = checkSeason(emptyCloset(), "autumn");
    expect(first.turned).toBe(false);
    const c = { ...first.closet, sets: { winter: set } };
    expect(checkSeason(c, "autumn").turned).toBe(false);
    expect(checkSeason(c, "winter")).toMatchObject({ turned: true, wear: set, closet: { last: "winter" } });
    expect(checkSeason({ ...c, auto: false }, "winter")).toMatchObject({ turned: true, wear: null });
  });
  it("換上舊的一套，後來買的款式還在", () => {
    expect(wearSet(set, { ...defaultOutfit("boy"), owned: ["boy/hair/03"] }).owned.sort()).toEqual(["boy/hair/03", "boy/shirt/02"]);
  });
  it("存檔：壞掉的欄位不收，時間往回調也會乾", () => {
    const now = 1e12;
    expect(parseLaundry(null, now).line).toBeNull();
    expect(parseLaundry({ line: { at: 1, dryAt: 2, items: [{ kind: "car" }] } }, now).line).toBeNull();
    const l = parseLaundry({ line: { at: now * 2, dryAt: now * 2, items: [{ kind: "shirt", color: "red" }], stars: 9 }, notes: [1, 1, 99, "x"], closets: { a: { sets: { winter: set, mars: set }, last: "mars" } } }, now);
    expect(l.line).toMatchObject({ at: now, stars: 1, items: [{ kind: "shirt", color: null }] });
    expect(l.line!.dryAt).toBeLessThanOrEqual(now + 9 * 3600_000);
    expect(l.notes).toEqual([1]);
    expect(l.closets.a).toMatchObject({ auto: true, last: null });
    expect(Object.keys(l.closets.a.sets)).toEqual(["winter"]);
  });
  it("話都很短", () => {
    const L = LAUNDRY_LINES;
    for (const l of [...L.sort, ...L.scrub, ...L.wring, ...Object.values(L.saved), ...Object.values(L.leaked), ...L.oops, ...L.clean, ...L.squeeze, ...L.fold, L.find, L.pink, ...Object.values(SEASON_LINES)]) expect(l.length, l).toBeLessThanOrEqual(14);
  });
});
