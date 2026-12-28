import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createPetClock, type Actor } from "./clock";

describe("動物共用的時鐘", () => {
  let now = 0;
  beforeEach(() => {
    vi.useFakeTimers();
    now = 0;
  });
  afterEach(() => vi.useRealTimers());
  const run = (ms: number) => {
    for (let i = 0; i < ms; i++) {
      now++;
      vi.advanceTimersByTime(1);
    }
  };
  const actor = (every: number, visible = { v: true }) => {
    const a = { n: 0, visible: () => visible.v, step: () => (a.n++, every) } as Actor & { n: number };
    return a;
  };

  it("照每隻要的時間叫，只開一個計時器；看不到的不叫", () => {
    const c = createPetClock(() => now);
    const vis = { v: false };
    const a = actor(100);
    const b = actor(50, vis);
    c.add(a);
    c.add(b);
    c.start();
    run(1000);
    expect(a.n).toBeGreaterThanOrEqual(10);
    expect(a.n).toBeLessThanOrEqual(12);
    expect(b.n).toBe(0);
    expect(vi.getTimerCount()).toBe(1);
    vis.v = true;
    c.wake(b);
    run(500);
    expect(b.n).toBeGreaterThanOrEqual(10);
  });

  it("停下來就沒有計時器；全部都不用動也沒有", () => {
    const c = createPetClock(() => now);
    c.add(actor(100));
    c.start();
    run(10);
    c.stop();
    expect(vi.getTimerCount()).toBe(0);
    const still = createPetClock(() => now);
    still.add(actor(1e9));
    still.start();
    run(10);
    expect(vi.getTimerCount()).toBe(0);
  });
});
