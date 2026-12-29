<script setup lang="ts">
/** 食材、菜的小圖：全部在同一張大圖（public/pixel-house/cook/food.png）裡，挪到那一格顯示 */
import { computed } from "vue";
import { spriteStyle } from "./cook/draw";

const props = withDefaults(defineProps<{ name: string; k?: number }>(), { k: 2 });
const URL = `${import.meta.env.BASE_URL}pixel-house/cook/food.png`;
const style = computed(() => spriteStyle(props.name, URL, props.k));
</script>

<template>
  <span class="food-icon" :style="style" aria-hidden="true"></span>
</template>

<style scoped>
.food-icon {
  display: inline-block;
  flex: none;
}
</style>
