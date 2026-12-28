/**
 * 髒亂的畫面效果：清掉的那一下（擦一擦、掃一掃、亮晶晶）和踩過水的濕腳印。
 *
 * 省電：都是播一次的 CSS 動畫；這裡只有「播完了拿掉」的一次性計時，沒有一直跑的東西。
 */
import { onUnmounted, ref, type Ref } from "vue";
import type { CleanTool } from "./houseChores";
import type { Spot } from "./houseLogic";
import { dryFeet, wetPrints, type WetFeet, type WetPrint, type WetSpot } from "./houseMess";
import type { Seg } from "./petMove";

/** 清掉的那一下播多久（跟 PixelHouseHome 的 ph-wipe、ph-gone、ph-star 一樣長） */
export const WIPE_MS = 900;
/** 濕腳印多久乾 */
export const DRY_MS = 9000;
/** 同時最多留幾個腳印（好幾隻一起踩的時候） */
const MAX_PRINTS = 36;

export interface Ghost {
  key: number;
  src: string;
  style: Record<string, string | number>;
  /** 用什麼工具：圖和它在髒污上的位置 */
  tool: { src: string; name: CleanTool; style: Record<string, string> } | null;
  /** 撿起來的（衣服、紙團）是往上飛走；他清完的只冒亮晶晶 */
  how: "wipe" | "pick" | "shine";
}

export type ShownPrint = WetPrint & { key: number };

export function useMessFx(deps: { still: Ref<boolean>; wet: () => WetSpot[] }) {
  const ghosts = ref<Ghost[]>([]);
  const prints = ref<ShownPrint[]>([]);
  const timers = new Set<ReturnType<typeof setTimeout>>();
  const later = (ms: number, fn: () => void) => {
    const t = setTimeout(() => {
      timers.delete(t);
      fn();
    }, ms);
    timers.add(t);
  };
  let n = 0;

  function sweep(g: Omit<Ghost, "key">) {
    const key = ++n;
    ghosts.value = [...ghosts.value, { ...g, key }];
    later(WIPE_MS, () => (ghosts.value = ghosts.value.filter((x) => x.key !== key)));
  }

  const feet = new Map<string, WetFeet>();
  /** 還沒踩下去的腳印：牠半路停下來就不會出現 */
  const coming = new Map<string, { at: number; keys: Map<number, number> }>();

  /** 誰走了一段路：踩過水的話留下腳印 */
  function tread(who: string, from: Spot, seg: Seg) {
    if (deps.still.value) return;
    const before = feet.get(who) ?? dryFeet();
    const spots = deps.wet();
    if (!before.left && !spots.length) return;
    const got = wetPrints({ ...from }, seg, spots, before);
    feet.set(who, got.feet);
    if (!got.prints.length) return;
    const shown = got.prints.map((p) => ({ ...p, key: ++n }));
    coming.set(who, { at: performance.now(), keys: new Map(shown.map((p) => [p.key, p.delay])) });
    prints.value = [...prints.value, ...shown].slice(-MAX_PRINTS);
    const mine = new Set(shown.map((p) => p.key));
    later(shown[shown.length - 1].delay + DRY_MS, () => (prints.value = prints.value.filter((p) => !mine.has(p.key))));
  }

  /** 走到一半停下來了（被點、被抱起來）：後面還沒踩的腳印不要出現 */
  function halt(who: string) {
    const c = coming.get(who);
    if (!c) return;
    coming.delete(who);
    const gone = performance.now() - c.at;
    if (prints.value.some((p) => (c.keys.get(p.key) ?? 0) > gone)) prints.value = prints.value.filter((p) => (c.keys.get(p.key) ?? 0) <= gone);
  }

  /** 腳乾了（被抱起來、回到背景） */
  function clear() {
    timers.forEach(clearTimeout);
    timers.clear();
    feet.clear();
    coming.clear();
    if (ghosts.value.length) ghosts.value = [];
    if (prints.value.length) prints.value = [];
  }
  onUnmounted(clear);

  return { ghosts, prints, sweep, tread, halt, clear };
}
