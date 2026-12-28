/**
 * 躲貓貓：閉上眼睛數三下，牠跑去躲在家具後面（只露出耳朵或尾巴），你滑房間找、點家具。
 * 找不到的時候家具會自己沙沙晃一下、他也可能偷偷告訴你；猜錯太多次牠會忍不住自己跑出來。
 *
 * 躲哪裡照現在的擺設算（houseSpots.ts 的 hideSpots）。提示是一次性的計時器，找到、不玩了就停。
 */
import { computed, onScopeDispose, ref, shallowRef, watch } from "vue";
import { ROOM_NAMES, STRIP_ROOMS, type RoomId } from "./houseData";
import type { HideSpot } from "./houseSpots";
import type { HouseCat } from "./useHouseCat";

/** 數幾下、一下多久 */
const COUNT = 3;
const BEAT_MS = 720;
/** 多久晃一下提示 */
const HINT_MS = 5200;
/** 猜錯幾次牠就自己跑出來 */
export const GIVE_UP = 5;

export interface HideSeekDeps {
  /** 這隻在這間可以躲哪 */
  spots: (k: HouseCat, room: RoomId) => HideSpot[];
  /** 現在在看哪間 */
  viewing: () => RoomId;
  /** 這件家具晃一下 */
  rustle: (room: RoomId, id: string) => void;
  /** 他開口說一句（不在家、在睡就不說） */
  tattle: (text: string) => void;
  /** 玩完了：misses = 猜錯幾次；found = 是你找到的 */
  done: (k: HouseCat, found: boolean, misses: number, spot: HideSpot) => void;
}

/** 挑一個地方：一半機會在現在這間，其他在別間；不要跟上次一樣 */
export function pickHide(all: HideSpot[], here: RoomId, last: string, rand: () => number = Math.random): HideSpot | null {
  const fresh = all.filter((s) => `${s.room}:${s.host}` !== last);
  const pool = fresh.length ? fresh : all;
  const near = pool.filter((s) => s.room === here);
  const far = pool.filter((s) => s.room !== here);
  const from = (near.length && rand() < 0.5) || !far.length ? near : far;
  return from[Math.floor(rand() * from.length)] ?? null;
}

/** 猜錯了說什麼：在別間就說方向，同一間就說好像很近 */
export function missLine(guess: RoomId, spot: RoomId, misses: number): string {
  if (guess === spot) return misses > 2 ? "不在這裡……但是聽得到呼吸聲" : "不在這裡……好像就在附近";
  const dir = STRIP_ROOMS.indexOf(spot) < STRIP_ROOMS.indexOf(guess) ? "左邊" : "右邊";
  return misses > 1 ? `這間沒有，${dir}有沙沙聲` : "這間好安靜，好像不在這裡";
}

export function useHideSeek(deps: HideSeekDeps) {
  const pet = shallowRef<HouseCat | null>(null);
  const stage = ref<"off" | "count" | "seek">("off");
  const count = ref(COUNT);
  const line = ref("");
  const misses = ref(0);
  let spot: HideSpot | null = null;
  let last = "";
  let hints = 0;
  let timer: ReturnType<typeof setTimeout> | null = null;
  const wait = (ms: number, fn: () => void) => {
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => {
      timer = null;
      fn();
    }, ms);
  };
  const stopTimer = () => {
    if (timer) clearTimeout(timer);
    timer = null;
  };

  /** 開始。回傳 false = 現在沒地方躲（家具都搬開了） */
  function start(k: HouseCat): boolean {
    if (stage.value !== "off") return false;
    const all = STRIP_ROOMS.flatMap((r) => deps.spots(k, r));
    const at = pickHide(all, deps.viewing(), last);
    if (!at || !k.playStart()) return false;
    spot = at;
    last = `${at.room}:${at.host}`;
    pet.value = k;
    misses.value = hints = 0;
    count.value = COUNT;
    stage.value = "count";
    line.value = "閉上眼睛，數到三……";
    const beat = () => {
      if (count.value > 1) {
        count.value--;
        wait(BEAT_MS, beat);
        return;
      }
      k.hideAt(at);
      stage.value = "seek";
      line.value = `${k.cat.value?.name ?? "牠"}躲起來了，點你覺得牠躲著的家具`;
      wait(HINT_MS, hint);
    };
    wait(BEAT_MS + 260, beat);
    return true;
  }

  /** 牠忍不住動了一下 */
  function hint() {
    const k = pet.value;
    if (!k || !spot) return;
    hints++;
    if (deps.viewing() === spot.room) {
      deps.rustle(spot.room, spot.host);
      k.fidget();
    } else if (hints === 2) deps.tattle(`牠往${ROOM_NAMES[spot.room]}跑了喔`);
    else {
      const left = STRIP_ROOMS.indexOf(spot.room) < STRIP_ROOMS.indexOf(deps.viewing());
      line.value = `${left ? "左邊" : "右邊"}傳來沙沙聲……`;
    }
    wait(HINT_MS, hint);
  }

  function finish(found: boolean) {
    const k = pet.value;
    const at = spot;
    stopTimer();
    stage.value = "off";
    pet.value = null;
    spot = null;
    if (!k || !at) return;
    k.popOut();
    deps.done(k, found, misses.value, at);
  }

  /** 點了一件家具。onTop = 那件放在哪件上面（點沙發上的抱枕也算點沙發） */
  function guess(room: RoomId, id: string, onTop?: string) {
    if (stage.value !== "seek" || !spot) return;
    if (room === spot.room && (id === spot.host || onTop === spot.host || (id === "window" && spot.host === "curtains"))) {
      finish(true);
      return;
    }
    misses.value++;
    deps.rustle(room, id);
    if (misses.value >= GIVE_UP) {
      finish(false);
      return;
    }
    line.value = missLine(room, spot.room, misses.value);
    wait(HINT_MS, hint);
  }

  /** 直接點到牠露出來的耳朵、尾巴 */
  const spotted = () => stage.value === "seek" && finish(true);
  /** 不玩了 */
  function quit() {
    if (stage.value === "off") return;
    const k = pet.value;
    stopTimer();
    stage.value = "off";
    pet.value = null;
    spot = null;
    k?.popOut();
  }

  // 被別的事打斷（切到背景、被抱走）：不玩了
  watch(
    () => pet.value?.mode.value,
    (m) => {
      if (stage.value === "off" || !m || m === "play") return;
      stopTimer();
      stage.value = "off";
      pet.value = null;
      spot = null;
    },
  );
  onScopeDispose(stopTimer);

  return { pet, stage, count, line, misses, playing: computed(() => stage.value !== "off"), start, guess, spotted, quit };
}
