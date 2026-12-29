<script setup lang="ts">
/**
 * 點廚房的餐桌：記帳。先按金額、再點分類就記好了；預算是一罐餅乾，花掉就少幾片；想存錢就養一隻小豬。
 * 這是使用者自己的錢；小屋的金幣在最後一頁，只是給人看。
 */
import { computed, onBeforeUnmount, reactive, ref, watch } from "vue";
import FoodIcon from "./FoodIcon.vue";
import HouseSheet from "./HouseSheet.vue";
import { byDay, CAT_NAME, CATS, cookiesLeft, cookieSpot, HITS, isFull, monthKey, monthName, press, remark, runsOut, shiftMonth, showMoney, type CatId, type Entry, type Goal } from "./houseLedger";
import type { useHouseLedger } from "./useHouseLedger";

const props = defineProps<{
  open: boolean;
  pronoun: string;
  /** 他在家醒著：會探頭過來看 */
  him: boolean;
  resident: boolean;
  face: { open: string; shut: string | null } | null;
  ledger: ReturnType<typeof useHouseLedger>;
}>();
const emit = defineEmits<{ close: []; smashed: [] }>();
const L = props.ledger;

type Tab = "add" | "month" | "pig" | "coins";
const TABS: { id: Tab; name: string }[] = [
  { id: "add", name: "記一筆" },
  { id: "month", name: "這個月" },
  { id: "pig", name: "存錢筒" },
  { id: "coins", name: "小屋金幣" },
];
const tab = ref<Tab>("add");

// ===== 記一筆 =====
const KEYS = ["7", "8", "9", "4", "5", "6", "1", "2", "3", ".", "0", "back"];
const text = ref("");
const note = ref("");
const day = ref("");
const isoDay = (d: Date) => `${monthKey(d)}-${String(d.getDate()).padStart(2, "0")}`;
const today = ref(isoDay(new Date()));
const amount = computed(() => Number(text.value) || 0);
const last = ref<{ entry: Entry; coins: number; say: string; told: boolean; key: number } | null>(null);
let saving = false;
let slip = 0;
function tapKey(k: string) {
  text.value = press(text.value, k);
}
async function record(cat: CatId) {
  if (!(amount.value > 0) || saving) return;
  saving = true;
  try {
    // 補記前幾天的：時間放中午；今天就是現在
    const at = day.value && day.value !== today.value ? new Date(`${day.value}T12:00:00`).getTime() : Date.now();
    const got = await L.add(amount.value, cat, note.value, at);
    const say = remark(got.entry, { budget: L.meta.value.budget, spend: L.spent.value, hour: new Date().getHours() });
    last.value = { ...got, say: props.him ? say : "", told: false, key: ++slip };
    text.value = "";
    note.value = "";
    day.value = "";
  } catch {
    warn.value = "沒有存進去，再按一次";
  } finally {
    saving = false;
  }
}
const warn = ref("");
async function undo() {
  if (!last.value) return;
  await L.remove(last.value.entry);
  last.value = null;
}
function tellHim() {
  if (!last.value || last.value.told) return;
  L.tell(last.value.entry);
  last.value.told = true;
}

// ----- 餅乾罐 -----
const budget = computed(() => L.meta.value.budget);
const left = computed(() => cookiesLeft(budget.value, L.spent.value));
const rest = computed(() => budget.value - L.spent.value);
const out = computed(() => runsOut(budget.value, L.spent.value, new Date()));
const SPOTS = Array.from({ length: 30 }, (_, i) => cookieSpot(i));
const JAR_K = 1.5;
const setting = ref(false);
const budgetText = ref("");
function openBudget() {
  budgetText.value = budget.value ? String(budget.value) : "";
  setting.value = true;
}
async function saveBudget() {
  await L.setBudget(Number(budgetText.value) || 0);
  setting.value = false;
}

