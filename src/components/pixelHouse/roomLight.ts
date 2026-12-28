/**
 * 黃昏、晚上的光：一間一張小畫布（一格一點），用 multiply 疊在整個畫面上。
 * 白色 = 照得到、顏色不變；藍紫色 = 暗的地方。檯燈、落地燈、鏡子、電視、月光各照亮一塊，亮暗交界用網點。
 *
 * 只有時間、擺設、開關燈變了才重畫一次（四間加起來幾毫秒），平常不動。
 */
import { ROOM_H, ROOM_W, type RoomId, type Scene } from "./houseData";
import type { PlacedItem } from "./houseSpots";
import { glassOf } from "./roomView";

type Rgb = [number, number, number];

/** 一盞燈：中心、橫向和直向照多遠（格）、多亮（0～1）、什麼顏色 */
export interface Lamp {
  x: number;
  y: number;
  rx: number;
  ry: number;
  power: number;
  color: Rgb;
}

const WARM: Rgb = [255, 244, 218];
const SCREEN: Rgb = [214, 232, 255];
const MOON: Rgb = [222, 230, 255];
const SUNSET: Rgb = [255, 240, 214];

/** 沒有照到光的地方：開著燈的房間四周暗一點，燈才亮得起來；關燈的房間跟以前一樣淡 */
const AMBIENT: Record<Exclude<Scene, "day">, { on: Rgb; off: Rgb }> = {
  dusk: { on: [240, 203, 184], off: [240, 203, 184] },
  night: { on: [156, 160, 208], off: [168, 175, 219] },
};

/** 會發光的家具：燈在圖的哪裡、照多遠 */
const LAMPS: Partial<Record<RoomId, Record<string, { dx: number; dy: number; rx: number; ry: number; power: number }[]>>> = {
  living: {
    // 燈罩一圈、地上一圈
    lamp: [
      { dx: 7, dy: 9, rx: 62, ry: 56, power: 1.15 },
      { dx: 7, dy: 47, rx: 46, ry: 18, power: 0.7 },
    ],
    garland: [{ dx: 60, dy: 5, rx: 84, ry: 22, power: 0.75 }],
  },
  bedroom: {
    "desk-lamp": [
      { dx: 5, dy: 8, rx: 54, ry: 44, power: 1.15 },
    ],
    garland: [{ dx: 60, dy: 5, rx: 84, ry: 22, power: 0.75 }],
    "star-lamp": [{ dx: 6, dy: 7, rx: 26, ry: 24, power: 0.9 }],
    "pendant-lamp": [{ dx: 8, dy: 28, rx: 44, ry: 44, power: 1 }],
  },
  kitchen: {
    // 抽油煙機底下的燈，照著爐台
    hood: [
      { dx: 13, dy: 44, rx: 58, ry: 48, power: 1.2 },
      { dx: -8, dy: 130, rx: 70, ry: 40, power: 0.6 },
    ],
  },
  bath: {
    mirror: [
      { dx: 13, dy: 10, rx: 72, ry: 62, power: 1.2 },
      { dx: -4, dy: 130, rx: 72, ry: 50, power: 0.6 },
    ],
  },
};
/** 開著的螢幕 */
const SCREENS: Partial<Record<RoomId, string>> = { living: "tv", bedroom: "tv" };

export interface LightState {
  scene: Scene;
  /** 這間開著燈 */
  on: boolean;
  /** 他正在看這間的螢幕（電視、遊戲；pc = 電腦） */
  screen: "tv" | "monitor" | null;
}

