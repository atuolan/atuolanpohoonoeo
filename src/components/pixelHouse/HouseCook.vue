<script setup lang="ts">
/**
 * 做菜小遊戲：挑一道菜 → 三個步驟（切、打、炒、煎、煮、調味）→ 端給他／分給寵物／賣給鄰居。
 *
 * - 規則在 cook/engine.ts，畫面在 cook/draw.ts，這裡管手指、步驟之間、他在旁邊的反應
 * - 省電：只有在玩的時候才跑 requestAnimationFrame；挑菜、看結果、切到背景都停
 */
import { computed, nextTick, onBeforeUnmount, reactive, ref, watch } from "vue";
import FoodIcon from "./FoodIcon.vue";
import HouseSheet from "./HouseSheet.vue";
import { loadCookScene, VIEW_H, VIEW_W, type CookScene, type PawLook } from "./cook/draw";
import { makeStep, Paw, PAW_PENALTY, type AnyStep, type Cue, type Input } from "./cook/engine";
import { cookLine, ING, missingFor, RECIPE_BY_ID, RECIPES, type DishId, type KitchenState, type RecipeDef, type StepKind } from "./houseKitchen";
import { pixelSvg } from "./pixelArt";
import type { CookResult } from "./useHouseKitchen";

const props = defineProps<{
  open: boolean;
  kitchen: KitchenState;
  craving: DishId | null;
  /** 他、她 */
  pronoun: string;
  /** 他能不能在旁邊看（在家、醒著、沒在忙） */
  him: boolean;
  /** 他：正面、閉眼的頭（紙娃娃疊好的圖）；沒有就不顯示 */
  face: { open: string; shut: string | null } | null;
  /** 會偷吃的寵物 */
  pet: { id: string; name: string; look: PawLook } | null;
  /** 做完：扣食材、算星星 */
  finish: (dish: DishId, scores: number[]) => Promise<CookResult | null>;
}>();
const emit = defineEmits<{
  close: [];
  /** 遊戲開始、結束：房間裡的他和寵物先停 */
  playing: [on: boolean];
  shop: [dish: DishId | null];
  serve: [r: CookResult];
  sell: [r: CookResult];
  feed: [r: CookResult];
}>();

const SHEET_URL = `${import.meta.env.BASE_URL}pixel-house/cook/food.png`;

const STEP_NAMES: Record<StepKind, string> = { chop: "切", mix: "攪拌", fry: "翻炒", flip: "煎", simmer: "煮", season: "調味" };
const HOW: Record<StepKind, string> = {
  chop: "菜刀壓到虛線時，點一下",
  mix: "在碗裡畫圈，速度留在綠色裡",
  fry: "用鍋鏟撥一撥，不要讓同一塊一直貼著鍋底",
  flip: "指針到綠色就點它：先翻面，再起鍋",
  simmer: "按住加火、放開降溫，留在綠色裡",
  season: "按住倒，倒到綠色就放開",
};
/** 下面那顆大按鈕（點、按住的步驟：不用一直蓋著畫面） */
const PAD: Partial<Record<StepKind, string>> = { chop: "切", simmer: "按住加火", season: "按住倒" };

// ===== 挑菜 =====
const rows = computed(() =>
  RECIPES.map((r) => ({ r, best: props.kitchen.best[r.id] ?? 0, missing: missingFor(r, props.kitchen.stock), craved: props.craving === r.id }))
    // 他想吃的放最前面，再來是現在做得出來的
    .sort((a, b) => Number(b.craved) - Number(a.craved) || Number(!!a.missing.length) - Number(!!b.missing.length)),
);

// ===== 玩 =====
type Stage = "pick" | "play" | "result";
const stage = ref<Stage>("pick");
const recipe = ref<RecipeDef | null>(null);
const stepNo = ref(0);
const progress = ref(0);
const kind = computed<StepKind>(() => recipe.value?.steps[stepNo.value]?.kind ?? "chop");
const canvas = ref<HTMLCanvasElement | null>(null);
const pressing = ref(false);
/** 換步驟時畫面淡出淡入 */
const swapping = ref(false);
const result = ref<CookResult | null>(null);

