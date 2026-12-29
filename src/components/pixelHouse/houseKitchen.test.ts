import { describe, expect, it } from "vitest";
import {
  addStock,
  COOK_LINES,
  cravingOf,
  emptyKitchen,
  foodToBuy,
  ING,
  listFood,
  listOwn,
  missingFor,
  parseKitchen,
  RECIPE_BY_ID,
  recipeCost,
  RECIPES,
  sellPrice,
  SHOP_LIST_MAX,
  starsOf,
  STOCK_MAX,
  stockCost,
  stockText,
  TRIP_MS,
  useStock,
} from "./houseKitchen";

const NOW = 1_800_000_000_000;

describe("食譜", () => {
  it("每道三步、食材都認得", () => {
    for (const r of RECIPES) {
      expect(r.steps).toHaveLength(3);
      for (const id of r.needs) expect(ING[id]).toBeTruthy();
    }
  });
  it("一顆星賣掉會賠，三顆星會賺", () => {
    for (const r of RECIPES) {
      expect(sellPrice(r, 1)).toBeLessThan(recipeCost(r));
      expect(sellPrice(r, 3)).toBeGreaterThan(recipeCost(r));
    }
  });
  it("一開始冰箱裡的食材就能做菜", () => {
    expect(RECIPES.some((r) => !missingFor(r, emptyKitchen().stock).length)).toBe(true);
  });
  it("星星照平均", () => {
    expect(starsOf([1, 1, 1])).toBe(3);
    expect(starsOf([0.6, 0.6, 0.6])).toBe(2);
    expect(starsOf([0, 0, 0])).toBe(1);
    expect(starsOf([])).toBe(1);
  });
  it("今天想吃什麼：同一天一樣，換一天會變", () => {
    expect(cravingOf("2026-12-29", "a")).toBe(cravingOf("2026-12-29", "a"));
    expect(new Set(Array.from({ length: 30 }, (_, i) => cravingOf(`2026-12-${i + 1}`, "a"))).size).toBeGreaterThan(4);
  });
  it("每種情況都有話說", () => {
    for (const l of Object.values(COOK_LINES)) expect(l.length).toBeGreaterThan(0);
  });
});

describe("庫存", () => {
  it("用掉剛好的份數，用完就拿掉；不夠就不能做，也不會扣", () => {
    const stock = { tomato: 1, egg: 2 };
    expect(useStock(stock, RECIPE_BY_ID.tomatoEgg)).toEqual({ egg: 1 });
    expect(stock).toEqual({ tomato: 1, egg: 2 });
    expect(useStock({ tomato: 1 }, RECIPE_BY_ID.tomatoEgg)).toBeNull();
  });
  it("不會超過上限", () => {
    expect(addStock({ egg: STOCK_MAX - 1 }, { egg: 5, rice: 2 })).toEqual({ egg: STOCK_MAX, rice: 2 });
  });
});

describe("購物清單", () => {
  it("一樣的食材加份數，不會重複寫", () => {
    let l = listFood([], "egg", 1, "a");
    l = listFood(l, "egg", 2, "b");
    expect(l).toHaveLength(1);
    expect(foodToBuy(l)).toEqual({ egg: 3 });
  });
  it("自己要買的不算進食材的錢；空白、重複的不加", () => {
    let l = listOwn([], "  牙膏 ", false, "a");
    l = listOwn(l, "牙膏", true, "b");
    l = listOwn(l, "   ", false, "c");
    expect(l.map((i) => i.text)).toEqual(["牙膏"]);
    expect(foodToBuy(l)).toEqual({});
  });
  it("外送比較貴", () => {
    expect(stockCost({ egg: 2 }, true)).toBeGreaterThan(stockCost({ egg: 2 }));
    expect(stockText({ egg: 2, tomato: 1 })).toBe("番茄、雞蛋×2");
  });
});

describe("讀存檔", () => {
  it("舊的存檔沒有廚房：給一開始的食材", () => {
    expect(parseKitchen(undefined, NOW)).toEqual(emptyKitchen());
  });
  it("食材用光了就是空的，不會又送一次", () => {
    expect(parseKitchen({ stock: {} }, NOW).stock).toEqual({});
  });
  it("壞掉的內容不會進來", () => {
    const k = parseKitchen({ stock: { egg: -2, tomato: 2.7, dragon: 3, rice: "x" }, best: { curry: 5, ramen: 2 }, served: { dish: "gold", stars: 3, at: 1 }, list: [{ id: "a", text: "" }, 3, { id: "b", text: "水", n: 99 }, { id: "b", text: "重複" }], trip: { until: "x" } }, NOW);
    expect(k.stock).toEqual({ tomato: 2 });
    expect(k.best).toEqual({ ramen: 2 });
    expect(k.served).toBeNull();
    expect(k.list).toEqual([{ id: "b", text: "水", n: STOCK_MAX, done: false }]);
    expect(k.trip).toBeNull();
  });
  it("清單太長會截掉", () => {
    expect(parseKitchen({ list: Array.from({ length: 200 }, (_, i) => ({ id: `${i}`, text: `${i}` })) }, NOW).list).toHaveLength(SHOP_LIST_MAX);
  });
  it("手機時間往回調：他最多再五分鐘就回來", () => {
    const k = parseKitchen({ stock: {}, trip: { until: NOW + 9e9, items: { egg: 1 }, charId: "a" } }, NOW);
    expect(k.trip).toEqual({ until: NOW + TRIP_MS, items: { egg: 1 }, charId: "a" });
  });
  it("存進去再讀出來一樣", () => {
    const k = { ...emptyKitchen(), best: { curry: 3 as const }, served: { dish: "curry" as const, stars: 3 as const, at: NOW }, list: listOwn(listFood([], "egg", 2, "x"), "水", true, "y") };
    expect(parseKitchen(JSON.parse(JSON.stringify(k)), NOW)).toEqual(k);
  });
});