// ===== 這個月 =====
const days = computed(() => byDay(L.entries.value));
const now = computed(() => monthKey(new Date()));
const gone = ref<Entry | null>(null);
let goneTimer: ReturnType<typeof setTimeout> | null = null;
async function drop(e: Entry) {
  await L.remove(e);
  gone.value = e;
  if (goneTimer) clearTimeout(goneTimer);
  goneTimer = setTimeout(() => (gone.value = null), 6000);
}
async function putBack() {
  if (gone.value) await L.restore(gone.value);
  gone.value = null;
}

// ===== 存錢筒 =====
const goal = computed<Goal | null>(() => L.meta.value.goal);
const draft = reactive({ name: "", target: "" });
const put = ref("");
const hits = ref(0);
const smashing = ref(false);
/** 掉進小豬的金幣：每次換一個 key 重播 */
const drops = ref(0);
let smashTimer: ReturnType<typeof setTimeout> | null = null;
async function startGoal() {
  const target = Number(draft.target);
  if (!(target > 0)) return;
  await L.setGoal({ name: draft.name.trim().slice(0, 20), target, saved: 0 });
  draft.name = draft.target = "";
}
async function feed(n: number) {
  if (!n || !goal.value) return;
  if (n > 0) drops.value++;
  await L.save(n);
  put.value = "";
}
function hit() {
  if (!goal.value || !isFull(goal.value) || smashing.value) return;
  hits.value++;
  try {
    navigator.vibrate?.(hits.value >= HITS ? 40 : 14);
  } catch {
    // 不支援震動就算了
  }
  if (hits.value < HITS) return;
  smashing.value = true;
  smashTimer = setTimeout(async () => {
    smashing.value = false;
    hits.value = 0;
    if (await L.smash()) emit("smashed");
  }, 1300);
}
const SHARDS = [
  { n: 1, x: -92, y: -70, r: -80 },
  { n: 2, x: 88, y: -84, r: 110 },
  { n: 3, x: -60, y: 30, r: -40 },
  { n: 1, x: 104, y: 10, r: 150 },
  { n: 2, x: -20, y: -110, r: 60 },
  { n: 3, x: 40, y: 40, r: 200 },
];

watch(tab, (t) => {
  if (t === "month") void L.show(monthKey(new Date()));
  if (t === "coins") void L.loadCoins();
});
watch(
  () => props.open,
  (v) => {
    if (!v) return;
    today.value = isoDay(new Date());
    tab.value = "add";
    text.value = note.value = day.value = warn.value = "";
    last.value = gone.value = null;
    setting.value = false;
    hits.value = 0;
    void L.open();
  },
);
onBeforeUnmount(() => {
  if (goneTimer) clearTimeout(goneTimer);
  if (smashTimer) clearTimeout(smashTimer);
});
const time = (t: number) => new Date(t).toLocaleDateString("zh-TW", { month: "numeric", day: "numeric" });
</script>

