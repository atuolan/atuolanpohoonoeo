/**
 * 做菜小遊戲的畫面：一張 130×120 格的小畫布，放大顯示。每一格重畫一次，只有在玩的時候才跑。
 *
 * 圖都在 public/pixel-house/cook/food.png（scripts/pixel-house/draw/food.py 畫的），位置在 food.json。
 */
import SHEET from "./food.json";
import {
  BOWL,
  FLIP_GOOD,
  FLIP_MAX,
  FLIP_PERFECT,
  MIX_FAST,
  MIX_SLOW,
  PAN,
  SEASON_MAX,
  SIMMER_BAND,
  VIEW_H,
  VIEW_W,
  type AnyStep,
  type Chop,
  type Flip,
  type Fry,
  type Mix,
  type Paw,
  type Season,
  type Simmer,
  type StepEvent,
} from "./engine";
import type { DishId } from "../houseKitchen";

const RECTS = SHEET.rects as unknown as Record<string, [number, number, number, number]>;
type Ctx = CanvasRenderingContext2D;
type RGB = [number, number, number];

const OL = "#5b3a29";
const mix = (a: RGB, b: RGB, k: number) => `rgb(${a.map((v, i) => Math.round(v + (b[i] - v) * Math.min(1, Math.max(0, k)))).join(",")})`;
const rgb = (hex: string): RGB => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as RGB;

export interface PawLook {
  main: string;
  shade: string;
}

interface Bit {
  x: number;
  y: number;
  vx: number;
  vy: number;
  g: number;
  life: number;
  max: number;
  size: number;
  color: string;
}
const MAX_BITS = 70;

export interface CookScene {
  /** 事件 → 碎屑、煙 */
  fx(ev: StepEvent, step: AnyStep): void;
  draw(step: AnyStep, dish: DishId, dt: number, paw: Paw | null, look: PawLook): void;
}

/** 焦掉的顏色：整張圖乘上深咖啡，只做一次 */
function scorched(img: HTMLImageElement): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = img.naturalWidth;
  c.height = img.naturalHeight;
  const g = c.getContext("2d")!;
  g.drawImage(img, 0, 0);
  g.globalCompositeOperation = "source-atop";
  g.fillStyle = "rgba(48,28,22,0.78)";
  g.fillRect(0, 0, c.width, c.height);
  return c;
}

/** 切開的那一面：跟食材同一個形狀，換成裡面的顏色 */
const FACE: Record<string, string> = { tomato: "#f3937f", scallion: "#e6f2cf", potato: "#f8e7b8", carrot: "#f8c08d", lemon: "#fff6bd" };
function faces(img: HTMLImageElement, name: string): HTMLCanvasElement {
  const [x, y, w, h] = RECTS[`cut-${name}`];
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const g = c.getContext("2d", { willReadFrequently: true })!;
  g.drawImage(img, x, y, w, h, 0, 0, w, h);
  const d = g.getImageData(0, 0, w, h);
  const [r, gg, b] = rgb(FACE[name]);
  const ol = rgb(OL);
  for (let i = 0; i < d.data.length; i += 4) {
    if (!d.data[i + 3]) continue;
    // 外框留著
    if (Math.abs(d.data[i] - ol[0]) + Math.abs(d.data[i + 1] - ol[1]) + Math.abs(d.data[i + 2] - ol[2]) < 24) continue;
    d.data[i] = r;
    d.data[i + 1] = gg;
    d.data[i + 2] = b;
  }
  g.putImageData(d, 0, 0);
  return c;
}

