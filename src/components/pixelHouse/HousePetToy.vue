<script setup lang="ts">
/**
 * 跟寵物玩：貓和雪貂是逗貓棒，狗是丟球。放在房間那一條裡面，座標跟牠一樣是房間格子。
 *
 * 逗貓棒：羽毛用彈簧跟著手指晃。牠像真的在打獵：先盯著看，羽毛動一動又停下來最想撲；甩太快只會看著頭轉來轉去，
 * 都不動就膩了。撲到了抱著踢幾下，用力一拉可以搶回來。
 * 丟球：拿起球往上甩，球會彈、會滾；狗衝過去叼回來放在你面前。
 *
 * 省電：只有正在玩的時候才開計時器和 requestAnimationFrame；羽毛和球都停住時就不排下一格。
 */
import { onBeforeUnmount, onMounted, ref } from "vue";
import { ROOM_W, STRIP_ROOMS, type RoomId } from "./houseData";
import { LAYER, zOf } from "./houseDepth";
import type { Block } from "./housePath";
import { pixelSvg } from "./pixelArt";
import { stepBall, throwBall, type Ball } from "./petTouch";
import { stripX } from "./useHouseResident";
import type { HouseCat } from "./useHouseCat";

const props = defineProps<{
  k: HouseCat;
  s: number;
  toHouse: (clientX: number, clientY: number) => { x: number; y: number };
  /** 你面前（這間空著的地板）：球放這裡、撿回來也放這裡 */
  home: { x: number; y: number };
  /** 這間的家具佔了哪些地方：球滾到會彈開 */
  blocks: Block[];
}>();
const emit = defineEmits<{
  (e: "hint", text: string): void;
  /** score = 抓到／撿回來幾次 */
  (e: "end", score: number): void;
}>();

const k = props.k;
const room: RoomId = k.me.room;
const left = STRIP_ROOMS.indexOf(room) * ROOM_W;
const isBall = k.isDog.value;
const name = k.cat.value?.name ?? "牠";
/** 抓到幾次就玩夠了 */
const ENOUGH = 5;
const TICK_MS = 140;
let score = 0;
let over = false;

const u = (n: number) => n * props.s;
const now = () => performance.now();
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

const toyEl = ref<HTMLElement | null>(null);
const shadowEl = ref<HTMLElement | null>(null);
const svgEl = ref<SVGSVGElement | null>(null);
const lineEl = ref<SVGPathElement | null>(null);

const FEATHER = pixelSvg(
  ["....oo...", "...oYyo..", "..oYyyo..", ".oRryyo..", ".oRrryo..", "oBRrro...", "oBbRo....", ".oBbo....", "..oo....."],
  { o: "#3B2A26", Y: "#FBD96B", y: "#F2B63C", R: "#F08A94", r: "#E8627A", B: "#7FC4E8", b: "#4F8DB8" },
);
const BALL_SVG = pixelSvg(["..ooo..", ".oRRRo.", "oRWRRRo", "oRRRRRo", "oRRRrro", ".oRrro.", "..ooo.."], { o: "#3B2A26", R: "#E8627A", r: "#C24A62", W: "#FFFFFF" });
/** 跟狗的格子一樣細 */
const BALL_W = 7 * (6 / 11);

let frame = 0;
let brain: ReturnType<typeof setInterval> | null = null;
let endTimer: ReturnType<typeof setTimeout> | null = null;
let lastT = 0;
const wake = () => {
  if (!frame && !over) {
    lastT = 0;
    frame = requestAnimationFrame(loop);
  }
};
function loop(t: number) {
  frame = 0;
  if (over) return;
  const dt = lastT ? Math.min(0.04, (t - lastT) / 1000) : 1 / 60;
  lastT = t;
  if (isBall ? ballFrame(dt) : wandFrame(dt)) frame = requestAnimationFrame(loop);
}

// ===== 逗貓棒 =====

/** 手指（棒子的尖端）、羽毛，都是房間格子 */
const tip = { x: left + ROOM_W * 0.62, y: 206 };
const toy = { x: tip.x, y: tip.y + 14, vx: 0, vy: 0 };
let held = false;
/** 羽毛最近動得多快（房間格子／秒）、上次動是什麼時候 */
let speed = 0;
let movedAt = now();
/** 被牠抱住的時候羽毛黏在牠身上 */
let caught = 0;
const ROPE = 14;