<template>
  <HouseSheet :open="open" title="記帳" @close="emit('close')">
    <template #top>
      <div class="lg-tabs" role="tablist">
        <button v-for="t in TABS" :key="t.id" role="tab" :aria-selected="tab === t.id" :class="{ on: tab === t.id }" @click="tab = t.id">{{ t.name }}</button>
      </div>
    </template>

    <!-- ===== 記一筆 ===== -->
    <template v-if="tab === 'add'">
      <div class="lg-head">
        <div class="lg-jar" :style="{ width: `${78 * JAR_K}px`, height: `${86 * JAR_K}px` }" :aria-label="budget ? `餅乾罐剩 ${left} 片` : '還沒設預算'" role="img">
          <FoodIcon name="jar-back" :k="JAR_K" class="lg-layer" />
          <TransitionGroup v-if="budget" name="lg-cookie">
            <FoodIcon v-for="i in left" :key="i" name="cookie" :k="JAR_K" class="lg-one" :style="{ left: `${SPOTS[i - 1].x * JAR_K}px`, top: `${SPOTS[i - 1].y * JAR_K}px` }" />
          </TransitionGroup>
          <FoodIcon name="jar-front" :k="JAR_K" class="lg-layer" />
          <FoodIcon name="jar-lid" :k="JAR_K" class="lg-lid" :class="{ open: !budget }" />
        </div>
        <!-- 剛記好的收據，或是罐子的說明 -->
        <div v-if="last" :key="last.key" class="lg-slip">
          <div class="lg-slip-row"><FoodIcon :name="`c-${last.entry.cat}`" :k="1.5" /><span>{{ last.entry.note || CAT_NAME[last.entry.cat] }}</span><b>{{ last.entry.cat === "income" ? "＋" : "" }}{{ showMoney(last.entry.amount) }}</b></div>
          <p v-if="last.coins" class="lg-slip-coin">今天有記帳　＋{{ last.coins }} 金幣</p>
          <div class="lg-slip-acts">
            <button @click="undo">記錯了</button>
            <button v-if="resident" :disabled="last.told" @click="tellHim">{{ last.told ? "寫進小屋的事了" : `讓${pronoun}知道` }}</button>
          </div>
        </div>
        <form v-else-if="setting" class="lg-rest" @submit.prevent="saveBudget">
          <label>一個月打算花多少<input v-model="budgetText" inputmode="decimal" placeholder="例如 15000" /></label>
          <button class="lg-small is-main">裝滿罐子</button>
        </form>
        <div v-else class="lg-rest">
          <template v-if="budget">
            <span>這個月還有</span>
            <b :class="{ low: rest <= 0 }">{{ showMoney(rest) }}</b>
            <p v-if="rest <= 0">餅乾吃完了</p>
            <p v-else-if="out">照這樣，{{ out }} 號就吃完了</p>
            <p v-else>花了 {{ showMoney(L.spent.value) }}，撐得到月底</p>
          </template>
          <template v-else>
            <span>這個月花了</span>
            <b>{{ showMoney(L.spent.value) }}</b>
            <p>把預算裝成一罐餅乾，花掉就少幾片</p>
          </template>
          <button class="lg-small" @click="openBudget">{{ budget ? "改預算" : "裝一罐" }}</button>
        </div>
      </div>

      <!-- 剛記完：金額那一列先讓他講話，按下一個數字就換回來 -->
      <div v-if="last?.say && face && !text" class="lg-him">
        <span class="lg-face"><img :src="face.open" alt="" /></span>
        <p>{{ last.say }}</p>
      </div>
      <div v-else class="lg-amount">
        <output :class="{ empty: !text }">{{ text || "0" }}</output>
        <input v-model="note" class="lg-note" maxlength="40" placeholder="備註（可以不寫）" aria-label="備註" />
        <label class="lg-date"><span>{{ !day || day === today ? "今天" : `${Number(day.slice(5, 7))}/${Number(day.slice(8))}` }}</span><input v-model="day" type="date" :max="today" aria-label="哪一天" /></label>
      </div>
      <p v-if="warn" class="lg-warn">{{ warn }}</p>
      <div class="lg-cats" :class="{ wait: !(amount > 0) }">
        <button v-for="c in CATS" :key="c.id" :disabled="!(amount > 0)" :class="`is-${c.id}`" @click="record(c.id)">
          <span class="lg-ico"><FoodIcon :name="`c-${c.id}`" :k="2" /></span>{{ c.name }}
        </button>
      </div>
      <div class="lg-keys">
        <button v-for="k in KEYS" :key="k" :aria-label="k === 'back' ? '刪掉一個字' : k" @click="tapKey(k)">{{ k === "back" ? "⌫" : k }}</button>
      </div>
    </template>

    <!-- ===== 這個月 ===== -->
    <template v-else-if="tab === 'month'">
      <div class="lg-nav">
        <button aria-label="上個月" @click="L.show(shiftMonth(L.month.value, -1))">◀</button>
        <b>{{ monthName(L.month.value) }}</b>
        <button aria-label="下個月" :disabled="L.month.value >= now" @click="L.show(shiftMonth(L.month.value, 1))">▶</button>
      </div>
      <p v-if="!L.entries.value.length" class="lg-none">這個月還沒有記帳</p>
      <template v-else>
        <div class="lg-two">
          <div><span>花掉</span><b>{{ showMoney(L.sum.value.spend) }}</b></div>
          <div v-if="L.sum.value.income"><span>收入</span><b>{{ showMoney(L.sum.value.income) }}</b></div>
        </div>
        <ul class="lg-sums">
          <li v-for="c in L.sum.value.cats" :key="c.id"><FoodIcon :name="`c-${c.id}`" :k="1.5" /><span>{{ CAT_NAME[c.id] }}<small>{{ c.n }} 筆</small></span><b>{{ showMoney(c.sum) }}</b></li>
        </ul>
        <section v-for="d in days" :key="d.day" class="lg-day">
          <h3>{{ d.day }}<span v-if="d.spend">{{ showMoney(d.spend) }}</span></h3>
          <ul>
            <li v-for="e in d.items" :key="e.id">
              <FoodIcon :name="`c-${e.cat}`" :k="1.5" />
              <span>{{ e.note || CAT_NAME[e.cat] }}</span>
              <b :class="{ plus: e.cat === 'income' }">{{ e.cat === "income" ? "＋" : "" }}{{ showMoney(e.amount) }}</b>
              <button :aria-label="`刪掉 ${e.note || CAT_NAME[e.cat]}`" @click="drop(e)">×</button>
            </li>
          </ul>
        </section>
      </template>
    </template>

    <!-- ===== 存錢筒 ===== -->
    <template v-else-if="tab === 'pig'">
      <template v-if="goal || smashing">
        <button class="lg-pig" :class="{ full: goal && isFull(goal), bang: smashing }" :aria-label="goal && isFull(goal) ? '敲開小豬' : '小豬'" @click="hit">
          <span :key="hits" class="lg-body" :class="{ hit: hits > 0 && !smashing }">
            <template v-if="!smashing">
              <FoodIcon name="pig" :k="3" />
              <FoodIcon v-if="hits" :name="`pig-crack${Math.min(hits, 2)}`" :k="3" class="lg-layer" />
            </template>
            <template v-else>
              <FoodIcon v-for="(p, i) in SHARDS" :key="i" :name="`pig-shard${p.n}`" :k="3" class="lg-shard" :style="{ '--x': `${p.x}px`, '--y': `${p.y}px`, '--r': `${p.r}deg` }" />
              <FoodIcon v-for="i in 9" :key="`c${i}`" name="c-income" :k="1.5" class="lg-shard" :style="{ '--x': `${(i - 5) * 26}px`, '--y': `${-60 - ((i * 37) % 60)}px`, '--r': `${i * 50}deg` }" />
            </template>
          </span>
          <i v-if="drops && !smashing" :key="`d${drops}`" class="lg-coin"></i>
        </button>
        <template v-if="goal && !smashing">
          <p class="lg-goal"><b>{{ goal.name || "存錢" }}</b>{{ showMoney(goal.saved) }}／{{ showMoney(goal.target) }}</p>
          <p class="lg-hint">{{ isFull(goal) ? `存滿了！點小豬 ${HITS - hits} 下敲開` : `還差 ${showMoney(goal.target - goal.saved)}` }}</p>
          <template v-if="!isFull(goal)">
            <div class="lg-feed">
              <button v-for="n in [100, 500, 1000]" :key="n" @click="feed(n)">放 {{ n }}</button>
            </div>
            <form class="lg-line" @submit.prevent="feed(Number(put))">
              <input v-model="put" inputmode="decimal" placeholder="自己填（負的是拿出來）" aria-label="放多少進去" /><button class="lg-small is-main">放進去</button>
            </form>
          </template>
          <button class="lg-quit" @click="L.setGoal(null)">不存了，收起小豬</button>
        </template>
      </template>
      <form v-else class="lg-form" @submit.prevent="startGoal">
        <FoodIcon name="pig" :k="2" />
        <p>想存錢買什麼？養一隻小豬，存滿了一起敲開。</p>
        <input v-model="draft.name" maxlength="20" placeholder="例如：去看海" aria-label="目標" />
        <input v-model="draft.target" inputmode="decimal" placeholder="要存多少" aria-label="要存多少" />
        <button class="lg-main" :disabled="!(Number(draft.target) > 0)">養一隻小豬</button>
      </form>
    </template>

    <!-- ===== 小屋金幣 ===== -->
    <template v-else>
      <div class="lg-two">
        <div><span>現在有</span><b>{{ showMoney(L.coins.value.balance) }}</b></div>
        <div><span>這個月賺</span><b>{{ showMoney(L.coins.value.earn) }}</b></div>
        <div><span>這個月花</span><b>{{ showMoney(L.coins.value.spend) }}</b></div>
      </div>
      <p v-if="!L.coins.value.list.length" class="lg-none">還沒有金幣的紀錄，打掃、收信都會有</p>
      <ul class="lg-log">
        <li v-for="c in L.coins.value.list" :key="c.id"><small>{{ time(c.at) }}</small><span>{{ c.text }}</span><b :class="{ plus: c.amount > 0 }">{{ c.amount > 0 ? "＋" : "−" }}{{ showMoney(Math.abs(c.amount)) }}</b></li>
      </ul>
    </template>

    <template v-if="gone && tab === 'month'" #foot>
      <div class="lg-undo"><span>刪掉了「{{ gone.note || CAT_NAME[gone.cat] }}」</span><button @click="putBack">放回來</button></div>
    </template>
  </HouseSheet>