const JUICE: Record<string, string> = { tomato: "#ec7f6f", scallion: "#8ec476", potato: "#f3dca2", carrot: "#f5b07e", lemon: "#fbe06a" };
/** 打到一半、打好的顏色；蛋黃的顏色 */
const MIX_COLORS: Record<string, { from: RGB; streak: RGB; to: RGB }> = {
  egg: { from: rgb("#fbf3d8"), streak: rgb("#f2ab34"), to: rgb("#f9d66b") },
  batter: { from: rgb("#fdf9f0"), streak: rgb("#f2b84a"), to: rgb("#f6e2b1") },
  custard: { from: rgb("#fdfaf3"), streak: rgb("#f2b84a"), to: rgb("#fbe7a6") },
};
const SOUPS: Record<string, { raw: RGB; done: RGB; hi: string; bits: string[] }> = {
  corn: { raw: rgb("#fbf1cf"), done: rgb("#f7d983"), hi: "#fdeeb5", bits: ["bit-potato", "bit-potato", "bit-egg"] },
  ramen: { raw: rgb("#e9cf9c"), done: rgb("#d99a4e"), hi: "#eab66c", bits: ["bit-egg-done", "bit-scallion", "bit-scallion"] },
  curry: { raw: rgb("#d9a765"), done: rgb("#a8682f"), hi: "#c4853f", bits: ["bit-carrot-done", "bit-potato-done", "bit-meat-done"] },
  caramel: { raw: rgb("#fdf6e2"), done: rgb("#b2652f"), hi: "#d99a4e", bits: [] },
};
const GRAINS: Record<string, string> = { salt: "#ffffff", pepper: "#4a3328", honey: "#f0b23c", caramel: "#8f4a22" };

/** 固定的亂數：同一個 n 每次都一樣（撒在菜上的位置） */
const noise = (n: number) => {
  const v = Math.sin(n * 127.1 + 11.7) * 43758.5453;
  return v - Math.floor(v);
};

