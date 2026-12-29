<script setup lang="ts">
/**
 * 一起看電影的介面：選片、放映中的反應按鈕、看完打分數、票根收藏。
 * 關燈和照在房間裡的光、爆米花在 PixelHouseHome.vue（要跟著橫條一起滑）；規則在 houseMovie.ts。
 */
import { computed, ref, watch } from "vue";
import HouseSheet from "./HouseSheet.vue";
import { GENRE_BY_ID, GENRES, MOVIE_LENGTHS, NOTE_MAX, pick, REACTIONS, TITLE_MAX, type BeatKind, type GenreId, type MovieNow, type Reaction, type Ticket } from "./houseMovie";
import { pixelSvg } from "./pixelArt";

const props = defineProps<{
  /** 選片、票根的面板開著 */
  open: boolean;
  now: MovieNow | null;
  over: boolean;
  tickets: Ticket[];
  beat: { kind: Exclude<BeatKind, "talk">; key: number } | null;
  /** 他坐好了（反應、爆米花才有用） */
  watching: boolean;
  /** 畫面停在客廳：放映中的按鈕才出現 */
  here: boolean;
  pronoun: string;
  /** 他能不能過來 */
  free: boolean;
  /** 書影記錄裡「想看」的 */
  wants: { id: string; title: string }[];
  minute: number;
  hisSide: () => { stars: number; note: string };
}>();
const emit = defineEmits<{
  close: [];
  start: [film: { title: string; genre: GenreId; min: number; logId?: string }];
  react: [kind: Reaction];
  corn: [];
  cancel: [];
  done: [mine: number, note: string, his: number, log: boolean];
  drop: [id: string];
}>();

// ===== 選片 =====
const title = ref("");
const genre = ref<GenreId>("comedy");
const min = ref(MOVIE_LENGTHS[2].min);
const logId = ref<string | undefined>();
function takeWant(w: { id: string; title: string }) {
  title.value = w.title.slice(0, TITLE_MAX);
  logId.value = w.id;
}
/** 交給他選：連類型一起 */
function hisPick() {
  const all = GENRES.flatMap((g) => g.picks.map((p) => ({ g: g.id, p }))).filter((x) => x.p !== title.value);
  const got = pick(all);
  genre.value = got.g;
  title.value = got.p;
  logId.value = undefined;
}
function start() {
  emit("start", { title: title.value, genre: genre.value, min: min.value, logId: props.wants.some((w) => w.id === logId.value && w.title.slice(0, TITLE_MAX) === title.value) ? logId.value : undefined });
  title.value = "";
  logId.value = undefined;
}

