<script setup lang="ts">
/**
 * 浴室牆上的曬衣繩：他的衣服掛在上面，濕的會滴水，偶爾被風吹一下；乾了點一下，一件一件跳下來。
 * 省電：平常完全不動。只有一個一次性的計時器，看不到這間時不排。
 */
import { onBeforeUnmount, ref, watch } from "vue";
import LaundryIcon from "./LaundryIcon.vue";
import type { Hang } from "./houseLaundry";
import { spriteBox } from "./laundry/sheet";

const props = defineProps<{
  items: Hang[];
  dry: boolean;
  /** 正在收 */
  folding: boolean;
  /** 一格幾像素 */
  k: number;
  lively: boolean;
  label: string;
}>();
const emit = defineEmits<{ tap: []; taken: [] }>();

/** 繩子多長（房間格子）；衣服照順序排開 */
const W = 76;
const at = (i: number) => {
  const ws = props.items.map((h) => spriteBox(`s-${h.kind}`).w);
  const sum = ws.reduce((s, w) => s + w, 0);
  // 掛得下就隔開一點，掛不下就疊一點點，不會超出繩子
  const gap = Math.min(2, (W - 8 - sum) / Math.max(1, ws.length - 1));
  const x = (W - sum - gap * (ws.length - 1)) / 2 + ws.slice(0, i).reduce((s, w) => s + w + gap, 0);
  // 繩子中間垂一點
  const mid = (x + ws[i] / 2) / W;
  return { x: Math.round(x), y: Math.round(2 + Math.sin(mid * Math.PI) * 2), w: ws[i] };
};

/** 被風吹、滴水：每一陣換一個 key，動畫重新跑一次 */
const gust = ref(0);
let timer: ReturnType<typeof setTimeout> | null = null;
function plan(first = false) {
  if (timer) clearTimeout(timer);
  timer = null;
  if (!props.lively || props.folding) return;
  timer = setTimeout(
    () => {
      gust.value++;
      plan();
    },
    first ? 900 : (props.dry ? 14_000 : 7_000) + Math.random() * 9_000,
  );
}
watch(() => [props.lively, props.dry, props.folding], () => plan(true), { immediate: true });

let done: ReturnType<typeof setTimeout> | null = null;
watch(
  () => props.folding,
  (on) => {
    if (done) clearTimeout(done);
    done = on ? setTimeout(() => emit("taken"), 420 + props.items.length * 260) : null;
  },
);
onBeforeUnmount(() => {
  if (timer) clearTimeout(timer);
  // 收到一半離開小屋：錢還是要給
  if (done) {
    clearTimeout(done);
    emit("taken");
  }
});
</script>

<template>
  <button class="ll" :class="{ 'is-wet': !dry, 'is-folding': folding, 'is-still': !lively }" :aria-label="label" @click.stop="emit('tap')">
    <svg class="ll-rope" :viewBox="`0 0 ${W} 6`" shape-rendering="crispEdges" aria-hidden="true">
      <rect x="0" y="0" width="3" height="4" fill="#959a9f" /><rect :x="W - 3" y="0" width="3" height="4" fill="#959a9f" />
      <rect x="3" y="2" width="9" height="1" fill="#8a6248" /><rect x="12" y="3" :width="W - 24" height="1" fill="#8a6248" /><rect :x="W - 12" y="2" width="9" height="1" fill="#8a6248" />
    </svg>
    <span v-for="(h, i) in items" :key="i" class="ll-item" :style="{ left: `${at(i).x * k}px`, top: `${at(i).y * k}px`, '--i': i }">
      <span :key="gust" class="ll-cloth" :class="{ blow: gust > 0 }">
        <LaundryIcon :name="`s-${h.kind}`" :color="h.color" :k="k" />
        <LaundryIcon name="peg" :k="k" class="ll-peg" />
      </span>
      <i v-if="!dry && !folding" :key="`d${gust}`" class="ll-drop" :class="{ go: gust > 0 && (gust + i) % 2 === 0 }"></i>
    </span>
    <!-- 乾了：角落亮一下 -->
    <span v-if="dry && !folding" :key="`s${gust}`" class="ll-spark" :class="{ go: gust > 0 }" aria-hidden="true"></span>
  </button>
</template>

<style scoped>
.ll {
  position: absolute;
  padding: 0;
  border: 0;
  background: none;
  cursor: pointer;
  -webkit-tap-highlight-color: transparent;
}
.ll-rope {
  position: absolute;
  left: 0;
  top: 0;
  width: 100%;
}
.ll-item {
  position: absolute;
}
.ll-cloth {
  display: block;
  transform-origin: 50% 0;
}
/* 風：從左邊吹到右邊，一件比一件晚一點 */
.ll-cloth.blow {
  animation: ll-blow 2.2s ease-in-out calc(var(--i) * 130ms) 1 both;
}
@keyframes ll-blow {
  18% {
    transform: rotate(7deg) skewX(-4deg);
  }
  42% {
    transform: rotate(-5deg) skewX(3deg);
  }
  64% {
    transform: rotate(3deg);
  }
  84% {
    transform: rotate(-1.5deg);
  }
}
.ll-peg {
  position: absolute;
  left: 50%;
  top: -2px;
  translate: -50% 0;
}
.ll-drop {
  position: absolute;
  left: 50%;
  top: 100%;
  width: 3px;
  height: 6px;
  background: #73a9cf;
  opacity: 0;
}
.ll-drop.go {
  animation: ll-drip 1.1s cubic-bezier(0.5, 0, 0.9, 0.5) calc(var(--i) * 260ms) 2 both;
}
@keyframes ll-drip {
  0% {
    opacity: 0;
    transform: translateY(-4px) scaleY(0.4);
  }
  25% {
    opacity: 1;
    transform: translateY(0);
  }
  95% {
    opacity: 1;
  }
  100% {
    opacity: 0;
    transform: translateY(70px);
  }
}
/* 收衣服：跳起來再掉下去 */
.is-folding .ll-cloth {
  animation: ll-fold 480ms cubic-bezier(0.4, 0, 0.8, 0.6) calc(var(--i) * 260ms) 1 forwards;
}
@keyframes ll-fold {
  28% {
    transform: translateY(-12px) scale(1.06);
    opacity: 1;
  }
  100% {
    transform: translateY(64px) scale(0.5);
    opacity: 0;
  }
}
.ll-spark {
  position: absolute;
  right: 6%;
  top: 20%;
  width: 18px;
  height: 18px;
  background: #f7c948;
  clip-path: polygon(50% 0, 60% 40%, 100% 50%, 60% 60%, 50% 100%, 40% 60%, 0 50%, 40% 40%);
  opacity: 0;
}
.ll-spark.go {
  animation: ll-spark 900ms ease-out 1 both;
}
@keyframes ll-spark {
  40% {
    opacity: 1;
    transform: scale(1.2);
  }
  100% {
    opacity: 0;
    transform: scale(0.4);
  }
}
@media (prefers-reduced-motion: reduce) {
  .ll-cloth.blow,
  .ll-drop.go,
  .ll-spark.go {
    animation: none;
  }
  .is-folding .ll-cloth {
    animation-name: ll-fade;
  }
}
@keyframes ll-fade {
  to {
    opacity: 0;
  }
}
</style>