function wandFrame(dt: number): boolean {
  const pull = caught ? { x: stripX(k.me) + k.facing.value * 4, y: k.me.y - 6 } : { x: tip.x, y: Math.min(272, tip.y + ROPE) };
  const stiff = caught ? 500 : 130;
  const damp = caught ? 34 : 13;
  toy.vx += ((pull.x - toy.x) * stiff - toy.vx * damp) * dt;
  toy.vy += ((pull.y - toy.y) * stiff - toy.vy * damp) * dt;
  toy.x += toy.vx * dt;
  toy.y = Math.min(272, toy.y + toy.vy * dt);
  const v = Math.hypot(toy.vx, toy.vy);
  speed += (v - speed) * Math.min(1, dt * 9);
  if (v > 12) movedAt = now();
  paintWand();
  return v > 0.6 || Math.hypot(pull.x - toy.x, pull.y - toy.y) > 0.4;
}
function paintWand() {
  const el = toyEl.value;
  if (!el) return;
  const tilt = clamp(toy.vx * 0.5, -55, 55);
  el.style.transform = `translate3d(${u(toy.x)}px, ${u(toy.y)}px, 0) translate(-50%, -80%) rotate(${tilt.toFixed(1)}deg)`;
  // 線：從棒子尖端垂下來，鬆的時候彎一點
  const dx = u(toy.x - tip.x);
  const dy = u(toy.y - tip.y) - u(3);
  const slack = Math.max(0, u(ROPE) - Math.hypot(dx, dy)) * 0.6;
  lineEl.value?.setAttribute("d", `M0 0 Q${(dx * 0.5).toFixed(1)} ${(dy * 0.5 + slack).toFixed(1)} ${dx.toFixed(1)} ${dy.toFixed(1)}`);
  if (svgEl.value) svgEl.value.style.transform = `translate3d(${u(tip.x)}px, ${u(tip.y)}px, 0)`;
}

/** 牠落腳的地方：從牠那一側撲過來，嘴巴剛好在羽毛上 */
function under(): { x: number; y: number; high: number } {
  const floor = clamp(toy.y + 1, 162, 272);
  const side = stripX(k.me) < toy.x ? -1 : 1;
  return { x: clamp(toy.x - left + side * 9, 10, ROOM_W - 10), y: floor, high: floor - toy.y };
}

let bored = 0;
let wasQuick = false;
/** 牠的腦袋：每 140 毫秒想一次要幹嘛 */
function hunt() {
  const an = k.anim.value;
  if (!an) return;
  if (caught) {
    // 用力拉就搶回來；不拉就等牠踢完
    if (held && Math.hypot(tip.x - stripX(k.me), tip.y + ROPE - k.me.y) > 46) release();
    return;
  }
  k.lookAt(toy.x, toy.y, 0);
  if (k.busy()) return;
  const t = now();
  const spot = under();
  const dx = toy.x - stripX(k.me);
  const dist = Math.hypot(dx, spot.y - k.me.y);
  const still = t - movedAt;
  if (still > 9000) {
    // 不動的羽毛沒意思：自己舔毛、看別的地方
    if (++bored % 30 === 1) {
      emit("hint", "動一動羽毛，牠才會想撲");
      an.perform(k.kind.value === "cat" ? "groom" : "sniff", t);
      an.then("lookAround");
    }
    return;
  }
  bored = 0;
  // 甩太快：只有頭跟著轉
  if (speed > 210) {
    wasQuick = true;
    k.faceTo(toy.x);
    return;
  }
  if (spot.high > 40) {
    // 太高搆不到：坐著仰頭看；雪貂站起來
    k.faceTo(toy.x);
    if (dist < 40 && Math.random() < 0.12) an.perform(k.kind.value === "ferret" ? "periscope" : "highFive", t);
    else if (dist > 60) k.runTo({ room, x: clamp(spot.x, 10, ROOM_W - 10), y: spot.y }, "trot", () => {});
    return;
  }
  if (dist > 66) {
    // 太遠：先跑近一點，不會一口氣撲到
    const go = 1 - 34 / dist;
    k.runTo({ room, x: k.me.x + (spot.x - k.me.x) * go, y: k.me.y + (spot.y - k.me.y) * go }, speed > 40 ? "run" : "trot", () => {});
    return;
  }
  if (dist < 13 && spot.high < 14) {
    // 就在腳邊：拍一下
    k.faceTo(toy.x);
    if (Math.random() < 0.5) an.perform("nab", t);
    else k.leapTo({ room, x: spot.x, y: spot.y }, landed, false);
    return;
  }
  // 羽毛剛動完停下來，或是慢慢地溜走：蹲低、扭屁股、撲
  const tempting = (still > 180 && still < 2600) || (speed > 8 && speed < 90);
  if (tempting && Math.random() < (wasQuick ? 0.75 : 0.45)) {
    wasQuick = false;
    const reach = Math.min(1, 46 / Math.max(1, dist));
    k.leapTo({ room, x: k.me.x + (spot.x - k.me.x) * reach, y: k.me.y + (spot.y - k.me.y) * reach }, landed, dist > 24 && Math.random() < 0.8);
  } else if (dist > 38 && Math.random() < 0.3) {
    // 壓低身體慢慢靠近
    k.runTo({ room, x: k.me.x + (spot.x - k.me.x) * 0.3, y: k.me.y + (spot.y - k.me.y) * 0.3 }, "walk", () => {});
  } else if (Math.random() < 0.1) an.perform("stalk", t);
  else k.faceTo(toy.x);
}

