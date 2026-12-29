<script setup lang="ts">
/**
 * 他的日記：清單、偷看的小遊戲，內頁用原本的日記本畫面（DiaryViewModal）。
 * 規則在 houseDiary.ts。只有在偷看的時候才跑 requestAnimationFrame。
 */
import { computed, defineAsyncComponent, onBeforeUnmount, ref, watch } from "vue";
import dayjs from "dayjs";
import type { DiaryData } from "@/types/diary";
import type { DiaryBook } from "@/utils/diaryStyle";
import FoodIcon from "./FoodIcon.vue";
import HouseSheet from "./HouseSheet.vue";
import { CAUGHT_MAX, DIARY_LINES, firstLine, hasUnread, pickOf, Sneak, type Look } from "./houseDiary";

const DiaryViewModal = defineAsyncComponent(() => import("@/components/modals/DiaryViewModal.vue"));

const props = defineProps<{
  open: boolean;
  charName: string;
  pronoun: string;
  /** 舊到新 */
  pages: DiaryData[];
  book: DiaryBook | null;
  seenAt: number;
  /** awake 他醒著在家、asleep 睡著了、away 不在家 */
  him: "awake" | "asleep" | "away";
  /** 他的背面、正面（紙娃娃） */
  look: { back: string; front: string } | null;
}>();
const emit = defineEmits<{
  close: [];
  /** 看了哪一篇（記住看到哪） */
  seen: [at: number];
  /** 看完闔上：怎麼看到的 */
  after: [how: "sneaked" | "gaveUp" | "asked" | "alone" | "old"];
  ask: [line: string];
  playing: [on: boolean];
  favorite: [id: string];
  chat: [];
}>();

const ASSET = `${import.meta.env.BASE_URL}pixel-house/bedroom/items/`;
const unread = computed(() => hasUnread(props.pages, props.seenAt));
const newest = computed(() => props.pages[props.pages.length - 1] ?? null);
/** 已經看過的，新的在上面；都沒看過時只藏最新那一篇 */
const old = computed(() => props.pages.filter((p) => p !== newest.value || !unread.value).slice().reverse());

// ===== 內頁 =====
const viewing = ref<number | null>(null);
let how: "sneaked" | "gaveUp" | "asked" | "alone" | "old" = "old";
const page = computed(() => (viewing.value === null ? null : (props.pages[viewing.value] ?? null)));
function read(p: DiaryData, by: typeof how) {
  how = by;
  viewing.value = props.pages.indexOf(p);
  if (p.createdAt > props.seenAt) emit("seen", p.createdAt);
}
function turn(step: number) {
  if (viewing.value === null) return;
  const i = viewing.value + step;
  if (i < 0 || i >= props.pages.length) return;
  viewing.value = i;
  if (props.pages[i].createdAt > props.seenAt) emit("seen", props.pages[i].createdAt);
}
function shut() {
  viewing.value = null;
  emit("after", how);
  if (how !== "old") emit("close");
}
function askHim() {
  if (!newest.value) return;
  emit("ask", pickOf(DIARY_LINES.ask));
  read(newest.value, "asked");
}

// ===== 偷看 =====
const sneaking = ref(false);
const slide = ref(0);
const look = ref<Look>("away");
const caught = ref(0);
const say = ref("");
const hold = ref(false);
let game: Sneak | null = null;
let frame = 0;
let last = 0;
let endTimer: ReturnType<typeof setTimeout> | null = null;

