<script setup lang="ts">
/** 小屋從下面滑上來的面板：標題、關閉、可以捲的內容。做菜、購物清單、看電影、日記、洗衣、記帳共用 */
defineProps<{ open: boolean; title: string; note?: string }>();
const emit = defineEmits<{ close: [] }>();
</script>

<template>
  <Transition name="hs">
    <div v-if="open" class="hs-wrap" @click.self="emit('close')">
      <section class="hs" role="dialog" :aria-label="title">
        <header class="hs-head">
          <div>
            <h2>{{ title }}</h2>
            <p v-if="note">{{ note }}</p>
          </div>
          <button class="hs-close" aria-label="關閉" @click="emit('close')">×</button>
        </header>
        <slot name="top" />
        <div class="hs-body"><slot /></div>
        <footer v-if="$slots.foot" class="hs-foot"><slot name="foot" /></footer>
      </section>
    </div>
  </Transition>
</template>

<style scoped>
.hs-wrap {
  position: absolute;
  inset: 0;
  z-index: 30;
  display: flex;
  align-items: flex-end;
  justify-content: center;
  background: rgba(30, 20, 18, 0.4);
}
.hs {
  position: relative;
  width: min(100%, 480px);
  max-height: 84%;
  display: flex;
  flex-direction: column;
  background: #fffbf5;
  border-radius: 24px 24px 0 0;
  box-shadow: 0 -10px 40px rgba(30, 20, 18, 0.25);
  color: #3b2a26;
  padding-bottom: env(safe-area-inset-bottom);
}
.hs::before {
  content: "";
  position: absolute;
  left: 50%;
  top: 7px;
  width: 38px;
  height: 5px;
  margin-left: -19px;
  border-radius: 999px;
  background: rgba(59, 42, 38, 0.18);
}
.hs-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
  padding: 20px 14px 8px 20px;
}
.hs-head h2 {
  margin: 0;
  font-size: 19px;
  font-weight: 700;
}
.hs-head p {
  margin: 3px 0 0;
  font-size: 13px;
  line-height: 1.45;
  color: rgba(59, 42, 38, 0.66);
}
.hs-close {
  flex: none;
  width: 34px;
  height: 34px;
  padding: 0;
  border: 0;
  border-radius: 50%;
  background: rgba(59, 42, 38, 0.08);
  color: #3b2a26;
  font-family: inherit;
  font-size: 20px;
  line-height: 1;
  cursor: pointer;
}
.hs-body {
  overflow-y: auto;
  overscroll-behavior: contain;
  touch-action: pan-y;
  padding: 8px 16px 20px;
  -webkit-overflow-scrolling: touch;
}
.hs-foot {
  padding: 10px 16px 16px;
  border-top: 1px solid rgba(59, 42, 38, 0.08);
}
.hs-enter-active,
.hs-leave-active {
  transition: opacity 220ms ease;
}
.hs-enter-active .hs,
.hs-leave-active .hs {
  transition: transform 260ms cubic-bezier(0.3, 0.9, 0.3, 1);
}
.hs-enter-from,
.hs-leave-to {
  opacity: 0;
}
.hs-enter-from .hs,
.hs-leave-to .hs {
  transform: translateY(40px);
}
@media (prefers-reduced-motion: reduce) {
  .hs-enter-active .hs,
  .hs-leave-active .hs {
    transition: none;
  }
}
</style>
