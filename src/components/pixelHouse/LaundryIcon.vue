<script setup lang="ts">
/** 洗衣服的小圖：衣服可以換成指定的顏色 */
import { computed, ref, watch } from "vue";
import { spriteBox, spriteUrl } from "./laundry/sheet";

const props = withDefaults(defineProps<{ name: string; color?: string | null; k?: number }>(), { color: null, k: 2 });
const src = ref("");
const box = computed(() => spriteBox(props.name));
watch(
  () => [props.name, props.color] as const,
  async ([name, color]) => {
    const url = await spriteUrl(name, color).catch(() => "");
    if (props.name === name && props.color === color) src.value = url;
  },
  { immediate: true },
);
</script>

<template>
  <img v-if="src" class="li" :src="src" :style="{ width: `${box.w * k}px`, height: `${box.h * k}px` }" alt="" draggable="false" />
</template>

<style scoped>
.li {
  display: block;
  flex: none;
  image-rendering: pixelated;
}
</style>
