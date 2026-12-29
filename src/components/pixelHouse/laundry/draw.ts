/** 洗衣小遊戲的畫面：130×120 的小畫布，每一格重畫；只有在玩的時候才跑 */
import { PINK, type FindId } from "../houseLaundry";
import { CLOTH, isBad, TUB, type AnyStep, type BadKind, type Bubble, type FlyKind, type Scrub, type Sort, type StepEvent, type Wring } from "./engine";
import { loadLaundrySheet, rgbOf, sprite, spriteBox } from "./sheet";

export const VIEW_W = 130;
export const VIEW_H = 120;
type Ctx = CanvasRenderingContext2D;

export interface LaundryLook {
  shirt: string;
  pants: string;
  pet: { main: string; shade: string } | null;
}
export interface LaundryScene {
  fx(ev: StepEvent, st: AnyStep): void;
  draw(st: AnyStep, dt: number, leaked: readonly BadKind[], find: FindId): void;
}

interface Bit {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  max: number;
  size: number;
  color: string;
}
const STAINS = ["#8a5a34", "#6f935f", "#d9574c", "#4a5a8a"];
const R = Math.random;

export async function loadLaundryScene(ctx: Ctx, look: LaundryLook): Promise<LaundryScene> {
  const img = await loadLaundrySheet();
  ctx.imageSmoothingEnabled = false;
  const bits: Bit[] = [];
  let time = 0;
  let wobble = 0;
  /** 口袋裡的東西浮上來：0 → 1 */
  let rise = -1;

  const rect = (x: number, y: number, w: number, h: number, c: string) => {
    ctx.fillStyle = c;
    ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
  };
  const oval = (cx: number, cy: number, rx: number, ry: number, c: string) => {
    ctx.fillStyle = c;
    for (let y = -Math.floor(ry); y <= Math.floor(ry); y++) {
      const w = Math.floor(rx * Math.sqrt(Math.max(0, 1 - (y / (ry + 0.5)) ** 2)));
      if (w > 0) ctx.fillRect(Math.round(cx) - w, Math.round(cy) + y, w * 2, 1);
    }
  };
  const tintOf = (w: FlyKind): [string | null, string?] =>
    w === "shirt" ? [look.shirt] : w === "pants" ? [look.pants] : w === "sock" ? ["#e9e4da"] : w === "pet" ? [look.pet?.main ?? "#c0c0c0", look.pet?.shade ?? "#9c9c9c"] : [null];
  const item = (w: FlyKind) => sprite(img, `f-${w}`, ...tintOf(w));
  const put = (name: string, x: number, y: number) => ctx.drawImage(sprite(img, name), Math.round(x), Math.round(y));
  const splash = (x: number, y: number, color: string, n: number, up = 60) => {
    for (let i = 0; i < n && bits.length < 80; i++) {
      const life = 0.4 + R() * 0.35;
      bits.push({ x, y, vx: (R() - 0.5) * 80, vy: -up * (0.4 + R()), life, max: life, size: 1 + Math.round(R()), color });
    }
  };
  function drawBits(dt: number) {
    for (const b of bits) {
      b.life -= dt;
      b.vy += 200 * dt;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      ctx.globalAlpha = Math.min(1, (b.life / b.max) * 2);
      rect(b.x, b.y, b.size, b.size, b.color);
    }
    ctx.globalAlpha = 1;
    for (let i = bits.length - 1; i >= 0; i--) if (bits[i].life <= 0) bits.splice(i, 1);
  }
  function bubble(b: Bubble) {
    const r = Math.round(b.r);
    if (b.life === Infinity) {
      // 貼著的泡沫：白白一團
      oval(b.x, b.y, r + 1, r, "rgba(214,232,240,0.95)");
      oval(b.x - 0.5, b.y - 0.8, r, Math.max(1, r - 1), "#ffffff");
      return;
    }
    ctx.globalAlpha = Math.min(1, b.life * 3);
    oval(b.x, b.y, r + 1, r + 1, "rgba(255,255,255,0.95)");
    oval(b.x, b.y, r, r, "#bfe2f2");
    rect(b.x - r * 0.5, b.y - r * 0.6, Math.max(1, r / 2), Math.max(1, r / 3), "#ffffff");
    if (r > 2) rect(b.x + r * 0.3, b.y + r * 0.4, 1, 1, "#f9cdc6");
    ctx.globalAlpha = 1;
  }
  /** 盆子後面那圈和水；漏進去的東西在水面上浮著 */
  function tubBack(y: number, leaked: readonly BadKind[]) {
    put("t-tub-back", TUB.x - 59, y);
    if (leaked.includes("red")) oval(TUB.x, y + 16, 50, 9, "rgba(236,120,140,0.55)");
    for (let i = 0; i < 4; i++) rect(TUB.x - 40 + i * 24 + Math.sin(time * 2 + i) * 3, y + 12 + (i % 2) * 3, 9, 1, "rgba(255,255,255,0.75)");
    const spots = [32, 94, 62, 78];
    leaked
      .filter((w) => w !== "red")
      .forEach((w, i) => {
        const c = item(w);
        ctx.drawImage(c, Math.round(spots[i] - c.width / 2), Math.round(y + 17 - c.height * 0.62 + Math.sin(time * 3 + i * 2) * 1.6));
      });
  }

  function drawSort(st: Sort, leaked: readonly BadKind[]) {
    put("bg-tile", 0, 0);
    put("t-basket", -6, 92);
    put("t-basket", 108, 92);
    rect(12, 117, 106, 3, "rgba(60,70,60,0.16)");
    tubBack(74 + wobble, leaked);
    for (const f of st.flies) {
      const c = item(f.what);
      ctx.save();
      ctx.translate(Math.round(f.x), Math.round(f.y));
      // 轉圈：只轉四個方向，像素才不會糊
      ctx.rotate((Math.floor(f.spin * 1.2) % 4) * (Math.PI / 2));
      ctx.drawImage(c, -Math.round(c.width / 2), -Math.round(c.height / 2));
      ctx.restore();
      if (f.state === "in" && isBad(f.what)) {
        // 不能洗的旁邊冒驚嘆號
        rect(f.x + 13, f.y - 15, 3, 7, "#d9574c");
        rect(f.x + 13, f.y - 6, 3, 3, "#d9574c");
      }
    }
    put("t-tub", TUB.x - 59, 86 + wobble);
  }

  function drawScrub(st: Scrub, dt: number, leaked: readonly BadKind[], find: FindId) {
    put("bg-tile", 0, 0);
    put("t-board", 18, 18);
    const jig = st.rub > 0.05 ? Math.round(Math.sin(time * 40) * st.rub * 1.4 + st.dx * 0.5) : 0;
    ctx.drawImage(sprite(img, "big-shirt", leaked.includes("red") ? PINK : look.shirt), CLOTH.x - 1 + jig, CLOTH.y - 1);
    for (const s of st.stains) {
      if (s.left <= 0) continue;
      ctx.globalAlpha = 0.25 + s.left * 0.7;
      const c = STAINS[s.tone];
      const r = s.r * (0.6 + s.left * 0.4);
      oval(s.x + jig, s.y, r, r * 0.8, c);
      rect(s.x + jig + r * 0.8, s.y + r * 0.7, 2, 2, c);
      rect(s.x + jig - r, s.y - r * 0.7, 2, 1, c);
      ctx.globalAlpha = 1;
    }
    for (const b of st.bubbles) if (b.life === Infinity) bubble(b);
    drawTubFront(leaked);
    for (const b of st.bubbles) if (b.life !== Infinity) bubble(b);
    if (st.found) {
      if (rise < 0) rise = 0;
      rise += dt;
      const k = Math.min(1, rise / 0.5);
      if (rise < 2.6) {
        const c = sprite(img, `x-${find}`);
        const y = 58 - 34 * (1 - (1 - k) ** 3) + Math.sin(time * 4) * 1.5;
        // 後面一圈光
        for (let i = 0; i < 8; i++) {
          const a = (i / 8) * Math.PI * 2 + time;
          rect(79 + Math.cos(a) * 15, y + Math.sin(a) * 13, 2, 2, "#f7c948");
        }
        const big = 1.5;
        ctx.drawImage(c, Math.round(79 - (c.width * big) / 2), Math.round(y - (c.height * big) / 2), Math.round(c.width * big), Math.round(c.height * big));
      }
    }
  }
  function drawTubFront(leaked: readonly BadKind[]) {
    if (leaked.includes("pet") || leaked.includes("duck")) {
      const w = leaked.includes("pet") ? "pet" : "duck";
      const c = item(w);
      ctx.drawImage(c, 2, Math.round(84 - c.height * 0.6 + Math.sin(time * 3) * 1.6));
    }
    put("t-tub", TUB.x - 59, 86);
  }

  function drawWring(st: Wring, leaked: readonly BadKind[]) {
    put("bg-tile", 0, 0);
    rect(12, 117, 106, 3, "rgba(60,70,60,0.16)");
    tubBack(74, leaked);
    const [r, g, b] = rgbOf(leaked.includes("red") ? PINK : look.shirt);
    const shade = (k: number) => `rgb(${Math.round(r * k)},${Math.round(g * k)},${Math.round(b * k)})`;
    const thick = 11 + st.water * 5 - Math.abs(st.twist) * 3;
    const x0 = 22 + Math.abs(st.twist) * 4;
    const x1 = 108 - Math.abs(st.twist) * 4;
    const sag = (x: number) => Math.sin(((x - x0) / (x1 - x0)) * Math.PI) * (3 + st.water * 4);
    for (let x = x0; x < x1; x++) {
      const h = thick * (0.86 + 0.14 * Math.cos((x - x0) * 0.22));
      const y = 52 + sag(x) - h / 2;
      rect(x, y - 1, 1, h + 2, "#5b3a29");
      rect(x, y, 1, h, shade(1));
      rect(x, y + h - 3, 1, 3, shade(0.78));
      // 一圈一圈的皺褶：跟著扭
      const p = (x * 0.35 + st.twist * 9 + 400) % 5;
      if (p < 1.2) rect(x, y + (p / 1.2) * 2, 1, h - 2, shade(0.66));
      else if (p < 2) rect(x, y + 1, 1, 2, `rgba(255,255,255,0.45)`);
    }
    // 你和他各抓一頭，一邊往上轉、一邊往下轉
    for (const [x, d, skin, cuff] of [
      [x0 - 6, 1, "#f6d3b8", "#8fb07a"],
      [x1 - 6, -1, "#f6d3b8", look.shirt],
    ] as const) {
      const y = 46 + st.twist * 5 * d;
      rect(d > 0 ? x - 13 : x + 12, y + 1, 13, 11, "#5b3a29");
      rect(d > 0 ? x - 13 : x + 12, y + 2, 12, 9, cuff);
      rect(x - 1, y - 1, 14, 15, "#5b3a29");
      rect(x, y, 12, 13, skin);
      for (let i = 1; i < 4; i++) rect(x + 2, y + i * 3, 8, 1, "#dba98a");
    }
    // 水：剛擠的時候一大串，平常滴幾滴
    if (st.gush > 0.05) for (let i = 0; i < 9; i++) rect(40 + i * 6 + Math.sin(time * 9 + i) * 2, 62 + ((time * 130 + i * 11) % 30), 2, 4 + st.gush * 5, i % 2 ? "#8fc7e4" : "#c7e4f5");
    else if (st.water > 0) for (let i = 0; i < 3; i++) rect(46 + i * 18, 62 + ((time * 40 + i * 13) % 28), 1, 3, "#8fc7e4");
    put("t-tub", TUB.x - 59, 86);
  }

  return {
    fx(ev, st) {
      if (ev.cue === "splash" || ev.cue === "leak") {
        splash(ev.x, ev.y, "#a9d8ee", ev.cue === "leak" ? 20 : 10, ev.cue === "leak" ? 95 : 60);
        wobble = 2;
      } else if (ev.cue === "saved") splash(ev.x, ev.y, "#f7c948", 10, 50);
      else if (ev.cue === "clean") splash(ev.x, ev.y, "#fff6cf", 9, 40);
      else if (ev.cue === "squeeze") splash(65, 92, "#c7e4f5", 8, 45);
      if (st.kind !== "scrub") rise = -1;
    },
    draw(st, dt, leaked, find) {
      time += dt;
      wobble = Math.max(0, wobble - dt * 9);
      if (st.kind === "sort") drawSort(st, leaked);
      else if (st.kind === "scrub") drawScrub(st, dt, leaked, find);
      else drawWring(st, leaked);
      drawBits(dt);
    },
  };
}
export { spriteBox };