// ===== 放映中 =====
const left = computed(() => (props.now ? Math.max(1, Math.ceil((props.now.at + props.now.ms - props.minute) / 60_000)) : 0));
const ICONS: Record<Reaction, string> = {
  laugh: pixelSvg(["..yyyyy..", ".yyyyyyy.", "yykyyykyy", "ykykykyky", "yyyyyyyyy", "yykkkkkyy", "yykrrrkyy", ".yykkkyy.", "..yyyyy.."], { y: "#f7c948", k: "#5b3a29", r: "#e8627a" }),
  scare: pixelSvg(["..bbbbb..", ".bbbbbbb.", "bwwbbbwwb", "bwkbbbwkb", "bbbbbbbbb", "bbbkkkbbb", "bbbkkkbbb", ".bbkkkbb.", "..bbbbb.."], { b: "#a9c8ee", w: "#ffffff", k: "#3f3a5a" }),
  cry: pixelSvg(["..yyyyy..", ".yyyyyyy.", "yyyyyyyyy", "ykkyyykky", "ybbyyybby", "ybbkkkbby", "ybbyyybby", ".byyyyyb.", "..yyyyy.."], { y: "#f7c948", k: "#5b3a29", b: "#5fa8e6" }),
  love: pixelSvg([".rr...rr.", "rrrr.rrrr", "rwrrrrrrr", "rrrrrrrrr", "rrrrrrrrr", ".rrrrrrr.", "..rrrrr..", "...rrr...", "....r...."], { r: "#e8627a", w: "#ffd7dd" }),
  wow: pixelSvg(["....y....", "....y....", "...yyy...", "yyyywyyyy", ".yyyyyyy.", "..yyyyy..", "..yyyyy..", ".yyy.yyy.", ".y.....y."], { y: "#f0a92c", w: "#fff3cf" }),
};
/** 按了之後從按鈕飛上去的圖 */
const flying = ref<{ key: number; kind: Reaction; x: number; hit: boolean }[]>([]);
let flyKey = 0;
function react(kind: Reaction, i: number) {
  const key = ++flyKey;
  flying.value = [...flying.value.slice(-5), { key, kind, x: 10 + i * 20, hit: props.beat?.kind === kind }];
  emit("react", kind);
}
const prompt = computed(() => {
  if (!props.now) return "";
  if (props.over) return "片尾曲了，來打分數";
  if (!props.watching) return `${props.pronoun}正在過來`;
  switch (props.beat?.kind) {
    case undefined:
      return "點茶几上的爆米花，丟一顆給" + props.pronoun;
    case "peek":
      return `${props.pronoun}在偷看你，點${props.pronoun}！`;
    case "doze":
      return `${props.pronoun}快睡著了，點${props.pronoun}！`;
    default:
      return `跟${props.pronoun}一起反應！`;
  }
});

// ===== 打分數 =====
const rating = ref(false);
const mine = ref(0);
const note = ref("");
const log = ref(true);
const his = ref({ stars: 3, note: "" });
function openRating() {
  his.value = props.hisSide();
  mine.value = 0;
  note.value = "";
  rating.value = true;
}
// 片子放完、你正看著客廳：自動跳出來
watch(
  () => props.over && props.here,
  (v) => {
    if (v && !rating.value) openRating();
  },
  { immediate: true },
);
watch(
  () => props.now,
  (n) => {
    if (!n) rating.value = false;
  },
);
const asking = ref(false);
function save() {
  emit("done", mine.value, note.value, his.value.stars, log.value);
  rating.value = false;
}

const day = (t: number) => {
  const d = new Date(t);
  return `${d.getFullYear()}/${d.getMonth() + 1}/${d.getDate()}`;
};
const openTicket = ref<string | null>(null);
</script>

