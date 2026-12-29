import { describe, expect, it } from "vitest";
import { ALL_LINES, byDay, cookiesLeft, cookieSpot, COOKIES, isFull, monthKey, monthSum, parseEntries, parseMeta, press, putIn, remark, runsOut, shiftMonth, tellText, type Entry } from "./houseLedger";

const at = (d: number, h = 12) => new Date(2026, 11, d, h).getTime();
const e = (id: string, amount: number, cat: Entry["cat"], d = 5, note = ""): Entry => ({ id, at: at(d), amount, cat, note });

describe("記帳", () => {
  it("數字鍵：小數兩位、最多八位、開頭的 0 不留", () => {
    const type = (keys: string) => [...keys].reduce((t, k) => press(t, k === "<" ? "back" : k), "");
    expect(type("120")).toBe("120");
    expect(type("007")).toBe("7");
    expect(type(".5")).toBe("0.5");
    expect(type("1.2.34")).toBe("1.23");
    expect(type("123456789")).toBe("12345678");
    expect(type("12<<<")).toBe("");
  });
  it("加總：收入不算花掉，花最多的分類在前面，小數不會跑掉", () => {
    const s = monthSum([e("a", 0.1, "drink"), e("b", 0.2, "drink"), e("c", 90, "food"), e("d", 30000, "income")]);
    expect(s).toEqual({ spend: 90.3, income: 30000, cats: [{ id: "food", sum: 90, n: 1 }, { id: "drink", sum: 0.3, n: 2 }] });
  });
  it("照日子分組，新的在上面", () => {
    const g = byDay([e("a", 10, "food", 3), e("b", 20, "food", 9), e("c", 5, "income", 3)]);
    expect(g.map((d) => [d.day, d.spend, d.items.length])).toEqual([["12/9", 20, 1], ["12/3", 10, 2]]);
  });
  it("月份往前往後會跨年", () => {
    expect(monthKey(new Date(2026, 0, 31))).toBe("2026-01");
    expect(shiftMonth("2026-01", -1)).toBe("2025-12");
    expect(shiftMonth("2026-12", 1)).toBe("2027-01");
  });
  it("餅乾罐：滿的、剩一點點、超支", () => {
    expect(cookiesLeft(3000, 0)).toBe(COOKIES);
    expect(cookiesLeft(3000, 1500)).toBe(15);
    expect(cookiesLeft(3000, 2999)).toBe(1);
    expect(cookiesLeft(3000, 5000)).toBe(0);
    expect(cookiesLeft(0, 100)).toBe(0);
    for (let i = 0; i < COOKIES; i++) {
      const p = cookieSpot(i);
      expect(p.x).toBeGreaterThan(3);
      expect(p.x + 13).toBeLessThan(74);
      expect(p.y).toBeGreaterThan(14);
      expect(p.y + 9).toBeLessThan(83);
    }
  });
  it("照這個速度幾號吃完", () => {
    const now = new Date(2026, 11, 10);
    expect(runsOut(3000, 2000, now)).toBe(16);
    expect(runsOut(3000, 900, now)).toBeNull();
    expect(runsOut(3000, 3500, now)).toBeNull();
    expect(runsOut(3000, 2000, new Date(2026, 11, 2))).toBeNull();
    expect(runsOut(3000, 2990, now)).toBe(11);
  });
  it("他說的話：罐子空了先說罐子，半夜吃東西說宵夜，都很短", () => {
    const r = () => 0;
    expect(remark(e("a", 100, "food"), { budget: 1000, spend: 1200, hour: 12 }, r)).toContain("空了");
    expect(remark(e("a", 300, "shop"), { budget: 1000, spend: 300, hour: 12 }, r)).toContain("大");
    expect(remark(e("a", 100, "food"), { budget: 0, spend: 100, hour: 1 }, r)).toContain("宵夜");
    expect(remark(e("a", 100, "income"), { budget: 100, spend: 500, hour: 1 }, r)).toContain("進帳");
    for (const l of ALL_LINES) expect(l.length, l).toBeLessThanOrEqual(12);
  });
  it("跟他說的內容", () => {
    expect(tellText(e("a", 1200, "shop"))).toBe("{user}記帳：購物花了 1,200 元");
    expect(tellText(e("a", 65, "drink", 5, "珍奶"))).toBe("{user}記帳：「珍奶」花了 65 元");
  });
  it("存錢筒：放進去、拿出來不會變負的", () => {
    const g = putIn({ name: "旅行", target: 1000, saved: 900 }, 100);
    expect(isFull(g)).toBe(true);
    expect(putIn(g, -5000).saved).toBe(0);
  });
  it("存檔：壞掉的不收", () => {
    expect(parseEntries("x")).toEqual([]);
    expect(parseEntries([e("a", 10, "food"), { id: "b", at: 1, amount: -5, cat: "food" }, { id: "c", at: 1, amount: 5, cat: "??" }, null])).toHaveLength(1);
    expect(parseMeta(null)).toEqual({ budget: 0, goal: null });
    expect(parseMeta({ budget: 1, goal: { target: 100, saved: "x" } })).toEqual({ budget: 1, goal: { name: "", target: 100, saved: 0 } });
  });
});