</template>

<style scoped>
.lg-tabs {
  display: flex;
  gap: 2px;
  margin: 4px 16px;
  padding: 4px;
  border-radius: 14px;
  background: rgba(59, 42, 38, 0.07);
}
.lg-tabs button {
  flex: 1;
  height: 40px;
  padding: 0;
  border: 0;
  border-radius: 11px;
  background: none;
  color: #3b2a26;
  font-family: inherit;
  font-size: 14px;
  white-space: nowrap;
  cursor: pointer;
}
.lg-tabs button.on {
  background: #fffbf5;
  box-shadow: 0 1px 4px rgba(43, 30, 27, 0.18);
  font-weight: 700;
}

/* ----- 餅乾罐 ----- */
.lg-head {
  display: flex;
  align-items: center;
  gap: 18px;
  min-height: 134px;
}
.lg-jar {
  position: relative;
  flex: none;
}
.lg-layer {
  position: absolute;
  inset: 0;
}
.lg-one {
  position: absolute;
}
.lg-lid {
  position: absolute;
  left: 50%;
  top: 0;
  translate: -50% 0;
}
.lg-lid.open {
  rotate: -9deg;
  translate: -58% -5px;
}
/* 花掉的餅乾：跳出罐子 */
.lg-cookie-leave-active {
  transition: transform 520ms cubic-bezier(0.3, -0.6, 0.7, 1), opacity 520ms ease-in;
}
.lg-cookie-leave-to {
  opacity: 0;
  transform: translate(46px, -34px) rotate(70deg);
}
.lg-cookie-enter-active {
  transition: transform 300ms ease-out, opacity 200ms ease-out;
}
.lg-cookie-enter-from {
  opacity: 0;
  transform: translateY(-40px);
}
.lg-rest {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  font-size: 14px;
}
.lg-rest b {
  font-size: 30px;
  line-height: 1.2;
  font-variant-numeric: tabular-nums;
}
.lg-rest b.low {
  color: #b0382f;
}
.lg-rest p {
  margin: 2px 0 8px;
  line-height: 1.45;
}
.lg-rest label {
  width: 100%;
  margin-bottom: 8px;
}
.lg-small {
  min-height: 40px;
  padding: 0 14px;
  border: 0;
  border-radius: 12px;
  background: #f6e2b5;
  color: #3b2a26;
  font-family: inherit;
  font-size: 14px;
  white-space: nowrap;
  cursor: pointer;
}
.lg-small.is-main {
  background: #e8a33d;
  font-weight: 700;
}
input:not([type="date"]) {
  width: 100%;
  height: 44px;
  box-sizing: border-box;
  padding: 0 14px;
  border: 1px solid rgba(59, 42, 38, 0.2);
  border-radius: 12px;
  background: #fff;
  color: #3b2a26;
  font-family: inherit;
  font-size: 16px;
}
.lg-rest input {
  margin-top: 6px;
}

