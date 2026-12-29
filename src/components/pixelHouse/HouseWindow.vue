<script setup lang="ts">
/**
 * 窗戶後面的風景：墊在窗框（玻璃是空的）後面。
 * 平常不動；滑動房間時三層各自換位置；偶爾有小鳥飛過（晚上是流星），貓會跟著看。
 * 也看季節：春天飄花瓣、秋天落葉、冬天下雪、夏天晚上有螢火蟲；一陣一陣的，飄完就停（省電）。
 */
import { computed, onMounted, onUnmounted, shallowRef, watch } from "vue";
import type { RoomId, Scene } from "./houseData";
import { LAYER } from "./houseDepth";
import { SEASON_BITS, type Season } from "./houseLaundry";
import type { ItemBox } from "./houseLogic";
import { flyerCells, glassOf, viewFile, viewOffsets, viewPos, type Flyer } from "./roomView";

const props = defineProps<{
  room: RoomId;
  asset: string;
  scale: number;
  win: ItemBox;
  scene: Scene;
  season: Season;
  /** 畫面中間離這間中間幾格（panOf） */
  pan: number;
  /** 看得到、可以有東西飛過（不是切到背景、不是減少動態） */
  lively: boolean;
}>();
const emit = defineEmits<{ (e: "flyer", at: { x: number; y: number; kind: Flyer["kind"] }): void }>();

const glass = computed(() => glassOf(props.room, props.win));
/** 雲每次打開在不一樣的地方 */
const drift = Math.floor(Date.now() / 30_000) % 160;
/** 天空＋遠山、近處的小鎮：小鳥夾在中間（從小鎮後面飛過去） */
const layers = computed(() => {
  const at = viewOffsets(props.room, props.pan, drift);
  const url = `url("${props.asset}view/${viewFile(props.scene, props.season)}")`;
  const pos = (i: number) => viewPos(props.room, at, i);
  return { back: { backgroundImage: `${url}, ${url}`, backgroundPosition: `${pos(1)}, ${pos(0)}` }, front: { backgroundImage: url, backgroundPosition: pos(2) } };
});
const flyer = shallowRef<Flyer | null>(null);
const cells = computed(() => (flyer.value ? flyerCells(flyer.value, props.scene) : []));
let dead = false;

// ===== 季節飄的東西：一陣，CSS 跑完就拿掉 =====

interface Drift {
  x: number;
  y: number;
  dx: number;
  dy: number;
  size: number;
  color: string;
  delay: number;
  sec: number;
}
const drifts = shallowRef<Drift[]>([]);
let driftTimer: ReturnType<typeof setTimeout> | null = null;
function blow() {
  const k = SEASON_BITS[props.season];
  if (k.nightOnly && props.scene !== "night") return planDrift();
  const g = glass.value;
  const R = Math.random;
  drifts.value = Array.from({ length: k.n }, (_, i) => ({
    x: Math.round(R() * (g.w + 6) - 6),
    y: k.rise ? Math.round(g.h * (0.55 + R() * 0.4)) : -3,
    dx: Math.round(k.rise ? (R() - 0.5) * 14 : 4 + R() * 10),
    dy: Math.round(k.rise ? -g.h * (0.2 + R() * 0.3) : g.h + 6),
    size: k.size,
    color: k.colors[i % k.colors.length],
    delay: R() * k.sec,
    sec: k.sec * (0.75 + R() * 0.5),
  }));
  driftTimer = setTimeout(() => {
    drifts.value = [];
    planDrift();
  }, k.sec * 2300);
}
function planDrift(first = false) {
  if (driftTimer) clearTimeout(driftTimer);
  driftTimer = null;
  if (!props.lively) {
    drifts.value = [];
    return;
  }
  driftTimer = setTimeout(blow, first ? 1500 : 25_000 + Math.random() * 35_000);
}

// ===== 小鳥、流星 =====