export async function loadCookScene(ctx: Ctx, src: string): Promise<CookScene> {
  const img = new Image();
  img.src = src;
  await img.decode();
  const burnt = scorched(img);
  const faceOf = new Map<string, HTMLCanvasElement>();
  const bits: Bit[] = [];
  let time = 0;
  let shake = 0;
  /** 溢出來的泡沫流下來：1 → 0 */
  let drip = 0;
  /** 起鍋的那片飛走：1 → 0 */
  const gone = new WeakMap<object, number>();
  const flies: { x: number; y: number; k: number }[] = [];

  ctx.imageSmoothingEnabled = false;

  const put = (name: string, x: number, y: number, from: CanvasImageSource = img) => {
    const r = RECTS[name];
    if (r) ctx.drawImage(from, r[0], r[1], r[2], r[3], Math.round(x), Math.round(y), r[2], r[3]);
  };
  const rect = (x: number, y: number, w: number, h: number, c: string) => {
    ctx.fillStyle = c;
    ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
  };
  /** 一列一列填的橢圓：邊是整格的 */
  const oval = (cx: number, cy: number, rx: number, ry: number, c: string) => {
    ctx.fillStyle = c;
    for (let y = -Math.floor(ry); y <= Math.floor(ry); y++) {
      const w = Math.floor(rx * Math.sqrt(Math.max(0, 1 - (y / (ry + 0.5)) ** 2)));
      if (w > 0) ctx.fillRect(Math.round(cx) - w, Math.round(cy) + y, w * 2, 1);
    }
  };
  const spawn = (n: number, make: (i: number) => Omit<Bit, "max">) => {
    for (let i = 0; i < n && bits.length < MAX_BITS; i++) {
      const b = make(i);
      bits.push({ ...b, max: b.life });
    }
  };
  const R = Math.random;
  const steam = (x: number, y: number, dark = false) =>
    spawn(1, () => ({ x: x + (R() - 0.5) * 8, y, vx: (R() - 0.5) * 5, vy: -13 - R() * 9, g: 0, life: 0.9 + R() * 0.5, size: dark ? 3 : 2 + Math.round(R()), color: dark ? "110,100,96" : "255,255,255" }));
  const splash = (x: number, y: number, color: string, n = 6, up = 46) =>
    spawn(n, () => ({ x, y, vx: (R() - 0.5) * 70, vy: -up * (0.4 + R()), g: 190, life: 0.45 + R() * 0.3, size: 1 + Math.round(R()), color: rgb(color).join(",") }));

  // ----- 上面那條量表：每一步都在同一個地方 -----
  const BAR = { x: 17, y: 8, w: 96, h: 8 };
  function gauge(zone: [number, number], perfect: [number, number] | null, at: number, icon: string) {
    rect(BAR.x - 1, BAR.y - 1, BAR.w + 2, BAR.h + 2, OL);
    rect(BAR.x, BAR.y, BAR.w, BAR.h, "#fdf9f0");
    const px = (v: number) => BAR.x + Math.min(1, Math.max(0, v)) * BAR.w;
    rect(px(zone[0]), BAR.y, px(zone[1]) - px(zone[0]), BAR.h, "#bfe0a6");
    if (perfect) rect(px(perfect[0]), BAR.y, px(perfect[1]) - px(perfect[0]), BAR.h, "#8ec476");
    rect(BAR.x, BAR.y + BAR.h - 1, BAR.w, 1, "rgba(91,58,41,0.18)");
    const n = Math.round(px(at));
    rect(n - 2, BAR.y - 3, 4, BAR.h + 6, OL);
    rect(n - 1, BAR.y - 2, 2, BAR.h + 4, icon);
  }

  function drawChop(st: Chop) {
    put("bg-wood", 0, 0);
    rect(9, 40, 118, 64, "rgba(74,44,32,0.2)");
    put("t-board", 6, 38);
    const name = st.def.item;
    const [sx, sy, w, h] = RECTS[`cut-${name}`];
    const x0 = st.left;
    const y0 = 66 - Math.round(h / 2);
    let face = faceOf.get(name);
    if (!face) faceOf.set(name, (face = faces(img, name)));
    // 剛換一條時從右邊滑進來
    const slide = st.wait > 0 && st.cuts.length === 0 ? Math.max(0, st.wait - 0.25) * 220 : 0;
    const cuts = [0, ...[...st.cuts].map(Math.round).sort((a, b) => a - b), w];
    const n = cuts.length - 2;
    const offs: number[] = [];
    for (let i = 0; i <= n; i++) {
      const a = cuts[i];
      const b = cuts[i + 1];
      // 切開的往兩邊分開一點
      const off = Math.round((i - n / 2) * 2.4);
      offs.push(off);
      const dx = x0 + a + off + slide;
      rect(dx + 2, y0 + h - 3, b - a, 3, "rgba(74,44,32,0.18)");
      ctx.drawImage(img, sx + a, sy, b - a, h, Math.round(dx), y0, b - a, h);
      if (i < n) {
        const f = Math.min(3, b - a);
        ctx.drawImage(face, b - f, 0, f, h, Math.round(dx + b - a - f), y0, f, h);
        // 切口的外框
        ctx.save();
        ctx.beginPath();
        ctx.rect(Math.round(dx + b - a - 1), y0, 1, h);
        ctx.clip();
        ctx.drawImage(burnt, sx + b - 1, sy, 1, h, Math.round(dx + b - a - 1), y0, 1, h);
        ctx.restore();
      }
    }
    // 虛線：切過的不畫
    st.info.marks.forEach((m, i) => {
      if (st.marks[i] !== null) return;
      const seg = cuts.findIndex((c, k) => k > 0 && m < c) - 1;
      const x = x0 + m + (offs[Math.max(0, seg)] ?? 0) + slide;
      for (let y = y0 - 5; y < y0 + h + 5; y += 4) {
        rect(x, y, 2, 2, "#fffaf2");
        rect(x, y + 2, 2, 1, "rgba(91,58,41,0.55)");
      }
    });
    if (st.wait > 0) return;
    // 菜刀：平常舉高一點、影子落在食材上，切下去才碰到
    const kx = x0 + st.knife;
    const lift = Math.round((1 - st.drop) * 9);
    ctx.globalAlpha = 0.25;
    rect(kx - 2 + lift * 0.5, y0 - 4, 5, h + 8, "#4a2c20");
    ctx.globalAlpha = 1;
    put("t-knife", kx - 6, 40 - lift);
  }

  function drawMix(st: Mix) {
    put("bg-wood", 0, 0);
    rect(24, 98, 84, 5, "rgba(74,44,32,0.2)");
    put("t-bowl", 16, 32);
    const c = MIX_COLORS[st.def.color];
    const k = st.progress;
    const cx = BOWL.x;
    const cy = BOWL.y + 3;
    oval(cx, cy, 40, 14, mix(c.from, c.to, k * k));
    oval(cx, cy + 1, 37, 12, mix(c.from, c.to, k));
    // 蛋黃一開始是兩顆，攪一攪拉成漩渦，最後跟底色一樣
    const col = mix(c.streak, c.to, Math.max(0, (k - 0.25) / 0.75));
    if (k < 0.3) {
      const r = 9 * (1 - k * 2.2);
      for (const s of [0, Math.PI]) oval(cx + Math.cos(st.angle * 0.4 + s + 0.6) * 15, cy + Math.sin(st.angle * 0.4 + s + 0.6) * 5, r, r * 0.55, col);
    }
    if (k > 0.03 && k < 0.98) {
      for (let arm = 0; arm < 3; arm++) {
        for (let i = 0; i < 26; i++) {
          const q = i / 26;
          const a = st.angle * 0.7 - q * 2.6 + (arm * Math.PI * 2) / 3;
          rect(cx + Math.cos(a) * q * 35 - 1, cy + Math.sin(a) * q * 11, q > 0.5 ? 3 : 2, 1, col);
        }
      }
    }
    // 打好了會起小泡泡
    if (k > 0.55) for (let i = 0; i < 9 * (k - 0.4); i++) rect(cx + (noise(i) - 0.5) * 60, cy + (noise(i + 40) - 0.5) * 16, 2, 1, "rgba(255,255,255,0.8)");
    gauge([MIX_SLOW / 22, MIX_FAST / 22], null, st.speed / 22, st.speed > MIX_FAST ? "#d9574c" : "#73a9cf");
    put("t-whisk", st.x - 13, st.y - 50);
  }

  function flames(cx: number, y: number, w: number, power: number) {
    const n = Math.floor(w / 6);
    for (let i = 0; i < n; i++) {
      const q = (i + 0.5) / n - 0.5;
      const h = Math.round((3 + 6 * power) * (0.7 + 0.5 * Math.abs(Math.sin(time * 9 + i * 1.9))) * (1 - Math.abs(q) * 0.5));
      const x = cx + q * w;
      rect(x - 2, y - h, 4, h, "#5b8fd6");
      rect(x - 1, y - h - 2, 2, h, "#e9925a");
      rect(x, y - h, 1, Math.max(1, h - 2), "#fbe29b");
    }
  }

  function drawPan(power: number) {
    put("bg-stove", 0, 0);
    flames(PAN.x, 113, 74, power);
    put("t-pan", 0, 34);
  }

  function drawFry(st: Fry, dt: number) {
    drawPan(0.8);
    for (const b of [...st.bits].sort((a, c) => a.y - c.y)) {
      const [, , w, h] = RECTS[`bit-${b.id}`];
      const hop = Math.min(5, Math.hypot(b.vx, b.vy) * 0.05);
      const x = b.x - w / 2;
      const y = b.y - h / 2 - hop;
      rect(b.x - w / 2 + 2, b.y + h / 2 - 1, w - 3, 1, "rgba(0,0,0,0.3)");
      put(`bit-${b.id}`, x, y);
      const cooked = Math.min(1, Math.max(0, (b.cook - 0.25) * 1.8));
      if (cooked > 0) {
        ctx.globalAlpha = cooked;
        put(`bit-${b.id}-done`, x, y);
      }
      const dark = b.burnt ? 1 : Math.max(0, (b.char - 0.45) * 1.5);
      if (dark > 0) {
        ctx.globalAlpha = Math.min(1, dark);
        put(`bit-${b.id}-done`, x, y, burnt);
      }
      ctx.globalAlpha = 1;
      if (R() < dt * (b.char > 0.6 && !b.burnt ? 2.2 : 0.25)) steam(b.x, b.y - 4, b.char > 0.6);
    }
    put("t-spatula", st.x - 11, st.y - 52);
  }

  function bar(it: Flip["items"][number]) {
    const w = 26;
    const x = Math.round(it.x - w / 2);
    const y = Math.round(it.y - 19);
    const px = (v: number) => Math.round((v / FLIP_MAX) * w);
    rect(x - 1, y - 1, w + 2, 6, OL);
    rect(x, y, w, 4, "#fdf9f0");
    rect(x + px(FLIP_GOOD[0]), y, px(FLIP_GOOD[1]) - px(FLIP_GOOD[0]), 4, "#f4d98a");
    rect(x + px(FLIP_PERFECT[0]), y, px(FLIP_PERFECT[1]) - px(FLIP_PERFECT[0]), 4, "#8ec476");
    rect(x + px(FLIP_GOOD[1]), y, w - px(FLIP_GOOD[1]), 4, "#dd857f");
    rect(x + px(it.heat) - 1, y - 2, 2, 8, OL);
  }

  function drawFlip(st: Flip, dt: number) {
    drawPan(0.7);
    const key = st.def.item;
    const [rx, ry, w, h] = RECTS[`${key}-raw`];
    const [dx, dy] = RECTS[`${key}-done`];
    for (const it of [...st.items].sort((a, b) => a.y - b.y)) {
      if (it.side === 2) {
        // 起鍋：往右下飛到盤子裡
        const k = gone.get(it) ?? 1;
        if (k === 1) flies.push({ x: it.x, y: it.y, k: 1 });
        gone.set(it, 0);
        continue;
      }
      if (it.wait > 0) continue;
      const up = Math.round(Math.sin(Math.PI * it.air) * 34);
      const flat = it.air ? Math.max(0.12, Math.abs(Math.cos(Math.PI * it.air))) : 1;
      const turned = it.side === 1 && (it.air === 0 || it.air > 0.5);
      const hh = Math.max(3, Math.round(h * flat));
      const x = Math.round(it.x - w / 2);
      const y = Math.round(it.y - hh / 2) - up;
      ctx.globalAlpha = 0.3;
      oval(it.x + 1, it.y + 5, w / 2 - (up ? 4 : 0), 7, "#000000");
      ctx.globalAlpha = 1;
      ctx.drawImage(img, turned ? dx : rx, turned ? dy : ry, w, h, x, y, w, hh);
      if (turned) {
        // 翻過來那一面：沒熟的還是白白的、焦掉的是黑的
        const pale = Math.min(0.8, Math.max(0, (FLIP_PERFECT[0] - it.top) * 1.6));
        const dark = Math.min(1, Math.max(0, (it.top - FLIP_PERFECT[1]) * 2.6));
        if (pale) {
          ctx.globalAlpha = pale;
          ctx.drawImage(img, rx, ry, w, h, x, y, w, hh);
        } else if (dark) {
          ctx.globalAlpha = dark;
          ctx.drawImage(burnt, dx, dy, w, h, x, y, w, hh);
        }
        ctx.globalAlpha = 1;
      }
      if (!it.air) {
        // 貼著鍋底那一面的顏色從下緣露出來
        const rim = 6;
        ctx.globalAlpha = Math.min(1, it.heat);
        ctx.drawImage(img, dx, dy + h - rim, w, rim, x, y + h - rim, w, rim);
        if (it.heat > FLIP_PERFECT[1]) {
          ctx.globalAlpha = Math.min(1, (it.heat - FLIP_PERFECT[1]) * 2.4);
          ctx.drawImage(burnt, dx, dy + h - rim, w, rim, x, y + h - rim, w, rim);
        }
        ctx.globalAlpha = 1;
        // 第一面快好時，麵糊上面冒小洞
        if (it.side === 0 && key === "pancake") {
          const n = Math.floor(it.heat * 9);
          for (let i = 0; i < n; i++) rect(it.x + (noise(i + it.x) - 0.5) * 24, it.y - 3 + (noise(i + 9 + it.y) - 0.5) * 9, 2, 1, "#c9a868");
        }
        if (R() < dt * (it.heat > FLIP_PERFECT[1] ? 6 : 1.6)) steam(it.x + (R() - 0.5) * w * 0.7, it.y - 6, it.heat > FLIP_PERFECT[1]);
        bar(it);
      }
    }
    for (let i = flies.length - 1; i >= 0; i--) {
      const f = flies[i];
      f.k -= dt / 0.35;
      if (f.k <= 0) {
        flies.splice(i, 1);
        continue;
      }
      const q = 1 - f.k;
      ctx.drawImage(img, dx, dy, w, h, Math.round(f.x - w / 2 + q * 60), Math.round(f.y - h / 2 - Math.sin(q * Math.PI) * 26 + q * 40), w, h);
    }
  }

  function drawSimmer(st: Simmer, dt: number) {
    put("bg-stove", 0, 0);
    flames(65, 116, 86, st.heat * 1.3);
    put("t-pot", 6, 28);
    const s = SOUPS[st.def.soup];
    const cy = 51;
    ctx.save();
    ctx.beginPath();
    ctx.ellipse(65, 50, 44, 15, 0, 0, Math.PI * 2);
    ctx.clip();
    oval(65, cy, 45, 15, mix(s.raw, s.done, st.progress));
    oval(58, cy - 5, 24, 4, s.hi);
    s.bits.forEach((b, i) => {
      for (let j = 0; j < 3; j++) {
        const a = i * 2.1 + j * 2.4 + st.t * (0.25 + st.heat * 0.6);
        const [, , w, h] = RECTS[b];
        put(b, 65 + Math.cos(a) * (14 + j * 9) - w / 2, cy + Math.sin(a) * (4 + j * 2.6) - h / 2 + Math.sin(st.t * 5 + i + j) * st.heat * 1.5);
      }
    });
    // 泡泡：火越大越多
    const n = Math.floor(st.heat * 16);
    for (let i = 0; i < n; i++) {
      const p = (st.t * (1.1 + noise(i) * 0.9) + noise(i + 5)) % 1;
      const r = p < 0.7 ? 1 + p * 3 : 0;
      if (!r) continue;
      const x = 65 + (noise(i + 11) - 0.5) * 74;
      const y = cy + (noise(i + 23) - 0.5) * 20;
      rect(x - r, y - r / 2, r * 2, Math.max(1, r), "rgba(255,255,255,0.55)");
      rect(x - r + 1, y - r / 2, 1, 1, "#ffffff");
    }
    // 快溢出來：白色泡沫從邊邊長起來
    const foam = Math.max(0, (st.heat - 0.72) / 0.28);
    if (foam > 0) {
      for (let i = 0; i < 44; i++) {
        const a = (i / 44) * Math.PI * 2;
        const r = 3 + foam * 5 + Math.sin(st.t * 8 + i) * 1;
        oval(65 + Math.cos(a) * 42, 50 + Math.sin(a) * 14, r, r * 0.6, "#fffdf6");
      }
    }
    ctx.restore();
    if (drip > 0) {
      drip = Math.max(0, drip - dt / 1.3);
      for (let i = 0; i < 7; i++) {
        const x = 24 + i * 13;
        const len = (1 - Math.abs(drip * 2 - 1)) * (20 + noise(i) * 26);
        rect(x, 62 + Math.sin(i) * 3 + (1 - drip) * 12, 4, len, "rgba(255,253,246,0.92)");
      }
      // 滴到火上嗤一聲
      if (R() < dt * 16) steam(24 + R() * 82, 112);
    }
    if (st.t < 0.7) {
      // 一開始掀蓋子
      const k = Math.max(0, st.t - 0.15) / 0.55;
      put("t-lid", 16 + k * 34, 30 - k * k * 90);
    }
    if (R() < dt * (1 + st.heat * 7)) steam(65 + (R() - 0.5) * 60, 40);
    gauge([st.target - SIMMER_BAND, st.target + SIMMER_BAND], [st.target - SIMMER_BAND / 2, st.target + SIMMER_BAND / 2], st.heat, st.inBand ? "#e9925a" : "#d9574c");
  }

  function drawSeason(st: Season, dish: DishId, dt: number) {
    put("bg-wood", 0, 0);
    rect(30, 104, 72, 5, "rgba(74,44,32,0.2)");
    // 要調味的東西：鬆餅、還沒煎的鮭魚、其他就是快做好的那道菜
    if (dish === "salmon") {
      put("t-board", 6, 48);
      put("fillet-raw", 14, 64);
      put("fillet-raw", 68, 72);
    } else {
      put(`dish-${dish}`, 33, 64);
    }
    const kind = st.shaker;
    const thick = kind === "honey" || kind === "caramel";
    const top = dish === "salmon" ? 74 : 72;
    // 撒上去的留在菜上
    const n = Math.floor((st.amount / SEASON_MAX) * (thick ? 40 : 60));
    for (let i = 0; i < n; i++) {
      if (thick) rect(65 + Math.sin(i * 0.8) * 13 + (i % 5) - 2, top + 2 + (i % 13), 3, 2, GRAINS[kind]);
      else rect(65 + (noise(i) - 0.5) * (dish === "salmon" ? 84 : 34), top + 1 + noise(i + 60) * 14, 1, 1, GRAINS[kind]);
    }
    const [sx, sy, w, h] = RECTS[`t-${kind}`];
    if (st.pouring) {
      // 倒過來搖
      const jx = Math.round(Math.sin(time * 34) * (thick ? 0 : 2));
      ctx.save();
      ctx.translate(65 + jx, 22 + Math.round(h / 2) + (thick ? 0 : Math.round(Math.abs(Math.sin(time * 17)) * 2)));
      ctx.scale(1, -1);
      ctx.drawImage(img, sx, sy, w, h, -Math.round(w / 2), -Math.round(h / 2), w, h);
      ctx.restore();
      if (thick) {
        for (let y = 60; y < top + 4; y += 2) rect(64 + Math.sin(y * 0.5 + time * 9) * 1.5, y, 3, 2, GRAINS[kind]);
      } else spawn(1, () => ({ x: 65 + (R() - 0.5) * 12, y: 62, vx: (R() - 0.5) * 16, vy: 20, g: 120, life: 0.28, size: 1, color: rgb(GRAINS[kind]).join(",") }));
    } else {
      const bob = Math.round(Math.sin(time * 3));
      put(`t-${kind}`, 65 - w / 2, 24 + bob);
    }
    void dt;
    const t = st.target / SEASON_MAX;
    gauge([t - 0.12 / SEASON_MAX, t + 0.12 / SEASON_MAX], [t - 0.05 / SEASON_MAX, t + 0.05 / SEASON_MAX], st.amount / SEASON_MAX, thick ? "#f0b23c" : "#9ccbe8");
  }

  function drawPaw(p: Paw, look: PawLook) {
    if (p.stage === "gone") return;
    const x = Math.round(p.x) - 9;
    const y = Math.round(p.y);
    // 手臂
    rect(x + 1, y + 12, 16, VIEW_H - y, OL);
    rect(x + 2, y + 12, 14, VIEW_H - y, look.main);
    rect(x + 13, y + 12, 3, VIEW_H - y, look.shade);
    for (let i = 0; i < 3; i++) rect(x + 2, y + 20 + i * 8, 5, 2, look.shade);
    // 手掌
    ctx.fillStyle = OL;
    for (const [a, b, c, d] of [[2, 0, 14, 14], [0, 2, 18, 10], [1, 1, 16, 12]]) ctx.fillRect(x + a, y + b, c, d);
    for (const [a, b, c, d] of [[2, 1, 14, 12], [1, 3, 16, 8]]) rect(x + a, y + b, c, d, look.main);
    rect(x + 14, y + 4, 3, 7, look.shade);
    // 腳趾的縫、要抓東西時指甲伸出來
    rect(x + 6, y + 1, 1, 5, OL);
    rect(x + 11, y + 1, 1, 5, OL);
    if (p.stage === "hold") for (const a of [4, 8, 13]) rect(x + a, y - 2, 1, 2, "#fdf9f0");
  }

  return {
    fx(ev, st) {
      const { cue, x } = ev;
      const kind = st.def.kind;
      if (cue === "cut") {
        shake = 1;
        splash(x, 66, JUICE[(st as Chop).def.item], 7);
      } else if (cue === "spill") {
        shake = 1;
        if (kind === "simmer") drip = 1;
        else splash(ev.x, ev.y, MIX_COLORS[(st as Mix).def.color].to.length ? "#f9d66b" : "#ffffff", 14, 80);
      } else if (cue === "land") {
        for (let i = 0; i < 3; i++) steam(ev.x, ev.y - 4);
        splash(ev.x, ev.y + 6, "#fbe29b", 6, 30);
      } else if (cue === "burn") for (let i = 0; i < 5; i++) steam(ev.x, ev.y - 4, true);
      else if (cue === "perfect") {
        spawn(8, (i) => ({ x, y: ev.y || 56, vx: Math.cos((i / 8) * 6.283) * 46, vy: Math.sin((i / 8) * 6.283) * 30 - 10, g: 0, life: 0.42, size: 2, color: "251,226,155" }));
      }
    },
    draw(st, dish, dt, paw, look) {
      time += dt;
      ctx.save();
      if (shake > 0) {
        shake = Math.max(0, shake - dt * 9);
        ctx.translate(0, Math.round(shake * 2));
      }
      switch (st.def.kind) {
        case "chop":
          drawChop(st as Chop);
          break;
        case "mix":
          drawMix(st as Mix);
          break;
        case "fry":
          drawFry(st as Fry, dt);
          break;
        case "flip":
          drawFlip(st as Flip, dt);
          break;
        case "simmer":
          drawSimmer(st as Simmer, dt);
          break;
        case "season":
          drawSeason(st as Season, dish, dt);
      }
      if (paw) drawPaw(paw, look);
      for (let i = bits.length - 1; i >= 0; i--) {
        const b = bits[i];
        b.life -= dt;
        if (b.life <= 0) {
          bits.splice(i, 1);
          continue;
        }
        b.vy += b.g * dt;
        b.x += b.vx * dt;
        b.y += b.vy * dt;
        const a = b.g ? 1 : Math.min(1, b.life / b.max) * 0.75;
        rect(b.x, b.y, b.size, b.size, `rgba(${b.color},${a})`);
      }
      ctx.restore();
    },
  };
}

/** 選單、清單用的小圖：把大圖當背景，挪到那一格 */
export function spriteStyle(name: string, url: string, k: number): Record<string, string> {
  const r = RECTS[name];
  if (!r) return {};
  return {
    width: `${r[2] * k}px`,
    height: `${r[3] * k}px`,
    backgroundImage: `url("${url}")`,
    backgroundPosition: `${-r[0] * k}px ${-r[1] * k}px`,
    backgroundSize: `${SHEET.size[0] * k}px ${SHEET.size[1] * k}px`,
    backgroundRepeat: "no-repeat",
    imageRendering: "pixelated",
  };
}
export const spriteSize = (name: string) => ({ w: RECTS[name]?.[2] ?? 0, h: RECTS[name]?.[3] ?? 0 });
export { VIEW_H, VIEW_W };