/** 這間現在有哪些光 */
export function lampsOf(room: RoomId, items: ReadonlyArray<PlacedItem>, st: LightState): Lamp[] {
  const out: Lamp[] = [];
  const at = (id: string) => items.find((i) => i.id === id);
  if (st.on && st.scene !== "day") {
    const k = st.scene === "dusk" ? 0.6 : 1;
    for (const [id, list] of Object.entries(LAMPS[room] ?? {})) {
      const it = at(id);
      if (it) for (const l of list) out.push({ x: it.x + l.dx, y: it.y + l.dy, rx: l.rx, ry: l.ry, power: l.power * k, color: WARM });
    }
  }
  const tv = st.screen && (st.screen === "tv" ? SCREENS[room] : "monitor");
  const it = tv ? at(tv) : undefined;
  if (it) {
    out.push({ x: it.x + it.w / 2, y: it.y + it.h / 2, rx: it.w * 1.2, ry: it.h * 1.3, power: 1, color: SCREEN });
    out.push({ x: it.x + it.w / 2, y: it.y + it.h + 24, rx: it.w * 1.3, ry: 26, power: 0.6, color: SCREEN });
  }
  return out;
}

const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
/** 分成幾階（中間用網點接起來） */
const STEPS = 5;

/** 這一點被照到多少（0 = 沒有，1 = 全亮） */
export function lit(l: Lamp, x: number, y: number): number {
  const d = Math.hypot((x - l.x) / l.rx, (y - l.y) / l.ry);
  return d >= 1 ? 0 : Math.min(1, l.power * (1 - d) * (1 + d * 0.6));
}

/** 窗戶照進來落在地上的那一塊（斜的）：跟 roomShade 的陽光同一個位置 */
function onFloor(win: PlacedItem, floorTop: number, x: number, y: number): boolean {
  const i = y - floorTop - 4;
  if (i < 0 || i >= 40 || i === 19 || i === 20) return false;
  const left = Math.round(win.x + 6 + i * 0.6);
  const half = Math.floor((win.w - 4) / 2);
  return (x >= left && x < left + half) || (x >= left + half + 2 && x < left + half * 2 + 2);
}

export function drawLight(cv: HTMLCanvasElement, room: RoomId, items: ReadonlyArray<PlacedItem>, st: LightState, floorTop: number): void {
  const ctx = cv.getContext("2d");
  if (!ctx || st.scene === "day") return;
  const im = ctx.createImageData(ROOM_W, ROOM_H);
  const base = AMBIENT[st.scene][st.on ? "on" : "off"];
  const lamps = lampsOf(room, items, st);
  const win = items.find((i) => i.id === "window");
  const glass = win && glassOf(room, win);
  const sky = st.scene === "night" ? MOON : SUNSET;
  for (let y = 0, p = 0; y < ROOM_H; y++) {
    for (let x = 0; x < ROOM_W; x++, p += 4) {
      const dot = (BAYER[(y % 4) * 4 + (x % 4)] + 0.5) / 16;
      let [r, g, b] = base;
      const add = (c: Rgb, k: number) => {
        r += (c[0] - r) * k;
        g += (c[1] - g) * k;
        b += (c[2] - b) * k;
      };
      if (glass && x >= glass.x && x < glass.x + glass.w && y >= glass.y && y < glass.y + glass.h) add([255, 255, 255], 0.85);
      else if (win && onFloor(win, floorTop, x, y)) add(sky, 0.62);
      for (const l of lamps) {
        const v = lit(l, x, y);
        if (v > 0) add(l.color, Math.min(1, Math.floor(v * STEPS + dot) / STEPS));
      }
      im.data[p] = r;
      im.data[p + 1] = g;
      im.data[p + 2] = b;
      im.data[p + 3] = 255;
    }
  }
  ctx.putImageData(im, 0, 0);
}

/**
 * 哪幾間開燈：晚上他在哪間、要去哪間就開哪間；客廳的落地燈留著等人（他睡了就全關）。
 * 黃昏每間都開一點。
 */
export function lampOn(room: RoomId, scene: Scene, him: { home: boolean; asleep: boolean; room: RoomId }): boolean {
  if (scene === "day") return false;
  if (scene === "dusk") return true;
  if (him.home && him.asleep) return false;
  return room === "living" || (him.home && room === him.room);
}