let timer: ReturnType<typeof setTimeout> | null = null;
/** 下一次什麼時候來：只有一個一次性的計時器，看不到這間時不排 */
function plan() {
  if (timer) clearTimeout(timer);
  timer = null;
  flyer.value = null;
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
    const f: Flyer =
      kind === "star"
        ? { kind, x: x0 + dir * (g.w * 0.3 + n * 2.6), y: y + n * 1.2, dir, n }
        : { kind, x: x0 + dir * n * 1.5, y: y + Math.round(Math.sin(n / 3) * 1.6), dir, n };
    flyer.value = f;
    if (n % 6 === 0) emit("flyer", { x: g.x + Math.min(Math.max(f.x, 0), g.w), y: g.y + f.y, kind });
    timer = setTimeout(() => go(n + 1), kind === "star" ? 50 : 95);
  };
  go(0);
}
onMounted(() =>
  watch(
    () => props.lively,
    () => {
      plan();
      planDrift(true);
    },
    { immediate: true },
  ),
);
onUnmounted(() => {
  dead = true;
  if (timer) clearTimeout(timer);
  if (driftTimer) clearTimeout(driftTimer);
});
defineExpose({ fly, blow });
</script>

<template>
  <div class="hw" :style="{ width: `${glass.w}px`, height: `${glass.h}px`, transform: `translate(${glass.x * scale}px, ${glass.y * scale}px) scale(${scale})`, zIndex: LAYER.wall }" aria-hidden="true">
    <div class="hw-view" :style="layers.back"></div>
    <svg v-if="flyer" class="hw-view" :viewBox="`0 0 ${glass.w} ${glass.h}`" shape-rendering="crispEdges">
      <rect v-for="(c, i) in cells" :key="i" :x="c.x" :y="c.y" width="1" height="1" :fill="c.color" />
    </svg>
    <div class="hw-view" :style="layers.front"></div>
    <i
      v-for="(d, i) in drifts"
      :key="`d${i}`"
      class="hw-drift"
      :class="{ 'is-fly': season === 'summer' }"
      :style="{ left: `${d.x}px`, top: `${d.y}px`, width: `${d.size}px`, height: `${d.size > 1 ? d.size - (i % 2) : 1}px`, background: d.color, '--dx': `${d.dx}px`, '--dy': `${d.dy}px`, animationDuration: `${d.sec}s`, animationDelay: `${d.delay}s` }"
    ></i>
  </div>
</template>

<style scoped>
.hw {
  position: absolute;
  left: 0;
  top: 0;
  overflow: hidden;
  transform-origin: 0 0;
  pointer-events: none;
}

/* 一步一格往下飄，跟其他像素動畫一樣是一格一格的 */
.hw-drift {
  position: absolute;
  opacity: 0;
  animation: hw-drift 6s steps(56) 1 both;
}
@keyframes hw-drift {
  0% {
    opacity: 1;
    transform: translate(0, 0);
  }
  35% {
    transform: translate(calc(var(--dx) * 0.7), calc(var(--dy) * 0.35));
  }
  65% {
    transform: translate(calc(var(--dx) * 0.3), calc(var(--dy) * 0.65));
  }
  100% {
    opacity: 1;
    transform: translate(var(--dx), var(--dy));
  }
}
/* 螢火蟲：慢慢亮、慢慢暗 */
.hw-drift.is-fly {
  box-shadow: 0 0 2px 1px rgba(232, 245, 138, 0.5);
  animation-name: hw-glow;
}
@keyframes hw-glow {
  0%,
  100% {
    opacity: 0;
    transform: translate(0, 0);
  }
  30%,
  70% {
    opacity: 1;
  }
  50% {
    opacity: 0.35;
    transform: translate(calc(var(--dx) * 0.5), calc(var(--dy) * 0.5));
  }
  99% {
    opacity: 0;
    transform: translate(var(--dx), var(--dy));
  }
}
.hw-view {
  position: absolute;
  inset: 0;
  background-repeat: repeat-x;
  image-rendering: crisp-edges;
  image-rendering: pixelated;
}
</style>