<template>
  <!-- 選片、票根 -->
  <HouseSheet :open="open && !now" title="一起看電影" :note="free ? '你們在這裡關燈，手機旁邊放真的片子也可以' : `${pronoun}現在沒空，晚點再約`" @close="emit('close')">
    <label class="mv-label" for="mv-title">看什麼</label>
    <div class="mv-title-row">
      <input id="mv-title" v-model="title" :maxlength="TITLE_MAX" placeholder="片名（可以不寫）" enterkeyhint="done" />
      <button @click="hisPick">交給{{ pronoun }}選</button>
    </div>
    <div v-if="wants.length" class="mv-wants" aria-label="書影記錄裡想看的">
      <button v-for="w in wants" :key="w.id" :class="{ on: logId === w.id && title }" @click="takeWant(w)">{{ w.title }}</button>
    </div>

    <div class="mv-label">哪一種</div>
    <div class="mv-genres" role="radiogroup" aria-label="類型">
      <button v-for="g in GENRES" :key="g.id" role="radio" :aria-checked="genre === g.id" :class="{ on: genre === g.id }" @click="genre = g.id">
        <i :style="{ background: `linear-gradient(135deg, ${g.glow[0]} 50%, ${g.glow[1]} 50%)` }"></i>{{ g.name }}
      </button>
    </div>

    <div class="mv-label">多長</div>
    <div class="mv-lens" role="radiogroup" aria-label="多長">
      <button v-for="l in MOVIE_LENGTHS" :key="l.min" role="radio" :aria-checked="min === l.min" :class="{ on: min === l.min }" @click="min = l.min">{{ l.name }}<small>{{ l.min }} 分鐘</small></button>
    </div>

    <template v-if="tickets.length">
      <h3 class="mv-sub">票根（{{ tickets.length }}）</h3>
      <ul class="mv-tickets">
        <li v-for="t in tickets" :key="t.id">
          <button class="mv-ticket" :style="{ '--c': GENRE_BY_ID[t.genre].glow[0] }" :aria-expanded="openTicket === t.id" @click="openTicket = openTicket === t.id ? null : t.id">
            <span class="mv-stub">{{ GENRE_BY_ID[t.genre].name }}</span>
            <span class="mv-info">
              <b>{{ t.title }}</b>
              <small>{{ day(t.at) }}<template v-if="t.sync">　同步 {{ t.sync }} 次</template></small>
              <span class="mv-both">
                <template v-if="t.mine">你<i v-for="n in t.mine" :key="`m${n}`"></i></template>
                <span>{{ pronoun }}</span><i v-for="n in t.his" :key="`h${n}`"></i>
              </span>
              <em v-if="t.note">{{ t.note }}</em>
            </span>
          </button>
          <button v-if="openTicket === t.id" class="mv-drop" @click="emit('drop', t.id)">丟掉這張票根</button>
        </li>
      </ul>
    </template>

    <template #foot>
      <button class="mv-main" :disabled="!free" @click="start">關燈，開始</button>
    </template>
  </HouseSheet>

  <!-- 放映中 -->
  <Transition name="mv-bar">
    <div v-if="now && here && !rating && !open" class="mv-bar">
      <div class="mv-fly" aria-hidden="true">
        <img v-for="f in flying" :key="f.key" :src="ICONS[f.kind]" :class="{ hit: f.hit }" :style="{ left: `${f.x}%` }" alt="" />
      </div>
      <div class="mv-now">
        <span class="mv-name">
          <b>{{ now.title }}</b>
          <small>{{ over ? "放完了" : `還有 ${left} 分鐘` }}<template v-if="now.sync">　同步 {{ now.sync }} 次</template></small>
        </span>
        <button class="mv-end" @click="over || minute - now.at > 60_000 ? openRating() : (asking = !asking)">{{ over ? "打分數" : "看完了" }}</button>
      </div>
      <p class="mv-prompt" :class="{ 'is-on': beat }" aria-live="polite">{{ prompt }}</p>
      <div class="mv-reacts">
        <button v-for="(r, i) in REACTIONS" :key="r.id" :disabled="!watching" :class="{ 'is-now': beat?.kind === r.id }" @click="react(r.id, i)">
          <img :src="ICONS[r.id]" alt="" draggable="false" />{{ r.name }}
        </button>
      </div>
      <div v-if="asking" class="mv-ask">
        <span>才剛開始，要關掉嗎？</span>
        <button @click="asking = false">繼續看</button>
        <button @click="(asking = false), emit('cancel')">關掉</button>
      </div>
    </div>
  </Transition>

  <!-- 打分數 -->
  <HouseSheet :open="!!now && rating" :title="now ? `《${now.title}》看完了` : ''" :note="now?.sync ? `你們同步了 ${now.sync} 次` : undefined" @close="rating = false">
    <div class="mv-rate">
      <span>你給</span>
      <div role="radiogroup" aria-label="你給幾顆星">
        <button v-for="n in 5" :key="n" role="radio" :aria-checked="mine === n" :aria-label="`${n} 顆星`" @click="mine = mine === n ? 0 : n"><i :class="{ on: n <= mine }"></i></button>
      </div>
    </div>
    <div class="mv-rate is-his">
      <span>{{ pronoun }}給</span>
      <!-- 你打了才看得到他的，不會被影響 -->
      <div v-if="mine"><b v-for="n in 5" :key="n"><i :class="{ on: n <= his.stars }" :style="{ animationDelay: `${n * 90}ms` }"></i></b></div>
      <small v-else>你先打，才給你看</small>
    </div>
    <p v-if="mine" class="mv-his-note">「{{ his.note }}」</p>
    <input v-model="note" class="mv-note" :maxlength="NOTE_MAX" placeholder="寫一句感想（可以不寫）" aria-label="感想" enterkeyhint="done" />
    <label class="mv-check"><input v-model="log" type="checkbox" />也寫進書影記錄（聊天時{{ pronoun }}會知道）</label>
    <template #foot>
      <div class="mv-foot">
        <button class="mv-main is-soft" @click="emit('cancel')">不留了</button>
        <button class="mv-main" @click="save">收票根</button>
      </div>
    </template>
  </HouseSheet>
