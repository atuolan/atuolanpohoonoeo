/**
 * 小屋裡的他：自己決定做什麼、走過去、做一陣子再換下一件。
 * 跟真實狀態連動：在睡就去床上睡、在忙就坐電腦前、出門或約會就不在家。
 */
import { onUnmounted, reactive, ref, type Ref } from "vue";
import { ACTS, ROOM_W, STRIP_ROOMS, WALK_SPEED, type ActDef, type RoomId, type Scene } from "./houseData";
import { useDepth } from "./houseDepth";
import { actSpot, dwellMs, pickAct, type Leg, type ResidentStatus, type Spot } from "./houseLogic";
import { planRoute, type Block } from "./housePath";

type Pos = { x: number; y: number };

export interface ResidentDeps {
  scene: Ref<Scene>;
  status: Ref<ResidentStatus>;
  /** 少走動：每件事做久一點 */
  calm: Ref<boolean>;
  /** 房間 → 家具現在的位置 */
  current: (room: RoomId) => Record<string, Pos>;
  /** 房間 → 家具預設的位置 */
  defaults: (room: RoomId) => Record<string, Pos>;
  /** 這間不能踩的地方（家具佔的那幾塊） */
  blocks: (room: RoomId) => Block[];
  /** 這間的東西腳底在哪幾列：走路踩過時換前後 */
  lines: (room: RoomId) => number[];
  /** 這件家具排在第幾列（坐在上面的時候跟它一樣） */
  depthOf: (room: RoomId, id: string) => number | undefined;
  /** ACTS 以外的動作（打掃某一處髒污）：站哪、什麼姿勢 */
  extraAct?: (key: string) => ActDef | undefined;
  /** 你交代他一直做的事（哄睡）：真實狀態沒有指定時照這個，沒有就回傳 null */
  hold?: () => string | null;
  /** 挑下一件事之前先問：要不要去做 ACTS 以外的事（回傳動作的 key；不做回傳 null） */
  pickExtra?: (current: string, room: RoomId) => string | null;
}

/** 真實狀態要他做的事：睡覺去床上、忙碌坐電腦前 */
function forcedAct(status: ResidentStatus): string | null {
  if (status === "sleep") return "sleep";
  if (status === "busy") return "pc";
  return null;
}

