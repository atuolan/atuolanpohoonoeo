<script setup lang="ts">
/**
 * 點浴室的毛巾：洗衣服（小遊戲）、曬衣繩現在怎樣、口袋裡找到的小紙條、四季的衣服。
 * 規則在 laundry/engine.ts，畫面在 laundry/draw.ts；只有在玩的時候才跑 requestAnimationFrame。
 */
import { computed, nextTick, onBeforeUnmount, reactive, ref, watch } from "vue";
import HouseSheet from "./HouseSheet.vue";
import LaundryIcon from "./LaundryIcon.vue";
import { FOLD_PAY, hangItems, LAUNDRY_LINES, NOTES, pickLine, SEASON_NAMES, SEASONS, waitText, type Closet, type FindId, type LineState, type Season } from "./houseLaundry";
import { loadLaundryScene, VIEW_H, VIEW_W, type LaundryLook, type LaundryScene } from "./laundry/draw";
import { Scrub, Sort, Wring, type AnyStep, type BadKind, type Cue, type Input, type StepKind } from "./laundry/engine";
import { pixelSvg } from "./pixelArt";
import type { WashResult } from "./useHouseLaundry";
import type { Outfit } from "./wardrobeLogic";

const props = defineProps<{
  open: boolean;
  pronoun: string;
  /** 他在家醒著：在旁邊幫忙 */
  him: boolean;
  /** 有人住（沒有就沒有衣服可以洗） */
  resident: boolean;
  face: { open: string; shut: string | null } | null;
  look: LaundryLook;
  jacket: string | null;
  line: LineState | null;
  dry: boolean;
  waiting: string;
  notes: number[];
  season: Season;
  closet: Closet;
  /** 那一套穿起來的樣子（圖） */
  preview: (o: Outfit) => Promise<string>;
  finish: (scores: number[], pink: boolean, find: FindId) => Promise<WashResult | null>;
}>();
const emit = defineEmits<{
  close: [];
  playing: [on: boolean];
  /** 去看曬衣繩（乾了就順便收） */
  show: [];
  save: [s: Season, home: boolean];
  wear: [s: Season];
  auto: [on: boolean];
  wardrobe: [];
}>();

const STEPS: readonly StepKind[] = ["sort", "scrub", "wring"];
const STEP_NAMES: Record<StepKind, string> = { sort: "丟進盆", scrub: "搓", wring: "擰乾" };
const HOW: Record<StepKind, string> = {
  sort: "有驚嘆號的不能洗，在掉進去之前點掉",
  scrub: "在髒的地方來回搓，搓到不見",
  wring: "手指左右來回拉，把水擰出來",
};

const tab = ref<"wash" | "season">("wash");
const items = computed(() => props.line?.items ?? hangItems({ shirt: props.look.shirt, jacket: props.jacket, pants: props.look.pants }, false));

// ===== 玩 =====
type Stage = "menu" | "play" | "result";
const stage = ref<Stage>("menu");
const stepNo = ref(0);
const progress = ref(0);
const kind = computed(() => STEPS[stepNo.value]);
const canvas = ref<HTMLCanvasElement | null>(null);
const swapping = ref(false);
const result = ref<WashResult | null>(null);
let scene: LaundryScene | null = null;
let step: AnyStep | null = null;
let leaked: BadKind[] = [];
let find: FindId = "note";
let scores: number[] = [];
let frame = 0;
let lastT = 0;
let hold = 0;
const input: Input = { down: false, tap: false, x: VIEW_W / 2, y: VIEW_H / 2 };

type Mood = "watch" | "happy" | "worry";
const him = reactive<{ mood: Mood; say: string; key: number }>({ mood: "watch", say: "", key: 0 });
let moodTimer: ReturnType<typeof setTimeout> | null = null;
let quiet = 0;
function tell(text: string, mood: Mood) {
  if (!props.him) return;
  him.say = text;
  him.mood = mood;
  him.key++;
  if (moodTimer) clearTimeout(moodTimer);
  moodTimer = setTimeout(() => (him.mood = "watch"), 1500);
}