/* ----- 收據：從上面印出來 ----- */
.lg-slip {
  flex: 1;
  min-width: 0;
  padding: 14px 14px 18px;
  background: #fff;
  box-shadow: 0 0 0 1px rgba(59, 42, 38, 0.12);
  font-size: 14px;
  clip-path: polygon(0 0, 100% 0, 100% calc(100% - 6px), 95% 100%, 90% calc(100% - 6px), 85% 100%, 80% calc(100% - 6px), 75% 100%, 70% calc(100% - 6px), 65% 100%, 60% calc(100% - 6px), 55% 100%, 50% calc(100% - 6px), 45% 100%, 40% calc(100% - 6px), 35% 100%, 30% calc(100% - 6px), 25% 100%, 20% calc(100% - 6px), 15% 100%, 10% calc(100% - 6px), 5% 100%, 0 calc(100% - 6px));
  animation: lg-print 520ms steps(9) both;
}
@keyframes lg-print {
  from {
    transform: translateY(-60px);
    opacity: 0;
  }
  30% {
    opacity: 1;
  }
}
.lg-slip-row {
  display: flex;
  align-items: center;
  gap: 8px;
}
.lg-slip-row span:not(.food-icon) {
  flex: 1;
  min-width: 0;
  overflow-wrap: anywhere;
}
.lg-slip-row b {
  font-size: 20px;
  font-variant-numeric: tabular-nums;
}
.lg-slip-coin {
  margin: 6px 0 0;
  color: #a8461f;
  font-weight: 600;
}
.lg-slip-acts {
  display: flex;
  gap: 6px;
  margin-top: 10px;
}
.lg-slip-acts button {
  flex: 1;
  min-height: 40px;
  padding: 0 6px;
  border: 0;
  border-radius: 10px;
  background: #f4ede3;
  color: #3b2a26;
  font-family: inherit;
  font-size: 13px;
  cursor: pointer;
}
.lg-slip-acts button:disabled {
  background: #dcebd0;
}
.lg-him {
  display: flex;
  align-items: center;
  gap: 10px;
  height: 44px;
  margin: 12px 0 10px;
}
.lg-face {
  position: relative;
  flex: none;
  width: 44px;
  height: 44px;
  border-radius: 14px;
  background: #d3eee4;
  overflow: hidden;
}
.lg-face img {
  position: absolute;
  left: 50%;
  top: 0;
  width: 50px;
  height: 82px;
  margin-left: -25px;
  image-rendering: pixelated;
}
.lg-him p {
  margin: 0;
  padding: 9px 14px;
  border-radius: 14px 14px 14px 4px;
  background: #f4ede3;
  font-size: 15px;
}