/** 撲到地上那一刻：羽毛還在爪子附近就抓到了 */
function landed() {
  if (over) return;
  const near = Math.hypot(toy.x - (stripX(k.me) + k.facing.value * 9), (toy.y - (k.me.y - 3)) * 0.8);
  if (near > 14 || toy.y < k.me.y - 26) return;
  const an = k.anim.value;
  if (!an) return;
  score++;
  caught = now();
  k.showFx(score % 2 ? "heart" : "note");
  navigator.vibrate?.(10);
  emit("hint", score >= ENOUGH ? `${name}玩得好開心` : `抓到了！（${score}/${ENOUGH}）拉一下可以搶回來`);
  const ms = an.perform("bunnyKick", now());
  wake();
  endTimer = setTimeout(() => (score >= ENOUGH ? finish() : release()), ms);
}
function release() {
  if (endTimer) clearTimeout(endTimer);
  endTimer = null;
  if (score >= ENOUGH) {
    finish();
    return;
  }
  caught = 0;
  movedAt = now();
  k.anim.value?.want("stand", now());
  wake();
}

// ===== 丟球 =====

const HOME_BALL = { ...props.home };
const ball: Ball = { x: HOME_BALL.x, y: HOME_BALL.y, z: 0, vx: 0, vy: 0, vz: 0 };
let phase: "ready" | "hand" | "fly" | "chase" | "carry" = "ready";
/** 最近幾次手指位置：放手時算甩多快 */
let trail: { x: number; y: number; t: number }[] = [];
let spin = 0;
let waitedAt = now();

function ballFrame(dt: number): boolean {
  if (phase === "carry") return false;
  const going = phase === "hand" ? false : stepBall(ball, dt, props.blocks);
  spin += ball.vx * dt * 22;
  paintBall();
  return going;
}
function paintBall() {
  const el = toyEl.value;
  if (!el) return;
  el.style.opacity = phase === "carry" ? "0" : "1";
  el.style.zIndex = String(phase === "hand" ? LAYER.held : zOf(ball.y));
  el.style.transform = `translate3d(${u(left + ball.x)}px, ${u(ball.y - ball.z)}px, 0) translate(-50%, -100%) rotate(${Math.round(spin / 45) * 45}deg)`;
  const sh = shadowEl.value;
  if (!sh) return;
  const k1 = 1 - Math.min(0.6, ball.z / 90);
  sh.style.opacity = phase === "carry" ? "0" : String(0.5 * k1 + 0.2);
  sh.style.transform = `translate3d(${u(left + ball.x)}px, ${u(ball.y)}px, 0) translate(-50%, -60%) scale(${k1.toFixed(2)})`;
}

