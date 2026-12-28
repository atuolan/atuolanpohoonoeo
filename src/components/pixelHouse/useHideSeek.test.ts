import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { effectScope, ref, type EffectScope } from "vue";
import type { HideSpot } from "./houseSpots";
import { GIVE_UP, missLine, pickHide, useHideSeek } from "./useHideSeek";
import type { HouseCat } from "./useHouseCat";

const SOFA: HideSpot = { room: "living", x: 20, y: 229, host: "sofa", where: "沙發後面" };
const BED: HideSpot = { room: "bedroom", x: 18, y: 197, host: "bed", where: "床後面" };

function setup(spots: HideSpot[] = [SOFA]) {
  const mode = ref("free");
  const k = {
    cat: ref({ name: "小橘" }),
    mode,
    playStart: vi.fn(() => ((mode.value = "play"), true)),
    hideAt: vi.fn(),
    fidget: vi.fn(),
    popOut: vi.fn(() => (mode.value = "free")),
  };
  const deps = { spots: vi.fn((_k: HouseCat, room: string) => spots.filter((s) => s.room === room)), viewing: vi.fn(() => "living" as const), rustle: vi.fn(), tattle: vi.fn(), done: vi.fn() };
  const scope = effectScope();
  const game = scope.run(() => useHideSeek(deps))!;
  return { k, cat: k as unknown as HouseCat, deps, game, scope };
}

describe("躲貓貓", () => {
  const scopes: EffectScope[] = [];
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => {
    scopes.splice(0).forEach((s) => s.stop());
    vi.useRealTimers();
  });
  const begin = (spots?: HideSpot[]) => {
    const t = setup(spots);
    scopes.push(t.scope);
    expect(t.game.start(t.cat)).toBe(true);
    return t;
  };

  it("數三下才躲好，之後點對家具就找到", () => {
    const { k, deps, game } = begin();
    expect(game.stage.value).toBe("count");
    game.guess("living", "sofa");
    expect(game.stage.value).toBe("count");
    vi.advanceTimersByTime(3000);
    expect(k.hideAt).toHaveBeenCalledWith(SOFA);
    expect(game.stage.value).toBe("seek");
    game.guess("living", "sofa");
    expect(k.popOut).toHaveBeenCalledTimes(1);
    expect(deps.done).toHaveBeenCalledWith(k, true, 0, SOFA);
    expect(game.playing.value).toBe(false);
  });

  it("放在上面的東西也算那件；猜錯會晃一下、說方向；猜錯太多次自己跑出來", () => {
    const { deps, game } = begin();
    vi.advanceTimersByTime(3000);
    for (let i = 1; i < GIVE_UP; i++) game.guess("bedroom", "bed");
    expect(deps.rustle).toHaveBeenLastCalledWith("bedroom", "bed");
    expect(game.line.value).toContain("左邊");
    expect(game.playing.value).toBe(true);
    game.guess("bedroom", "bed");
    expect(deps.done).toHaveBeenCalledWith(expect.anything(), false, GIVE_UP, SOFA);

    const b = begin();
    vi.advanceTimersByTime(3000);
    b.game.guess("living", "pillow", "sofa");
    expect(b.deps.done).toHaveBeenCalledWith(b.k, true, 0, SOFA);
  });

  it("一直沒找到：同一間會沙沙晃，別間說方向，他也會偷講一次", () => {
    const a = begin();
    vi.advanceTimersByTime(3000 + 5300);
    expect(a.deps.rustle).toHaveBeenCalledWith("living", "sofa");
    expect(a.k.fidget).toHaveBeenCalled();
    const b = begin([BED]);
    vi.advanceTimersByTime(3000 + 5300);
    expect(b.game.line.value).toContain("右邊");
    vi.advanceTimersByTime(5300);
    expect(b.deps.tattle).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(20_000);
    expect(b.deps.tattle).toHaveBeenCalledTimes(1);
  });

  it("被打斷（切到背景）就停，計時器不留著；不玩了牠會出來；沒地方躲就不開始", async () => {
    const a = begin();
    vi.advanceTimersByTime(3000);
    a.k.mode.value = "free";
    await Promise.resolve();
    expect(a.game.playing.value).toBe(false);
    expect(vi.getTimerCount()).toBe(0);
    const b = begin();
    b.game.quit();
    expect(b.k.popOut).toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(0);
    const c = setup([]);
    scopes.push(c.scope);
    expect(c.game.start(c.cat)).toBe(false);
    expect(c.k.playStart).not.toHaveBeenCalled();
  });

  it("不會連續躲同一個地方", () => {
    for (let i = 0; i < 20; i++) expect(pickHide([SOFA, BED], "living", "living:sofa")?.host).toBe("bed");
    expect(pickHide([SOFA], "living", "living:sofa")).toBe(SOFA);
    expect(pickHide([], "living", "")).toBeNull();
    expect(missLine("living", "living", 1)).toContain("附近");
  });
});
