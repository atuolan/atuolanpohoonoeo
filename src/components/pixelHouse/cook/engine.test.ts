import { describe, expect, it } from "vitest";
import { BOWL, Chop, CUT_INFO, FLIP_PERFECT, makeStep, PAN, Paw, VIEW_H, VIEW_W, type AnyStep, type Input } from "./engine";
import { RECIPES, starsOf, type StepDef } from "../houseKitchen";
import sheet from "./food.json";

const DT = 1 / 60;
/** 固定的亂數：每次跑都一樣 */
function seeded(seed: number) {
  let s = seed;
  return () => ((s = (Math.imul(s, 1103515245) + 12345) & 0x7fffffff) / 0x7fffffff);
}

/** 讓一個「玩家」玩一步，回傳花幾秒、幾分 */
function play(def: StepDef, hand: (s: AnyStep, input: Input, dt: number) => void, seed = 7) {
  const s = makeStep(def, seeded(seed));
  const input: Input = { down: false, tap: false, x: 65, y: 60 };
  let t = 0;
  while (!s.done && t < 60) {
    input.tap = false;
    hand(s, input, DT);
    s.tick(DT, input);
    s.events.length = 0;
    t += DT;
  }
  return { t, score: s.score, step: s };
}

/** 照著說明玩、手很穩的人 */
function good(s: AnyStep, i: Input) {
  switch (s.def.kind) {
    case "chop": {
      const c = s as Chop;
      i.tap = c.info.marks.some((m, n) => c.marks[n] === null && Math.abs(c.knife - m) < 1);
      break;
    }
    case "mix":
      i.down = true;
      i.x = BOWL.x + Math.cos(s.t * 9) * 28;
      i.y = BOWL.y + Math.sin(s.t * 9) * 12;
      break;
    case "fry":
      // 沿著鍋底來回撥，一圈一圈換位置
      i.down = true;
      i.x = PAN.x + Math.sin(s.t * 5.5) * 34;
      i.y = PAN.y + Math.sin(s.t * 1.9) * 19;
      break;
    case "flip": {
      const it = (s as Extract<AnyStep, { items: unknown }>).items.find((x) => x.side < 2 && !x.air && x.wait <= 0 && x.heat >= FLIP_PERFECT[0] + 0.05);
      if (it) Object.assign(i, { tap: true, x: it.x, y: it.y });
      break;
    }
    case "simmer": {
      const m = s as Extract<AnyStep, { heat: number }>;
      i.down = m.heat < m.target;
      break;
    }
    case "season": {
      const m = s as Extract<AnyStep, { amount: number }>;
      i.down = m.amount < m.target - 0.01 && m.rest === 0;
      break;
    }
  }
}

const everyStep = RECIPES.flatMap((r) => r.steps.map((def, n) => ({ name: `${r.name}第 ${n + 1} 步`, def })));

describe("做菜的步驟", () => {
  it.each(everyStep)("$name：照說明玩的人拿得到三顆星的分數，而且十三秒內會結束", ({ def }) => {
    for (const seed of [3, 11, 42]) {
      const { t, score } = play(def, good, seed);
      expect(score).toBeGreaterThanOrEqual(0.84);
      expect(t).toBeLessThan(13);
    }
  });

  it.each(everyStep)("$name：完全不動也會結束，不會卡住，分數很低", ({ def }) => {
    const { t, score } = play(def, () => {});
    expect(t).toBeLessThan(20);
    expect(score).toBeLessThan(0.58);
  });

  it.each(everyStep)("$name：一直亂按不會拿到三顆星", ({ def }) => {
    const { score } = play(def, (s, i) => {
      i.down = true;
      i.tap = Math.floor(s.t * 7) !== Math.floor((s.t - DT) * 7);
      i.x = 40;
      i.y = 60;
    });
    expect(starsOf([score])).toBeLessThan(3);
  });

  it("分數、進度一直在 0～1", () => {
    for (const { def } of everyStep) {
      play(def, (s, i) => {
        good(s, i);
        expect(s.progress).toBeGreaterThanOrEqual(0);
        expect(s.progress).toBeLessThanOrEqual(1);
        expect(s.score).toBeLessThanOrEqual(1);
      });
    }
  });
});

describe("圖和規則對得起來", () => {
  const rects = sheet.rects as unknown as Record<string, [number, number, number, number]>;
  it("每一道菜、每一樣食材都有圖", () => {
    for (const r of RECIPES) {
      expect(rects[`dish-${r.id}`], r.name).toBeTruthy();
      expect(rects[`plate-${r.id}`], r.name).toBeTruthy();
      for (const id of r.needs) expect(rects[`i-${id}`], id).toBeTruthy();
    }
  });
  it("砧板上的食材大小、虛線位置跟圖一樣", () => {
    for (const [id, info] of Object.entries(CUT_INFO)) {
      const [, , w, h] = rects[`cut-${id}`];
      expect([w, h], id).toEqual([info.w, info.h]);
      expect(info.w).toBeLessThan(VIEW_W - 10);
      for (const m of info.marks) expect(m > 4 && m < info.w - 4).toBe(true);
    }
  });
});

describe("寵物伸手偷吃", () => {
  it("點到牠就縮回去，沒偷到", () => {
    const p = new Paw(100);
    for (let i = 0; i < 60; i++) p.tick(DT);
    expect(p.hits(100, VIEW_H - 5)).toBe(true);
    expect(p.hits(20, VIEW_H - 5)).toBe(false);
    p.shoo();
    let stole = false;
    for (let i = 0; i < 300; i++) stole = p.tick(DT) || stole;
    expect(stole).toBe(false);
    expect(p.stage).toBe("gone");
  });
  it("沒理牠會偷走一次，只有一次", () => {
    const p = new Paw(100);
    let n = 0;
    for (let i = 0; i < 600; i++) if (p.tick(DT)) n++;
    expect(n).toBe(1);
    expect(p.stage).toBe("gone");
  });
});
