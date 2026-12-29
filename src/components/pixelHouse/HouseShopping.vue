<script setup lang="ts">
/**
 * 購物清單：一張便條紙。上面是你自己要買的（真的去超市用），下面是小屋做菜的食材，可以叫他去買或叫外送。
 * 他翻完冰箱想到什麼也會寫上來。
 */
import { computed, ref } from "vue";
import FoodIcon from "./FoodIcon.vue";
import HouseSheet from "./HouseSheet.vue";
import { foodToBuy, ING, ING_IDS, SHOP_TEXT_MAX, stockCost, stockCount, type IngId, type KitchenState } from "./houseKitchen";

const props = defineProps<{
  open: boolean;
  kitchen: KitchenState;
  pronoun: string;
  /** 他現在可以出門 */
  canGo: boolean;
  now: number;
}>();
const emit = defineEmits<{
  close: [];
  add: [text: string];
  food: [id: IngId];
  toggle: [id: string];
  count: [id: string, n: number];
  remove: [id: string];
  "clear-done": [];
  buy: [him: boolean];
  cook: [];
}>();

const text = ref("");
function add() {
  if (!text.value.trim()) return;
  emit("add", text.value);
  text.value = "";
}
const own = computed(() => props.kitchen.list.filter((i) => !i.food).sort((a, b) => Number(a.done) - Number(b.done)));
const foods = computed(() => props.kitchen.list.filter((i) => i.food && !i.done));
const buying = computed(() => foodToBuy(props.kitchen.list));
const count = computed(() => stockCount(buying.value));
const tripLeft = computed(() => (props.kitchen.trip ? Math.max(1, Math.ceil((props.kitchen.trip.until - props.now) / 60_000)) : 0));
</script>

<template>
  <HouseSheet :open="open" title="購物清單" :note="tripLeft ? `${pronoun}出門買菜了，大約 ${tripLeft} 分鐘後回來` : undefined" @close="emit('close')">
    <div class="sp-paper">
      <h3>要買的東西</h3>
      <ul>
        <li v-for="i in own" :key="i.id" class="sp-line" :class="{ 'is-done': i.done }">
          <button class="sp-check" role="checkbox" :aria-checked="i.done" :aria-label="i.text" @click="emit('toggle', i.id)"><i></i></button>
          <span class="sp-text">{{ i.text }}</span>
          <span v-if="i.byHim" class="sp-him">{{ pronoun }}寫的</span>
          <button class="sp-x" :aria-label="`刪掉${i.text}`" @click="emit('remove', i.id)">×</button>
        </li>
      </ul>
      <form class="sp-add" @submit.prevent="add">
        <input v-model="text" :maxlength="SHOP_TEXT_MAX" placeholder="寫一樣要買的" aria-label="寫一樣要買的" enterkeyhint="done" />
        <button type="submit" :disabled="!text.trim()">加上去</button>
      </form>
      <button v-if="own.some((i) => i.done)" class="sp-clear" @click="emit('clear-done')">擦掉買好的</button>
    </div>

    <h3 class="sp-sub">小屋做菜的食材</h3>
    <ul v-if="foods.length" class="sp-foods">
      <li v-for="i in foods" :key="i.id">
        <FoodIcon :name="`i-${i.food}`" :k="1.75" />
        <span class="sp-text">{{ i.text }}</span>
        <span class="sp-price">{{ ING[i.food!].price * i.n }} 金幣</span>
        <span class="sp-n">
          <button :aria-label="`少一份${i.text}`" @click="emit('count', i.id, i.n - 1)">−</button>
          <b>{{ i.n }}</b>
          <button :aria-label="`多一份${i.text}`" @click="emit('count', i.id, i.n + 1)">＋</button>
        </span>
      </li>
    </ul>
    <p v-else class="sp-empty">點下面冰箱裡的食材，就會寫進清單。</p>

    <h3 class="sp-sub">冰箱裡有什麼</h3>
    <div class="sp-fridge">
      <button v-for="id in ING_IDS" :key="id" :class="{ 'is-none': !kitchen.stock[id] }" :aria-label="`${ING[id].name}，有 ${kitchen.stock[id] ?? 0} 份，點了寫進清單`" @click="emit('food', id)">
        <FoodIcon :name="`i-${id}`" :k="2" />
        <span>{{ ING[id].name }}</span>
        <b>{{ kitchen.stock[id] ?? 0 }}</b>
      </button>
    </div>

    <template #foot>
      <div v-if="count" class="sp-foot">
        <button class="sp-buy" :disabled="!canGo" @click="emit('buy', true)">
          叫{{ pronoun }}去買　{{ stockCost(buying) }} 金幣<small>{{ canGo ? "大約 5 分鐘後回來" : `${pronoun}現在不能出門` }}</small>
        </button>
        <button class="sp-buy is-fast" @click="emit('buy', false)">叫外送　{{ stockCost(buying, true) }} 金幣<small>馬上到</small></button>
      </div>
      <button v-else class="sp-buy is-fast is-wide" @click="emit('cook')">去做菜</button>
    </template>
  </HouseSheet>
</template>

