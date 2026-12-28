import { describe, expect, it } from "vitest";
import { BALL_AREA, isSwipe, regionAt, stepBall, throwBall } from "./petTouch";

describe("摸到哪裡", () => {
  it("側面：頭在前面、尾巴在後面、腳在下面", () => {
    expect(regionAt("stand", 0.7, 0.4)).toBe("head");
    expect(regionAt("stand", 0.7, 0.1)).toBe("ears");
    expect(regionAt("stand", 0.75, 0.7)).toBe("chin");
    expect(regionAt("stand", 0.3, 0.6)).toBe("back");
    expect(regionAt("stand", 0.08, 0.3)).toBe("tail");
    expect(regionAt("stand", 0.3, 0.95)).toBe("paw");
  });
  it("坐著（正面）：上面是頭、下巴在中間；翻肚子：肚子在尾巴那邊", () => {
    expect(regionAt("sit", 0.6, 0.35)).toBe("head");
    expect(regionAt("sit", 0.6, 0.55)).toBe("chin");
    expect(regionAt("sit", 0.1, 0.7)).toBe("tail");
    expect(regionAt("belly", 0.3, 0.6)).toBe("belly");
    expect(regionAt("sleep", 0.8, 0.6)).toBe("head");
  });
  it("快速橫滑是要換房間；慢慢摸不是", () => {
    expect(isSwipe(60, 5, 120)).toBe(true);
    expect(isSwipe(60, 5, 600)).toBe(false);
    expect(isSwipe(20, 40, 120)).toBe(false);
  });
});

describe("丟球", () => {
  it("往上甩會飛起來、彈幾下、停在房間裡", () => {
    const b = throwBall(65, 260, 10, 300, -500);
    let top = 0;
    let bounces = 0;
    let t = 0;
    let was = b.vz;
    while (stepBall(b, 1 / 60) && t < 20) {
      top = Math.max(top, b.z);
      if (was < 0 && b.vz > 0) bounces++;
      was = b.vz;
      t += 1 / 60;
      expect(b.x).toBeGreaterThanOrEqual(BALL_AREA.x0);
      expect(b.x).toBeLessThanOrEqual(BALL_AREA.x1);
      expect(b.y).toBeGreaterThanOrEqual(BALL_AREA.y0);
      expect(b.y).toBeLessThanOrEqual(BALL_AREA.y1);
    }
    expect(top).toBeGreaterThan(15);
    expect(bounces).toBeGreaterThan(1);
    expect(t).toBeLessThan(5);
    expect(b.z).toBe(0);
  });
});
