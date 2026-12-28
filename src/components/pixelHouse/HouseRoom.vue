<script setup lang="ts">
/**
 * 一間房：牆、護牆板、地板、影子、每件家具。
 *
 * 每件家具都是自己一層（z-index 照腳底排，houseDepth.ts），跟他、寵物、碗排在同一條順序裡，
 * 所以這個元件不能有自己的疊放範圍（stacking context）：外層不放 transform、z-index，放大是每張圖各自放大，
 * 格子一樣對得齊（跟整間一起放大算出來的位置完全一樣）。
 */
import { computed, onMounted, ref, watch } from "vue";
import { MAIL_ITEMS, NIGHT_ITEMS, SLEEP_ITEMS, type FurnitureAction, type RoomId, type Scene } from "./houseData";
import { LAYER, zOf } from "./houseDepth";
import type { PlacedItem } from "./houseSpots";
import { drawFloorShade, drawWallShade } from "./roomShade";

export interface RoomLayer {
  name: string;
  box: { x: number; y: number; w: number; h: number };
}

export interface RoomItem extends PlacedItem {
  name: string;
  room: RoomId;
  action?: FurnitureAction;
  /** 圖不在這間的 items/ 裡（商店買的擺件）：直接給網址 */
  src?: string;
}

const props = defineProps<{
  room: RoomId;
  asset: string;
  scale: number;
  layers: RoomLayer[];
  items: RoomItem[];
  editMode: boolean;
  dragging: string | null;
  flashKey: string | null;
  /** 這件家具沙沙晃一下（躲貓貓：牠在後面動了、猜錯了） */
  rustleKey: string | null;
  /** 正在玩躲貓貓：每件家具都點得到 */
  seeking: boolean;
  /** 晚上：窗戶換成夜空 */
  scene: Scene;
  /** 有未讀訊息：信箱露出一封信 */
  hasMail?: boolean;
  /** 他睡在這間的床上：床換成被子鼓起來的那張 */
  sleeping?: boolean;
  /** 這間的家具換了哪個款式：家具 id → 款式 id */
  skins?: Record<string, string>;
}>();
const night = computed(() => props.scene === "night");

/** 放大之後擺在 (x, y)（房間格子） */
const place = (x: number, y: number) => `translate(${x * props.scale}px, ${y * props.scale}px) scale(${props.scale})`;

/** 現在這件家具是哪個狀態：睡覺、有信、晚上（沒有就是平常） */
function stateSuffix(id: string): string {
  if (props.sleeping && SLEEP_ITEMS[props.room].includes(id)) return "-sleep";
  if (props.hasMail && MAIL_ITEMS[props.room].includes(id)) return "-full";
  if (night.value && NIGHT_ITEMS[props.room].includes(id)) return "-night";
  return "";
}

function itemSrc(it: RoomItem): string {
  const skin = props.skins?.[it.id];
  if (skin) return `${props.asset}skins/${props.room}/${it.id}/${skin}${stateSuffix(it.id)}.png`;
  return it.src ?? `${props.asset}${props.room}/items/${it.id}${stateSuffix(it.id)}.png`;
}

// ===== 影子 =====

const wallShade = ref<HTMLCanvasElement | null>(null);
const floorShade = ref<HTMLCanvasElement | null>(null);
const floorTop = computed(() => props.layers.find((l) => l.name === "floor")?.box.y ?? 158);
/** 地板的影子從牆腳上面幾格開始 */
const SHADE_UP = 8;
/** 站在地上的（不算放在別件上面的） */
const standing = computed(() => props.items.filter((i) => i.zone === "floor" && i.depth > 0 && !i.on));
/** 影子只跟這些有關：這串字變了才重畫（睡覺、有信換圖不用） */
const shadeKey = computed(() => `${props.scene}|${props.items.map((i) => `${i.id},${i.x},${i.y}`).join(";")}`);
let drawn = 0;
async function drawShade() {
  const n = ++drawn;
  const wall = wallShade.value;
  const floor = floorShade.value;
  if (!wall || !floor || !props.items.length) return;
  const win = props.items.find((i) => i.id === "window");
  drawFloorShade(floor, floorTop.value - SHADE_UP, standing.value, win ? { x: win.x, w: win.w } : null, props.scene, floorTop.value);
  // 掛在牆上的、層板上的、靠牆站的家具都會在牆上落影子
  const back = props.items.filter((i) => i.zone !== "fixed" && i.id !== "garland" && i.y + i.h <= floorTop.value + 1 && !(i.on && props.items.some((o) => o.id === i.on && o.depth > floorTop.value + 1)));
  const list = back.map((it) => ({ it, src: itemSrc(it) }));
  if (n === drawn) await drawWallShade(wall, list);
}
onMounted(() => watch(shadeKey, () => void drawShade(), { immediate: true, flush: "post" }));

// ===== 家具 =====

/** 手指好點的最小範圍（畫面上的 px） */
const MIN_TAP = 44;

/**
 * 可以點的小家具（手機、小箱子、啞鈴…）：圖不變，點得到的範圍往外加到 44px。
 */
