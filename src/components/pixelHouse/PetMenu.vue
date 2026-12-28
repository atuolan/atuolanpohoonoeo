<script setup lang="ts">
/** 寵物頭上的一排小按鈕（照顧、玩、過來…）。放在牠身上，靠近畫面邊邊時自己往裡面挪 */
import { computed, onMounted, ref } from "vue";

export interface PetMenuItem {
  id: string;
  label: string;
  /** 小字（還不能用的原因） */
  note?: string;
}

const props = defineProps<{
  items: PetMenuItem[];
  /** 牠在畫面上的左右位置、畫面多寬 */
  screen: { x: number; w: number };
  top: number;
}>();
const emit = defineEmits<{ (e: "pick", id: string): void }>();

const el = ref<HTMLElement | null>(null);
const width = ref(230);
onMounted(() => (width.value = el.value?.offsetWidth ?? 230));
const left = computed(() => {
  const half = Math.min(width.value / 2 + 8, props.screen.w / 2);
  return Math.min(Math.max(props.screen.x, half), props.screen.w - half) - props.screen.x;
});
</script>

<template>
  <div ref="el" class="pm" :style="{ top: `${top}px`, left: `${left}px` }" @pointerdown.stop>
    <button v-for="i in items" :key="i.id" :class="{ 'is-locked': i.note }" @click.stop="emit('pick', i.id)">
      {{ i.label }}<small v-if="i.note">{{ i.note }}</small>
    </button>
  </div>
</template>

<style scoped>
.pm {
  position: absolute;
  z-index: 3;
  display: flex;
  gap: 6px;
  transform: translateX(-50%);
  white-space: nowrap;
  animation: pm-pop 140ms ease-out;
}

.pm button {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  /* 外層寬度是 0，不取消 max-width 會被壓扁 */
  max-width: none;
  min-width: 48px;
  min-height: 40px;
  padding: 0 11px;
  border: 0;
  border-radius: 999px;
  background: rgba(255, 251, 245, 0.97);
  color: var(--ui-ink, #3b2a26);
  font-family: inherit;
  font-size: 14px;
  font-weight: 600;
  line-height: 1.2;
  box-shadow: var(--ui-shadow, 0 2px 8px rgba(30, 20, 18, 0.24));
  cursor: pointer;
}

.pm button:active {
  background: #fff1c9;
}

.pm .is-locked {
  color: rgba(59, 42, 38, 0.55);
}

.pm small {
  font-size: 10px;
  font-weight: 500;
}

@keyframes pm-pop {
  from { opacity: 0; transform: translateX(-50%) scale(0.8); }
  to { opacity: 1; transform: translateX(-50%) scale(1); }
}

@media (prefers-reduced-motion: reduce) {
  .pm {
    animation: none;
  }
}
</style>
