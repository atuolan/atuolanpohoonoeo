import { describe, expect, it } from "vitest";
import { chooseGait, GAIT_SPEED, paceRoute, routeLength, segSpot, spotDist, type PetLeg } from "./petMove";
import type { Spot } from "./houseLogic";
import { planRoute } from "./housePath";
import { comeChance, HEART_EVERY, LEAVE_AT, likes, newSession, stroke, tricksOf, WARN_AT } from "./petMood";

const A: Spot = { room: "living", x: 20, y: 172 };
const B: Spot = { room: "bedroom", x: 84, y: 200 };

describe("寵物走路：加速、減速", () => {
  it("切完的每一段接得起來，最後停在目的地，總長一樣", () => {
    const legs = planRoute(A, B);
    const segs = paceRoute(A, legs, 36);
    expect(segs[segs.length - 1].to).toEqual(B);
    expect(routeLength(A, segs.map((s) => s.to))).toBeCloseTo(routeLength(A, legs), 3);
    // 第一段從 0 加速、最後一段減到 0、中間等速
    expect(segs[0]).toMatchObject({ ease: "in", v0: 0, v1: 36 });
    expect(segs[segs.length - 1]).toMatchObject({ ease: "out", v0: 36, v1: 0 });
    for (const s of segs.slice(1, -1)) expect(s.ease).toBe("linear");
    // 每一段花的時間 = 長度 ÷ 平均速度
    let at = A;
    for (const s of segs) {
      expect(s.ms / 1000).toBeCloseTo(spotDist(at, s.to) / ((s.v0 + s.v1) / 2), 2);
      at = s.to;
    }
  });

  it("很短的路也走得完：一半加速、一半減速", () => {
    const to = { ...A, x: 24 };
    const segs = paceRoute(A, [to], 64);
    expect(segs.map((s) => s.ease)).toEqual(["in", "out"]);
    expect(segs[1].to).toEqual(to);
    expect(paceRoute(A, [{ ...A }], 64)).toEqual([]);
  });

  it("跳窗台：跳之前先停下來", () => {
    const up: PetLeg[] = [{ ...A, x: 60 }, { ...A, x: 60, y: 91, jump: "up" }];
    const segs = paceRoute(A, up, 36);
    expect(segs[segs.length - 1].jump).toBe("up");
    expect(segs[segs.length - 2]).toMatchObject({ ease: "out", v1: 0 });
  });

  it("走到一半停下來：停在看到的位置", () => {
    const [seg] = paceRoute(A, [{ ...A, x: 100 }], 40);
    expect(segSpot(A, seg, 0).x).toBeCloseTo(A.x, 5);
    expect(segSpot(A, seg, seg.ms).x).toBeCloseTo(seg.to.x, 5);
    const half = segSpot(A, seg, seg.ms / 2).x;
    // 加速中：時間過一半，才走四分之一
    expect((half - A.x) / (seg.to.x - A.x)).toBeCloseTo(0.25, 5);
  });

  it("步態：近的走、遠的小跑、急的用跑的、沒精神只用走的", () => {
    expect(chooseGait("cat", 20)).toBe("walk");
    expect(chooseGait("cat", 80)).toBe("trot");
    expect(chooseGait("dog", 80, { eager: true })).toBe("run");
    expect(chooseGait("ferret", 80)).toBe("run");
    expect(chooseGait("dog", 300, { eager: true, tired: true })).toBe("walk");
    for (const k of ["cat", "dog", "ferret"] as const) expect(GAIT_SPEED[k].walk).toBeLessThan(GAIT_SPEED[k].trot);
  });
});

describe("摸摸的脾氣", () => {
  const run = (o: Partial<Parameters<typeof stroke>[2]>, total: number) => {
    const s = newSession();
    const out: string[] = [];
    for (let i = 0; i < total; i += 4) {
      const r = stroke(s, 4, { kind: "cat", region: "head", affinity: 50, canRoll: false, ...o });
      if (r) out.push(r);
      if (r === "leave") break;
    }
    return out;
  };

  it("摸對地方冒愛心；摸尾巴先警告、再摸就走開", () => {
    expect(run({}, HEART_EVERY * 2 + 8)).toEqual(["heart", "heart"]);
    expect(run({ region: "tail" }, 400)).toEqual(["warn", "leave"]);
    expect(WARN_AT).toBeLessThan(LEAVE_AT);
  });

  it("貓的肚子要很親才給摸；狗本來就愛", () => {
    expect(likes("cat", "belly", 30)).toBeLessThan(0);
    expect(likes("cat", "belly", 80)).toBeGreaterThan(0);
    expect(likes("dog", "belly", 0)).toBeGreaterThan(1);
  });

  it("貓摸太久會煩；狗怎麼摸都不會", () => {
    expect(run({}, 3000)).toContain("leave");
    expect(run({ kind: "dog", region: "back" }, 3000)).not.toContain("leave");
  });

  it("摸到開心會倒下來翻肚子（夠親才會）", () => {
    expect(run({ kind: "dog", region: "back", affinity: 60, canRoll: true }, 200)).toContain("roll");
    expect(run({ kind: "dog", region: "back", affinity: 5, canRoll: true }, 200)).not.toContain("roll");
  });

  it("把戲：每種動物至少有一個一開始就會的；越親叫得越動", () => {
    for (const k of ["cat", "dog", "ferret"] as const) expect(tricksOf(k).some((t) => t.affinity === 0)).toBe(true);
    expect(comeChance("dog", 0)).toBe(1);
    expect(comeChance("cat", 100)).toBeGreaterThan(comeChance("cat", 0));
  });
});