</template>

<style scoped>
.mv-label,
.mv-sub {
  display: block;
  margin: 16px 4px 8px;
  font-size: 14px;
  font-weight: 700;
}
.mv-label:first-child {
  margin-top: 4px;
}
.mv-title-row {
  display: flex;
  gap: 8px;
}
.mv-title-row input,
.mv-note {
  flex: 1;
  min-width: 0;
  height: 46px;
  box-sizing: border-box;
  padding: 0 14px;
  border: 1px solid rgba(59, 42, 38, 0.2);
  border-radius: 14px;
  background: #fff;
  color: #3b2a26;
  font-family: inherit;
  font-size: 16px;
  user-select: text;
  -webkit-user-select: text;
}
.mv-title-row button {
  flex: none;
  padding: 0 14px;
  border: 0;
  border-radius: 14px;
  background: #f6e2b5;
  color: #3b2a26;
  font-family: inherit;
  font-size: 14px;
  font-weight: 500;
  cursor: pointer;
}
.mv-wants {
  display: flex;
  gap: 6px;
  margin-top: 8px;
  overflow-x: auto;
  touch-action: pan-x;
  scrollbar-width: none;
}
.mv-wants button {
  flex: none;
  max-width: 180px;
  height: 36px;
  padding: 0 14px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  border: 0;
  border-radius: 999px;
  background: rgba(59, 42, 38, 0.07);
  color: #3b2a26;
  font-family: inherit;
  font-size: 13px;
  cursor: pointer;
}
.mv-wants button.on {
  background: #3b2a26;
  color: #fffbf5;
}
.mv-genres {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 8px;
}
.mv-genres button,
.mv-lens button {
  min-height: 46px;
  padding: 6px 4px;
  border: 0;
  border-radius: 14px;
  background: rgba(59, 42, 38, 0.06);
  color: #3b2a26;
  font-family: inherit;
  font-size: 14px;
  cursor: pointer;
}
.mv-genres button {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
}
.mv-genres i {
  flex: none;
  width: 14px;
  height: 14px;
  border-radius: 4px;
}
.mv-genres button.on,
.mv-lens button.on {
  background: #3b2a26;
  color: #fffbf5;
  font-weight: 600;
}
.mv-lens {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 8px;
}
.mv-lens small {
  display: block;
  margin-top: 1px;
  font-size: 12px;
  font-weight: 400;
}
.mv-main {
  width: 100%;
  min-height: 50px;
  border: 0;
  border-radius: 14px;
  background: #e8a33d;
  color: #3b2a26;
  font-family: inherit;
  font-size: 16px;
  font-weight: 700;
  cursor: pointer;
}
.mv-main:disabled {
  opacity: 0.5;
}
.mv-main.is-soft {
  flex: 0 0 34%;
  background: #f6e2b5;
  font-weight: 500;
}
.mv-foot {
  display: flex;
  gap: 8px;
}

