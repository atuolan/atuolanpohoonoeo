<script setup lang="ts">
/** 黃昏、晚上整個畫面的光（白天不放）。四間各一張小畫布，跟著橫條一起滑 */
import { onMounted, ref, watch } from "vue";
import { ROOM_H, ROOM_W, type RoomId } from "./houseData";
import type { PlacedItem } from "./houseSpots";
import { drawLight, type LightState } from "./roomLight";

const props = defineProps<{
  room: RoomId;
  items: ReadonlyArray<PlacedItem>;
  state: LightState;
  floorTop: number;
}>();
const cv = ref<HTMLCanvasElement | null>(null);
onMounted(() =>
  watch(
    () => `${props.state.scene}|${props.state.on}|${props.state.screen}|${props.items.map((i) => `${i.id},${i.x},${i.y}`).join(";")}`,
    () => cv.value && props.items.length && drawLight(cv.value, props.room, props.items, props.state, props.floorTop),
    { immediate: true, flush: "post" },
  ),
);
</script>

<template>
  <canvas ref="cv" :width="ROOM_W" :height="ROOM_H"></canvas>
</template>