const pops = ref<{ key: number; text: string; tone: string; x: number; y: number }[]>([]);
let popKey = 0;
const POP: Partial<Record<Cue, [string, string]>> = { saved: ["攔到了", "is-top"], oops: ["那件要洗", "is-bad"], clean: ["乾淨", "is-ok"], find: ["有東西！", "is-top"] };
const LEAK_POP: Record<BadKind, string> = { red: "變粉紅了", phone: "手機！", duck: "鴨子下水", pet: "撲通！" };
function pop(text: string, tone: string, x: number, y: number) {
  pops.value = [...pops.value.slice(-3), { key: ++popKey, text, tone, x: Math.min(82, Math.max(18, (x / VIEW_W) * 100)), y: Math.min(80, Math.max(16, (y / VIEW_H) * 100)) }];
}
function buzz(ms: number) {
  try {
    navigator.vibrate?.(ms);
  } catch {
    // 不支援震動就算了
  }
}

async function start() {
  stepNo.value = 0;
  scores = [];
  leaked = [];
  pops.value = [];
  result.value = null;
  find = (["note", "note", "coin", "button"] as const)[Math.floor(Math.random() * 4)];
  stage.value = "play";
  emit("playing", true);
  await nextTick();
  const ctx = canvas.value?.getContext("2d");
  if (!ctx) return;
  try {
    scene = await loadLaundryScene(ctx, props.look);
  } catch {
    leave();
    return;
  }
  if (stage.value === "play") begin();
}
function begin() {
  const k = kind.value;
  step = k === "sort" ? new Sort(["red", "phone", props.look.pet ? "pet" : "duck"]) : k === "scrub" ? new Scrub() : new Wring();
  progress.value = 0;
  hold = 0;
  input.down = input.tap = false;
  tell(pickLine(LAUNDRY_LINES[k]), "watch");
  quiet = 1.6;
  lastT = 0;
  run();
}
function run() {
  if (!frame && stage.value === "play" && step && !document.hidden) frame = requestAnimationFrame(tick);
}
function stop() {
  if (frame) cancelAnimationFrame(frame);
  frame = 0;
}
function tick(t: number) {
  frame = 0;
  const st = step;
  if (!st || !scene || stage.value !== "play") return;
  const dt = lastT ? Math.min(0.05, (t - lastT) / 1000) : 1 / 60;
  lastT = t;
  quiet -= dt;
  if (!st.done) {
    st.tick(dt, input);
    input.tap = false;
    for (const ev of st.events.splice(0)) {
      scene.fx(ev, st);
      const p = POP[ev.cue];
      if (p) pop(p[0], p[1], ev.x, ev.y);
      if (ev.cue === "leak" || ev.cue === "saved") {
        const w = ev.what as BadKind;
        if (ev.cue === "leak") {
          leaked.push(w);
          pop(LEAK_POP[w], "is-bad", ev.x, ev.y - 18);
        }
        tell(LAUNDRY_LINES[ev.cue === "leak" ? "leaked" : "saved"][w], ev.cue === "leak" ? "worry" : "happy");
        buzz(ev.cue === "leak" ? 30 : 10);
      } else if (ev.cue === "oops") tell(pickLine(LAUNDRY_LINES.oops), "worry");
      else if (ev.cue === "find") {
        tell(LAUNDRY_LINES.find, "happy");
        quiet = 2.4;
        buzz(16);
      } else if (quiet <= 0 && (ev.cue === "clean" || ev.cue === "squeeze")) {
        tell(pickLine(LAUNDRY_LINES[ev.cue]), "happy");
        quiet = 2.2;
      }
      if (ev.cue === "squeeze") buzz(8);
    }
    progress.value = Math.round(st.progress * 50) / 50;
  } else {
    // 停一下看成果：搓乾淨多留一會兒看泡泡
    hold += dt;
    st.tick(dt, { ...input, down: false, tap: false });
    if (hold > (st.kind === "scrub" ? 1.2 : 0.8)) {
      scene.draw(st, dt, leaked, find);
      next();
      return;
    }
  }
  scene.draw(st, dt, leaked, find);
  frame = requestAnimationFrame(tick);
}
let swapTimer: ReturnType<typeof setTimeout> | null = null;
function next() {
  if (!step) return;
  scores.push(step.score);
  swapping.value = true;
  swapTimer = setTimeout(() => {
    swapping.value = false;
    if (stage.value !== "play") return;
    if (stepNo.value + 1 < STEPS.length) {
      stepNo.value++;
      begin();
    } else void done();
  }, 200);
}
async function done() {
  stop();
  const res = await props.finish(scores, leaked.includes("red"), find);
  emit("playing", false);
  step = null;
  if (!res) {
    stage.value = "menu";
    return;
  }
  result.value = res;
  stage.value = "result";
  buzz(24);
}
function leave() {
  stop();
  if (swapTimer) clearTimeout(swapTimer);
  swapping.value = false;
  if (stage.value === "play") emit("playing", false);
  stage.value = "menu";
  step = null;
}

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
  input.down = input.tap = true;
}
function onMove(e: PointerEvent) {
  if (input.down) at(e);
}
function onUp() {
  input.down = false;
}