let scene: CookScene | null = null;
let step: AnyStep | null = null;
let paw: Paw | null = null;
let pawAt = Infinity;
let stolen = 0;
let scores: number[] = [];
let frame = 0;
let lastT = 0;
let hold = 0;
const input: Input = { down: false, tap: false, x: VIEW_W / 2, y: VIEW_H / 2 };

// ----- 他在旁邊：臉、一句話 -----
type Mood = "watch" | "happy" | "worry";
const him = reactive<{ mood: Mood; say: string; key: number }>({ mood: "watch", say: "", key: 0 });
let moodTimer: ReturnType<typeof setTimeout> | null = null;
let quiet = 0;
function tell(text: string, mood: Mood, ms = 1500) {
  him.say = text;
  him.mood = mood;
  him.key++;
  if (moodTimer) clearTimeout(moodTimer);
  moodTimer = setTimeout(() => (him.mood = "watch"), ms);
}

// ----- 打在畫面上的字：完美、不錯、歪了 -----
const pops = ref<{ key: number; text: string; tone: string; x: number; y: number }[]>([]);
let popKey = 0;
const POP: Partial<Record<Cue, [string, string]>> = { perfect: ["完美", "is-top"], good: ["不錯", "is-ok"], bad: ["歪了", "is-bad"], burn: ["冒煙了", "is-bad"], spill: ["噴出來了", "is-bad"] };
const BAD_WORD: Partial<Record<StepKind, string>> = { fry: "焦了", flip: "差一點", simmer: "再試試", season: "差一點", mix: "慢慢來" };
function pop(cue: Cue, x: number, y: number) {
  const p = POP[cue];
  if (!p) return;
  const text = cue === "bad" ? (BAD_WORD[kind.value] ?? p[0]) : cue === "spill" && kind.value === "simmer" ? "溢出來了" : p[0];
  const key = ++popKey;
  pops.value = [...pops.value.slice(-3), { key, text, tone: p[1], x: Math.min(84, Math.max(16, (x / VIEW_W) * 100)), y: Math.min(80, Math.max(24, ((y || 50) / VIEW_H) * 100)) }];
}

function buzz(ms: number) {
  try {
    navigator.vibrate?.(ms);
  } catch {
    // 不支援震動就算了
  }
}

async function start(r: RecipeDef) {
  recipe.value = r;
  stepNo.value = 0;
  scores = [];
  stolen = 0;
  result.value = null;
  pops.value = [];
  stage.value = "play";
  emit("playing", true);
  await nextTick();
  const ctx = canvas.value?.getContext("2d");
  if (!ctx) return;
  try {
    scene = await loadCookScene(ctx, SHEET_URL);
  } catch {
    // 圖載不到（離線又沒快取）：回到選單
    leave();
    return;
  }
  if (stage.value !== "play") return;
  // 有寵物在家時，三步裡挑一步伸手偷吃；調味、煮的時候東西太燙不來
  const can = r.steps.flatMap((s, i) => (s.kind === "chop" || s.kind === "fry" || s.kind === "flip" ? [i] : []));
  pawStep = props.pet && can.length ? can[Math.floor(Math.random() * can.length)] : -1;
  begin();
}
let pawStep = -1;

function begin() {
  const r = recipe.value;
  if (!r) return;
  step = makeStep(r.steps[stepNo.value]);
  progress.value = 0;
  hold = 0;
  input.down = input.tap = pressing.value = false;
  paw = null;
  pawAt = stepNo.value === pawStep ? 1.8 + Math.random() * 2.2 : Infinity;
  if (props.him) tell(cookLine(kind.value), "watch");
  quiet = 1.6;
  lastT = 0;
  run();
}

function run() {
  if (!frame && stage.value === "play" && !document.hidden) frame = requestAnimationFrame(tick);
}
function stop() {
  if (frame) cancelAnimationFrame(frame);
  frame = 0;
}

