<script setup lang="ts">
/**
 * 一個籠子：後面的圖、裡面的動物（petAnim/caged.ts，跟著共用的時鐘畫）、前面的鐵絲疊起來。
 * 點一下牠會過來看你，冒出小選單（照顧／摸摸／點心）。
 */
import { computed, type CSSProperties } from "vue";
import { LAYER } from "./houseDepth";
import PetMenu, { type PetMenuItem } from "./PetMenu.vue";
import PixelActor from "./PixelActor.vue";
import type { CagedPet } from "./petAnim/caged";
import type { PetClock } from "./petAnim/clock";

const props = defineProps<{
  name: string;
  label: string;
  back: string;
  front: string;
  /** 裡面的動物；null = 不在（在醫院、跑到他身上） */
  actor: CagedPet | null;
  palette: Record<string, string>;
  clock: PetClock;
  visible: boolean;
  /** 冒出來的字（嗶嗶！） */
  voice: string;
  sick: string;
  fx: { kind: string; key: number } | null;
  /** 籠子看得到的頂端 */
  top: number;
  /** 排在哪一層（houseDepth.ts） */
  z: number;
  menu: PetMenuItem[] | null;
  screen: { x: number; w: number } | null;
}>();
defineOptions({ inheritAttrs: false });
const emit = defineEmits<{ (e: "press"): void; (e: "tap"): void; (e: "menu", id: string): void }>();
const aria = computed(() => `${props.name}的籠子，${props.label}，點了選要做什麼`);
</script>

<template>
  <div class="hc" :style="[$attrs.style as CSSProperties, { zIndex: z }]">
    <button class="hc-hit" :style="{ top: `${top + 14}px` }" :aria-label="aria" @pointerdown="emit('press')" @click.stop="emit('tap')"></button>
    <img :src="back" class="hc-layer" alt="" draggable="false" />
    <PixelActor v-if="actor" class="hc-layer" :clock="clock" :actor="actor" :palette="palette" :visible="visible" />
    <img :src="front" class="hc-layer" alt="" draggable="false" />
  </div>
  <!-- 籠子上面冒出來的東西：不會被前面的寵物擋住 -->
  <div class="hc" :style="[$attrs.style as CSSProperties, { zIndex: LAYER.over }]">
    <img v-if="sick" class="hc-icon" :src="sick" :style="{ top: `${top}px` }" alt="" draggable="false" />
    <span v-if="voice" class="hc-voice" :style="{ top: `${top}px` }" aria-hidden="true">{{ voice }}</span>
    <div v-if="fx" :key="fx.key" class="hc-fx" :class="`is-${fx.kind}`" :style="{ top: `${top + 12}px` }" aria-hidden="true"><span></span><span></span><span></span></div>
    <div v-if="menu && screen" class="hc-menu"><PetMenu :items="menu" :screen="screen" :top="top - 40" @pick="emit('menu', $event)" /></div>
  </div>
</template>

<style scoped>
/* 上面空著的那幾列不能擋到疊在上面的籠子：只有 hc-hit 和選單點得到 */
.hc {
  position: absolute;
  pointer-events: none;
}

.hc-hit {
  position: absolute;
  inset: 0;
  z-index: 1;
  pointer-events: auto;
  max-width: none;
  padding: 0;
  border: 0;
  background: transparent;
  cursor: pointer;
}

.hc-layer {
  position: absolute;
  left: 0;
  top: 0;
  width: 100%;
  height: 100%;
  max-width: none;
  image-rendering: crisp-edges;
  image-rendering: pixelated;
  -webkit-user-drag: none;
}

.hc-icon {
  position: absolute;
  left: 50%;
  width: 14px;
  max-width: none;
  transform: translateX(-50%);
  image-rendering: pixelated;
}

.hc-menu {
  pointer-events: auto;
  position: absolute;
  left: 50%;
  top: 0;
  z-index: 4;
}

.hc-voice {
  position: absolute;
  left: 60%;
  padding: 1px 7px;
  border-radius: 999px;
  background: rgba(255, 251, 245, 0.97);
  color: #3b2a26;
  font-size: 12px;
  font-weight: 700;
  line-height: 18px;
  white-space: nowrap;
  box-shadow: 0 2px 6px rgba(30, 20, 18, 0.2);
  pointer-events: none;
}

.hc-fx {
  position: absolute;
  left: 50%;
  width: 0;
  height: 0;
  pointer-events: none;
}

.hc-fx span {
  position: absolute;
  font-size: 16px;
  line-height: 1;
  opacity: 0;
  animation: hc-float 900ms ease-out forwards;
}

.hc-fx span::before { content: "♥"; color: #e8627a; text-shadow: 1px 1px 0 #3b2a26; }
.hc-fx.is-annoyed span::before { content: "💢"; text-shadow: none; }
.hc-fx span:nth-child(1) { left: -20px; top: 2px; }
.hc-fx span:nth-child(2) { left: -5px; top: -10px; animation-delay: 120ms; }
.hc-fx span:nth-child(3) { left: 11px; top: 3px; animation-delay: 240ms; }
.hc-fx.is-annoyed span:nth-child(n + 2) { display: none; }

@keyframes hc-float {
  0% { opacity: 0; transform: translateY(6px) scale(0.6); }
  25% { opacity: 1; transform: translateY(0) scale(1); }
  100% { opacity: 0; transform: translateY(-30px) scale(1); }
}

@media (prefers-reduced-motion: reduce) {
  .hc-fx span {
    animation: none;
    opacity: 1;
  }
}
</style>