function itemStyle(it: RoomItem) {
  const style: Record<string, string | number | undefined> = { width: `${it.w}px`, height: `${it.h}px`, transform: place(it.x, it.y), zIndex: props.dragging === `${props.room}:${it.id}` ? LAYER.held : zOf(it.depth) };
  if (it.action && !props.editMode && props.scale > 0) {
    const min = MIN_TAP / props.scale;
    const padX = Math.max(0, (min - it.w) / 2);
    const padY = Math.max(0, (min - it.h) / 2);
    if (padX || padY) {
      // 全站的 box-sizing 是 border-box，這裡要往外加；位置往左上退回去，圖還是在原本的地方
      style.boxSizing = "content-box";
      style.padding = `${padY}px ${padX}px`;
      style.transform = place(it.x - padX, it.y - padY);
    }
  }
  return style;
}

/**
 * 可以點的家具右上角的小亮點（5×5 格的像素菱形）：不用按「？」也看得出哪些會打開東西。
 * 不會動（省電），編輯擺設時不顯示。
 */
const MARK = 5;
const MARK_SRC =
  "data:image/svg+xml," +
  encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 5 5" shape-rendering="crispEdges">` +
      `<path d="M2 0h1v1h1v1h1v1h-1v1h-1v1h-1v-1h-1v-1h-1v-1h1v-1h1z" fill="#3B2A26"/>` +
      `<path d="M2 1h1v1h1v1h-1v1h-1v-1h-1v-1h1z" fill="#FFE08A"/>` +
      `<rect x="2" y="1" width="1" height="1" fill="#FFF8DC"/></svg>`,
  );
function markStyle(it: RoomItem) {
  return {
    width: `${MARK}px`,
    height: `${MARK}px`,
    transform: place(Math.min(Math.max(it.x + it.w - MARK + 1, 0), 130 - MARK), Math.max(it.y - 2, 0)),
    // 跟那件家具同一層（寫在所有家具後面，所以在它上面）：前面有東西擋住時一起被擋住
    zIndex: zOf(it.depth),
  };
}

const emit = defineEmits<{ (e: "item-click", it: RoomItem): void }>();
</script>

<template>
  <div class="ph-room-px">
    <img
      v-for="layer in layers"
      :key="layer.name"
      class="ph-px"
      :src="`${asset}${room}/${layer.name}.png`"
      alt=""
      draggable="false"
      :style="{ transform: place(layer.box.x, layer.box.y), width: `${layer.box.w}px`, height: `${layer.box.h}px` }"
    />
    <canvas ref="wallShade" class="ph-px ph-shade" width="130" :height="floorTop" :style="{ transform: place(0, 0), zIndex: LAYER.wallShade }" aria-hidden="true"></canvas>
    <canvas ref="floorShade" class="ph-px" width="130" :height="282 - floorTop + SHADE_UP" :style="{ transform: place(0, floorTop - SHADE_UP), zIndex: LAYER.floorShade }" aria-hidden="true"></canvas>
    <img
      v-for="it in items"
      :key="it.id"
      class="ph-px ph-item"
      :class="{
        'is-clickable': (!!it.action || seeking) && !editMode,
        'is-rustle': rustleKey === `${room}:${it.id}`,
        'is-movable': editMode && it.zone !== 'fixed',
        'is-dragging': dragging === `${room}:${it.id}`,
        'is-flash': flashKey === `${room}:${it.id}`,
      }"
      :data-room="room"
      :data-item="it.id"
      :src="itemSrc(it)"
      :alt="it.action && !editMode ? `${it.name}，${it.action.to}` : ''"
      :role="it.action && !editMode ? 'button' : undefined"
      draggable="false"
      :style="itemStyle(it)"
      @click="emit('item-click', it)"
    />
    <template v-if="!editMode">
      <template v-for="it in items" :key="`mark-${it.id}`">
        <img v-if="it.action" class="ph-px ph-mark" :src="MARK_SRC" alt="" aria-hidden="true" draggable="false" :style="markStyle(it)" />
      </template>
    </template>
  </div>
</template>

<style scoped>
/* 不能有 transform、z-index、opacity：裡面的家具要跟外面的他和寵物排在同一條順序裡 */
.ph-room-px {
  position: static;
}

.ph-px {
  position: absolute;
  left: 0;
  top: 0;
  display: block;
  max-width: none;
  transform-origin: 0 0;
  image-rendering: crisp-edges;
  image-rendering: pixelated;
  pointer-events: none;
  -webkit-user-drag: none;
}

.ph-shade {
  opacity: 0.17;
}

.ph-item.is-clickable,
.ph-item.is-movable {
  pointer-events: auto;
  cursor: pointer;
}

.ph-item.is-movable {
  cursor: grab;
  outline: 0.7px dashed rgba(255, 243, 196, 0.95);
  outline-offset: -0.35px;
}

.ph-item.is-dragging {
  cursor: grabbing;
  filter: drop-shadow(1px 1.4px 0 rgba(43, 30, 27, 0.4));
}

.ph-mark {
  opacity: 0.92;
}

/* 晃的是 translate，不是 transform（擺放、放大用的是 transform） */
.ph-item.is-rustle {
  animation: ph-rustle 420ms steps(1);
}

@keyframes ph-rustle {
  0%, 100% { translate: 0 0; }
  15% { translate: 3px 0; }
  30% { translate: -3px 0; }
  45% { translate: 3px -1px; }
  60% { translate: -2px 0; }
  80% { translate: 1px 0; }
}

.ph-item.is-flash {
  outline: 1px solid #fbf7ee;
  box-shadow: 0 0 0 1px #3b2a26;
}
</style>