function tick(t: number) {
  frame = 0;
  const st = step;
  if (!st || !scene || !recipe.value || stage.value !== "play") return;
  const dt = lastT ? Math.min(0.05, (t - lastT) / 1000) : 1 / 60;
  lastT = t;
  quiet -= dt;

  if (!st.done) {
    if (paw && input.tap && paw.hits(input.x, input.y)) {
      // 點到牠的手：縮回去，這一下不算切
      input.tap = false;
      paw.shoo();
      buzz(12);
      if (props.him) tell(cookLine("shoo"), "happy");
    }
    st.tick(dt, input);
    input.tap = false;
    if (st.t > pawAt && !paw && props.pet) paw = new Paw(kind.value === "chop" ? 100 : 100);
    if (paw?.tick(dt)) {
      stolen++;
      pops.value = [...pops.value.slice(-3), { key: ++popKey, text: `被${props.pet?.name ?? "牠"}偷吃一口`, tone: "is-bad", x: 62, y: 70 }];
      if (props.him) tell(cookLine("steal"), "worry");
    }
    for (const ev of st.events.splice(0)) {
      scene.fx(ev, st);
      pop(ev.cue, ev.x, ev.y);
      if (ev.cue === "cut" || ev.cue === "flip") buzz(10);
      if (!props.him || !["perfect", "good", "bad", "burn", "spill"].includes(ev.cue)) continue;
      const mood: Mood = ev.cue === "perfect" || ev.cue === "good" ? "happy" : "worry";
      // 不要每一刀都講話：隔一下才說，臉還是會變
      if (quiet <= 0 || ev.cue === "burn" || ev.cue === "spill") {
        tell(cookLine(ev.cue as "perfect"), mood);
        quiet = 2.2;
      } else {
        him.mood = mood;
        him.key++;
      }
    }
    progress.value = Math.round(st.progress * 50) / 50;
  } else {
    // 停一下看成果，再換下一步
    hold += dt;
    paw?.tick(dt);
    if (hold > 0.75) {
      scene.draw(st, recipe.value.id, dt, paw, props.pet?.look ?? NO_PAW);
      next();
      return;
    }
  }
  scene.draw(st, recipe.value.id, dt, paw, props.pet?.look ?? NO_PAW);
  frame = requestAnimationFrame(tick);
}
const NO_PAW: PawLook = { main: "#fff", shade: "#ddd" };

let swapTimer: ReturnType<typeof setTimeout> | null = null;
function next() {
  if (!step || !recipe.value) return;
  scores.push(step.score);
  swapping.value = true;
  swapTimer = setTimeout(() => {
    swapping.value = false;
    if (stage.value !== "play" || !recipe.value) return;
    if (stepNo.value + 1 < recipe.value.steps.length) {
      stepNo.value++;
      begin();
    } else void done();
  }, 200);
}

async function done() {
  const r = recipe.value;
  if (!r) return;
  stop();
  const avg = scores.map((s) => Math.max(0, s - stolen * PAW_PENALTY));
  const res = await props.finish(r.id, avg);
  emit("playing", false);
  if (!res) {
    leave();
    return;
  }
  result.value = res;
  stage.value = "result";
  buzz(24);
}

/** 不做了：食材還在（做完才扣） */
function leave() {
  stop();
  if (swapTimer) clearTimeout(swapTimer);
  swapping.value = false;
  if (stage.value === "play") emit("playing", false);
  stage.value = "pick";
  step = null;
  recipe.value = null;
}
function close() {
  leave();
  emit("close");
}