// ----- 結果 -----
const FIND_TEXT: Record<FindId, string> = { note: "口袋裡有一張小紙條", coin: "口袋裡有零錢", button: "口袋裡有一顆掉下來的鈕扣" };
const verdict = computed(() => (!result.value ? "" : result.value.pink ? "全部變成粉紅色了" : result.value.stars === 3 ? "跟新的一樣" : result.value.stars === 2 ? "洗得很乾淨" : "有點皺，不過是香的"));
function goSee() {
  leave();
  emit("show");
}

// ===== 四季 =====
const withHome = ref(false);
const pics = reactive<Partial<Record<Season, string>>>({});
watch(
  () => [props.open && tab.value === "season", props.closet] as const,
  async ([on]) => {
    if (!on) return;
    for (const s of SEASONS) {
      const set = props.closet.sets[s];
      pics[s] = set ? await props.preview(set.outfit).catch(() => "") : "";
    }
  },
  { immediate: true },
);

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
    if (v) {
      tab.value = "wash";
      document.addEventListener("visibilitychange", onHide);
    } else {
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
  <HouseSheet :open="open && stage === 'menu'" title="洗衣和換季" @close="emit('close')">
    <template #top>
      <div class="la-tabs" role="tablist">
        <button role="tab" :aria-selected="tab === 'wash'" :class="{ on: tab === 'wash' }" @click="tab = 'wash'">洗衣服</button>
        <button role="tab" :aria-selected="tab === 'season'" :class="{ on: tab === 'season' }" @click="tab = 'season'">四季的衣服</button>
      </div>
    </template>

    <p v-if="!resident" class="la-none">還沒有人住在這裡，沒有衣服可以洗。</p>

    <template v-else-if="tab === 'wash'">
      <div class="la-pile" :class="{ 'is-line': line }">
        <span v-for="(h, i) in items" :key="i" :style="{ rotate: line ? '0deg' : `${[-9, 6, -4, 10, -7][i] ?? 0}deg` }"><LaundryIcon :name="`s-${h.kind}`" :color="h.color" :k="2.5" /></span>
      </div>
      <p class="la-state">
        <template v-if="!line">{{ pronoun }}換下來的衣服，{{ him ? `${pronoun}會一起洗` : "洗好給他一個驚喜".replace("他", pronoun) }}</template>
        <template v-else-if="dry">曬乾了，摸起來暖暖的</template>
        <template v-else>掛在浴室牆上，大約 {{ waiting }}後乾</template>
      </p>

      <template v-if="notes.length">
        <h3 class="la-sub">口袋裡找到的紙條（{{ notes.length }}／{{ NOTES.length }}）</h3>
        <ul class="la-notes">
          <li v-for="n in notes" :key="n">{{ NOTES[n] }}</li>
        </ul>
      </template>
    </template>

    <template v-else>
      <ul class="la-seasons">
        <li v-for="s in SEASONS" :key="s" :class="[`is-${s}`, { now: s === season }]">
          <div class="la-pic">
            <img v-if="pics[s]" :src="pics[s]" alt="" />
            <LaundryIcon v-else name="s-shirt" :k="2" class="la-empty" />
          </div>
          <b>{{ SEASON_NAMES[s] }}<small v-if="s === season">現在</small></b>
          <div class="la-acts">
            <button v-if="closet.sets[s]" class="is-main" @click="emit('wear', s)">換上</button>
            <button @click="emit('save', s, withHome)">{{ closet.sets[s] ? "改存現在這套" : "存現在這套" }}</button>
          </div>
        </li>
      </ul>
      <label class="la-opt"><input type="checkbox" :checked="closet.auto" @change="emit('auto', ($event.target as HTMLInputElement).checked)" />換季那天自動換上</label>
      <label class="la-opt"><input v-model="withHome" type="checkbox" />存的時候，家具的款式也一起存</label>
      <button class="la-link" @click="emit('wardrobe')">先去衣櫃搭一套</button>
    </template>

    <template v-if="resident && tab === 'wash'" #foot>
      <button v-if="!line" class="la-main" @click="start">開始洗</button>
      <button v-else class="la-main" @click="emit('show')">{{ dry ? "收衣服" : "去看曬衣繩" }}</button>
    </template>
  </HouseSheet>

  <div v-if="open && stage === 'play'" class="ck-play la-play" role="dialog" aria-label="洗衣服" @pointerdown="onDown" @pointermove="onMove" @pointerup="onUp" @pointercancel="onUp">
    <header class="ck-top">
      <div class="ck-title">
        <b>洗衣服</b>
        <ol class="ck-steps">
          <li v-for="(s, i) in STEPS" :key="s" :class="{ now: i === stepNo, past: i < stepNo }">{{ STEP_NAMES[s] }}</li>
        </ol>
      </div>
      <button data-quit class="ck-quit" @click="leave">不洗了</button>
    </header>
    <div class="ck-stage" :class="{ 'is-swap': swapping }">
      <canvas ref="canvas" :width="VIEW_W" :height="VIEW_H"></canvas>
      <span v-for="p in pops" :key="p.key" class="ck-pop" :class="p.tone" :style="{ left: `${p.x}%`, top: `${p.y}%` }">{{ p.text }}</span>
    </div>
    <div class="ck-progress" aria-hidden="true"><i :style="{ transform: `scaleX(${progress})` }"></i></div>
    <div v-if="props.him && face" class="ck-him">
      <div class="ck-face" :class="`is-${him.mood}`">
        <div :key="him.key" class="ck-doll">
          <img :src="face.open" alt="" draggable="false" />
          <img v-if="him.mood === 'happy' && face.shut" :src="face.shut" alt="" draggable="false" />
        </div>
        <span v-if="him.mood !== 'watch'" :key="`m${him.key}`" class="ck-mark" :style="{ backgroundImage: `url(&quot;${him.mood === 'happy' ? HEART : SWEAT}&quot;)` }"></span>
      </div>
      <p class="ck-say" aria-live="polite">{{ him.say }}</p>
    </div>
    <p class="ck-how">{{ HOW[kind] }}</p>
  </div>

  <div v-if="open && stage === 'result' && result" class="ck-result-wrap">
    <section class="ck-result" role="dialog" aria-label="洗好了">
      <div class="ck-shine" aria-hidden="true"></div>
      <div class="la-pile is-line ck-dish">
        <span v-for="(h, i) in items" :key="i"><LaundryIcon :name="`s-${h.kind}`" :color="h.color" :k="2.5" /></span>
      </div>
      <div class="ck-big" :aria-label="`${result.stars} 顆星`"><i v-for="n in 3" :key="n" :class="{ on: n <= result.stars }" :style="{ animationDelay: `${0.25 + n * 0.16}s` }"></i></div>
      <h2>{{ verdict }}</h2>
      <p>大約 {{ waitText(result.dry) }}後乾，收下來有 {{ FOLD_PAY[result.stars] }} 金幣</p>
      <div class="la-find">
        <LaundryIcon :name="`x-${result.find}`" :k="2" />
        <div>
          <b>{{ FIND_TEXT[result.find] }}</b>
          <p v-if="result.note">「{{ result.note }}」</p>
          <p v-else-if="result.coins">＋{{ result.coins }} 金幣</p>
        </div>
      </div>
      <button class="ck-act is-main" @click="goSee">晾起來</button>
    </section>
  </div>
</template>

<style scoped src="./housePlay.css"></style>
<style scoped>
.la-play {
  background: #dff0ea;
}
.la-tabs {
  display: flex;
  gap: 4px;
  margin: 4px 16px 4px;
  padding: 4px;
  border-radius: 14px;
  background: rgba(59, 42, 38, 0.07);
}
.la-tabs button {
  flex: 1;
  height: 40px;
  border: 0;
  border-radius: 11px;
  background: none;
  color: #3b2a26;
  font-family: inherit;
  font-size: 14px;
  cursor: pointer;
}
.la-tabs button.on {
  background: #fffbf5;
  box-shadow: 0 1px 4px rgba(43, 30, 27, 0.18);
  font-weight: 700;
}
.la-none {
  padding: 28px 12px;
  text-align: center;
  font-size: 14px;
}
.la-pile {
  position: relative;
  display: flex;
  justify-content: center;
  align-items: flex-end;
  gap: 6px;
  padding: 22px 0 16px;
  border-radius: 18px;
  background: #dff0ea;
}
.la-pile.is-line {
  align-items: flex-start;
  width: 100%;
}
.la-pile.is-line::before {
  content: "";
  position: absolute;
  left: 14px;
  right: 14px;
  top: 22px;
  height: 3px;
  background: #8a6248;
}
.la-pile span {
  position: relative;
}
.la-state {
  margin: 12px 0 4px;
  text-align: center;
  font-size: 15px;
}
.la-sub {
  margin: 20px 4px 8px;
  font-size: 14px;
}
.la-notes {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.la-notes li {
  padding: 10px 14px;
  border-radius: 4px 14px 14px 14px;
  background: #fdf1c9;
  font-size: 14px;
  line-height: 1.5;
}
.la-main {
  width: 100%;
  height: 50px;
  border: 0;
  border-radius: 16px;
  background: #e8a33d;
  color: #3b2a26;
  font-family: inherit;
  font-size: 16px;
  font-weight: 700;
  cursor: pointer;
}
.la-link {
  width: 100%;
  height: 46px;
  margin-top: 10px;
  border: 0;
  border-radius: 14px;
  background: #f6e2b5;
  color: #3b2a26;
  font-family: inherit;
  font-size: 14px;
  font-weight: 500;
  cursor: pointer;
}
.la-seasons {
  list-style: none;
  margin: 0 0 12px;
  padding: 0;
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 10px;
}
.la-seasons li {
  display: flex;
  flex-direction: column;
  align-items: center;
  padding: 12px 10px;
  border-radius: 18px;
}
.la-seasons .is-spring {
  background: #fbe3e6;
}
.la-seasons .is-summer {
  background: #dcf0e2;
}
.la-seasons .is-autumn {
  background: #fbe6c8;
}
.la-seasons .is-winter {
  background: #e0ecf6;
}
.la-seasons li.now {
  box-shadow: inset 0 0 0 2px #3b2a26;
}
.la-pic {
  height: 126px;
  display: flex;
  align-items: center;
  justify-content: center;
}
.la-pic img:not(.la-empty) {
  height: 123px;
  image-rendering: pixelated;
}
.la-empty {
  opacity: 0.35;
}
.la-seasons b {
  margin: 4px 0 8px;
  font-size: 15px;
}
.la-seasons small {
  margin-left: 6px;
  padding: 1px 7px;
  border-radius: 999px;
  background: #3b2a26;
  color: #fffbf5;
  font-size: 12px;
  font-weight: 500;
}
.la-acts {
  width: 100%;
  margin-top: auto;
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.la-acts button {
  min-height: 44px;
  border: 0;
  border-radius: 12px;
  background: rgba(255, 255, 255, 0.75);
  color: #3b2a26;
  font-family: inherit;
  font-size: 13px;
  cursor: pointer;
}
.la-acts button.is-main {
  background: #e8a33d;
  font-size: 14px;
  font-weight: 700;
}
.la-opt {
  display: flex;
  align-items: center;
  gap: 10px;
  min-height: 44px;
  font-size: 14px;
  cursor: pointer;
}
.la-opt input {
  width: 20px;
  height: 20px;
  accent-color: #6f935f;
}
.la-find {
  position: relative;
  display: flex;
  align-items: center;
  gap: 12px;
  width: 100%;
  box-sizing: border-box;
  margin-top: 12px;
  padding: 12px 14px;
  border-radius: 16px;
  background: #fdf1c9;
}
.la-find b {
  font-size: 14px;
}
.la-find p {
  margin: 2px 0 0;
}
</style>