/** 球過 sec 秒之後會在哪（先算一遍）：狗追的是球要去的地方，不是現在的地方 */
function ballAt(sec: number): Ball {
  const b = { ...ball };
  for (let t = 0; t < sec && stepBall(b, 1 / 60, props.blocks); t += 1 / 60);
  return b;
}
/** 追球：跑到球要去的地方，還沒追到就再追；夠近、夠低就一口咬住 */
function fetch(tries = 0) {
  if (over) return;
  phase = "chase";
  k.stopLook();
  const dist = Math.hypot(ball.x - k.me.x, ball.y - k.me.y);
  // 先猜跑過去要多久，再看那時候球在哪（猜兩次就很準）
  let to = ballAt(dist / 60 + 0.25);
  to = ballAt(Math.hypot(to.x - k.me.x, to.y - k.me.y) / 60 + 0.25);
  const side = k.me.x < to.x ? -1 : 1;
  const spot = { room, x: clamp(to.x + side * 9, 10, ROOM_W - 10), y: clamp(to.y + 1, 160, 272) };
  k.runTo(spot, Math.hypot(spot.x - k.me.x, spot.y - k.me.y) > 14 ? "run" : "trot", () => grabBall(tries));
}
function grabBall(tries: number) {
  if (over || phase !== "chase") return;
  const an = k.anim.value;
  if (!an) return;
  k.faceTo(left + ball.x);
  const near = Math.hypot(ball.x - k.me.x, ball.y - k.me.y) < 17;
  if (!near) {
    fetch(tries + 1);
    return;
  }
  if (ball.z > 9 && tries < 12) {
    // 還在彈：抬頭盯著，等它掉下來
    k.lookAt(left + ball.x, ball.y - ball.z, 260);
    endTimer = setTimeout(() => grabBall(tries + 1), 90);
    return;
  }
  // 按住了：球不滾了，低頭叼起來
  ball.vx = ball.vy = ball.vz = 0;
  const ms = an.perform("nab", now());
  endTimer = setTimeout(() => {
    phase = "carry";
    an.carrying = true;
    paintBall();
    endTimer = setTimeout(bringBack, 230);
  }, Math.max(0, ms - 230));
}
function bringBack() {
  if (over) return;
  const x = clamp(HOME_BALL.x + (k.me.x > HOME_BALL.x ? 12 : -12), 12, ROOM_W - 12);
  k.runTo({ room, x, y: clamp(HOME_BALL.y, 160, 272) }, "trot", () => {
    const an = k.anim.value;
    if (!an || over) return;
    an.carrying = false;
    score++;
    phase = "ready";
    waitedAt = now();
    // 從嘴巴掉下來，彈一下
    Object.assign(ball, { x: clamp(k.me.x + k.facing.value * 10, 10, ROOM_W - 10), y: clamp(k.me.y + 1, 168, 272), z: 8, vx: k.facing.value * 10, vy: 0, vz: 10 });
    wake();
    k.showFx("heart");
    if (score >= ENOUGH) {
      emit("hint", `${name}玩得好開心`);
      an.perform("pant", now());
      endTimer = setTimeout(finish, 1300);
      return;
    }
    emit("hint", `撿回來了！（${score}/${ENOUGH}）再丟一次`);
    an.perform("playBow", now());
    an.then("bark");
  });
}
/** 等你丟：盯著球，等太久就催一下 */
function begBall() {
  const an = k.anim.value;
  if (!an || phase === "chase" || phase === "carry") return;
  k.lookAt(left + ball.x, ball.y - ball.z, 0);
  if (k.busy()) return;
  k.faceTo(left + ball.x);
  if (now() - waitedAt > 5000) {
    waitedAt = now();
    an.perform(Math.random() < 0.5 ? "playBow" : "hop", now());
    if (Math.random() < 0.5) an.then("bark");
  }
}

// ===== 手指 =====

let pid = -1;
function down(e: PointerEvent) {
  if (pid >= 0 || over) return;
  pid = e.pointerId;
  (e.currentTarget as HTMLElement).setPointerCapture?.(pid);
  if (isBall && phase !== "ready" && phase !== "fly") return;
  held = true;
  if (isBall) {
    phase = "hand";
    trail = [];
    ball.vx = ball.vy = ball.vz = 0;
  }
  move(e);
}
function move(e: PointerEvent) {
  if (e.pointerId !== pid || !held) return;
  const h = props.toHouse(e.clientX, e.clientY);
  if (!isBall) {
    tip.x = clamp(h.x, left + 4, left + ROOM_W - 4);
    tip.y = clamp(h.y - 6, 40, 262);
    wake();
    return;
  }
  trail.push({ x: h.x, y: h.y, t: e.timeStamp });
  if (trail.length > 6) trail.shift();
  const y = clamp(h.y, 60, 266);
  ball.x = clamp(h.x - left, 8, ROOM_W - 8);
  ball.y = clamp(y + 8, 200, 268);
  ball.z = Math.max(0, ball.y - y);
  paintBall();
}
function up(e: PointerEvent) {
  if (e.pointerId !== pid) return;
  pid = -1;
  if (!held) return;
  held = false;
  if (!isBall) return;
  const a = trail[0];
  const b = trail[trail.length - 1];
  const fresh = b && e.timeStamp - b.t < 90;
  const dt = a && b ? Math.max(0.016, (b.t - a.t) / 1000) : 1;
  const vx = fresh ? (b.x - a.x) / dt : 0;
  const vy = fresh ? (b.y - a.y) / dt : 0;
  Object.assign(ball, throwBall(ball.x, ball.y, ball.z, vx, vy));
  waitedAt = now();
  if (Math.hypot(vx, vy) < 60) {
    // 只是放下來，沒有丟：牠歪頭看你
    ball.vz = 0;
    phase = "ready";
    wake();
    return;
  }
  phase = "fly";
  wake();
  // 愣一下才衝出去
  endTimer = setTimeout(() => fetch(), 160);
}