/* ----- 金額、分類、數字鍵 ----- */
.lg-amount {
  display: grid;
  grid-template-columns: 1fr 1.1fr auto;
  align-items: center;
  gap: 8px;
  margin: 12px 0 10px;
}
.lg-amount output {
  overflow: hidden;
  font-size: 34px;
  font-weight: 700;
  line-height: 44px;
  font-variant-numeric: tabular-nums;
}
.lg-amount output.empty {
  color: rgba(59, 42, 38, 0.3);
}
.lg-note {
  min-width: 0;
}
.lg-date {
  position: relative;
  display: flex;
  align-items: center;
  height: 44px;
  padding: 0 14px;
  border-radius: 12px;
  background: #f6e2b5;
  font-size: 14px;
  white-space: nowrap;
}
.lg-date input {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  opacity: 0;
}
.lg-warn {
  margin: 0 0 8px;
  color: #b0382f;
  font-size: 14px;
}
.lg-cats {
  display: grid;
  grid-template-columns: repeat(5, 1fr);
  gap: 6px;
}
.lg-cats button {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
  min-height: 66px;
  padding: 6px 0 7px;
  border: 0;
  border-radius: 14px;
  background: #f6efe4;
  color: #3b2a26;
  font-family: inherit;
  font-size: 12px;
  white-space: nowrap;
  cursor: pointer;
}
.lg-ico {
  height: 36px;
  display: flex;
  align-items: center;
}
.lg-cats .is-income {
  background: #dcebd0;
}
.lg-cats.wait button {
  opacity: 0.5;
}
.lg-cats button:not(:disabled):active {
  transform: scale(0.94);
  background: #f3d08e;
}
.lg-keys {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 6px;
  margin-top: 10px;
}
.lg-keys button {
  height: 48px;
  border: 0;
  border-radius: 12px;
  background: #f0e7da;
  color: #3b2a26;
  font-family: inherit;
  font-size: 20px;
  font-weight: 600;
  touch-action: manipulation;
  cursor: pointer;
}
.lg-keys button:active {
  background: #dccfbd;
}

