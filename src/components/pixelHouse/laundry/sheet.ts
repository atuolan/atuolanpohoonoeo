/**
 * 洗衣服的圖（public/pixel-house/laundry/laundry.png，scripts/pixel-house/draw/laundry.py 畫的）。
 * 衣服是灰階，這裡換成他身上那件的顏色；換好的存起來，同一個顏色只算一次。
 */
import SHEET from "./laundry.json";

const RECTS = SHEET.rects as unknown as Record<string, [number, number, number, number]>;
const URL = `${import.meta.env.BASE_URL}pixel-house/laundry/laundry.png`;
type RGB = [number, number, number];
export const rgbOf = (hex: string): RGB => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as RGB;

/** 圖裡那四階灰換成顏色：亮的往白靠、暗的壓深。dark：深灰要指定別的顏色（寵物的暗色） */
export function tone(gray: number, color: RGB, dark?: RGB): RGB {
  if (gray >= 0xe0) return color.map((v) => Math.round(v + (255 - v) * 0.42)) as RGB;
  if (gray >= 0xb8) return color;
  if (dark) return dark;
  const k = gray >= 0x90 ? 0.8 : 0.64;
  return color.map((v) => Math.round(v * k)) as RGB;
}
const isTone = (r: number, g: number, b: number) => r === g && g === b && [0xe4, 0xc0, 0x9c, 0x7e].includes(r);

export const spriteBox = (name: string) => {
  const r = RECTS[name];
  return { w: r[2], h: r[3] };
};

let loading: Promise<HTMLImageElement> | null = null;
export function loadLaundrySheet(): Promise<HTMLImageElement> {
  loading ??= (async () => {
    const img = new Image();
    img.src = URL;
    await img.decode();
    return img;
  })().catch((e) => {
    // 下次再試（離線又沒快取）
    loading = null;
    throw e;
  });
  return loading;
}

const made = new Map<string, HTMLCanvasElement>();
export function sprite(img: HTMLImageElement, name: string, color: string | null = null, dark?: string): HTMLCanvasElement {
  const key = `${name}|${color}|${dark ?? ""}`;
  const hit = made.get(key);
  if (hit) return hit;
  const [x, y, w, h] = RECTS[name];
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const g = c.getContext("2d", { willReadFrequently: true })!;
  g.drawImage(img, x, y, w, h, 0, 0, w, h);
  if (color) {
    const main = rgbOf(color);
    const sh = dark ? rgbOf(dark) : undefined;
    const d = g.getImageData(0, 0, w, h);
    for (let i = 0; i < d.data.length; i += 4) {
      if (!d.data[i + 3] || !isTone(d.data[i], d.data[i + 1], d.data[i + 2])) continue;
      const [r, gg, b] = tone(d.data[i], main, sh);
      d.data[i] = r;
      d.data[i + 1] = gg;
      d.data[i + 2] = b;
    }
    g.putImageData(d, 0, 0);
  }
  if (made.size > 80) made.delete(made.keys().next().value!);
  made.set(key, c);
  return c;
}
/** 給 <img> 用的 */
export async function spriteUrl(name: string, color: string | null = null): Promise<string> {
  return sprite(await loadLaundrySheet(), name, color).toDataURL("image/png");
}
