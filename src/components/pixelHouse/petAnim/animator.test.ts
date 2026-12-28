import { describe, expect, it } from "vitest";
import { CAT_COLOR_IDS, DOG_COLORS, FERRET_COLORS } from "../houseCat";
import { walkerArt } from "../petArt";
import { PetAnimator, type Posture } from "./animator";
import { clipMs, gaitPose, resolve, sample, strideLen, type Clip } from "./clips";
import { rigOf, traitsOf, type RiggedSpecies } from "./index";
import { get, O, type Grid } from "./raster";
import { draw, PAD, pose } from "./rig";

const seeded = (n = 7) => () => ((n = (n * 16807) % 2147483647) - 1) / 2147483646;
const ALL: [RiggedSpecies, string][] = [
  ...CAT_COLOR_IDS.slice(0, 1).map((c): [RiggedSpecies, string] => ["cat", c]),
  ...Object.keys(DOG_COLORS).map((c): [RiggedSpecies, string] => ["dog", c]),
  ...Object.keys(FERRET_COLORS).slice(0, 1).map((c): [RiggedSpecies, string] => ["ferret", c]),
];
const make = (sp: RiggedSpecies = "cat", color = "gray") => new PetAnimator(rigOf(sp, color), traitsOf(sp, color), seeded());

/** 外框沒有破洞：每一格毛的上下左右都不是空的（畫布邊緣除外） */
function holes(g: Grid): number {
  let n = 0;
  for (let y = 1; y < g.h - 1; y++)
    for (let x = 1; x < g.w - 1; x++) {
      const c = get(g, x, y);
      if (!c || c === O) continue;
      if (!get(g, x - 1, y) || !get(g, x + 1, y) || !get(g, x, y - 1) || !get(g, x, y + 1)) n++;
    }
  return n;
}
const filled = (g: Grid) => g.d.reduce((n, c) => n + (c ? 1 : 0), 0);

describe("寵物動畫：骨架", () => {
  it.each(ALL)("%s %s：站好的樣子跟原圖的頭、身體一樣", (sp, color) => {
    const rig = rigOf(sp, color);
    const rows = walkerArt(sp, color).art["walk-a"];
    const g = draw(rig, resolve(rig, "side", {}));
    const d = rig.def.side;
    let same = 0;
    let all = 0;
    for (const [y, a, b] of [...rig.def.sideHead.mask, ...d.body.slice(2, -2)])
      for (let x = a; x <= b; x++) {
        const want = rows[y]?.[x] ?? ".";
        if (want === "." || want === "o") continue;
        all++;
        if (String.fromCharCode(get(g, x + PAD.l, y + PAD.t)) === want) same++;
      }
    expect(all).toBeGreaterThan(150);
    expect(same / all).toBeGreaterThan(0.97);
  });

  it.each(ALL)("%s %s：每個動作的每一格都有完整外框、沒有消失、沒有跑出畫布", (sp, color) => {
    const rig = rigOf(sp, color);
    const an = make(sp, color);
    for (const [name, clip] of Object.entries(an.clips) as [string, Clip][]) {
      const end = clipMs(clip);
      for (let ms = 0; ms <= end; ms += 90) {
        const g = draw(rig, sample(rig, clip, ms));
        const at = `${name}@${ms}`;
        expect(holes(g), at).toBe(0);
        expect(filled(g), at).toBeGreaterThan(300);
        for (let x = 0; x < g.w; x++) expect(get(g, x, 0), `${at} 頂到上緣`).toBe(0);
      }
    }
  });

  it("踩在地上的腳：身體往前多少、腳就往後多少（不會在地上滑）", () => {
    for (const sp of ["cat", "dog", "ferret"] as const) {
      const t = traitsOf(sp, "shiba");
      for (const gait of ["walk", "trot", "run"] as const) {
        const len = strideLen(t, gait);
        const a = gaitPose(t, gait, 0.02).nh!;
        const b = gaitPose(t, gait, 0.12).nh!;
        expect(a.y).toBe(0);
        expect(b.y).toBe(0);
        expect(a.x - b.x).toBeCloseTo(len * 0.1, 5);
      }
    }
  });
});