export function useHouseResident(deps: ResidentDeps) {
  const me = reactive<Spot>({ room: "living", x: 47, y: 252 });
  const act = ref<string>("sofa");
  const walking = ref(false);
  const facing = ref<1 | -1>(1);
  /** 這一段路走多久（毫秒）；0 = 直接出現 */
  const moveMs = ref(0);
  /** 走路時往哪間 */
  const heading = ref<RoomId>("living");
  const home = ref(false);
  /** 這趟會走到別間（同一間裡走動時是 false） */
  const crossing = ref(false);
  /** 排前後用的腳的位置：走路時踩過別的東西的底線那一刻才換 */
  const depth = useDepth(me.y);

  let nextTimer: ReturnType<typeof setTimeout> | null = null;
  let legTimer: ReturnType<typeof setTimeout> | null = null;
  let dead = false;

  /** 現在一定要做的事：真實狀態優先，再來是你交代的 */
  const wanted = (status: ResidentStatus = deps.status.value) => forcedAct(status) ?? deps.hold?.() ?? null;

  const dwell = (key: string) => dwellMs(key, Math.random, deps.calm.value);

  function clearTimers() {
    if (nextTimer) clearTimeout(nextTimer);
    if (legTimer) clearTimeout(legTimer);
    nextTimer = legTimer = null;
  }

  function spotOf(key: string): Spot {
    const a = ACTS[key] ?? deps.extraAct?.(key);
    // 不認得的動作（那處髒污不見了）：留在原地
    if (!a) return { ...me };
    return actSpot(a, deps.current(a.room), deps.defaults(a.room));
  }

  /** 做這件事時坐在哪件家具上面：排在那件的前面 */
  function seatDepth(key: string): number {
    const a = ACTS[key];
    return (a?.on && deps.depthOf(a.room, a.on)) || 0;
  }
  /** 直接出現在某個地方 */
  function put(spot: Spot, key: string) {
    Object.assign(me, spot);
    depth.set(Math.max(me.y, seatDepth(key)));
  }

  function schedule(ms: number) {
    if (nextTimer) clearTimeout(nextTimer);
    nextTimer = setTimeout(() => {
      if (dead) return;
      const forced = wanted();
      if (forced && forced === act.value && !walking.value) {
        // 一直在睡／在忙：原地繼續
        schedule(dwell(forced));
        return;
      }
      // 沒有被指定要做什麼的時候，可能先去做家事
      goTo(forced ?? deps.pickExtra?.(act.value, me.room) ?? pickAct(deps.scene.value, act.value, me.room));
    }, ms);
  }

  function goTo(key: string) {
    clearTimers();
    const target = spotOf(key);
    const legs = planRoute({ ...me }, target, deps.blocks);
    // 從沙發上站起來、坐進沙發的那一小段都算在沙發前面
    const from = seatDepth(act.value);
    const to = seatDepth(key);
    act.value = key;
    crossing.value = target.room !== me.room;
    heading.value = target.room;
    walking.value = true;
    runLegs(legs, from, to, () => {
      walking.value = false;
      moveMs.value = 0;
      depth.set(Math.max(me.y, to));
      schedule(dwell(key));
    });
  }

  function runLegs(legs: Leg[], from: number, to: number, done: () => void) {
    if (dead) return;
    const [leg, ...rest] = legs;
    if (!leg) {
      done();
      return;
    }
    // 跨房間時隔壁的邊上是同一個點，換算成同一條橫條上的距離
    const dx = stripX(leg) - stripX(me);
    const dy = leg.y - me.y;
    const dist = Math.hypot(dx, dy);
    if (dist < 1) {
      Object.assign(me, { room: leg.room, x: leg.x, y: leg.y });
      runLegs(rest, from, to, done);
      return;
    }
    const ms = Math.round((dist / WALK_SPEED) * 1000);
    moveMs.value = ms;
    if (Math.abs(dx) > 2) facing.value = dx > 0 ? 1 : -1;
    depth.run(Math.max(me.y, from), Math.max(leg.y, rest.length ? 0 : to), ms, "linear", deps.lines(leg.room));
    Object.assign(me, { room: leg.room, x: leg.x, y: leg.y });
    legTimer = setTimeout(() => runLegs(rest, 0, to, done), ms);
  }

  /** 開始（或回到家）：真實狀態有指定就先做那件，不然隨機挑一件，直接站到那裡 */
  function start(fromDoor = false) {
    clearTimers();
    home.value = true;
    const first = wanted() ?? pickAct(deps.scene.value, null, null);
    if (fromDoor) {
      // 出門回來：從客廳大門走進來
      put(spotOf("door"), "door");
      moveMs.value = 0;
      act.value = "door";
      goTo(first);
      return;
    }
    moveMs.value = 0;
    put(spotOf(first), first);
    act.value = first;
    walking.value = false;
    schedule(dwell(first));
  }

  /** 出門（暫離、約會）：不在家 */
  function leave() {
    clearTimers();
    home.value = false;
    walking.value = false;
  }

  let paused = false;

  /** 畫面看不到了（App 切到背景、螢幕關掉）：停下來，不在背景繼續走 */
  function pause() {
    if (paused || !home.value) return;
    paused = true;
    clearTimers();
    if (walking.value) {
      // 走到一半：直接站到要去的地方
      put(spotOf(act.value), act.value);
      moveMs.value = 0;
      walking.value = false;
    }
  }

  /** 畫面回來了：真實狀態有指定就過去，不然繼續做原本的事 */
  function resume() {
    if (!paused) return;
    paused = false;
    if (!home.value) return;
    const forced = wanted();
    if (forced && forced !== act.value) goTo(forced);
    else schedule(dwell(act.value));
  }

  /** 狀態變了：要睡、要忙就馬上過去；出門就離開；回來就從大門進來 */
  function onStatusChange(next: ResidentStatus, prev: ResidentStatus | undefined) {
    // 停著的時候不動，回來時 resume 會照最新的狀態走
    if (paused && next !== "away" && next !== "date" && home.value) return;
    if (next === "away" || next === "date") {
      leave();
      return;
    }
    if (!home.value) {
      start(prev === "away" || prev === "date");
      return;
    }
    const forced = wanted(next);
    if (forced && forced !== act.value) goTo(forced);
    else if (!forced && (prev === "sleep" || prev === "busy")) goTo(pickAct(deps.scene.value, act.value, me.room));
  }

  /** 使用者叫他去做一件事。不在家、真實狀態有指定（在睡、在忙）時不去，回傳 false */
  function ask(key: string): boolean {
    if (!home.value || forcedAct(deps.status.value)) return false;
    goTo(key);
    return true;
  }

  /** 不做現在這件了，換一件（叫他起床） */
  function moveOn() {
    if (!home.value) return;
    goTo(wanted() ?? pickAct(deps.scene.value, act.value, me.room));
  }

  onUnmounted(() => {
    dead = true;
    clearTimers();
  });

  return { me, act, walking, facing, moveMs, heading, home, crossing, depth: depth.depth, start, pause, resume, leave, onStatusChange, ask, moveOn };
}

/** 橫條上的 x（房間格子）：第幾間 × 一間的寬度 + 房間裡的 x */
export function stripX(p: { room: RoomId; x: number }): number {
  return STRIP_ROOMS.indexOf(p.room) * ROOM_W + p.x;
}
