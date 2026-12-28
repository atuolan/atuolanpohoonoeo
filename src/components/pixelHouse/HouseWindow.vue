<script setup lang="ts">
/**
 * 窗戶後面的風景：墊在窗框（玻璃是空的）後面的一張小畫布。
 * 平常不動；滑動房間時三層各自換位置；偶爾有小鳥飛過（晚上是流星），貓會跟著看。
 */
import { computed, onMounted, onUnmounted, ref, watch } from "vue";
import type { RoomId, Scene } from "./houseData";
import { LAYER } from "./houseDepth";
import type { ItemBox } from "./houseLogic";
import { loadImage } from "./roomShade";
import { drawView, glassOf, viewOffsets, type Flyer } from "./roomView";

const props = defineProps<{
  room: RoomId;
  asset: string;
  scale: number;
  win: ItemBox;
  scene: Scene;
  /** 畫面中間離這間中間幾格（panOf） */
  pan: number;
  /** 看得到、可以有東西飛過（不是切到背景、不是減少動態） */
  lively: boolean;
}>();
const emit = defineEmits<{ (e: "flyer", at: { x: number; y: number; kind: Flyer["kind"] }): void }>();

const canvas = ref<HTMLCanvasElement | null>(null);
const glass = computed(() => glassOf(props.room, props.win));
/** 雲每次打開在不一樣的地方 */
const drift = Math.floor(Date.now() / 30_000) % 160;
const offsets = computed(() => viewOffsets(props.room, props.pan, drift));
let flyer: Flyer | null = null;
let im: HTMLImageElement | null = null;
let dead = false;

function draw() {
  if (canvas.value && im) drawView(canvas.value, im, props.room, offsets.value, flyer, props.scene);
}
async function load() {
  const got = await loadImage(`${props.asset}view/${props.scene}.png`);
  if (dead) return;
  im = got;
  draw();
}
onMounted(() => {
  watch(() => props.scene, () => void load(), { immediate: true });
  watch(() => offsets.value.join(), draw, { flush: "post" });
  watch(() => `${glass.value.w},${glass.value.h}`, draw, { flush: "post" });
  watch(() => props.lively, plan, { immediate: true });
});

// ===== 小鳥、流星 =====

let timer: ReturnType<typeof setTimeout> | null = null;
/** 下一次什麼時候來：只有一個一次性的計時器，看不到這間時不排 */
function plan() {
  if (timer) clearTimeout(timer);
  timer = null;
  if (flyer) {
    flyer = null;
    draw();
  }
  if (props.lively) timer = setTimeout(fly, 22_000 + Math.random() * 50_000);
}
function fly() {
  const g = glass.value;
  const kind = props.scene === "night" ? "star" : "bird";
  const dir = Math.random() < 0.5 ? 1 : -1;
  const y = kind === "star" ? 3 + Math.random() * 5 : 5 + Math.random() * g.h * 0.3;
  const x0 = dir > 0 ? -6 : g.w + 6;
  const steps = kind === "star" ? 12 : Math.ceil((g.w + 14) / 1.5);
  const go = (n: number) => {
    if (dead || n > steps) {
      plan();
      return;
    }
    flyer =
      kind === "star"
        ? { kind, x: x0 + dir * (g.w * 0.3 + n * 2.6), y: y + n * 1.2, dir, n }
        : { kind, x: x0 + dir * n * 1.5, y: y + Math.round(Math.sin(n / 3) * 1.6), dir, n };
    draw();
    if (n % 6 === 0) emit("flyer", { x: g.x + Math.min(Math.max(flyer.x, 0), g.w), y: g.y + flyer.y, kind });
    timer = setTimeout(() => go(n + 1), kind === "star" ? 50 : 95);
  };
  go(0);
}
onUnmounted(() => {
  dead = true;
  if (timer) clearTimeout(timer);
});
defineExpose({ fly });
</script>

<template>
  <canvas
    ref="canvas"
    class="hw"
    :width="glass.w"
    :height="glass.h"
    :style="{ transform: `translate(${glass.x * scale}px, ${glass.y * scale}px) scale(${scale})`, zIndex: LAYER.wall }"
    aria-hidden="true"
  ></canvas>
</template>

<style scoped>
.hw {
  position: absolute;
  left: 0;
  top: 0;
  transform-origin: 0 0;
  image-rendering: crisp-edges;
  image-rendering: pixelated;
  pointer-events: none;
}
</style>