<style scoped>
ul {
  list-style: none;
  margin: 0;
  padding: 0;
}
/* 便條紙：橫線、左邊一條紅線 */
.sp-paper {
  position: relative;
  padding: 14px 14px 14px 34px;
  border-radius: 6px 6px 14px 14px;
  background: #fff6d2;
  box-shadow: 0 1px 4px rgba(59, 42, 38, 0.18);
}
.sp-paper::before {
  content: "";
  position: absolute;
  left: 24px;
  top: 0;
  bottom: 0;
  width: 1px;
  background: #eaa79b;
}
.sp-paper h3,
.sp-sub {
  margin: 0 0 4px;
  font-size: 14px;
  font-weight: 700;
}
.sp-sub {
  margin: 20px 4px 8px;
}
.sp-line {
  display: flex;
  align-items: center;
  gap: 8px;
  min-height: 42px;
  border-bottom: 1px solid #ecd9a2;
  font-size: 15px;
}
.sp-text {
  flex: 1;
  min-width: 0;
  overflow-wrap: anywhere;
}
.sp-line.is-done .sp-text {
  text-decoration: line-through;
  color: rgba(59, 42, 38, 0.5);
}
.sp-check {
  flex: none;
  width: 34px;
  height: 40px;
  margin-left: -6px;
  padding: 0;
  border: 0;
  background: none;
  cursor: pointer;
}
.sp-check i {
  display: block;
  width: 18px;
  height: 18px;
  margin: auto;
  box-sizing: border-box;
  border: 2px solid #5b3a29;
  border-radius: 4px;
  background: #fffdf4;
}
.is-done .sp-check i {
  background: #6f935f;
  box-shadow: inset 0 0 0 2px #fffdf4;
}
.sp-him {
  flex: none;
  padding: 2px 8px;
  border-radius: 999px;
  background: #f9cdc6;
  font-size: 11px;
  font-weight: 600;
}
.sp-x {
  flex: none;
  width: 34px;
  height: 40px;
  border: 0;
  background: none;
  color: rgba(59, 42, 38, 0.55);
  font-size: 18px;
  cursor: pointer;
}
.sp-add {
  display: flex;
  gap: 8px;
  margin-top: 10px;
}
.sp-add input {
  flex: 1;
  min-width: 0;
  height: 42px;
  box-sizing: border-box;
  padding: 0 12px;
  border: 1px solid #dcc58a;
  border-radius: 10px;
  background: #fffdf4;
  color: #3b2a26;
  font-family: inherit;
  /* 16px 以下 iPhone 會自動放大 */
  font-size: 16px;
  user-select: text;
  -webkit-user-select: text;
}
.sp-add button {
  flex: none;
  padding: 0 14px;
  border: 0;
  border-radius: 10px;
  background: #e8a33d;
  color: #3b2a26;
  font-family: inherit;
  font-size: 14px;
  font-weight: 600;
  cursor: pointer;
}
.sp-add button:disabled {
  opacity: 0.45;
}
.sp-clear {
  height: 36px;
  margin-top: 6px;
  padding: 0;
  border: 0;
  background: none;
  color: #8a5a2b;
  font-family: inherit;
  font-size: 13px;
  text-decoration: underline;
  cursor: pointer;
}
.sp-foods {
  border-radius: 16px;
  background: #fff;
  box-shadow: 0 1px 3px rgba(59, 42, 38, 0.1);
}
.sp-foods li {
  display: flex;
  align-items: center;
  gap: 10px;
  min-height: 50px;
  padding: 0 8px 0 12px;
  border-bottom: 1px solid rgba(59, 42, 38, 0.08);
  font-size: 15px;
}
.sp-foods li:last-child {
  border-bottom: 0;
}
.sp-price {
  font-size: 12px;
  color: rgba(59, 42, 38, 0.6);
  font-variant-numeric: tabular-nums;
}
.sp-n {
  display: flex;
  align-items: center;
}
.sp-n b {
  min-width: 18px;
  text-align: center;
  font-variant-numeric: tabular-nums;
}
.sp-n button {
  width: 38px;
  height: 44px;
  padding: 0;
  border: 0;
  background: none;
  color: #3b2a26;
  font-size: 18px;
  cursor: pointer;
}
.sp-empty {
  margin: 0 4px;
  font-size: 13px;
  color: rgba(59, 42, 38, 0.62);
}
.sp-fridge {
  display: grid;
  grid-template-columns: repeat(5, minmax(0, 1fr));
  gap: 6px;
}
.sp-fridge button {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 2px;
  padding: 8px 0 6px;
  border: 0;
  border-radius: 12px;
  background: #e6f6ef;
  color: #3b2a26;
  font-family: inherit;
  font-size: 12px;
  cursor: pointer;
}
.sp-fridge button.is-none {
  background: rgba(59, 42, 38, 0.05);
}
.sp-fridge button.is-none .food-icon {
  opacity: 0.4;
}
.sp-fridge b {
  position: absolute;
  right: 5px;
  top: 4px;
  font-size: 12px;
  font-variant-numeric: tabular-nums;
}
.sp-foot {
  display: flex;
  gap: 8px;
}
.sp-buy {
  flex: 1;
  min-height: 52px;
  border: 0;
  border-radius: 14px;
  background: #e8a33d;
  color: #3b2a26;
  font-family: inherit;
  font-size: 14px;
  font-weight: 600;
  cursor: pointer;
}
.sp-buy small {
  display: block;
  margin-top: 2px;
  font-size: 12px;
  font-weight: 400;
}
.sp-buy.is-fast {
  background: #f6e2b5;
}
.sp-buy.is-wide {
  width: 100%;
}
.sp-buy:disabled {
  opacity: 0.5;
}
</style>