/* ----- 這個月、金幣 ----- */
.lg-nav {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 14px;
}
.lg-nav button {
  width: 44px;
  height: 44px;
  border: 0;
  border-radius: 50%;
  background: #f0e7da;
  color: #3b2a26;
  font-size: 14px;
  cursor: pointer;
}
.lg-nav button:disabled {
  opacity: 0.35;
}
.lg-none {
  padding: 32px 0;
  text-align: center;
  font-size: 14px;
}
.lg-two {
  display: flex;
  gap: 24px;
  margin: 10px 4px 14px;
}
.lg-two span {
  display: block;
  font-size: 13px;
}
.lg-two b {
  font-size: 24px;
  font-variant-numeric: tabular-nums;
}
.lg-sums,
.lg-day ul,
.lg-log {
  list-style: none;
  margin: 0;
  padding: 0;
}
.lg-sums {
  padding: 4px 14px;
  border-radius: 16px;
  background: #f6efe4;
}
.lg-sums li,
.lg-day li,
.lg-log li {
  display: flex;
  align-items: center;
  gap: 12px;
  min-height: 44px;
  font-size: 15px;
}
.lg-sums li > span:not(.food-icon),
.lg-day li > span:not(.food-icon),
.lg-log li > span {
  flex: 1;
  min-width: 0;
  overflow-wrap: anywhere;
}
.lg-sums b,
.lg-day b,
.lg-log b {
  font-variant-numeric: tabular-nums;
}
.lg-sums small {
  margin-left: 8px;
  font-size: 12px;
  color: rgba(59, 42, 38, 0.65);
}
.lg-sums .food-icon,
.lg-day .food-icon {
  margin: 0 auto;
}
.lg-day h3 {
  display: flex;
  justify-content: space-between;
  margin: 18px 4px 2px;
  font-size: 14px;
}
.lg-day h3 span {
  font-weight: 500;
}
.lg-day li {
  padding-left: 4px;
  border-bottom: 1px solid rgba(59, 42, 38, 0.08);
}
.lg-day li button {
  width: 44px;
  height: 44px;
  margin-right: -10px;
  border: 0;
  background: none;
  color: rgba(59, 42, 38, 0.55);
  font-size: 18px;
  cursor: pointer;
}
b.plus {
  color: #40702f;
}
.lg-log small {
  flex: none;
  width: 42px;
  font-size: 13px;
  color: rgba(59, 42, 38, 0.65);
}
.lg-log li {
  border-bottom: 1px solid rgba(59, 42, 38, 0.08);
  font-size: 14px;
}
.lg-undo {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 14px;
}
.lg-undo button {
  min-height: 44px;
  padding: 0 18px;
  border: 0;
  border-radius: 12px;
  background: #f6e2b5;
  color: #3b2a26;
  font-family: inherit;
  font-size: 14px;
  font-weight: 700;
}

