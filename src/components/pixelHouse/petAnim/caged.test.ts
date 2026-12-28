import { describe, expect, it } from "vitest";
import { SPECIES_COLORS } from "../houseCat";
import type { CagePose } from "../houseCat";
import type { CagedSpecies } from "../petArt";
import { CAGE_PX, cagedPalette, GliderRider, makeCaged, type CageCue, type CagedPet } from "./caged";
import { inkTable } from "./index";

const POSES: Record<CagedSpecies, CagePose[]> = {
  hamster: ["run", "sleep", "sit"],
  guineaPig: ["sit", "eat", "popcorn", "sleep"],
  glider: ["pouch", "climb", "eat", "sit"],
  snake: ["coil", "stretch"],
};
const CUES: CageCue[] = ["hello", "pet", "treat", "beep", "bite"];

/** 固定的亂數：每次跑都一樣 */
function seeded(n: number) {
  return () => {
    n = (n * 1103515245 + 12345) & 0x7fffffff;
    return n / 0x7fffffff;
  };
}
/** 演一段：每一格檢查一次，回傳演過哪些動作、有幾張不一樣的畫面 */
function play(p: CagedPet, ms: number, each: (now: number) => void, from = 1000) {
  const acts = new Set<string>();
  const frames = new Set<string>();
  let now = from;
  while (now < from + ms) {
    const wait = p.step(now);
    expect(wait, "太快會耗電").toBeGreaterThanOrEqual(30);
    each(now);
    acts.add((p as unknown as { act: { name: string } }).act.name);
    frames.add(p.g.d.join());
    now += Math.min(wait, 2000);
  }
  return { acts, frames, now };
}

describe("籠子裡的動物", () => {
  for (const sp of Object.keys(POSES) as CagedSpecies[]) {
    const inks = Object.values(SPECIES_COLORS[sp]).map((c) => inkTable(cagedPalette(c.palette)));

    it(`${sp}：每種作息都演得完，每一格都畫得到、顏色都有`, () => {
      for (const pose of POSES[sp]) {
        const p = makeCaged(sp, seeded(7));
        p.pose = pose;
        const { acts, frames } = play(p, 120_000, (now) => {
          const used = new Set(p.g.d);
          used.delete(0);
          for (const ink of inks) for (const c of used) expect(ink[c], `${sp}/${pose} 第 ${now} 毫秒少了顏色 ${String.fromCharCode(c)}`).not.toBe(0);
          expect(used.size, `${sp}/${pose} 不見了`).toBeGreaterThan(1);
        });
        expect(acts.size, `${sp}/${pose} 不會只有一個動作`).toBeGreaterThan(1);
        expect(frames.size, `${sp}/${pose} 會動`).toBeGreaterThan(8);
      }
    });

    it(`${sp}：理牠馬上有反應，之後回去過日子；換作息不會卡住`, () => {
      const p = makeCaged(sp, seeded(3));
      let t = 1000;
      for (const cue of CUES) {
        for (const pose of POSES[sp]) {
          p.pose = pose;
          t = play(p, 6000, () => {}, t).now;
          p.cue(cue);
          t = play(p, 12_000, () => {}, t).now;
        }
      }
      expect(p.g.w).toBe(CAGE_PX.w);
    });

    it(`${sp}：減少動態只畫一張不動的`, () => {
      const p = makeCaged(sp, seeded(5));
      p.still = true;
      p.pose = POSES[sp][0];
      expect(p.step(1000)).toBeGreaterThan(1e8);
      const first = p.g.d.join();
      expect(new Set(p.g.d).size).toBeGreaterThan(1);
      p.step(9000);
      expect(p.g.d.join()).toBe(first);
    });
  }

  it("在他身上的蜜袋鼯：肩上醒著、口袋裡睡著探頭", () => {
    const a = play(new GliderRider("shoulder", seeded(2)), 60_000, () => {}).acts;
    const b = play(new GliderRider("pocket", seeded(2)), 60_000, () => {}).acts;
    expect([...a].sort()).toEqual(["groom", "love", "sit"]);
    expect([...b].sort()).toEqual(["doze", "peek"]);
  });
});