// ----- 手指 -----
function at(e: PointerEvent) {
  const r = canvas.value?.getBoundingClientRect();
  if (!r || !r.width) return;
  input.x = ((e.clientX - r.left) / r.width) * VIEW_W;
  input.y = ((e.clientY - r.top) / r.height) * VIEW_H;
}
function onDown(e: PointerEvent) {
  if (stage.value !== "play" || (e.target as HTMLElement).closest("[data-quit]")) return;
  (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
  at(e);
  input.down = input.tap = pressing.value = true;
}
function onMove(e: PointerEvent) {
  if (input.down) at(e);
}
function onUp() {
  input.down = pressing.value = false;
}

// ----- 結果 -----
const critique = computed(() => {
  const res = result.value;
  if (!res) return "";
  if (res.stars === 3) return "色香味都有，可以開店了";
  if (res.stars === 2) return "家常味，很下飯";
  return "有點焦，但是心意滿分";
});
function pick(what: "serve" | "sell" | "feed") {
  const res = result.value;
  if (!res) return;
  if (what === "serve") emit("serve", res);
  else if (what === "sell") emit("sell", res);
  else emit("feed", res);
  close();
}

const HEART = pixelSvg([".rr.rr.", "rwrrrrr", "rrrrrrr", ".rrrrr.", "..rrr..", "...r..."], { r: "#e8627a", w: "#ffd7dd" });
const SWEAT = pixelSvg(["..b..", ".bwb.", "bwbbb", "bbbbb", ".bbb."], { b: "#73a9cf", w: "#e3f3fb" });

function onHide() {
  if (document.hidden) {
    stop();
    onUp();
  } else {
    lastT = 0;
    run();
  }
}
watch(
  () => props.open,
  (v) => {
    if (v) document.addEventListener("visibilitychange", onHide);
    else {
      document.removeEventListener("visibilitychange", onHide);
      leave();
    }
  },
);
onBeforeUnmount(() => {
  document.removeEventListener("visibilitychange", onHide);
  if (moodTimer) clearTimeout(moodTimer);
  if (swapTimer) clearTimeout(swapTimer);
  stop();
});
</script>

<template>
  <HouseSheet :open="open && stage === 'pick'" title="做菜" :note="him ? `${pronoun}會在旁邊看` : `${pronoun}現在沒空，做好可以先放在餐桌上`" @close="close">
    <ul class="ck-list">
      <li v-for="row in rows" :key="row.r.id" class="ck-row" :class="{ 'is-short': row.missing.length }">
        <FoodIcon :name="`dish-${row.r.id}`" :k="1.25" class="ck-pic" />
        <div class="ck-info">
          <div class="ck-name">
            {{ row.r.name }}
            <span class="ck-stars" :aria-label="row.best ? `最好 ${row.best} 顆星` : '還沒做過'"><i v-for="n in 3" :key="n" :class="{ on: n <= row.best }"></i></span>
          </div>
          <div v-if="row.craved" class="ck-crave">{{ pronoun }}今天想吃這個</div>
          <div class="ck-needs">
            <span v-for="id in row.r.needs" :key="id" class="ck-need" :class="{ 'is-none': row.missing.includes(id) }" :title="ING[id].name">
              <FoodIcon :name="`i-${id}`" :k="1.5" />
            </span>
          </div>
        </div>
        <button v-if="!row.missing.length" class="ck-go" @click="start(row.r)">開始</button>
        <button v-else class="ck-go is-buy" @click="emit('shop', row.r.id)">缺{{ ING[row.missing[0]].name }}{{ row.missing.length > 1 ? "等" : "" }}<br />寫進清單</button>
      </li>
    </ul>
    <template #foot>
      <button class="ck-link" @click="emit('shop', null)">看購物清單和冰箱裡有什麼</button>
    </template>
  </HouseSheet>

  <div v-if="open && stage === 'play' && recipe" class="ck-play" role="dialog" :aria-label="`正在做${recipe.name}`" @pointerdown="onDown" @pointermove="onMove" @pointerup="onUp" @pointercancel="onUp">
    <header class="ck-top">
      <div class="ck-title">
        <b>{{ recipe.name }}</b>
        <ol class="ck-steps">
          <li v-for="(s, i) in recipe.steps" :key="i" :class="{ now: i === stepNo, past: i < stepNo }">{{ STEP_NAMES[s.kind] }}</li>
        </ol>
      </div>
      <button data-quit class="ck-quit" @click="leave">不做了</button>
    </header>

    <div class="ck-stage" :class="{ 'is-swap': swapping }">
      <canvas ref="canvas" :width="VIEW_W" :height="VIEW_H"></canvas>
      <span v-for="p in pops" :key="p.key" class="ck-pop" :class="p.tone" :style="{ left: `${p.x}%`, top: `${p.y}%` }">{{ p.text }}</span>
    </div>
    <div class="ck-progress" aria-hidden="true"><i :style="{ transform: `scaleX(${progress})` }"></i></div>

    <div v-if="him && face" class="ck-him">
      <div class="ck-face" :class="`is-${him.mood}`">
        <div :key="him.key" class="ck-doll">
          <img :src="face.open" alt="" draggable="false" />
          <!-- 閉眼的圖只有頭：疊在上面就是瞇著眼笑 -->
          <img v-if="him.mood === 'happy' && face.shut" :src="face.shut" alt="" draggable="false" />
        </div>
        <span v-if="him.mood !== 'watch'" :key="`m${him.key}`" class="ck-mark" :style="{ backgroundImage: `url(&quot;${him.mood === 'happy' ? HEART : SWEAT}&quot;)` }"></span>
      </div>
      <p class="ck-say" aria-live="polite">{{ him.say }}</p>
    </div>

    <p class="ck-how">{{ HOW[kind] }}</p>
    <div class="ck-pad">
      <div v-if="PAD[kind]" class="ck-btn" :class="{ 'is-down': pressing }">{{ PAD[kind] }}</div>
    </div>
  </div>

  <div v-if="open && stage === 'result' && result" class="ck-result-wrap">
    <section class="ck-result" role="dialog" :aria-label="`${RECIPE_BY_ID[result.dish].name}做好了`">
      <div class="ck-shine" aria-hidden="true"></div>
      <FoodIcon :name="`dish-${result.dish}`" :k="3" class="ck-dish" />
      <div class="ck-big" :aria-label="`${result.stars} 顆星`"><i v-for="n in 3" :key="n" :class="{ on: n <= result.stars }" :style="{ animationDelay: `${0.25 + n * 0.16}s` }"></i></div>
      <h2>{{ RECIPE_BY_ID[result.dish].name }}</h2>
      <p>{{ critique }}</p>
      <p v-if="result.first" class="ck-bonus">第一次做到三顆星　＋{{ result.first }} 金幣</p>
      <p v-if="result.craved" class="ck-bonus">剛好是{{ pronoun }}今天想吃的</p>
      <button class="ck-act is-main" @click="pick('serve')">端給{{ pronoun }}吃</button>
      <button v-if="pet" class="ck-act" @click="pick('feed')">留一口沒調味的給{{ pet.name }}</button>
      <button class="ck-act" @click="pick('sell')">{{ result.price ? `賣給鄰居　＋${result.price} 金幣` : "送給鄰居（今天賣夠了）" }}</button>
    </section>
  </div>
</template>

<style scoped>
.ck-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.ck-row {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 10px 12px;
  border-radius: 16px;
  background: #fff;
  box-shadow: 0 1px 3px rgba(59, 42, 38, 0.1);
}
.ck-row.is-short .ck-pic {
  opacity: 0.55;
}
.ck-info {
  flex: 1;
  min-width: 0;
}
.ck-name {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 4px 8px;
  font-size: 15px;
  font-weight: 600;
}
.ck-crave {
  margin-top: 2px;
  font-size: 12px;
  font-weight: 600;
  color: #b0482f;
}
.ck-needs {
  display: flex;
  gap: 2px;
  margin-top: 4px;
}
.ck-need.is-none {
  opacity: 0.28;
}
/* 像素星星：用 clip-path 切，不用另外載圖 */
.ck-stars,
.ck-big {
  display: inline-flex;
  gap: 2px;
}
.ck-stars i,
.ck-big i {
  width: 12px;
  height: 12px;
  background: #e2d6c4;
  clip-path: polygon(50% 0, 63% 34%, 100% 38%, 72% 62%, 82% 100%, 50% 79%, 18% 100%, 28% 62%, 0 38%, 37% 34%);
}
.ck-stars i.on,
.ck-big i.on {
  background: #f0a92c;
}
.ck-go {
  flex: none;
  min-width: 66px;
  min-height: 44px;
  padding: 4px 12px;
  border: 0;
  border-radius: 14px;
  background: #e8a33d;
  color: #3b2a26;
  font-family: inherit;
  font-size: 14px;
  font-weight: 600;
  line-height: 1.3;
  cursor: pointer;
}
.ck-go.is-buy {
  background: #f6e9cf;
  font-size: 12px;
  font-weight: 500;
}
.ck-link {
  width: 100%;
  height: 44px;
  border: 0;
  border-radius: 14px;
  background: #f6e2b5;
  color: #3b2a26;
  font-family: inherit;
  font-size: 14px;
  font-weight: 500;
  cursor: pointer;
}

/* ===== 玩的時候 ===== */
.ck-play {
  position: absolute;
  inset: 0;
  z-index: 40;
  display: flex;
  flex-direction: column;
  align-items: center;
  padding: var(--ph-top, 12px) 0 var(--ph-bottom, 14px);
  background: #f7e8cf;
  color: #3b2a26;
  touch-action: none;
  overflow: hidden;
}
.ck-top {
  width: min(100%, 480px);
  box-sizing: border-box;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 0 14px 10px 18px;
}
.ck-title b {
  font-size: 18px;
}
.ck-steps {
  list-style: none;
  display: flex;
  gap: 6px;
  margin: 6px 0 0;
  padding: 0;
  font-size: 12px;
}
.ck-steps li {
  padding: 2px 9px;
  border-radius: 999px;
  background: rgba(59, 42, 38, 0.08);
  color: rgba(59, 42, 38, 0.7);
}
.ck-steps li.now {
  background: #3b2a26;
  color: #fffbf5;
  font-weight: 600;
}
.ck-steps li.past {
  background: #cfe3bd;
  color: #3b2a26;
}
.ck-quit {
  flex: none;
  height: 36px;
  padding: 0 14px;
  border: 0;
  border-radius: 999px;
  background: rgba(59, 42, 38, 0.1);
  color: #3b2a26;
  font-family: inherit;
  font-size: 13px;
  cursor: pointer;
}
.ck-stage {
  position: relative;
  flex: none;
  /* 畫面高的手機撐滿寬度；矮的留地方給下面的按鈕 */
  width: min(100%, 480px, calc((100vh - 356px) * 130 / 120));
  min-width: 240px;
  transition: opacity 180ms ease, transform 180ms ease;
}
.ck-stage.is-swap {
  opacity: 0;
  transform: translateX(-14px);
}
.ck-stage canvas {
  display: block;
  width: 100%;
  image-rendering: pixelated;
}
.ck-progress {
  flex: none;
  width: min(100%, 480px);
  height: 6px;
  background: rgba(59, 42, 38, 0.12);
}
.ck-progress i {
  display: block;
  height: 100%;
  background: #6f935f;
  transform-origin: 0 50%;
}
.ck-pop {
  position: absolute;
  margin: -14px 0 0;
  padding: 3px 10px;
  border-radius: 999px;
  background: #fffbf5;
  box-shadow: 0 2px 6px rgba(43, 30, 27, 0.28);
  font-size: 14px;
  font-weight: 700;
  white-space: nowrap;
  pointer-events: none;
  translate: -50% 0;
  animation: ck-pop 900ms ease-out both;
}
.ck-pop.is-top {
  background: #f7c948;
}
.ck-pop.is-ok {
  background: #dcedc4;
}
.ck-pop.is-bad {
  background: #fbe0da;
}
@keyframes ck-pop {
  0% {
    opacity: 0;
    transform: translateY(8px) scale(0.7);
  }
  16% {
    opacity: 1;
    transform: translateY(0) scale(1.12);
  }
  28% {
    transform: scale(1);
  }
  70% {
    opacity: 1;
  }
  100% {
    opacity: 0;
    transform: translateY(-20px);
  }
}
.ck-him {
  width: min(100%, 480px);
  box-sizing: border-box;
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 14px 18px 0;
}
.ck-face {
  position: relative;
  flex: none;
  width: 104px;
  height: 104px;
  border-radius: 18px;
  background: #d3eee4;
  box-shadow: inset 0 0 0 2px #5b3a29;
  overflow: hidden;
}
/* 紙娃娃 25×41，放大四倍，留頭到胸口（上面空的幾列往上推掉） */
.ck-doll {
  position: absolute;
  left: 50%;
  top: -2px;
  width: 100px;
  height: 164px;
  margin-left: -50px;
}
.ck-doll img {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  image-rendering: pixelated;
}
.ck-face.is-happy .ck-doll {
  animation: ck-hop 260ms steps(3) 2;
}
.ck-face.is-worry .ck-doll {
  animation: ck-shake 220ms steps(2) 2;
}
@keyframes ck-hop {
  50% {
    transform: translateY(-6px);
  }
}
@keyframes ck-shake {
  25% {
    transform: translateX(-3px);
  }
  75% {
    transform: translateX(3px);
  }
}
.ck-mark {
  position: absolute;
  right: 6px;
  top: 6px;
  width: 22px;
  height: 22px;
  background: center / contain no-repeat;
  image-rendering: pixelated;
}
.ck-say {
  margin: 0;
  min-height: 24px;
  padding: 10px 16px;
  border-radius: 16px 16px 16px 4px;
  background: #fffbf5;
  font-size: 16px;
  line-height: 1.5;
}
.ck-say:empty {
  visibility: hidden;
}
.ck-how {
  margin: 14px 18px 0;
  font-size: 16px;
  font-weight: 600;
  text-align: center;
  text-wrap: balance;
}
.ck-pad {
  flex: 1;
  min-height: 64px;
  width: min(100%, 480px);
  display: flex;
  align-items: center;
  justify-content: center;
}
.ck-btn {
  min-width: 168px;
  padding: 18px 24px;
  border-radius: 22px;
  background: #e8a33d;
  box-shadow: 0 6px 0 #b0733f;
  font-size: 18px;
  font-weight: 700;
  text-align: center;
}
.ck-btn.is-down {
  transform: translateY(5px);
  box-shadow: 0 1px 0 #b0733f;
}

/* ===== 做好了 ===== */
.ck-result-wrap {
  position: absolute;
  inset: 0;
  z-index: 40;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 20px;
  background: rgba(30, 20, 18, 0.55);
}
.ck-result {
  position: relative;
  width: min(100%, 340px);
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  align-items: center;
  padding: 26px 20px 20px;
  border-radius: 26px;
  background: #fffbf5;
  overflow: hidden;
}
.ck-result h2 {
  margin: 10px 0 2px;
  font-size: 21px;
}
.ck-result p {
  margin: 0 0 4px;
  font-size: 14px;
  color: rgba(59, 42, 38, 0.72);
}
.ck-result .ck-bonus {
  color: #b0482f;
  font-weight: 600;
}
.ck-dish {
  position: relative;
  animation: ck-serve 420ms cubic-bezier(0.2, 1.4, 0.4, 1) both;
}
@keyframes ck-serve {
  from {
    opacity: 0;
    transform: translateY(26px) scale(0.8);
  }
}
/* 盤子後面的光：不轉，只淡入 */
.ck-shine {
  position: absolute;
  left: 50%;
  top: -46px;
  width: 260px;
  height: 260px;
  margin-left: -130px;
  border-radius: 50%;
  background: radial-gradient(circle, #fbe29b 0, rgba(251, 226, 155, 0) 66%);
}
.ck-big {
  position: relative;
  gap: 8px;
  margin-top: 8px;
}
.ck-big i {
  width: 34px;
  height: 34px;
}
.ck-big i.on {
  animation: ck-star 380ms cubic-bezier(0.2, 1.6, 0.4, 1) both;
}
@keyframes ck-star {
  from {
    opacity: 0;
    transform: scale(2.2) rotate(-40deg);
  }
}
.ck-act {
  width: 100%;
  min-height: 46px;
  margin-top: 8px;
  border: 0;
  border-radius: 14px;
  background: #f6e2b5;
  color: #3b2a26;
  font-family: inherit;
  font-size: 15px;
  font-weight: 500;
  cursor: pointer;
}
.ck-act.is-main {
  margin-top: 14px;
  background: #e8a33d;
  font-weight: 700;
}
@media (prefers-reduced-motion: reduce) {
  .ck-face .ck-doll,
  .ck-dish,
  .ck-big i.on {
    animation: none;
  }
  .ck-stage {
    transition: opacity 180ms ease;
  }
  .ck-stage.is-swap {
    transform: none;
  }
}
</style>