/* ----- 存錢筒 ----- */
.lg-pig {
  position: relative;
  display: block;
  margin: 14px auto 4px;
  padding: 26px 10px 0;
  border: 0;
  background: none;
  -webkit-tap-highlight-color: transparent;
}
.lg-body {
  position: relative;
  display: block;
  width: 204px;
  height: 162px;
}
.lg-pig.full {
  cursor: pointer;
}
.lg-pig.full .lg-body {
  animation: lg-full 900ms ease-in-out 3;
}
@keyframes lg-full {
  50% {
    transform: scale(1.04) rotate(-1.5deg);
  }
}
.lg-pig .lg-body.hit {
  animation: lg-hit 240ms steps(4) 1;
}
@keyframes lg-hit {
  25% {
    transform: translateX(-7px) rotate(-3deg);
  }
  75% {
    transform: translateX(6px) rotate(3deg);
  }
}
.lg-shard {
  position: absolute;
  left: 82px;
  top: 64px;
  animation: lg-burst 1.2s cubic-bezier(0.15, 0.7, 0.4, 1) both;
}
@keyframes lg-burst {
  60% {
    opacity: 1;
  }
  100% {
    opacity: 0;
    transform: translate(var(--x), calc(var(--y) + 60px)) rotate(var(--r));
  }
}
.lg-coin {
  position: absolute;
  left: 92px;
  top: -6px;
  width: 21px;
  height: 21px;
  border: 3px solid #5b3a29;
  border-radius: 50%;
  background: #f4c965;
  animation: lg-drop 480ms cubic-bezier(0.5, 0, 0.9, 0.7) both;
}
@keyframes lg-drop {
  0% {
    opacity: 0;
    transform: translateY(-26px);
  }
  25% {
    opacity: 1;
  }
  85% {
    opacity: 1;
    transform: translateY(46px) scaleX(0.4);
  }
  100% {
    opacity: 0;
    transform: translateY(54px) scaleX(0.4);
  }
}
.lg-goal {
  margin: 10px 0 0;
  text-align: center;
  font-size: 18px;
  font-variant-numeric: tabular-nums;
}
.lg-goal b {
  margin-right: 12px;
}
.lg-hint {
  margin: 2px 0 14px;
  text-align: center;
  font-size: 14px;
}
.lg-feed {
  display: flex;
  gap: 8px;
  margin-bottom: 8px;
}
.lg-feed button {
  flex: 1;
  min-height: 46px;
  border: 0;
  border-radius: 14px;
  background: #f6e2b5;
  color: #3b2a26;
  font-family: inherit;
  font-size: 15px;
  font-weight: 600;
  cursor: pointer;
}
.lg-line {
  display: flex;
  gap: 8px;
}
.lg-line button {
  flex: none;
  min-height: 44px;
}
.lg-quit {
  display: block;
  min-height: 44px;
  margin: 10px auto 0;
  border: 0;
  background: none;
  color: rgba(59, 42, 38, 0.7);
  font-family: inherit;
  font-size: 13px;
  text-decoration: underline;
  cursor: pointer;
}
.lg-form {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 10px;
  padding-top: 10px;
}
.lg-form p {
  margin: 0;
  font-size: 14px;
}
.lg-main {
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
.lg-main:disabled {
  opacity: 0.5;
}
@media (prefers-reduced-motion: reduce) {
  .lg-slip,
  .lg-coin,
  .lg-pig.full .lg-body,
  .lg-pig .lg-body.hit {
    animation: none;
  }
  .lg-coin {
    display: none;
  }
  .lg-cookie-leave-active,
  .lg-cookie-enter-active {
    transition: opacity 150ms;
  }
  .lg-cookie-leave-to,
  .lg-cookie-enter-from {
    transform: none;
  }
}
</style>