// ===== 開始、結束 =====

function finish() {
  if (over) return;
  over = true;
  stop();
  k.playEnd();
  emit("end", score);
}
function stop() {
  if (frame) cancelAnimationFrame(frame);
  if (brain) clearInterval(brain);
  if (endTimer) clearTimeout(endTimer);
  frame = 0;
  brain = endTimer = null;
}
defineExpose({ finish });

onMounted(() => {
  emit("hint", isBall ? `拿起球往上甩，${name}會去撿` : `按住羽毛拖一拖，停一下，${name}就會撲過來`);
  if (isBall) paintBall();
  else wake();
  brain = setInterval(() => {
    // 被別的事打斷（切到背景、被抱走）：不玩了
    if (k.mode.value !== "play") finish();
    else if (isBall) begBall();
    else hunt();
  }, TICK_MS);
});
onBeforeUnmount(() => {
  if (!over) {
    over = true;
    stop();
    k.playEnd();
  }
});
</script>

<template>
  <!-- 外層不能有 z-index：球要跟家具、寵物排在同一條順序裡（滾到沙發後面就被沙發擋住） -->
  <div class="hpt">
    <div class="hpt-pad" :style="{ zIndex: LAYER.pad }" @pointerdown.stop="down" @pointermove="move" @pointerup="up" @pointercancel="up" @click.stop></div>
    <template v-if="isBall">
      <span ref="shadowEl" class="hpt-shadow" :style="{ zIndex: LAYER.mark, width: `${u(BALL_W)}px`, height: `${u(1.6)}px` }"></span>
      <img ref="toyEl" class="hpt-toy" :src="BALL_SVG" :style="{ width: `${u(BALL_W)}px` }" alt="" draggable="false" />
    </template>
    <template v-else>
      <svg ref="svgEl" class="hpt-line" width="1" height="1" aria-hidden="true">
        <path ref="lineEl" class="hpt-string" fill="none" />
        <path class="hpt-rod-edge" fill="none" :d="`M0 0 L${u(26)} ${u(36)}`" />
        <path class="hpt-rod" fill="none" :d="`M0 0 L${u(26)} ${u(36)}`" />
      </svg>
      <img ref="toyEl" class="hpt-toy hpt-feather" :src="FEATHER" :style="{ width: `${u(9 * (6 / 11) * 1.25)}px` }" alt="" draggable="false" />
    </template>
  </div>
</template>

<style scoped>
.hpt {
  position: absolute;
  inset: 0;
  pointer-events: none;
}

/* 接手指的透明板：整條房間都接（丟球會甩出去） */
.hpt-pad {
  position: absolute;
  inset: 0;
  pointer-events: auto;
  touch-action: none;
  cursor: grab;
}

.hpt-toy,
.hpt-shadow,
.hpt-line {
  position: absolute;
  left: 0;
  top: 0;
  max-width: none;
  pointer-events: none;
  will-change: transform;
}

.hpt-toy {
  transform-origin: 50% 20%;
  image-rendering: crisp-edges;
  image-rendering: pixelated;
}

.hpt-shadow {
  background: rgba(59, 42, 38, 0.5);
  border-radius: 50%;
}

.hpt-line {
  overflow: visible;
}

/* 拿在你手上的：在所有東西前面 */
.hpt-line,
.hpt-feather {
  z-index: 1700;
}

.hpt-string {
  stroke: #fbf7ee;
  stroke-width: 1.5;
}

.hpt-rod-edge {
  stroke: #3b2a26;
  stroke-width: 6;
  stroke-linecap: round;
}

.hpt-rod {
  stroke: #c58a5b;
  stroke-width: 3;
  stroke-linecap: round;
}
</style>