function startSneak() {
  game = new Sneak();
  slide.value = 0;
  look.value = "away";
  caught.value = 0;
  say.value = "";
  hold.value = false;
  sneaking.value = true;
  emit("playing", true);
  last = 0;
  loop();
}
function loop() {
  if (!frame && sneaking.value && !document.hidden) frame = requestAnimationFrame(tick);
}
function tick(t: number) {
  frame = 0;
  if (!game || !sneaking.value) return;
  const dt = last ? Math.min(0.05, (t - last) / 1000) : 1 / 60;
  last = t;
  const ev = game.tick(dt, hold.value);
  slide.value = game.slide;
  look.value = game.look;
  if (ev === "turning") say.value = pickOf(DIARY_LINES.turning);
  else if (ev === "away") say.value = "";
  else if (ev === "caught") {
    caught.value = game.caught;
    say.value = pickOf(DIARY_LINES.caught);
    hold.value = false;
    try {
      navigator.vibrate?.(30);
    } catch {
      // 不支援震動就算了
    }
  }
  if (game.end) {
    const end = game.end;
    if (end === "gaveUp") say.value = DIARY_LINES.gaveUp;
    endTimer = setTimeout(
      () => {
        stop();
        if (newest.value) read(newest.value, end);
      },
      end === "gaveUp" ? 1500 : 700,
    );
    return;
  }
  loop();
}
function stop() {
  if (frame) cancelAnimationFrame(frame);
  if (endTimer) clearTimeout(endTimer);
  frame = 0;
  endTimer = null;
  game = null;
  if (sneaking.value) emit("playing", false);
  sneaking.value = false;
}
function onHide() {
  hold.value = false;
  last = 0;
  loop();
}
function press(e: PointerEvent) {
  if ((e.target as HTMLElement).closest("[data-quit]")) return;
  (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
  hold.value = true;
}
watch(
  () => props.open,
  (v) => {
    if (v) document.addEventListener("visibilitychange", onHide);
    else {
      document.removeEventListener("visibilitychange", onHide);
      stop();
      viewing.value = null;
    }
  },
);
onBeforeUnmount(() => {
  document.removeEventListener("visibilitychange", onHide);
  stop();
});

const day = (t: number) => dayjs(t).format("M/D");
const LOOK_TEXT: Record<Look, string> = { away: "他在忙，按住慢慢推", turning: "他好像聽到了，快放手！", looking: "他在看這邊，別動" };
const tip = computed(() => LOOK_TEXT[look.value].replace(/他/g, props.pronoun));
</script>

<template>
  <HouseSheet
    :open="open && !sneaking && !page"
    :title="`${pronoun}的日記`"
    :note="pages.length ? '藏在相框後面，不看不會怎樣，看了會害羞的是' + pronoun : undefined"
    @close="emit('close')"
  >
    <div v-if="!pages.length" class="di-empty">
      <FoodIcon name="diary-big" :k="2.5" />
      <p>相框後面還沒有日記本。</p>
      <p>跟{{ pronoun }}多聊一點，在聊天設定打開「日記」，{{ pronoun }}就會寫。</p>
      <button @click="emit('chat')">去聊天</button>
    </div>

    <div v-if="unread && newest" class="di-new">
      <FoodIcon name="diary-big" :k="2.5" class="di-new-book" />
      <div>
        <b>{{ pronoun }}寫了新的一篇</b>
        <p>{{ day(newest.createdAt) }}　{{ him === "awake" ? `${pronoun}在家，被看到會跳起來` : him === "asleep" ? `${pronoun}睡著了，小聲一點` : `${pronoun}不在家` }}</p>
        <div class="di-btns">
          <template v-if="him === 'awake'">
            <button class="is-main" @click="startSneak">偷偷看</button>
            <button @click="askHim">問{{ pronoun }}可不可以看</button>
          </template>
          <button v-else class="is-main" @click="read(newest, 'alone')">輕輕翻開</button>
        </div>
      </div>
    </div>

    <template v-if="old.length">
      <h3 v-if="unread" class="di-sub">看過的</h3>
      <ul class="di-list">
        <li v-for="p in old" :key="p.id">
          <button @click="read(p, 'old')">
            <span class="di-day">{{ day(p.createdAt) }}</span>
            <span class="di-line">{{ firstLine(p.content) }}</span>
            <span v-if="p.isFavorite" class="di-fav" aria-label="收藏">♥</span>
          </button>
        </li>
      </ul>
    </template>
  </HouseSheet>

  <!-- 偷看：相框在前面，他坐在後面的書桌前 -->
  <div v-if="sneaking" class="di-play" role="dialog" aria-label="偷看日記" @pointerdown="press" @pointerup="hold = false" @pointercancel="hold = false">
    <header>
      <span class="di-lives" :aria-label="`被抓到 ${caught} 次`"><i v-for="n in CAUGHT_MAX" :key="n" :class="{ off: n <= caught }"></i></span>
      <button data-quit @click="stop">算了，不看</button>
    </header>
    <div class="di-scene" :class="`is-${look}`">
      <div class="di-floor"></div>
      <!-- 他在書桌前 -->
      <div class="di-desk">
        <img class="di-monitor" :src="`${ASSET}monitor.png`" alt="" />
        <img class="di-table" :src="`${ASSET}desk.png`" alt="" />
        <img v-if="props.look" class="di-him" :src="look === 'looking' ? props.look.front : props.look.back" alt="" />
        <img v-if="look !== 'looking'" class="di-chair" :src="`${ASSET}chair.png`" alt="" />
        <span v-if="look !== 'away' || say" class="di-say" :class="{ hot: look === 'looking' }">{{ say || "！" }}</span>
      </div>
      <!-- 相框和後面的日記本 -->
      <div class="di-wall">
        <FoodIcon name="diary-big" :k="3" class="di-book" />
        <div class="di-frame" :style="{ transform: `translateX(${-slide * 74}%) rotate(${-slide * 7}deg)` }"><FoodIcon name="frame-big" :k="3" /></div>
        <span class="di-hand" :class="{ on: hold }" :style="{ transform: `translateX(${-slide * 102}px)` }" aria-hidden="true"></span>
      </div>
    </div>
    <div class="di-bar" aria-hidden="true"><i :style="{ transform: `scaleX(${slide})` }"></i></div>
    <p class="di-tip" :class="`is-${look}`" aria-live="polite">{{ tip }}</p>
    <div class="di-hold" :class="{ on: hold, stop: look === 'looking' }">按住推開</div>
  </div>

  <Teleport to="body">
    <DiaryViewModal
      v-if="open && page"
      :diary-data="page"
      :char-name="charName"
      :book="book"
      :page-index="(viewing ?? 0) + 1"
      :page-total="pages.length"
      @close="shut"
      @prev="turn(-1)"
      @next="turn(1)"
      @toggle-favorite="emit('favorite', page.id)"
    />
  </Teleport>
</template>

<style scoped>
.di-empty {
  display: flex;
  flex-direction: column;
  align-items: center;
  padding: 16px 12px 8px;
  text-align: center;
  font-size: 14px;
  line-height: 1.6;
}
.di-empty p {
  margin: 8px 0 0;
}
.di-empty button,
.di-btns button {
  min-height: 44px;
  padding: 0 16px;
  border: 0;
  border-radius: 14px;
  background: #f6e2b5;
  color: #3b2a26;
  font-family: inherit;
  font-size: 14px;
  font-weight: 500;
  cursor: pointer;
}
.di-empty button {
  margin-top: 16px;
}
.di-btns button.is-main {
  background: #e8a33d;
  font-weight: 700;
}
.di-new {
  display: flex;
  align-items: center;
  gap: 16px;
  padding: 14px;
  border-radius: 18px;
  background: #e4eef6;
}
.di-new-book {
  transform: rotate(-5deg);
}
.di-new b {
  font-size: 16px;
}
.di-new p {
  margin: 2px 0 10px;
  font-size: 13px;
  color: rgba(59, 42, 38, 0.7);
}
.di-btns {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}
.di-sub {
  margin: 20px 4px 6px;
  font-size: 14px;
}
.di-list {
  list-style: none;
  margin: 0;
  padding: 0;
}
.di-list button {
  display: flex;
  align-items: center;
  gap: 12px;
  width: 100%;
  min-height: 52px;
  padding: 6px 4px;
  border: 0;
  border-bottom: 1px solid rgba(59, 42, 38, 0.1);
  background: none;
  color: #3b2a26;
  text-align: left;
  font-family: inherit;
  font-size: 14px;
  cursor: pointer;
}
.di-day {
  flex: none;
  width: 44px;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
}
.di-line {
  flex: 1;
  min-width: 0;
}
.di-fav {
  color: #d3506a;
}

/* ===== 偷看 ===== */
.di-play {
  position: absolute;
  inset: 0;
  z-index: 40;
  display: flex;
  flex-direction: column;
  align-items: center;
  padding: var(--ph-top, 12px) 0 var(--ph-bottom, 14px);
  background: #e9dcef;
  color: #3b2a26;
  touch-action: none;
  overflow: hidden;
  user-select: none;
  -webkit-user-select: none;
}
.di-play header {
  width: min(100%, 480px);
  box-sizing: border-box;
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0 14px 10px 18px;
}
.di-play header button {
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
/* 還可以被抓幾次：眼睛 */
.di-lives {
  display: flex;
  gap: 6px;
}
.di-lives i {
  width: 22px;
  height: 14px;
  border-radius: 50%;
  background: radial-gradient(circle, #3b2a26 0 28%, #fffdf6 30% 62%, #3b2a26 64%);
}
.di-lives i.off {
  height: 4px;
  margin-top: 5px;
  border-radius: 2px;
  background: rgba(59, 42, 38, 0.35);
}
.di-scene {
  position: relative;
  flex: none;
  width: 390px;
  max-width: 100%;
  height: 366px;
  background: #d9c8e4 linear-gradient(90deg, rgba(255, 255, 255, 0.22) 50%, transparent 50%) 0 0 / 24px 100%;
  overflow: hidden;
}
/* 他回頭：整個畫面緊張一下 */
.di-scene::after {
  content: "";
  position: absolute;
  inset: 0;
  background: #e8627a;
  opacity: 0;
  pointer-events: none;
}
.di-scene.is-turning::after {
  opacity: 0.12;
}
.di-scene.is-looking::after {
  opacity: 0.24;
}
.di-floor {
  position: absolute;
  left: 0;
  right: 0;
  bottom: 0;
  height: 96px;
  background: #c98f5a linear-gradient(#5b3a29, #5b3a29) 0 0 / 100% 3px no-repeat;
}
.di-desk {
  position: absolute;
  right: 8px;
  bottom: 66px;
  width: 162px;
  height: 204px;
}
.di-desk img {
  position: absolute;
  image-rendering: pixelated;
}
.di-table {
  left: 0;
  bottom: 14px;
  width: 162px;
}
.di-monitor {
  left: 48px;
  bottom: 95px;
  width: 63px;
}
.di-him {
  left: 42px;
  bottom: 0;
  width: 75px;
  height: 123px;
}
.di-chair {
  left: 55px;
  bottom: -10px;
  width: 48px;
}
.di-say {
  position: absolute;
  left: 50%;
  bottom: 132px;
  translate: -50% 0;
  padding: 6px 12px;
  border-radius: 12px;
  background: #fffbf5;
  box-shadow: 0 2px 6px rgba(43, 30, 27, 0.22);
  font-size: 15px;
  font-weight: 600;
  white-space: nowrap;
}
.di-say.hot {
  background: #f9cdc6;
}
.di-wall {
  position: absolute;
  left: 62px;
  top: 60px;
  width: 138px;
  height: 150px;
}
.di-book {
  position: absolute;
  left: 30px;
  top: 16px;
}
.di-frame {
  position: absolute;
  inset: 0;
  transform-origin: 50% 0;
}
/* 你的手：按著的時候貼在相框邊 */
.di-hand {
  position: absolute;
  right: -10px;
  top: 78px;
  width: 30px;
  height: 36px;
  border: 3px solid #5b3a29;
  border-radius: 14px 14px 12px 12px;
  background: #f6d3b8;
  opacity: 0;
}
.di-hand.on {
  opacity: 1;
}
.di-bar {
  width: 390px;
  max-width: 100%;
  height: 8px;
  background: rgba(59, 42, 38, 0.12);
}
.di-bar i {
  display: block;
  height: 100%;
  background: #5f86a8;
  transform-origin: 0 50%;
}
.di-tip {
  margin: 22px 18px 18px;
  font-size: 17px;
  font-weight: 700;
}
.di-tip.is-turning,
.di-tip.is-looking {
  color: #a8324a;
}
.di-hold {
  margin: auto 0;
  min-width: 190px;
  padding: 22px 24px;
  border-radius: 24px;
  background: #e8a33d;
  box-shadow: 0 6px 0 #b0733f;
  font-size: 18px;
  font-weight: 700;
  text-align: center;
}
.di-hold.on {
  transform: translateY(5px);
  box-shadow: 0 1px 0 #b0733f;
}
.di-hold.stop {
  background: #d8c9bd;
  box-shadow: 0 6px 0 #a8968a;
}
</style>