/* ===== 票根：左邊撕線、上下兩個缺口 ===== */
.mv-tickets {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.mv-ticket {
  display: flex;
  width: 100%;
  padding: 0;
  border: 0;
  text-align: left;
  color: #3b2a26;
  font-family: inherit;
  cursor: pointer;
  filter: drop-shadow(0 1px 2px rgba(59, 42, 38, 0.22));
}
.mv-ticket {
  background: none;
}
.mv-stub {
  flex: none;
  width: 58px;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 10px 0 0 10px;
  background: var(--c);
  -webkit-mask: radial-gradient(circle 6px at 100% 0, transparent 98%, #000) top / 100% 51% no-repeat, radial-gradient(circle 6px at 100% 100%, transparent 98%, #000) bottom / 100% 51% no-repeat;
  mask: radial-gradient(circle 6px at 100% 0, transparent 98%, #000) top / 100% 51% no-repeat, radial-gradient(circle 6px at 100% 100%, transparent 98%, #000) bottom / 100% 51% no-repeat;
  font-size: 13px;
  font-weight: 700;
}
.mv-info {
  flex: 1;
  min-width: 0;
  padding: 10px 14px;
  border-radius: 0 10px 10px 0;
  border-left: 2px dashed rgba(59, 42, 38, 0.25);
  background: #fff;
  -webkit-mask: radial-gradient(circle 6px at 0 0, transparent 98%, #000) top / 100% 51% no-repeat, radial-gradient(circle 6px at 0 100%, transparent 98%, #000) bottom / 100% 51% no-repeat;
  mask: radial-gradient(circle 6px at 0 0, transparent 98%, #000) top / 100% 51% no-repeat, radial-gradient(circle 6px at 0 100%, transparent 98%, #000) bottom / 100% 51% no-repeat;
}
.mv-info b {
  display: block;
  font-size: 15px;
  overflow-wrap: anywhere;
}
.mv-info small {
  font-size: 12px;
  color: rgba(59, 42, 38, 0.62);
}
.mv-info em {
  display: block;
  margin-top: 4px;
  font-size: 13px;
  font-style: normal;
}
.mv-both {
  display: flex;
  align-items: center;
  gap: 2px;
  margin-top: 4px;
  font-size: 12px;
}
.mv-both > span {
  margin-left: 10px;
}
.mv-both > span:first-child {
  margin-left: 0;
}
.mv-both i,
.mv-rate i {
  display: block;
  width: 12px;
  height: 12px;
  background: #f0a92c;
  clip-path: polygon(50% 0, 63% 34%, 100% 38%, 72% 62%, 82% 100%, 50% 79%, 18% 100%, 28% 62%, 0 38%, 37% 34%);
}
.mv-drop {
  height: 36px;
  padding: 0 4px;
  border: 0;
  background: none;
  color: #b0482f;
  font-family: inherit;
  font-size: 13px;
  text-decoration: underline;
  cursor: pointer;
}

/* ===== 放映中 ===== */
.mv-bar {
  position: absolute;
  left: 50%;
  bottom: var(--ph-bottom);
  width: min(420px, calc(100% - 20px));
  box-sizing: border-box;
  padding: 10px 10px 12px;
  border-radius: 22px;
  background: rgba(31, 24, 40, 0.94);
  color: #fff6e6;
  transform: translateX(-50%);
}
.mv-bar-enter-active,
.mv-bar-leave-active {
  transition: opacity 240ms ease, transform 240ms ease;
}
.mv-bar-enter-from,
.mv-bar-leave-to {
  opacity: 0;
  transform: translate(-50%, 24px);
}
.mv-now {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 0 0 0 8px;
}
.mv-name {
  flex: 1;
  min-width: 0;
}
.mv-name b {
  display: block;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 15px;
}
.mv-name small {
  font-size: 12px;
  color: rgba(255, 246, 230, 0.74);
}
.mv-end {
  flex: none;
  height: 38px;
  padding: 0 14px;
  border: 0;
  border-radius: 999px;
  background: rgba(255, 246, 230, 0.16);
  color: #fff6e6;
  font-family: inherit;
  font-size: 13px;
  cursor: pointer;
}
.mv-prompt {
  margin: 8px 8px 8px;
  font-size: 13px;
  color: rgba(255, 246, 230, 0.8);
}
.mv-prompt.is-on {
  color: #ffd873;
  font-weight: 700;
}
.mv-reacts {
  display: grid;
  grid-template-columns: repeat(5, minmax(0, 1fr));
  gap: 6px;
}
.mv-reacts button {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 5px;
  padding: 9px 0 7px;
  border: 0;
  border-radius: 14px;
  background: rgba(255, 246, 230, 0.1);
  color: #fff6e6;
  font-family: inherit;
  font-size: 12px;
  cursor: pointer;
  transition: transform 80ms ease;
}
.mv-reacts button:active {
  transform: scale(0.94);
}
.mv-reacts button:disabled {
  opacity: 0.45;
}
.mv-reacts button.is-now {
  background: #ffd873;
  color: #3b2a26;
  font-weight: 700;
}
.mv-reacts img,
.mv-fly img {
  width: 27px;
  height: 27px;
  image-rendering: pixelated;
}
.mv-fly {
  position: absolute;
  inset: 0 10px;
  pointer-events: none;
}
.mv-fly img {
  position: absolute;
  top: 40%;
  margin-left: -13px;
  opacity: 0;
  animation: mv-fly 1.3s ease-out;
}
.mv-fly img.hit {
  width: 45px;
  height: 45px;
  margin-left: -22px;
}
@keyframes mv-fly {
  0% {
    opacity: 1;
    transform: translateY(0);
  }
  70% {
    opacity: 1;
  }
  100% {
    opacity: 0;
    transform: translateY(-190px);
  }
}
.mv-ask {
  display: flex;
  align-items: center;
  gap: 8px;
  margin: 10px 0 0 8px;
  font-size: 14px;
}
.mv-ask span {
  flex: 1;
}
.mv-ask button {
  height: 38px;
  padding: 0 14px;
  border: 0;
  border-radius: 999px;
  background: rgba(255, 246, 230, 0.16);
  color: #fff6e6;
  font-family: inherit;
  font-size: 13px;
  cursor: pointer;
}

/* ===== 打分數 ===== */
.mv-rate {
  display: flex;
  align-items: center;
  gap: 12px;
  min-height: 52px;
  padding: 0 4px;
  font-size: 15px;
  font-weight: 600;
}
.mv-rate > span {
  width: 44px;
}
.mv-rate > div {
  display: flex;
}
.mv-rate button,
.mv-rate b {
  width: 46px;
  height: 46px;
  padding: 0;
  border: 0;
  background: none;
  display: flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
}
.mv-rate i {
  width: 32px;
  height: 32px;
  background: #e2d6c4;
}
.mv-rate i.on {
  background: #f0a92c;
}
.mv-rate b {
  cursor: default;
}
.mv-rate b i {
  width: 28px;
  height: 28px;
  animation: mv-star 260ms ease-out both;
}
@keyframes mv-star {
  from {
    opacity: 0;
    transform: scale(1.8);
  }
}
.mv-rate small {
  font-size: 13px;
  font-weight: 400;
  color: rgba(59, 42, 38, 0.62);
}
.mv-his-note {
  margin: 0 4px 12px 60px;
  font-size: 15px;
}
.mv-note {
  width: 100%;
  margin-top: 4px;
}
.mv-check {
  display: flex;
  align-items: center;
  gap: 10px;
  min-height: 48px;
  margin-top: 4px;
  font-size: 14px;
}
.mv-check input {
  width: 20px;
  height: 20px;
  accent-color: #6f935f;
}
@media (prefers-reduced-motion: reduce) {
  .mv-rate b i {
    animation: none;
  }
  .mv-fly img {
    animation-timing-function: steps(2);
  }
}
</style>
