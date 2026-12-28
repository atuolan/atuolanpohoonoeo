<script setup lang="ts">
/** 一張小畫布，跟著寵物共用的時鐘畫：畫什麼由 actor 決定（籠子裡的動物、他肩上的蜜袋鼯） */
import { computed, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { inkTable } from "./petAnim";
import type { Actor, PetClock } from "./petAnim/clock";
import type { Grid } from "./petAnim/raster";

const props = defineProps<{
  clock: PetClock;
  actor: { g: Grid; step: (now: number) => number };
  palette: Record<string, string>;
  visible: boolean;
}>();

const canvas = ref<HTMLCanvasElement | null>(null);
const lut = computed(() => inkTable(props.palette));
let ctx: CanvasRenderingContext2D | null = null;
let image: ImageData | null = null;
let px: Uint32Array | null = null;

const me: Actor = {
  visible: () => props.visible,
  step(now) {
    const el = canvas.value;
    if (!el) return 250;
    const next = props.actor.step(now);
    const { w, h, d } = props.actor.g;
    if (!ctx || !image) {
      el.width = w;
      el.height = h;
      ctx = el.getContext("2d");
      if (!ctx) return 1000;
      image = ctx.createImageData(w, h);
      px = new Uint32Array(image.data.buffer);
    }
    const ink = lut.value;
    for (let i = 0; i < d.length; i++) px![i] = ink[d[i]];
    ctx.putImageData(image, 0, 0);
    return next;
  },
};
onMounted(() => props.clock.add(me));
onBeforeUnmount(() => props.clock.remove(me));
watch(
  () => [props.visible, props.actor, lut.value],
  () => props.clock.wake(me),
);
defineExpose({ wake: () => props.clock.wake(me) });
</script>

<template>
  <canvas ref="canvas" class="pa" aria-hidden="true"></canvas>
</template>

<style scoped>
.pa {
  position: absolute;
  max-width: none;
  pointer-events: none;
  image-rendering: crisp-edges;
  image-rendering: pixelated;
}
</style>
