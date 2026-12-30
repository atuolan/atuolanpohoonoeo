<script setup lang="ts">
/**
 * 小屋裡的一隻寵物：畫牠（一張小畫布，跟著共用的時鐘換格）、影子、頭上冒的東西，和手指的動作：
 *
 * - 點一下：牠有反應，冒出小選單（照顧／玩／過來／把戲）
 * - 在牠身上滑：摸牠，摸到哪裡反應不一樣
 * - 按住不動：抱起來，拖到哪裡放哪裡
 * - 在牠身上快速橫滑：還是換房間
 *
 * 牠自己要做什麼在 useHouseCat.ts，身體怎麼動在 petAnim/。
 */
import { computed, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { SPECIES_COLORS } from "./houseCat";
import { LAYER } from "./houseDepth";
import { inkTable } from "./petAnim";
import type { Actor, PetClock } from "./petAnim/clock";
import { code, put, type Grid } from "./petAnim/raster";
import { draw, PAD } from "./petAnim/rig";
import { walkerArt } from "./petArt";
import PetMenu from "./PetMenu.vue";
import { tricksOf, type TrickDef } from "./petMood";
import { isSwipe, isTap, regionAt } from "./petTouch";
import { stripX } from "./useHouseResident";
import type { HouseCat } from "./useHouseCat";

const props = defineProps<{
  k: HouseCat;
  clock: PetClock;
  /** 一個房間格子幾 px */
  s: number;
  visible: boolean;
  /** 排在哪一層（houseDepth.ts）：跟家具、他、碗同一條順序 */
  z: number;
  /** 點得到的範圍排在哪一層：牠前面有家具也點得到（躲起來的時候除外） */
  hitZ: number;
  editing: boolean;
  icons: { urge: string; sick: string };
  /** 小選單開著嗎；trick = 正在看把戲那一排、play = 要玩什麼那一排 */
  menu: "main" | "trick" | "play" | null;
  /** 牠在畫面上的左右位置、畫面多寬（選單靠邊時往裡面挪） */
  screen: { x: number; w: number } | null;
  /** 螢幕上的點 → 橫條上的房間格子 */
  toHouse: (clientX: number, clientY: number) => { x: number; y: number };
}>();

export type PetMenuPick = "care" | "play" | "come" | "trick" | "toy" | "hide";
const emit = defineEmits<{
  /** 手指放上來了（收起別的選單） */
  (e: "press"): void;
  /** 點了一下 */
  (e: "tap"): void;
  /** 不是在摸牠，是要換房間 */
  (e: "swipe", ev: PointerEvent, from: { x: number; y: number }): void;
  (e: "held", on: boolean): void;
  /** 抱到畫面邊邊：-1 左、1 右 */
  (e: "edge", dir: -1 | 1): void;
  (e: "drop"): void;
  (e: "menu", what: PetMenuPick): void;
  (e: "trick", t: TrickDef): void;
}>();

const u = (n: number) => n * props.s;
const pet = computed(() => props.k.cat.value!);
const art = computed(() => walkerArt(pet.value.species, pet.value.color));

// ===== 畫 =====

const canvas = ref<HTMLCanvasElement | null>(null);
const INK = code("o");
const SNORE = code("z");
let ctx: CanvasRenderingContext2D | null = null;
let image: ImageData | null = null;
let ink: Uint32Array | null = null;
let px: Uint32Array | null = null;
let shown: Uint8Array | null = null;
const lut = computed(() => inkTable({ ...SPECIES_COLORS[pet.value.species][pet.value.color]?.palette, z: "#FFFDF5" }));

const actor: Actor = {
  visible: () => props.visible && !!props.k.anim.value,
  step(now) {
    const an = props.k.anim.value;
    const el = canvas.value;
    if (!an || !el) return 250;
    const { pose, next } = an.step(now);
    const g = draw(an.rig, pose);
    const snore = art.value.zzz && props.k.asleep.value;
    if (snore) drawZzz(g, now);
    if (el.width !== g.w || el.height !== g.h || !ctx || !image) {
      el.width = g.w;
      el.height = g.h;
      ctx = el.getContext("2d");
      if (!ctx) return 1000;
      image = ctx.createImageData(g.w, g.h);
      px = new Uint32Array(image.data.buffer);
      shown = null;
    }
    // 跟上一格一模一樣就不用重畫（呼吸、站著的時候大部分都是）
    const wait = snore ? Math.min(next, 240) : next;
    if (ink === lut.value && shown && same(shown, g.d)) return wait;
    ink = lut.value;
    const d = g.d;
    for (let i = 0; i < d.length; i++) px![i] = ink[d[i]];
    ctx.putImageData(image, 0, 0);
    if (!shown) shown = new Uint8Array(d.length);
    shown.set(d);
    return wait;
  },
};
/** 睡著了頭上的 zZ：一個個從頭邊冒出來，往斜上方飄、變大、不見（不跟著左右翻，Z 才不會反過來） */
const Z_SMALL = ["oooo", "..o.", ".o..", "oooo"];
const Z_BIG = ["ooooo", "...o.", "..o..", ".o...", "ooooo"];
const Z_MS = 3400;
function drawZzz(g: Grid, now: number) {
  const { art: a, zzz: z } = art.value;
  if (!z) return;
  const left = props.k.facing.value < 0;
  const x0 = PAD.l + (left ? a.sleep[0].length - z.spot.x - 4 : z.spot.x);
  const y0 = PAD.t + z.spot.y + z.spot.h - 4;
  for (const at of [0.3, 0.8]) {
    const k = (now / Z_MS + at) % 1;
    if (k > 0.88) continue;
    const rows = k < 0.35 ? Z_SMALL : Z_BIG;
    const x = Math.round(x0 + (left ? -1 : 1) * (k * 7 + Math.sin(k * 9)));
    const y = Math.round(y0 - k * 13);
    // 白字加深色外框：後面是什麼顏色都看得清楚
    const dots = rows.flatMap((row, j) => [...row].flatMap((ch, i) => (ch === "o" ? [[x + i, y + j]] : [])));
    for (const [zx, py] of dots) for (const [dx, dy] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) put(g, zx + dx, py + dy, INK);
    for (const [zx, py] of dots) put(g, zx, py, SNORE);
  }
}
function same(a: Uint8Array, b: Uint8Array): boolean {
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
  return true;
}

onMounted(() => {
  props.clock.add(actor);
  props.k.setWaker(() => props.clock.wake(actor));
});
onBeforeUnmount(() => {
  props.clock.remove(actor);
  props.k.setWaker(null);
  cancel();
});
watch(
  () => [props.visible, lut.value, props.k.anim.value],
  () => props.clock.wake(actor),
);

// ===== 位置 =====

const root = computed(() => ({
  transform: `translate(${u(stripX(props.k.me))}px, ${u(props.k.me.y)}px)`,
  transition: props.k.mode.value === "held" || !props.k.moveMs.value ? "none" : `transform ${props.k.moveMs.value}ms ${props.k.moveEase.value}`,
}));
const layer = computed(() => (props.k.mode.value === "held" ? LAYER.held : props.z));
/** 被抱著、往下掉：只有身體離地，影子留在地上 */
const body = computed(() => ({
  transform: `translate(0, ${-u(props.k.lift.value)}px)`,
  transition: props.k.mode.value === "held" && props.k.moveMs.value && !props.k.lift.value ? `transform ${props.k.moveMs.value}ms ${props.k.moveEase.value}` : "none",
}));
const canvasStyle = computed(() => {
  const c = props.k.cell.value;
  const a = art.value.art.sit;
  const w = a[0].length + PAD.l + PAD.r;
  const h = a.length + PAD.t + PAD.b;
  return { width: `${u(w * c)}px`, height: `${u(h * c)}px`, left: `${-u((w / 2) * c)}px`, top: `${-u((a.length + PAD.t) * c)}px` };
});
const box = computed(() => ({ width: `${u(art.value.w)}px`, height: `${u(art.value.h)}px`, left: `${-u(art.value.w / 2)}px`, top: `${-u(art.value.h)}px` }));
const top = computed(() => -u(art.value.h));
/** 趴著睡、在家具上面時不畫影子 */
const shadow = computed(() => props.k.mode.value === "held" || (props.k.me.y > 150 && !props.k.asleep.value));

// ===== 手指 =====

/** 手放著這麼久就算在摸；按住這麼久沒動就抱起來 */
const REST_MS = 140;
const LIFT_MS = 430;
const SLOP = 7;
/** 抱著的時候腳在手指下面幾格（不會被手指擋住） */
const GRIP = 9;

interface Press {
  id: number;
  x0: number;
  y0: number;
  t0: number;
  /** 離按下去的地方最遠多少 */
  far: number;
  /** 上一次的位置（房間格子） */
  hx: number;
  hy: number;
  mode: "wait" | "stroke" | "held";
}
let press: Press | null = null;
let restTimer: ReturnType<typeof setTimeout> | null = null;
let liftTimer: ReturnType<typeof setTimeout> | null = null;
let edgeTimer: ReturnType<typeof setInterval> | null = null;
let last: PointerEvent | null = null;
/** 上次算「點了一下」是什麼時候 */
let tappedAt = -1e9;
/** 牠知道手放上來了（放開時要告訴牠） */
let touched = false;
function touch(h: { x: number; y: number }) {
  const at = where(h);
  touched = true;
  props.k.touchStart(at.region, at.side);
}
function letGo() {
  if (touched) props.k.touchEnd();
  touched = false;
}

const clearPress = () => {
  for (const t of [restTimer, liftTimer]) if (t) clearTimeout(t);
  restTimer = liftTimer = null;
};

/** 手指在牠身上的哪裡 */
function where(h: { x: number; y: number }) {
  const { w, h: tall } = art.value;
  const dx = h.x - stripX(props.k.me);
  const u01 = (dx * props.k.facing.value) / w + 0.5;
  const v01 = 1 + (h.y - props.k.me.y) / tall;
  return { region: regionAt(props.k.anim.value?.posture ?? "sit", u01, v01), side: Math.min(1, Math.max(-1, dx / (w / 2))) };
}

function down(e: PointerEvent) {
  if (props.editing || press || (e.pointerType === "mouse" && e.button !== 0)) return;
  e.stopPropagation();
  emit("press");
  const h = props.toHouse(e.clientX, e.clientY);
  press = { id: e.pointerId, x0: e.clientX, y0: e.clientY, t0: performance.now(), far: 0, hx: h.x, hy: h.y, mode: "wait" };
  last = e;
  restTimer = setTimeout(() => {
    restTimer = null;
    if (press?.mode === "wait") touch({ x: press.hx, y: press.hy });
  }, REST_MS);
  liftTimer = setTimeout(() => {
    liftTimer = null;
    if (press?.mode !== "wait" || !props.k.pickUp()) return;
    press.mode = "held";
    touched = false;
    navigator.vibrate?.(12);
    emit("held", true);
    follow();
    // 抱到畫面邊邊停一下：換到隔壁間
    edgeTimer = setInterval(edge, 350);
  }, LIFT_MS);
  window.addEventListener("pointermove", move);
  window.addEventListener("pointerup", up);
  window.addEventListener("pointercancel", up);
}

function follow() {
  if (!press || !last) return;
  const h = props.toHouse(last.clientX, last.clientY);
  props.k.moveHeld(h.x, h.y + GRIP, h.x - press.hx, h.y - press.hy);
  press.hx = h.x;
  press.hy = h.y;
  if (props.k.mode.value !== "held") cancel();
}

function edge() {
  if (press?.mode !== "held" || !last || !canvas.value) return;
  const r = canvas.value.closest(".pixel-house")?.getBoundingClientRect();
  if (!r) return;
  if (last.clientX < r.left + 34) emit("edge", -1);
  else if (last.clientX > r.right - 34) emit("edge", 1);
  // 房間滑過去之後手指沒動，牠也要跟在手指下面
  follow();
}

function move(e: PointerEvent) {
  if (!press || e.pointerId !== press.id) return;
  last = e;
  if (press.mode === "held") {
    follow();
    return;
  }
  const dx = e.clientX - press.x0;
  const dy = e.clientY - press.y0;
  press.far = Math.max(press.far, Math.hypot(dx, dy));
  if (press.mode === "wait") {
    if (Math.hypot(dx, dy) < SLOP) return;
    press.mode = "stroke";
    clearPress();
  }
  if (isSwipe(dx, dy, performance.now() - press.t0)) {
    const from = { x: press.x0, y: press.y0 };
    cancel();
    emit("swipe", e, from);
    return;
  }
  // 剛滑出去：先等一下，看是要摸牠還是要換房間
  if (!touched) {
    if (performance.now() - press.t0 < 110 && Math.abs(dx) > Math.abs(dy) * 2) return;
    touch({ x: press.hx, y: press.hy });
  }
  const h = props.toHouse(e.clientX, e.clientY);
  const at = where(h);
  const inside = Math.abs(h.x - stripX(props.k.me)) < art.value.w * 0.75 && h.y < props.k.me.y + 8 && h.y > props.k.me.y - art.value.h - 8;
  if (inside) props.k.touchMove(at.region, at.side, Math.hypot(h.x - press.hx, h.y - press.hy));
  press.hx = h.x;
  press.hy = h.y;
}

function up(e: PointerEvent) {
  if (!press || e.pointerId !== press.id) return;
  const held = press.mode === "held";
  const tapped = !held && e.type === "pointerup" && isTap(performance.now() - press.t0, press.far);
  finish();
  if (held) {
    emit("held", false);
    emit("drop");
    return;
  }
  letGo();
  if (tapped) tap();
}

/** 點了一下：在放開的那一刻就算，不等瀏覽器的 click（手指晃一下，手機就不送 click 了） */
function tap() {
  tappedAt = performance.now();
  boop();
  emit("tap");
}
/** 被點到的那一下：身體壓扁再彈起來，馬上知道有點到 */
function boop() {
  const soft = props.k.asleep.value;
  canvas.value?.animate?.(
    soft
      ? [{ transform: "scale(1, 1)" }, { transform: "scale(1.05, 0.93)", offset: 0.4 }, { transform: "scale(1, 1)" }]
      : [{ transform: "scale(1.1, 0.86)" }, { transform: `translateY(${-u(4)}px) scale(0.95, 1.07)`, offset: 0.4 }, { transform: "scale(1.06, 0.93)", offset: 0.78 }, { transform: "scale(1, 1)" }],
    { duration: soft ? 420 : 360, easing: "ease-out" },
  );
}

/** 中途作廢（掙脫、變成換房間、元件不見了） */
function cancel() {
  if (!press) return;
  const held = press.mode === "held";
  finish();
  if (held) {
    emit("held", false);
    if (props.k.mode.value === "held") props.k.putDown();
  } else letGo();
}

function finish() {
  clearPress();
  if (edgeTimer) clearInterval(edgeTimer);
  edgeTimer = null;
  press = null;
  last = null;
  window.removeEventListener("pointermove", move);
  window.removeEventListener("pointerup", up);
  window.removeEventListener("pointercancel", up);
}

/** 只接鍵盤、螢幕報讀送來的 click；手指的在 up() 就處理完了 */
function click(e: MouseEvent) {
  if (props.editing || e.detail > 0 || performance.now() - tappedAt < 700) return;
  tap();
}

// ===== 小選單 =====

const tricks = computed(() => tricksOf(props.k.kind.value));
const menuItems = computed(() =>
  props.menu === "trick"
    ? tricks.value.map((t) => ({ id: t.id as string, label: t.name, note: pet.value.affinity < t.affinity ? `親密 ${t.affinity}` : undefined }))
    : props.menu === "play"
      ? [
          { id: "toy", label: props.k.isDog.value ? "丟球" : "逗貓棒" },
          { id: "hide", label: "躲貓貓" },
        ]
      : [
        { id: "care", label: "照顧" },
        { id: "play", label: "玩" },
        { id: "come", label: "過來" },
        { id: "trick", label: "把戲" },
      ],
);
function pickMenu(id: string) {
  if (props.menu === "trick") {
    const t = tricks.value.find((x) => x.id === id);
    if (t) emit("trick", t);
  } else emit("menu", id as PetMenuPick);
}
/** 選單放頭上；牠太靠近上面（窗台）就放腳下 */
const menuTop = computed(() => (u(props.k.me.y - art.value.h) < 96 ? 10 : top.value - 50));
const label = computed(() => {
  const k = props.k;
  return `${pet.value.name}，${k.label.value}，${k.urge.value ? `點了選牠，再點${k.isDog.value ? "尿布墊" : "貓砂盆"}` : "點了選要做什麼，滑一滑是摸牠"}`;
});
</script>

<template>
  <div class="hp" :class="{ 'is-held': k.mode.value === 'held' }" :style="[root, { zIndex: layer }]">
    <span v-show="shadow" class="hp-shadow" :style="{ width: `${u(art.w * 0.56)}px`, height: `${u(3)}px` }"></span>
    <div class="hp-body" :style="body">
      <canvas ref="canvas" class="hp-canvas" :style="canvasStyle" aria-hidden="true"></canvas>
    </div>
  </div>
  <!-- 點得到的範圍自己一層：畫面上牠可以被桌腳擋住，點還是點得到 -->
  <div class="hp" :class="{ 'is-held': k.mode.value === 'held' }" :style="[root, { zIndex: k.mode.value === 'held' ? LAYER.held : hitZ }]">
    <div class="hp-body" :style="body">
      <button class="hp-hit" :style="box" :aria-label="label" @pointerdown="down" @click.stop="click" @contextmenu.prevent></button>
    </div>
  </div>
  <!-- 頭上的東西跟著牠走，但不會被前面的家具擋住 -->
  <div class="hp hp-top" :style="[root, { zIndex: k.mode.value === 'held' ? LAYER.held : LAYER.over }]">
    <div class="hp-body" :style="body">
      <!-- 想上廁所（驚嘆號）、生病（溫度計）。靜態的圖，不動 -->
      <img
        v-if="k.urge.value || k.sick.value"
        class="hp-px"
        :class="{ 'is-picked': k.picked.value }"
        :src="k.urge.value ? icons.urge : icons.sick"
        :style="{ top: `${top - u(11)}px`, width: `${u(5)}px`, height: `${u(k.urge.value ? 9 : 8)}px`, left: `${-u(2.5)}px` }"
        alt=""
        draggable="false"
      />
      <div v-if="k.fx.value" :key="`fx-${k.fxKey.value}`" class="hp-fx" :class="`is-${k.fx.value}`" :style="{ top: `${top}px` }" aria-hidden="true">
        <span></span><span></span><span></span>
      </div>
      <span v-if="k.voice.value" :key="`v-${k.fxKey.value}`" class="hp-voice" :class="{ 'is-left': k.facing.value < 0, 'is-side': menu }" :style="{ top: `${menu ? top + 22 : top - 8}px`, '--x': `${u(art.w * 0.3)}px` }" aria-hidden="true">{{ k.voice.value }}</span>
    </div>
    <PetMenu v-if="menu && screen" :key="menu" :items="menuItems" :screen="screen" :top="menuTop" @pick="pickMenu" />
  </div>
</template>

<style scoped>
.hp {
  position: absolute;
  left: 0;
  top: 0;
  width: 0;
  height: 0;
}

/* 站著的時候不用 will-change：走路的 transition 會自己變成圖層 */
.hp.is-held {
  will-change: transform;
}

.hp-body {
  position: absolute;
  left: 0;
  top: 0;
  width: 0;
  height: 0;
}

.hp-shadow {
  position: absolute;
  left: 0;
  top: 0;
  transform: translate(-50%, -62%);
  background: rgba(59, 42, 38, 0.2);
  border-radius: 50%;
  pointer-events: none;
}

.hp-canvas,
.hp-px {
  position: absolute;
  max-width: none;
  pointer-events: none;
  image-rendering: crisp-edges;
  image-rendering: pixelated;
  -webkit-user-drag: none;
}

.hp-canvas {
  transform-origin: 50% 100%;
}

.hp-px.is-picked {
  filter: drop-shadow(0 0 2px #fff1b8);
}

.hp-hit {
  position: absolute;
  /* 外層寬度是 0，不取消 max-width 會被壓扁 */
  max-width: none;
  padding: 0;
  border: 0;
  background: transparent;
  cursor: grab;
  touch-action: none;
  -webkit-touch-callout: none;
}

/* 牠很小：點得到的範圍放大到手指好按 */
.hp-hit::after {
  content: "";
  position: absolute;
  left: 50%;
  top: 50%;
  width: 100%;
  min-width: 48px;
  height: 100%;
  min-height: 48px;
  transform: translate(-50%, -50%);
}

.is-held .hp-hit {
  cursor: grabbing;
}

.is-editing .hp-hit {
  pointer-events: none;
}

.hp-fx {
  position: absolute;
  left: 0;
  width: 0;
  height: 0;
  pointer-events: none;
}

.hp-fx span {
  position: absolute;
  font-size: 18px;
  line-height: 1;
  opacity: 0;
  animation: hp-float 900ms ease-out forwards;
}

.hp-fx span::before { content: "♥"; color: #e8627a; text-shadow: 1px 1px 0 #3b2a26; }
.hp-fx.is-bubble span::before { content: "●"; color: #f2faff; text-shadow: 1px 1px 0 #4f8db8; }
.hp-fx.is-note span::before { content: "♪"; color: #fbf7ee; }
.hp-fx.is-annoyed span::before { content: "💢"; text-shadow: none; }
.hp-fx span:nth-child(1) { left: -22px; top: 0; }
.hp-fx span:nth-child(2) { left: -4px; top: -14px; animation-delay: 120ms; }
.hp-fx span:nth-child(3) { left: 14px; top: 2px; animation-delay: 240ms; }
.hp-fx.is-annoyed span:nth-child(n + 2) { display: none; }
.hp-fx.is-annoyed span:nth-child(1) { left: 6px; }

.hp-voice {
  position: absolute;
  left: var(--x);
  transform: translate(-50%, -100%);
  padding: 2px 8px;
  border-radius: 999px;
  background: rgba(255, 251, 245, 0.97);
  color: #3b2a26;
  font-size: 12px;
  font-weight: 700;
  line-height: 18px;
  white-space: nowrap;
  box-shadow: 0 2px 6px rgba(30, 20, 18, 0.2);
  pointer-events: none;
  animation: hp-voice 160ms ease-out;
}

.hp-voice.is-left {
  left: calc(var(--x) * -1);
}

/* 選單開著：頭上被選單佔住了，改在身體旁邊說 */
.hp-voice.is-side {
  left: calc(var(--x) * 2.6);
}

.hp-voice.is-side.is-left {
  left: calc(var(--x) * -2.6);
}

@keyframes hp-float {
  0% { opacity: 0; transform: translateY(6px) scale(0.6); }
  25% { opacity: 1; transform: translateY(0) scale(1); }
  100% { opacity: 0; transform: translateY(-34px) scale(1); }
}

@keyframes hp-voice {
  from { opacity: 0; transform: translate(-50%, -70%) scale(0.7); }
  to { opacity: 1; transform: translate(-50%, -100%) scale(1); }
}

@media (prefers-reduced-motion: reduce) {
  .hp-voice {
    animation: none;
  }

  .hp-fx span {
    animation: none;
    opacity: 1;
  }
}
</style>