describe("寵物動畫：控制", () => {
  /** 一直往前跑到這個時間，回傳每一格的姿勢 */
  function run(an: PetAnimator, ms: number, from = 1000) {
    const out: { t: number; view: string; next: number }[] = [];
    let t = from;
    while (t < from + ms) {
      const { pose: p, next } = an.step(t);
      out.push({ t, view: p.view, next });
      t += Math.max(16, next);
    }
    return out;
  }

  it("換姿勢會先播過場，回傳的時間到了就是那個姿勢", () => {
    const pairs: [Posture, Posture][] = [["sit", "stand"], ["sit", "sleep"], ["sleep", "stand"], ["stand", "belly"], ["belly", "sit"], ["sit", "eat"], ["eat", "sleep"]];
    for (const [a, b] of pairs) {
      const an = make();
      an.idle = false;
      an.set(a);
      an.step(1000);
      const ms = an.want(b, 1000);
      expect(ms, `${a}→${b}`).toBeGreaterThan(0);
      run(an, ms - 40);
      expect(an.goal).toBe(b);
      an.step(1000 + ms + 5);
      expect(an.posture, `${a}→${b}`).toBe(b);
    }
  });

  it("走路、停下來不用過場（漸變）；從坐著要走就要先站起來", () => {
    const an = make();
    an.idle = false;
    an.set("sit");
    an.step(1000);
    expect(an.want("move", 1000)).toBeGreaterThan(300);
    an.set("stand");
    an.step(1100);
    expect(an.want("move", 1100)).toBe(0);
    expect(an.posture).toBe("move");
    expect(an.want("stand", 1200)).toBe(0);
  });

  it("過場播到一半改主意：接得回來，最後是新的姿勢", () => {
    const an = make("dog", "redShiba");
    an.idle = false;
    an.set("stand");
    an.step(1000);
    an.want("sit", 1000);
    an.step(1150);
    const ms = an.want("stand", 1150);
    run(an, ms + 100, 1150);
    expect(an.posture).toBe("stand");
    expect(an.playing).toBeNull();
  });

  it("自己會做小動作，同一個不會連著做", () => {
    for (const [sp, c] of [["cat", "gray"], ["dog", "pug"], ["ferret", "sable"]] as [RiggedSpecies, string][]) {
      const an = make(sp, c);
      an.set("sit");
      const seen: string[] = [];
      an.onCue = (n) => seen.push(n);
      run(an, 180_000);
      expect(seen.length, sp).toBeGreaterThan(12);
      expect(new Set(seen).size, sp).toBeGreaterThan(3);
      for (let i = 1; i < seen.length; i++) expect(seen[i]).not.toBe(seen[i - 1]);
    }
  });

  it("轉身：頭先帶、中間才翻面，轉完就是新的方向", () => {
    const an = make();
    an.idle = false;
    an.set("stand", 1);
    an.step(1000);
    an.face(-1, 1000);
    expect(an.facing).toBe(-1);
    expect(an.step(1040).pose.flip).toBe(false);
    const mid = an.step(1070).pose;
    expect(mid.len).toBeLessThan(-3);
    expect(an.step(1110).pose.flip).toBe(true);
    const end = an.step(1400).pose;
    expect(end.flip).toBe(true);
    expect(end.len).toBeCloseTo(0, 5);
  });

  it("抱起來馬上懸空，左右拉會盪、自己慢慢停；放下來會先落地再站好", () => {
    const an = make();
    an.set("sleep");
    an.step(1000);
    an.grab(1010);
    expect(an.step(1020).pose.view).toBe("hang");
    an.pull(6, 0);
    let most = 0;
    let t = 1020;
    for (; t < 1500; t += 50) most = Math.max(most, Math.abs(an.step(t).pose.paw.x));
    expect(most).toBeGreaterThan(1);
    for (; t < 5000; t += 50) an.step(t);
    expect(Math.abs(an.step(t).pose.paw.x)).toBeLessThan(0.3);
    expect(an.drop(t)).toBeGreaterThan(200);
    expect(an.playing).toBe("land");
    run(an, 500, t);
    expect(an.goal).toBe("stand");
  });

  it("待著的時候會換姿勢；外面叫牠做別的事就不再自己換", () => {
    const an = make("dog", "corgi");
    an.set("sit");
    an.step(1000);
    an.settle([["sit", 2], ["loaf", 1], ["stand", 1]], 1000);
    const seen = new Set<string>();
    for (let t = 1000; t < 200_000; ) {
      t += Math.max(16, an.step(t).next);
      seen.add(an.posture);
    }
    expect([...seen].sort()).toEqual(["loaf", "sit", "stand"]);
    an.want("sleep", 200_000);
    for (let t = 200_000; t < 400_000; ) t += Math.max(16, an.step(t).next);
    expect(an.posture).toBe("sleep");
  });

  it("表演完再換姿勢：settle 不會把表演蓋掉", () => {
    const an = make("dog", "corgi");
    an.idle = false;
    an.set("stand");
    an.step(1000);
    const seen: string[] = [];
    an.onCue = (n) => seen.push(n);
    an.perform("hop", 1000);
    an.then("playBow");
    an.then("bark");
    const ms = an.settle([["loaf", 1]], 1000);
    run(an, ms + 50);
    expect(seen).toEqual(["hop", "playBow", "sitDown", "sitLand", "bark", "sitRise", "standUp", "lieDown"]);
    an.step(1000 + ms + 200);
    expect(an.posture).toBe("loaf");
  });

  it("要做別的姿勢的動作：先換姿勢再做", () => {
    const an = make();
    an.idle = false;
    an.set("sleep");
    an.step(1000);
    const seen: string[] = [];
    an.onCue = (n) => seen.push(n);
    const ms = an.perform("groom", 1000);
    run(an, ms + 50);
    expect(seen).toEqual(["wakeOut", "wakeUp", "loafUp", "sitDown", "sitLand", "groom"]);
    expect(an.posture).toBe("sit");
  });

  it("減少動態：站著不動就不再算；換姿勢直接換", () => {
    const an = make();
    an.still = true;
    an.set("sit");
    expect(an.step(1000).next).toBeGreaterThan(60_000);
    expect(an.want("sleep", 1100)).toBe(0);
    expect(an.posture).toBe("sleep");
  });

  it("雪貂狂奔用使用者畫的 8 張", () => {
    const an = make("ferret", "sable");
    an.set("stand");
    an.step(1000);
    an.gait = "run";
    an.want("move", 1000);
    an.setSpeed(120, 120, 0, 1000);
    const seen = new Set<number>();
    for (let t = 1010; t < 2500; t += 30) {
      const p = an.step(t).pose;
      if (p.run !== undefined) seen.add(Math.floor(p.run * 8));
      expect(filled(draw(an.rig, p))).toBeGreaterThan(300);
    }
    expect(seen.size).toBe(8);
  });

  it("睡著的時候很省：一秒算不到四次", () => {
    const an = make();
    an.set("sleep");
    expect(run(an, 60_000).length).toBeLessThan(240);
  });

  it("被摸：瞇起眼睛；手離開之後慢慢回來", () => {
    const an = make();
    an.idle = false;
    an.set("sit");
    an.step(1000);
    an.touch = { region: "head", side: 1 };
    let p = pose();
    for (let t = 1000; t < 2000; t += 60) p = an.step(t).pose;
    expect(p.head.eyes).toBe("happy");
    an.touch = null;
    for (let t = 2000; t < 4500; t += 60) p = an.step(t).pose;
    expect(p.head.eyes).not.toBe("happy");
  });

  it("看東西：坐著時整張臉轉過去", () => {
    const an = make("dog", "corgi");
    an.idle = false;
    an.set("sit");
    an.look = { x: 1, y: 0 };
    let p = pose();
    for (let t = 1000; t < 2200; t += 60) p = an.step(t).pose;
    expect(p.head.lookX).toBeGreaterThan(2);
  });
});
