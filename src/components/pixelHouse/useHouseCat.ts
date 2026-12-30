/**
 * 小屋裡會走的一隻寵物（貓、狗、雪貂）：自己決定做什麼、走過去、待一陣子再換；餓了去碗那邊吃、想上廁所時頭上冒驚嘆號、
 * 生病時趴著、去醫院或散步時不在家。被摸、被抱、被叫、玩玩具時照使用者的意思來，結束後再回去過自己的日子。
 * 牠的數值和家裡的用品在 usePetHome（好幾隻共用）；身體怎麼動在 petAnim（這裡只說「坐著」「走路」「打呵欠」）。
 *
 * 省電：一次只有一個一次性的計時器（40～90 秒才換一件事），移動交給 CSS 補間；
 * 數值照時間差算，不用計時器扣；畫面切到背景時 pause() 全停。
 */
import { computed, onScopeDispose, reactive, ref, shallowRef, watch, type Ref } from "vue";
import {
  awayUntil,
  catDwellMs,
  catLevels,
  catListless,
  rollCatGift,
  CAT_ACTS,
  CAT_GIFT_DAILY_LIMIT,
  CAT_FOLLOW,
  CAT_FOLLOW_LABEL,
  CAT_RUB,
  CAT_RUB_LABEL,
  CAT_WANDER,
  CLOTHES_ACT,
  CAT_WANDER_LABEL,
  pickWanderSpot,
  hungryBelow,
  pickCatFind,
  pickCatAct,
  type CatCare,
  type CatState,
  type CatStatKey,
} from "./houseCat";
import { ROOM_W, STRIP_ROOMS, type RoomId, type Scene } from "./houseData";
import { countDaily, dailyLeft, loadHouseLifeState, rollDay, saveHouseLifeState } from "./houseLife";
import { useDepth } from "./houseDepth";
import { clampWalkable, followAnchor, type Spot } from "./houseLogic";
import { nearestFree, planRoute, WALK_TOP, type Block } from "./housePath";
import { groundBy, openSpot, supportAt, supportOf, type HideSpot, type PlacedItem } from "./houseSpots";
import { PetAnimator, type Posture, type Region } from "./petAnim/animator";
import { clipMs, JUMP_DOWN, JUMP_UP, LEAP, type ClipName, type Gait, type Kind } from "./petAnim/clips";
import { rigOf, traitsOf, type RiggedSpecies } from "./petAnim";
import { walkerArt } from "./petArt";
import { DOG_BOWL_SPOT, FERRET_BOWL_SPOT, LITTER_SPOT, PAD_SPOT, SPECIES_INFO } from "./petHome";
import { BELLY_AFFINITY, comeChance, newSession, stroke, type PetSession, type TrickId } from "./petMood";
import { chooseGait, EASE_CSS, GAIT_SPEED, paceRoute, routeLength, segSpot, type PetLeg, type Seg } from "./petMove";
import type { PetHomeStore } from "./usePetHome";
import { stripX } from "./useHouseResident";
import { earnCoins } from "./wardrobeShop";

type Pos = { x: number; y: number };
/** 要去的地方；on = 在哪件家具上面 */
type Aim = Spot & { on?: string };
export type CatFx = "heart" | "bubble" | "note" | "annoyed";

const FX_MS = 1600;
const VOICE_MS = 1100;
/** 想上廁所：頭上冒驚嘆號等多久（點了牠之後再多給這麼久，讓你滑到浴室點貓砂盆） */
export const URGE_MS = 15_000;
/** 自己躲起來（沙發後面、窗簾後面）：只露出耳朵，點到牠會跳出來 */
const HIDE_ACT = "hide";
/** 換一件事的時候，貓和雪貂有多少機會躲起來 */
const HIDE_CHANCE = 0.09;
/** 地上有脫下來的衣服時，貓和雪貂有多少機會去窩在上面 */
const NEST_CHANCE = 0.2;
/** 站在貓砂盆上的位置（腳） */
const LITTER_ACT = "litter";
/** 想上廁所：原地等 */
const URGE_ACT = "urge";
/** 換一件事的時候，有多少機會先去找家裡另一隻玩 */
const MEET_CHANCE = 0.22;
/** 這麼久沒人理牠：小動作放慢（省電） */
const QUIET_AFTER_MS = 60_000;

export type HouseCat = ReturnType<typeof useHouseCat>;

/** 一起睡的時候往左右錯開幾格（房間格子） */
const SLEEP_NUDGE = [0, -13, 13];
const BED_NUDGE = [0, -13, -26];

const VOICES: Record<Kind, Partial<Record<ClipName, string>>> = {
  cat: { meow: "喵～", sneeze: "啾！" },
  dog: { bark: "汪汪！", sneeze: "啾！" },
  ferret: { warDance: "咕咕咕", sneeze: "啾！" },
};

/** 親密度到這裡算熟：點牠會冒愛心 */
const TAP_CLOSE = 30;
/** 被吵醒抬頭看多久，沒事就繼續睡 */
const PEEK_MS = 5000;
/** 點牠一下：做什麼、叫什麼 */
const TAP_ACTS: Record<Kind, Record<"close" | "shy", [ClipName, string][]>> = {
  cat: {
    close: [["meow", "喵～"], ["slowBlink", "喵嗚"], ["tilt", "喵？"], ["swish", "嗯喵"]],
    shy: [["earFlick", "…？"], ["meow", "喵。"], ["lookAround", "幹嘛"]],
  },
  dog: {
    close: [["bark", "汪汪！"], ["pant", "哈、哈"], ["tilt", "嗚？"]],
    shy: [["tilt", "嗚？"], ["bark", "汪？"]],
  },
  ferret: {
    close: [["tilt", "咕咕"], ["earFlick", "咕！"], ["periscope", "咕？"]],
    shy: [["earFlick", "咕？"], ["tilt", "…？"]],
  },
};
const TAP_SAY = {
  weak: "嗚…",
  eating: "嚼嚼",
  sleepy: "…嗯？",
  up: { cat: "喵啊～", dog: "汪嗚～", ferret: "咕啊～" } as Record<Kind, string>,
};

export function useHouseCat(
  catId: Ref<string | null>,
  store: PetHomeStore,
  deps: {
    scene: Ref<Scene>;
    calm: Ref<boolean>;
    current: (room: RoomId) => Record<string, Pos>;
    defaults: (room: RoomId) => Record<string, Pos>;
    /** 這間的家具（現在的位置和前後）、走路要繞開的地方、東西腳底在哪幾列（踩過時換前後） */
    items: (room: RoomId) => PlacedItem[];
    blocks: (room: RoomId) => Block[];
    lines: (room: RoomId) => number[];
    /** 他在家嗎、在睡覺嗎、現在站哪 */
    residentHome: Ref<boolean>;
    residentAsleep: Ref<boolean>;
    residentSpot: () => Spot;
    /** 他站的位置變了就會變（他每走一段變一次）：「跟著他走」時重新找路 */
    residentKey: Ref<string>;
    /** 這間現在在畫面上嗎（想上廁所的小遊戲只在看得到的時候玩） */
    inView: (room: RoomId) => boolean;
    /** 還沒拿到的、只有貓會叼回來的小擺件 */
    unownedFinds: () => { id: string; name: string }[];
    /** 這間現在有哪些地方躲得住 */
    hides: (room: RoomId, kind: Kind, w: number, h: number) => HideSpot[];
    /** 拿到一件（擺出來） */
    grantFind: (id: string) => void;
    notify: (text: string) => void;
    /** 家裡會走的寵物（打招呼、追逐用） */
    pack?: () => HouseCat[];
    /** 走了一段路／半路停下來（踩過地上的水會留下濕腳印） */
    tread?: (who: string, from: Spot, seg: Seg) => void;
    halted?: (who: string) => void;
    /** 地上有沒有一堆脫下來的衣服可以窩（貓最愛），在哪；有別隻窩著就沒有 */
    nest?: () => Spot | null;
  },
  /** 第幾格（0～2）：大家一起睡同一個地方時錯開一點，不會疊成一隻 */
  slot = 0,
) {
  const cat = computed<CatState | undefined>(() => (catId.value ? store.catById(catId.value) : undefined));
  const kind = computed<Kind>(() => (cat.value?.species as Kind) ?? "cat");
  const me = reactive<Spot>({ room: "living", x: 30, y: 192 });
  const act = ref("sit-living");
  const walking = ref(false);
  const facing = ref<1 | -1>(1);
  const moveMs = ref(0);
  const moveEase = ref("linear");
  /** 使用者正在：抱著牠、跟牠玩（這時牠不會自己跑去做別的事） */
  const mode = ref<"free" | "held" | "play">("free");
  /** 腳離地多高（房間格子）：被抱著、掉下來的時候影子留在地上 */
  const lift = ref(0);
  /** 摸、洗、逗的時候頭上冒的東西 */
  const fx = ref<CatFx | null>(null);
  const fxKey = ref(0);
  /** 叫了一聲（喵、汪） */
  const voice = ref("");
  /** 數值（牠換一件事、照顧完時重算；不是每秒算） */
  const levels = ref<Record<CatStatKey, number>>({ food: 0, clean: 0, mood: 0 });
  /** 想上廁所（頭上冒驚嘆號）、已經點過牠（等你點貓砂盆） */
  const urge = ref(false);
  const picked = ref(false);
  /** 在醫院（不在家） */
  const away = ref(false);
  /** 睡著了（頭上冒 zZ） */
  const asleep = ref(false);
  /** 在哪件家具上面（沙發、床、窗台）；null = 在地上 */
  const on = ref<string | null>(null);
  /** 走路、跳的途中排在第幾列 */
  const tween = useDepth(me.y);
  const itemOf = (room: RoomId, id: string) => deps.items(room).find((i) => i.id === id);
  /** 排前後用的那一列：在家具上面就跟著那件，不然看腳踩在哪 */
  const depth = computed(() => {
    const it = on.value && !walking.value ? itemOf(me.room, on.value) : undefined;
    return it ? it.depth === -1 ? me.y : it.depth : tween.depth.value;
  });
  /** 在很高的地方（窗台、冰箱上） */
  const upHigh = () => !!on.value && !!supportOf(me.room, on.value)?.high;
  const isCat = () => kind.value === "cat";
  /** 站到某個地方（不走過去） */
  function put(at: Aim) {
    Object.assign(me, { room: at.room, x: at.x, y: at.y });
    on.value = at.on ?? null;
    tween.set(me.y);
  }
  /** 正在走的這一段從哪出發（走出畫面時還看得到，要繼續畫） */
  const leaving = shallowRef<Spot | null>(null);

  let nextTimer: ReturnType<typeof setTimeout> | null = null;
  let legTimer: ReturnType<typeof setTimeout> | null = null;
  let fxTimer: ReturnType<typeof setTimeout> | null = null;
  let voiceTimer: ReturnType<typeof setTimeout> | null = null;
  let lookTimer: ReturnType<typeof setTimeout> | null = null;
  let urgeTimer: ReturnType<typeof setTimeout> | null = null;
  let awayTimer: ReturnType<typeof setTimeout> | null = null;
  let paused = false;
  let started = false;
  let dead = false;
  /** 到處逛這一趟要去哪（挑到「到處逛」時決定） */
  let wanderTo: Spot | null = null;
  /** 躲在哪（自己躲的、玩躲貓貓） */
  let hideTo: HideSpot | null = null;
  /** 正躲著 */
  const hiding = computed(() => act.value === HIDE_ACT && !walking.value);
  /** 上次有人理牠是什麼時候 */
  let touchedAt = -1e9;

  const now = () => performance.now();

  // ===== 身體 =====

  const anim = shallowRef<PetAnimator | null>(null);
  /** 畫面那邊登記的：有新動作時叫它馬上畫，不等排好的時間 */
  let waker: (() => void) | null = null;
  const poke = () => waker?.();
  const setWaker = (fn: (() => void) | null) => (waker = fn);

  /** 一格多大（房間格子）：圖的速度跟房間的速度換算用 */
  const cell = computed(() => {
    const a = walkerArt(cat.value?.species ?? "cat", cat.value?.color);
    return a.w / a.art.sit[0].length;
  });

  function refreshLevels() {
    if (cat.value) levels.value = catLevels(cat.value, Date.now());
    tuneMood();
  }

  const sick = computed(() => !!cat.value?.sickSince);
  const isDog = computed(() => cat.value?.species === "dog");
  /** 出門散步中（不是在醫院） */
  const onWalk = computed(() => !!cat.value && cat.value.outUntil > cat.value.vetUntil);
  const listless = computed(() => !!cat.value && catListless(levels.value, sick.value));

  /** 數值、個性、時間 → 動作的脾氣（尾巴搖多快、會不會打呵欠） */
  function tuneMood() {
    const an = anim.value;
    const c = cat.value;
    if (!an || !c) return;
    const base = levels.value.mood / 100;
    const extra = (c.personality === "playful" ? 0.12 : c.personality === "lazy" ? -0.12 : 0) + (now() - touchedAt < 12_000 ? 0.25 : 0);
    an.mood = {
      joy: listless.value ? 0 : Math.min(1, Math.max(0, base * 0.8 + extra)),
      sleepy: (deps.scene.value === "night" ? 0.7 : 0.15) + (c.personality === "lazy" ? 0.25 : 0),
      hungry: levels.value.food < hungryBelow(c.species),
      listless: listless.value,
    };
    an.slow = (deps.calm.value ? 2 : 1) * (now() - touchedAt > QUIET_AFTER_MS ? 1.6 : 1);
  }

  function face(dir: 1 | -1) {
    facing.value = dir;
    anim.value?.face(dir, now());
    poke();
  }
  /** 轉過去看某個地方（橫條上的 x） */
  function faceTo(x: number) {
    const dx = x - stripX(me);
    if (Math.abs(dx) > 3) face(dx > 0 ? 1 : -1);
  }

  /** 眼睛看著某個地方一下子（ms 後就不看了；0 = 一直看） */
  function lookAt(x: number, y: number, ms = 1600) {
    const an = anim.value;
    if (!an || paused) return;
    an.look = { x: Math.min(1, Math.max(-1, (x - stripX(me)) / 42)), y: Math.min(1, Math.max(-1, (y - (me.y - 13)) / 30)) };
    if (lookTimer) clearTimeout(lookTimer);
    lookTimer = null;
    if (ms) lookTimer = setTimeout(stopLook, ms);
    poke();
  }
  function stopLook() {
    if (lookTimer) clearTimeout(lookTimer);
    lookTimer = null;
    if (anim.value) anim.value.look = null;
  }

  /** 窗外有東西飛過：醒著、沒在忙的抬頭看；在窗台上的貓看到鳥會「喀喀喀」 */
  let chirpedAt = -1e9;
  function watchBird(x: number, y: number, bird: boolean) {
    const an = anim.value;
    if (!an || !ready() || walking.value || listless.value || an.posture === "sleep" || an.posture === "eat" || an.touch) return;
    lookAt(x, y, 900);
    if (!bird || !isCat() || !upHigh() || now() - chirpedAt < 20_000) return;
    chirpedAt = now();
    faceTo(x);
    an.perform("swish", now());
    say("喀喀喀");
  }

  function say(text: string) {
    voice.value = text;
    fxKey.value++;
    if (voiceTimer) clearTimeout(voiceTimer);
    voiceTimer = setTimeout(() => {
      voiceTimer = null;
      voice.value = "";
    }, VOICE_MS);
  }

  /** 這件事平常是什麼姿勢 */
  function restPosture(key: string): Posture {
    if (key === "eat") return "eat";
    if (cat.value && listless.value) return "loaf";
    return CAT_ACTS[key]?.pose === "sleep" ? "sleep" : "sit";
  }

  /** 到了：開始做這件事的樣子。回傳表演要多久（毫秒），沒有特別的就是 0 */
  function perform(key: string): number {
    const an = anim.value;
    if (!an) return 0;
    const t = now();
    an.fun = false;
    asleep.value = false;
    poke();
    const act0 = CAT_ACTS[key];
    if (key === "eat") {
      // 頭要朝著碗（碗在右邊）
      face(1);
      an.want("eat", t);
      return 0;
    }
    if (key === LITTER_ACT) {
      an.perform(isDog.value ? "sniff" : "dig", t);
      an.then("squat");
      return an.then("dig");
    }
    if (listless.value) {
      an.want("loaf", t);
      return 0;
    }
    if (key === URGE_ACT) {
      if (kind.value !== "ferret") an.perform(isDog.value ? "bark" : "meow", t);
      return an.settle([["stand", 1]], t);
    }
    if (key === CAT_RUB) {
      faceTo(stripX(deps.residentSpot()));
      an.perform("rub", t);
      const ms = an.then("rub");
      legTimer = setTimeout(() => {
        an.settle([["sit", 3], ["stand", 1]], now());
        const r = deps.residentSpot();
        lookAt(stripX(r), r.y - 60, 5000);
      }, ms);
      return ms;
    }
    if (key === HIDE_ACT) {
      an.settle([["sit", 1]], t);
      return 0;
    }
    if (act0?.pose === "sleep") {
      const ms = an.want("sleep", t);
      legTimer = setTimeout(() => (asleep.value = true), ms);
      return 0;
    }
    if (act0?.hop) {
      an.fun = true;
      an.want("stand", t);
      return 0;
    }
    // 窗台、冰箱上很窄：坐著或趴著；地上：坐、趴、站起來聞聞、心情好會翻肚子
    const list: [Posture, number][] = [["sit", 4], ["loaf", 2]];
    if (!upHigh()) {
      list.push(["stand", 1]);
      if (levels.value.mood > 70) list.push(["belly", 0.8]);
    }
    an.settle(list, t);
    return 0;
  }

  // ===== 移動 =====

  /** 正在走的這一段（從哪、什麼時候開始）：走到一半被叫停時算得出現在在哪 */
  let seg: { from: Spot; s: Seg; at: number } | null = null;
  /** 這一趟的編號：換一趟就加一，前一趟還沒到的計時器就作廢 */
  let trip = 0;

  function clearTimers() {
    trip++;
    for (const t of [nextTimer, legTimer, urgeTimer]) if (t) clearTimeout(t);
    nextTimer = legTimer = urgeTimer = null;
  }

  /** 現在眼睛看到牠在哪 */
  function spotNow(): Spot {
    if (!seg) return { ...me };
    return segSpot(seg.from, seg.s, now() - seg.at);
  }

  /** 原地停下來（正在跳的話讓牠跳完，直接算到了） */
  function halt() {
    clearTimers();
    if (seg) deps.halted?.(catId.value ?? "");
    if (seg && !seg.s.jump) Object.assign(me, spotNow());
    seg = null;
    tween.set(me.y);
    moveMs.value = 0;
    leaving.value = null;
    walking.value = false;
    asleep.value = false;
    if (anim.value?.posture === "move") anim.value.want("stand", now());
    poke();
  }

  function move(s: Seg) {
    seg = { from: { ...me }, s, at: now() };
    const host = on.value ? itemOf(me.room, on.value)?.depth : undefined;
    if (s.jump) {
      // 跳起來的時候在兩頭比較前面的那一列；落地之後再照落腳的地方排
      const to = s.on ? itemOf(s.to.room, s.on)?.depth : undefined;
      tween.set(Math.max(me.y, s.to.y, host ?? 0, to ?? 0));
      on.value = s.on ?? null;
    } else if (host !== undefined) tween.set(host === -1 ? me.y : host);
    else tween.run(me.y, s.to.y, s.ms, s.ease, deps.lines(s.to.room));
    leaving.value = seg.from;
    deps.tread?.(catId.value ?? "", seg.from, s);
    moveMs.value = s.ms;
    moveEase.value = EASE_CSS[s.ease];
    Object.assign(me, s.to);
  }

  /** 走一趟：先站起來、轉身，再加速、等速、減速 */
  function travel(legs: PetLeg[], opts: { eager?: boolean; gait?: Gait }, done: () => void) {
    if (dead) return;
    const an = anim.value;
    const id = ++trip;
    const k = kind.value;
    const gait = opts.gait ?? chooseGait(k, routeLength(me, legs), { eager: opts.eager, tired: listless.value });
    const segs = paceRoute({ ...me }, legs, GAIT_SPEED[k][gait]);
    asleep.value = false;
    const end = legs[legs.length - 1];
    const finish = () => {
      seg = null;
      leaving.value = null;
      moveMs.value = 0;
      if (end) Object.assign(me, { room: end.room, x: end.x, y: end.y });
      tween.set(me.y);
      walking.value = false;
      if (an?.posture === "move") an.want("stand", now());
      poke();
      done();
    };
    if (!segs.length) {
      finish();
      return;
    }
    walking.value = true;
    const wait = (ms: number, fn: () => void) => {
      legTimer = setTimeout(() => {
        legTimer = null;
        if (id === trip && !dead) fn();
      }, ms);
    };
    const go = (i: number) => {
      const s = segs[i];
      if (!s) {
        finish();
        return;
      }
      if (Math.abs(s.dx) > 2) face(s.dx > 0 ? 1 : -1);
      if (s.jump) {
        const J = s.jump === "up" ? JUMP_UP : JUMP_DOWN;
        const name = s.jump === "up" ? "jumpUp" : "jumpDown";
        const total = an?.perform(name, now()) ?? 0;
        const after = an && total ? clipMs(an.clips[name]) - J.lead : J.fly;
        poke();
        wait(Math.max(0, total - after), () => {
          move(s);
          wait(after, () => go(i + 1));
        });
        return;
      }
      if (an) {
        an.gait = gait;
        an.want("move", now());
        an.setSpeed(s.v0 / cell.value, s.v1 / cell.value, s.ms, now());
      }
      move(s);
      poke();
      wait(s.ms, () => go(i + 1));
    };
    const lead = an && an.posture !== "move" ? an.want("stand", now()) : 0;
    poke();
    if (lead) wait(lead, () => go(0));
    else go(0);
  }

  /** 地上的一個位置：那裡放了家具、會被前面的家具擋住，就換到旁邊看得到的地方 */
  function open(at: Spot): Spot {
    const a = walkerArt(cat.value?.species ?? "cat", cat.value?.color);
    return openSpot(at.room, at, a.w, a.h, deps.items(at.room), deps.blocks(at.room));
  }
  /** 想去的地方在家具裡面：上得去就跳上去，不然到旁邊 */
  function aim(at: Spot): Aim {
    const free = nearestFree(at.room, at, deps.blocks(at.room));
    if (free.x === at.x && free.y === at.y) return at;
    const up = supportAt(at.room, at.x, at.y, deps.items(at.room), isCat());
    return up ? { room: at.room, x: up.x, y: up.y, on: up.id } : free;
  }

  /** 這件事在哪：固定的照設計稿（家具搬了跟著走）；蹭他是他現在站的地方旁邊 */
  function spotOf(key: string): Aim {
    if (key === CAT_RUB || key === CAT_FOLLOW) {
      const r = deps.residentSpot();
      const side = r.x > ROOM_W / 2 ? -14 : 14;
      return open({ room: r.room, x: Math.min(Math.max(r.x + side, 10), ROOM_W - 10), y: Math.min(r.y + 3, 276) });
    }
    if (key === LITTER_ACT) {
      if (isDog.value) return { room: PAD_SPOT.room, x: PAD_SPOT.x + 8, y: PAD_SPOT.y + 5 };
      return { room: LITTER_SPOT.room, x: LITTER_SPOT.x + 9, y: LITTER_SPOT.y + 5 };
    }
    if (key === URGE_ACT) return { ...me };
    if (key === CLOTHES_ACT) return deps.nest?.() ?? { ...me };
    if (key === HIDE_ACT) return hideTo ? { room: hideTo.room, x: hideTo.x, y: hideTo.y, on: hideTo.on } : { ...me };
    if (key === CAT_WANDER) return wanderTo ? open(wanderTo) : { ...me };
    // 狗碗在貓碗右邊：站在碗後面一點，頭朝右低下去埋進碗裡（畫面那邊在牠前面再疊一個碗）
    if (key === "eat" && isDog.value) return { room: DOG_BOWL_SPOT.room, x: DOG_BOWL_SPOT.x, y: DOG_BOWL_SPOT.y + 4 };
    // 雪貂的碗在貓碗左邊
    if (key === "eat" && cat.value?.species === "ferret") return { room: FERRET_BOWL_SPOT.room, x: FERRET_BOWL_SPOT.x - 6, y: FERRET_BOWL_SPOT.y + 7 };
    const a = CAT_ACTS[key];
    if (!a) return { ...me };
    const p = followAnchor([a.x, a.y], a.anchor, deps.current(a.room), deps.defaults(a.room));
    // 床的右邊是床尾：往左排（不然第三隻會掉到床外面）
    const nudges = key === "nap-bed" ? BED_NUDGE : SLEEP_NUDGE;
    const nudge = a.pose === "sleep" ? nudges[slot % nudges.length] : 0;
    const at = { room: a.room, x: Math.min(Math.max(p.x + nudge, 10), ROOM_W - 10), y: p.y };
    return a.on && itemOf(a.room, a.on) ? { ...at, on: a.on } : open(at);
  }

  function pickNext(): string {
    refreshLevels();
    const c = cat.value;
    // 餓了、碗裡有飯：去吃（貓一天大約 4 頓、狗 2 頓）
    if (c && levels.value.food < hungryBelow(c.species) && store.home.value.stock[SPECIES_INFO[c.species].food] > 0 && act.value !== "eat") return "eat";
    if (kind.value !== "dog" && !listless.value && deps.scene.value !== "night" && act.value !== HIDE_ACT && Math.random() < HIDE_CHANCE) {
      const list = hides(me.room);
      hideTo = list[Math.floor(Math.random() * list.length)] ?? null;
      if (hideTo) return HIDE_ACT;
    }
    if (kind.value !== "dog" && !listless.value && act.value !== CLOTHES_ACT && deps.nest?.() && Math.random() < NEST_CHANCE) return CLOTHES_ACT;
    const next = pickCatAct({
      scene: deps.scene.value,
      current: act.value,
      residentAsleep: deps.residentAsleep.value && !sick.value,
      residentHome: deps.residentHome.value,
      listless: listless.value,
      personality: c?.personality,
      species: c?.species,
    });
    if (next === CAT_WANDER) wanderTo = pickWanderSpot(me.room);
    return next;
  }

  const hides = (room: RoomId) => {
    const a = walkerArt(cat.value?.species ?? "cat", cat.value?.color);
    return deps.hides(room, kind.value, a.w, a.h);
  };

  function dwell(key: string) {
    return catDwellMs(key, Math.random, deps.calm.value, cat.value?.species);
  }

  function schedule(ms: number) {
    if (nextTimer) clearTimeout(nextTimer);
    nextTimer = setTimeout(tick, ms);
  }

  /** 換一件事的時間到了 */
  function tick() {
    nextTimer = null;
    const c = cat.value;
    if (dead || !c || paused || mode.value !== "free") return;
    store.liveTick();
    if (checkAway()) return;
    // 該上廁所了：看得到牠就玩小遊戲，看不到就照訓練度自己決定
    if (Date.now() >= c.toiletAt) {
      if (deps.inView(me.room)) {
        startUrge();
        return;
      }
      afterToilet(store.toilet(c.id, false).result, false);
    }
    // 他在睡、牠已經在床上：繼續睡
    if (deps.residentAsleep.value && act.value === "nap-bed" && !walking.value) {
      schedule(dwell(act.value));
      return;
    }
    void maybeGift();
    refreshLevels();
    if (!deps.residentAsleep.value && !listless.value && Math.random() < MEET_CHANCE && meet()) return;
    // 心情好的時候偶爾突然衝刺
    goTo(pickNext(), undefined, { eager: !deps.calm.value && levels.value.mood > 60 && Math.random() < (c.personality === "playful" ? 0.3 : 0.12) });
  }

  /** 從現在的位置到這件事的路 */
  const routeTo = (key: string): PetLeg[] => routeSpot(spotOf(key));
  /** 在家具上面就先跳下來，繞開家具走過去；要去的地方在家具上面就走到它前面再跳上去 */
  function routeSpot(target: Aim): PetLeg[] {
    const legs: PetLeg[] = [];
    let from: Spot = { ...me };
    if (on.value) {
      if (target.on === on.value && target.room === me.room) return [{ room: target.room, x: target.x, y: target.y }];
      const it = itemOf(me.room, on.value);
      from = it ? groundBy(me.room, it, me.x, deps.blocks(me.room)) : nearestFree(me.room, me, deps.blocks(me.room));
      legs.push({ ...from, jump: "down" });
    }
    const up = target.on ? itemOf(target.room, target.on) : undefined;
    if (!up) return [...legs, ...planRoute(from, { room: target.room, x: target.x, y: target.y }, deps.blocks)];
    const below = groundBy(target.room, up, target.x, deps.blocks(target.room));
    return [...legs, ...planRoute(from, below, deps.blocks), { room: target.room, x: target.x, y: target.y, jump: "up", on: target.on }];
  }

  function goTo(key: string, onArrive?: () => void, opts: { eager?: boolean } = {}) {
    // 走到一半改主意：從現在看到的位置出發
    if (walking.value) halt();
    else clearTimers();
    act.value = key;
    travel(routeTo(key), opts, () => {
      if (key === "eat") {
        if (cat.value) store.eat(cat.value.id);
        refreshLevels();
      }
      const show = perform(key);
      onArrive?.();
      if (key === LITTER_ACT) {
        // 上完廁所：貓常常會突然暴衝
        nextTimer = setTimeout(() => {
          nextTimer = null;
          if (paused || dead) return;
          if (kind.value !== "dog" && !listless.value && !deps.calm.value && Math.random() < 0.6) {
            wanderTo = pickWanderSpot(me.room);
            goTo(CAT_WANDER, undefined, { eager: true });
          } else goTo(pickNext());
        }, show + 200);
        return;
      }
      schedule(show + dwell(key));
    });
  }

  // ===== 去醫院、出門散步 =====

  /** 不在家（在醫院、散步）：先不出現，回家的時間到了再開始。回傳 true = 不在家 */
  function checkAway(): boolean {
    const c = cat.value;
    const t = Date.now();
    if (!c || awayUntil(c) <= t) {
      away.value = false;
      return false;
    }
    clearTimers();
    seg = null;
    urge.value = picked.value = false;
    mode.value = "free";
    lift.value = 0;
    away.value = true;
    walking.value = false;
    if (awayTimer) clearTimeout(awayTimer);
    const walk = onWalk.value;
    awayTimer = setTimeout(() => {
      awayTimer = null;
      away.value = false;
      if (!paused && !dead) {
        // 從大門回來
        put({ room: "living", x: 112, y: 162 });
        moveMs.value = 0;
        anim.value?.set("stand", -1);
        facing.value = -1;
        deps.notify(walk ? `${cat.value?.name ?? "牠"}散步回來了` : `${cat.value?.name ?? "牠"}從醫院回來了`);
        goTo(pickNext());
      }
    }, awayUntil(c) - t);
    return true;
  }

  watch(
    () => (cat.value ? awayUntil(cat.value) : 0),
    () => {
      if (started && !paused) checkAway();
    },
  );

  // ===== 想上廁所（小遊戲） =====

  function startUrge() {
    halt();
    act.value = URGE_ACT;
    urge.value = true;
    picked.value = false;
    perform(URGE_ACT);
    urgeTimer = setTimeout(() => endUrge(), URGE_MS);
  }

  /** 沒趕上：照訓練度決定牠自己去貓砂盆還是上在地上 */
  function endUrge() {
    urgeTimer = null;
    // 還抱在手上：等放下來再說
    if (mode.value === "held") {
      urgeTimer = setTimeout(() => endUrge(), 1500);
      return;
    }
    urge.value = picked.value = false;
    const c = cat.value;
    if (!c) return;
    afterToilet(store.toilet(c.id, false).result, true);
  }

  /** 上完廁所：去貓砂盆的走過去，上在地上的說一聲 */
  function afterToilet(result: "box" | "floor", visible: boolean) {
    const name = cat.value?.name ?? "貓";
    if (result === "floor") {
      deps.notify(visible ? `${name}來不及，在地上上了……點一下清掉` : `${name}在地上上廁所了，點一下清掉`);
      if (visible) {
        const an = anim.value;
        const ms = an?.perform("squat", now()) ?? 0;
        poke();
        legTimer = setTimeout(() => goTo(pickNext(), undefined, { eager: true }), ms + 100);
      }
      return;
    }
    if (visible) goTo(LITTER_ACT);
  }

  /** 想上廁所時點牠是「選這隻」，等你點貓砂盆；不是的話回傳 false */
  function tap(): boolean {
    if (!urge.value) return false;
    picked.value = true;
    if (urgeTimer) clearTimeout(urgeTimer);
    urgeTimer = setTimeout(() => endUrge(), URGE_MS);
    deps.notify(`點浴室的${isDog.value ? "尿布墊" : "貓砂盆"}，帶${cat.value?.name ?? "牠"}過去`);
    return true;
  }

  /** 點了貓砂盆（或直接把牠抱過去）：有選這隻就帶牠過去。回傳 true = 這隻接手了 */
  function guideToBox(): boolean {
    const c = cat.value;
    if (!c || !urge.value || !picked.value) return false;
    const problem = store.boxProblem(c.id);
    if (problem) {
      deps.notify(problem);
      return true;
    }
    urge.value = picked.value = false;
    goTo(LITTER_ACT, () => {
      const r = store.toilet(c.id, true);
      if (r.result !== "box") return;
      showFx("heart");
      const place = c.species === "dog" ? "尿布墊" : "貓砂盆";
      const snack = c.species === "dog" ? "一根潔牙骨" : c.species === "ferret" ? "一條營養膏" : "一條貓條";
      deps.notify(`做得好！${c.name}在${place}上了，訓練度 +${r.trained}${r.trained > 10 ? `（用了${snack}當獎勵）` : ""}`);
    });
    return true;
  }

  /** 訓練：要牠現在上廁所（看得到牠才行） */
  function trainNow(): string | null {
    const c = cat.value;
    if (!c || away.value) return null;
    if (c.toiletAt - Date.now() > 2 * 3_600_000) {
      const h = Math.max(1, Math.round((c.toiletAt - Date.now()) / 3_600_000));
      return `${c.name}現在不想上廁所（大約 ${h} 小時後）`;
    }
    store.urgeNow(c.id);
    if (!paused) startUrge();
    return null;
  }

  // ===== 使用者跟牠互動 =====

  /** 有空理人：在家、沒在上廁所、沒被抱著 */
  const ready = () => !!cat.value && !!anim.value && !paused && !dead && started && !away.value && !urge.value && mode.value === "free";

  /** 有人理牠：精神來了 */
  function attend() {
    touchedAt = now();
    tuneMood();
  }

  /** 互動完：待一下再回去過自己的日子 */
  function resumeLife(ms = 9000 + Math.random() * 8000) {
    if (paused || dead || !cat.value || urge.value) return;
    schedule(ms);
  }

  /** 點了睡著的牠：抬頭看一下，這之前再點一次就起床 */
  let peekUntil = -1e9;

  /**
   * 點了一下：每次都看得出來——看著你、做個動作、叫一聲；熟的冒愛心。
   * 睡著的先抬頭看你是誰，沒事就繼續睡；再點一次才起床。
   */
  function react() {
    const an = anim.value;
    const c = cat.value;
    if (!an || !c || !ready()) return;
    if (walking.value) {
      halt();
      act.value = "here";
    }
    attend();
    const t = now();
    const close = c.affinity >= TAP_CLOSE;
    // 看著你（你在畫面前面）
    lookAt(stripX(me) + (facing.value > 0 ? 6 : -6), me.y + 24, 2600);
    if (listless.value) {
      an.perform(an.posture === "sleep" ? "dream" : "loafLook", t);
      say(TAP_SAY.weak);
      resumeLife();
    } else if (an.posture === "eat") {
      say(TAP_SAY.eating);
      resumeLife();
    } else if (asleep.value) {
      clearTimers();
      asleep.value = false;
      const ms = an.settle([["loaf", 1]], t);
      say(TAP_SAY.sleepy);
      peekUntil = t + ms + PEEK_MS;
      legTimer = setTimeout(() => {
        peekUntil = -1e9;
        an.want("sleep", now());
        asleep.value = true;
        poke();
      }, ms + PEEK_MS);
      schedule(ms + PEEK_MS + 15_000 + Math.random() * 20_000);
    } else if (t < peekUntil) {
      // 好啦，起來了
      peekUntil = -1e9;
      clearTimers();
      act.value = "here";
      const ms = an.settle([["sit", 3], ["loaf", 1]], t);
      say(TAP_SAY.up[kind.value]);
      if (close) showFx("heart");
      legTimer = setTimeout(() => {
        an.perform("yawn", now());
        poke();
      }, ms);
      resumeLife(14_000);
    } else {
      const list = TAP_ACTS[kind.value][close ? "close" : "shy"];
      const [clip, text] = list[Math.floor(Math.random() * list.length)];
      if (an.posture === "loaf") an.perform("loafLook", t);
      else if (an.posture === "belly") an.perform("bellyBat", t);
      else an.perform(clip, t);
      say(text);
      if (close) showFx("heart");
      resumeLife();
    }
    poke();
  }

  let session: PetSession = newSession();
  let counted = false;
  /** 被惹毛了：這次手指離開之前都不給摸 */
  let sulking = false;

  /** 手放上來了 */
  function touchStart(region: Region, side: number) {
    const an = anim.value;
    if (!an || !ready()) return;
    if (walking.value) {
      halt();
      act.value = "here";
    }
    clearTimers();
    session = newSession();
    counted = sulking = false;
    attend();
    if (asleep.value === false && an.posture === "eat") {
      // 吃到一半：抬頭看一下，繼續吃
      return;
    }
    an.touch = { region, side };
    poke();
  }

  /** 手指滑了 dist 格 */
  function touchMove(region: Region, side: number, dist: number) {
    const an = anim.value;
    const c = cat.value;
    if (!an || !c || sulking || mode.value !== "free" || an.posture === "eat") return;
    an.touch = { region, side };
    const r = stroke(session, dist, { kind: kind.value, region, affinity: c.affinity, personality: c.personality, canRoll: an.posture !== "belly" && an.posture !== "sleep" && !an.playing && !upHigh() });
    if (r === "heart") {
      showFx("heart");
      // 摸得夠久才算照顧一次（一次摸只算一次）
      if (!counted && session.hearts >= 2) {
        counted = true;
        const why = store.care(c.id, "pet");
        if (!why) refreshLevels();
      }
    } else if (r === "roll") {
      showFx("heart");
      an.touch = null;
      an.want("belly", now());
    } else if (r === "warn") {
      an.touch = null;
      if (kind.value === "cat") an.perform(an.goal === "sit" ? "swish" : "swishStand", now());
      deps.notify(region === "tail" ? `${c.name}不喜歡被摸尾巴` : region === "belly" ? `${c.name}還不給你摸肚子（再親一點）` : `${c.name}的尾巴在甩了，好像不想被摸了`);
    } else if (r === "leave") {
      sulking = true;
      an.touch = null;
      showFx("annoyed");
      const ms = kind.value === "cat" ? an.perform("bat", now()) : 0;
      const x = me.x + (me.x > ROOM_W / 2 ? -34 : 34);
      legTimer = setTimeout(() => {
        act.value = "here";
        travel(routeSpot(open({ room: me.room, ...clampWalkable(x, me.y) })), { eager: true }, () => {
          faceTo(stripX(me) + (x > me.x ? 20 : -20));
          an.perform(kind.value === "cat" ? "groom" : "shake", now());
          resumeLife(12_000);
        });
      }, ms);
    }
    poke();
  }

  /** 手離開了 */
  function touchEnd() {
    const an = anim.value;
    if (!an) return;
    an.touch = null;
    poke();
    if (sulking || mode.value !== "free" || paused) return;
    if (an.posture === "sleep") {
      // 摸睡著的：摸久一點會醒來看你
      if (session.joy > 150) {
        asleep.value = false;
        an.settle([["loaf", 2], ["sit", 1]], now());
      }
    } else if (session.hearts >= 4 && kind.value === "cat" && an.goal === "sit") an.perform("slowBlink", now());
    resumeLife();
  }

  // ----- 抱起來 -----

  let heldAt = 0;
  /** 放手的地方是家具裡面：落地時改站到旁邊 */
  let slip: Spot | null = null;

  /** 抱起來。回傳有沒有成功 */
  function pickUp(): boolean {
    const an = anim.value;
    if (!an || !cat.value || paused || away.value || mode.value === "held") return false;
    halt();
    if (urge.value) {
      picked.value = true;
      urgeTimer = setTimeout(() => endUrge(), URGE_MS);
    }
    stopLook();
    slip = null;
    on.value = null;
    mode.value = "held";
    heldAt = now();
    attend();
    an.fun = false;
    an.grab(now());
    act.value = "here";
    poke();
    return true;
  }

  /** 抱著移動：位置是腳的位置，floorY 是牠下面的地板（影子畫在那裡） */
  function moveHeld(x: number, y: number, dx: number, dy: number) {
    if (mode.value !== "held") return;
    const idx = Math.min(STRIP_ROOMS.length - 1, Math.max(0, Math.floor(x / ROOM_W)));
    const rx = Math.min(ROOM_W - 6, Math.max(6, x - idx * ROOM_W));
    // 在沙發、床、窗台上面：影子落在那上面，放手就待在那裡
    const up = supportAt(STRIP_ROOMS[idx], rx, y, deps.items(STRIP_ROOMS[idx]), isCat());
    const floor = up ? up.y : Math.min(272, Math.max(WALK_TOP, y + 10));
    on.value = up?.id ?? null;
    Object.assign(me, { room: STRIP_ROOMS[idx], x: up ? up.x : rx, y: floor });
    tween.set(floor);
    lift.value = Math.max(2, floor - y);
    moveMs.value = 0;
    anim.value?.pull(dx, dy);
    // 不熟的貓：抱太久會掙脫
    if (kind.value === "cat" && cat.value!.affinity < 35 && now() - heldAt > 6000) {
      deps.notify(`${cat.value!.name}掙脫了，還不習慣被抱`);
      putDown();
    }
  }

  /** 放手：掉到地上（越高掉越久），著地時壓低緩衝。onLand 回傳 true = 落地之後有別的安排 */
  function putDown(onLand?: () => boolean) {
    const an = anim.value;
    if (mode.value !== "held" || !an) return;
    // 掉到地上、那裡放著家具：滑到旁邊看得到的地方
    if (!on.value) {
      const at = nearestFree(me.room, me, deps.blocks(me.room));
      if (at.x !== me.x || at.y !== me.y) slip = at;
    }
    const fall = Math.min(360, Math.max(60, Math.sqrt((2 * Math.max(0, lift.value)) / 1100) * 1000));
    moveMs.value = fall;
    moveEase.value = EASE_CSS.in;
    lift.value = 0;
    const id = ++trip;
    legTimer = setTimeout(() => {
      legTimer = null;
      if (id !== trip || dead) return;
      mode.value = "free";
      moveMs.value = 0;
      if (slip) put(slip);
      slip = null;
      const ms = an.drop(now());
      poke();
      if (onLand?.()) return;
      legTimer = setTimeout(() => {
        if (paused || dead) return;
        an.perform(isDog.value ? "shake" : kind.value === "cat" ? "groom" : "shake", now());
        an.settle([["sit", 3], ["loaf", 1], ["stand", 1]], now());
        poke();
        resumeLife();
      }, ms + 250);
    }, fall);
  }

  // ----- 叫過來、把戲 -----

  /** 叫牠過來（spot = 你面前）。回傳有沒有理你 */
  function come(spot: Spot): boolean {
    const an = anim.value;
    const c = cat.value;
    if (!an || !c || !ready()) return false;
    halt();
    attend();
    if (listless.value || Math.random() > comeChance(kind.value, c.affinity)) {
      // 聽到了，但不想理：耳朵轉過來、回你一聲
      if (an.goal === "sit") an.perform("earFlickL", now());
      else if (an.posture === "sleep") an.perform("dream", now());
      say(listless.value ? TAP_SAY.weak : isCat() ? "不要" : "咕…");
      resumeLife();
      return false;
    }
    act.value = "here";
    travel(routeSpot(spot), { eager: true }, () => {
      const ms = an.settle([["sit", 1]], now());
      lookAt(stripX(me) + (facing.value > 0 ? 4 : -4), me.y + 26, 6000);
      legTimer = setTimeout(() => {
        an.perform(isDog.value ? "pant" : kind.value === "cat" ? "meow" : "tilt", now());
        showFx("heart");
        poke();
      }, ms);
      resumeLife(16_000);
    });
    return true;
  }

  /** 做一個把戲。回傳要多久 */
  function trick(id: TrickId): number {
    const an = anim.value;
    if (!an || !ready()) return 0;
    halt();
    attend();
    act.value = "here";
    const t = now();
    const clips: Partial<Record<TrickId, ClipName>> = { paw: "highFive", spin: "spin", speak: isDog.value ? "bark" : "meow", stand: "periscope", dance: "warDance" };
    let ms: number;
    if (id === "sit") {
      // 本來就坐著：站起來再坐一次給你看
      if (an.goal === "sit") an.want("stand", t);
      ms = an.settle([["sit", 1]], t);
    } else if (id === "belly") ms = an.perform("bellyBat", t);
    else ms = an.perform(clips[id]!, t);
    poke();
    legTimer = setTimeout(() => {
      showFx("heart");
      if (id !== "belly") an.settle([["sit", 1]], now());
      resumeLife();
    }, ms + (id === "belly" ? 1200 : 60));
    return ms;
  }

  /** 會跑來迎接：醒著的；睡著的狗一定會醒，貓和雪貂看心情 */
  const canGreet = () =>
    ready() && !walking.value && !listless.value && act.value !== "eat" && act.value !== LITTER_ACT && (!asleep.value || (deps.scene.value !== "night" && Math.random() < (isDog.value ? 1 : 0.5)));

  /** 跑去迎接（他回家、你剛打開小屋） */
  function greet(spot: Spot, him = false) {
    const an = anim.value;
    if (!an || !ready() || listless.value || deps.residentAsleep.value) return;
    halt();
    act.value = "here";
    travel(routeSpot(spot), { eager: true }, () => {
      const t = now();
      if (him) faceTo(stripX(deps.residentSpot()));
      if (isDog.value) {
        an.perform("hop", t);
        an.then("playBow");
      } else an.perform(kind.value === "ferret" ? "warDance" : him ? "rub" : "stretch", t);
      const ms = an.settle([["sit", 3], ["stand", 1]], t);
      showFx("heart");
      legTimer = setTimeout(() => {
        if (!him) lookAt(stripX(me) + 3, me.y + 26, 4000);
        an.perform(isDog.value ? "bark" : kind.value === "cat" ? "meow" : "tilt", now());
        poke();
      }, ms + 300);
      resumeLife(ms + 14_000);
    });
  }

  // ----- 寵物之間 -----

  /** 可以被打擾：醒著、沒在做要緊的事 */
  const social = () => ready() && !walking.value && !listless.value && !asleep.value && act.value !== "eat" && act.value !== LITTER_ACT && act.value !== HIDE_ACT && !on.value && anim.value!.posture !== "sleep";

  /** 去找另一隻：聞聞鼻子 → 追著玩，或是靠在一起。沒有對象回傳 false */
  function meet(): boolean {
    const an = anim.value;
    const other = deps.pack?.().find((o) => o.catId.value !== catId.value && o.social() && Math.abs(STRIP_ROOMS.indexOf(o.me.room) - STRIP_ROOMS.indexOf(me.room)) <= 1);
    if (!an || !other) return false;
    const side = other.me.x > ROOM_W / 2 ? -1 : 1;
    const spot = nearestFree(other.me.room, { x: other.me.x + side * 21, y: Math.min(272, other.me.y + 1) }, deps.blocks(other.me.room));
    clearTimers();
    act.value = "friend";
    other.hold(20_000);
    travel(routeSpot(spot), {}, () => {
      if (!other.social()) {
        resumeLife(1500);
        return;
      }
      faceTo(stripX(other.me));
      other.faceTo(stripX(me));
      other.lookAt(stripX(me), me.y - 12, 2600);
      const sniff = an.perform("sniff", now());
      legTimer = setTimeout(() => {
        if (!other.social()) {
          resumeLife(1500);
          return;
        }
        if (Math.random() < 0.6) {
          // 邀牠玩：趴低搖屁股 → 對方跑、自己追
          const bow = an.perform("playBow", now());
          const to = pickWanderSpot(me.room);
          const far = { room: me.room, ...clampWalkable(me.x > ROOM_W / 2 ? 22 : ROOM_W - 22, to.y) };
          legTimer = setTimeout(() => {
            other.dash(far);
            legTimer = setTimeout(() => dash({ ...far, x: far.x + (far.x > ROOM_W / 2 ? -20 : 20) }, true), 380);
          }, bow * 0.7);
        } else {
          // 靠在一起、舔舔
          an.perform("rub", now());
          an.settle([["loaf", 1], ["sit", 1]], now());
          showFx("heart");
          other.snuggle();
          resumeLife(25_000 + Math.random() * 20_000);
        }
        poke();
      }, sniff);
    });
    return true;
  }
  /** 先別跑掉（有朋友要來） */
  function hold(ms: number) {
    schedule(ms);
  }
  function snuggle() {
    anim.value?.settle([["loaf", 2], ["sit", 1]], now());
    poke();
    resumeLife(25_000 + Math.random() * 20_000);
  }
  /** 衝過去；pounce = 最後撲一下（追的那隻） */
  function dash(spot: Spot, pounce = false) {
    const an = anim.value;
    if (!an || !ready()) return;
    halt();
    act.value = "friend";
    travel(routeSpot(open({ room: spot.room, ...clampWalkable(spot.x, spot.y) })), { gait: "run" }, () => {
      an.perform(pounce ? "pounce" : "hop", now());
      if (!pounce) faceTo(stripX(me) + (me.x > ROOM_W / 2 ? -20 : 20));
      an.settle([["sit", 2], ["loaf", 1], ["belly", 1]], now());
      if (pounce) showFx("note");
      poke();
      resumeLife();
    });
  }

  // ----- 躲貓貓（useHideSeek.ts） -----

  /** 你閉著眼睛的時候跑去躲好：直接出現在那裡，坐著不出聲 */
  function hideAt(spot: HideSpot) {
    hideTo = spot;
    act.value = HIDE_ACT;
    seg = null;
    moveMs.value = 0;
    leaving.value = null;
    walking.value = false;
    put({ room: spot.room, x: spot.x, y: spot.y, on: spot.on });
    stopLook();
    const dir = spot.x > ROOM_W / 2 ? -1 : 1;
    facing.value = dir;
    anim.value?.set("sit", dir);
    poke();
  }
  /** 躲著忍不住動一下 */
  function fidget() {
    const an = anim.value;
    if (!an || !hiding.value) return;
    an.perform(Math.random() < 0.5 ? "earFlick" : "tilt", now());
    poke();
  }
  /** 被找到了（或忍不住）：從家具後面跳出來 */
  function popOut() {
    const an = anim.value;
    const at = hideTo;
    if (!an || paused || dead || !cat.value) return;
    mode.value = "free";
    clearTimers();
    attend();
    act.value = "here";
    const land = () => {
      an.perform(isDog.value ? "hop" : kind.value === "ferret" ? "warDance" : "hop", now());
      an.settle([["sit", 3], ["loaf", 1]], now());
      showFx("heart");
      lookAt(stripX(me) + (facing.value > 0 ? 4 : -4), me.y + 26, 4000);
      poke();
      resumeLife(12_000);
    };
    const host = at && itemOf(at.room, at.host);
    // 窗台上的先跳下來；鑽在餐桌底下的直接走出來
    if (!at || !host || at.on || at.host === "table") {
      travel(routeSpot(host && !at?.on ? groundBy(me.room, host, me.x, deps.blocks(me.room)) : open({ room: me.room, x: me.x, y: 190 })), { eager: true }, land);
      return;
    }
    // 從家具後面整隻跳過來
    leapTo(groundBy(at.room, host, me.x, deps.blocks(at.room)), land, false);
  }

  /** 窩著的衣服被收走了：站起來換個地方 */
  function nestGone() {
    if (act.value !== CLOTHES_ACT || mode.value !== "free" || paused || dead) return;
    wanderTo = pickWanderSpot(me.room);
    goTo(CAT_WANDER);
  }

  // ----- 玩玩具（HousePetToy.vue 每隔一下叫一次） -----

  /** 開始玩：放下手邊的事 */
  function playStart(): boolean {
    if (!ready() || listless.value) return false;
    halt();
    attend();
    act.value = "toy";
    mode.value = "play";
    anim.value!.fun = false;
    if (anim.value!.posture !== "stand") anim.value!.want("stand", now());
    poke();
    return true;
  }
  function playEnd() {
    if (mode.value !== "play") return;
    const an = anim.value;
    halt();
    mode.value = "free";
    stopLook();
    if (an) {
      an.carrying = false;
      an.settle([["loaf", 2], ["sit", 2], ["belly", 1]], now());
    }
    poke();
    resumeLife(14_000);
  }
  /** 這一步做完了嗎（可以下新的指令） */
  const busy = () => walking.value || !!legTimer || !!anim.value?.playing;

  /** 跑過去（繞開家具；要去的地方在沙發上就跳上去） */
  function runTo(spot: Spot, gait: Gait, done: () => void) {
    travel(routeSpot(aim(spot)), { gait }, done);
  }
  /** 蹲好、屁股扭一扭，撲過去。done(撲到的位置) */
  function leapTo(at: Spot, done: () => void, wiggle = true) {
    const an = anim.value;
    if (!an) return;
    const { on: up, ...spot } = aim(at);
    faceTo(stripX(spot));
    const id = ++trip;
    const t = now();
    if (wiggle) an.perform("stalk", t);
    const total = wiggle ? an.then("leap") : an.perform("leap", t);
    const tail = clipMs(an.clips.leap) - LEAP.lead;
    poke();
    walking.value = true;
    legTimer = setTimeout(() => {
      if (id !== trip || dead) return;
      const from = { ...me };
      move({ to: spot, ms: LEAP.fly, ease: "linear", v0: 0, v1: 0, dx: stripX(spot) - stripX(from), jump: "up", on: up });
      legTimer = setTimeout(() => {
        if (id !== trip || dead) return;
        legTimer = null;
        seg = null;
        tween.set(me.y);
        moveMs.value = 0;
        walking.value = false;
        done();
      }, LEAP.fly);
    }, Math.max(0, total - tail));
  }

  // ===== 開始、暫停 =====

  /** 開始：直接出現在第一件事的位置 */
  function start() {
    if (!cat.value || dead) return;
    started = true;
    clearTimers();
    seg = null;
    mode.value = "free";
    lift.value = 0;
    urge.value = picked.value = false;
    refreshLevels();
    if (checkAway()) return;
    // 一打開就要吃的話，先在廚房坐著，下一次再走去碗那邊（才看得到牠走過去）
    const picked0 = pickNext();
    const first = picked0 === "eat" ? "sit-kitchen" : picked0;
    put(spotOf(first));
    moveMs.value = 0;
    act.value = first;
    walking.value = false;
    facing.value = Math.random() < 0.5 ? 1 : -1;
    settleNow();
    if (!paused) schedule(dwell(first));
  }

  /** 不播過場，直接是這件事的樣子 */
  function settleNow() {
    const an = anim.value;
    if (!an) return;
    const p = restPosture(act.value);
    an.set(p, facing.value);
    asleep.value = p === "sleep";
    if (p === "sit" && act.value !== URGE_ACT) perform(act.value);
    poke();
  }

  /** 畫面看不到了：停下來（走到一半就直接到；想上廁所的等到回來再說） */
  function pause() {
    if (paused) return;
    paused = true;
    clearTimers();
    for (const t of [fxTimer, awayTimer, voiceTimer]) if (t) clearTimeout(t);
    fxTimer = awayTimer = voiceTimer = null;
    fx.value = null;
    voice.value = "";
    urge.value = picked.value = false;
    stopLook();
    if (anim.value) {
      anim.value.touch = null;
      anim.value.carrying = false;
    }
    if (mode.value !== "free") {
      mode.value = "free";
      lift.value = 0;
      act.value = "here";
    }
    if (walking.value) {
      if (CAT_ACTS[act.value] || act.value === CAT_WANDER) put(spotOf(act.value));
      walking.value = false;
    }
    seg = null;
    tween.set(me.y);
    moveMs.value = 0;
  }

  function resume() {
    if (!paused) return;
    paused = false;
    if (!cat.value || !started) return;
    refreshLevels();
    if (checkAway()) return;
    settleNow();
    schedule(dwell(act.value));
  }

  // 這一格換了一隻貓（剛領養）：重新開始
  watch(catId, (id, prev) => {
    if (id && id !== prev && !dead) {
      start();
      if (!prev) showFx("heart");
    }
  });

  function showFx(which: CatFx) {
    fx.value = which;
    fxKey.value++;
    if (fxTimer) clearTimeout(fxTimer);
    fxTimer = setTimeout(() => {
      fxTimer = null;
      fx.value = null;
    }, FX_MS);
  }

  /** 照顧牠。回傳 null 是做了；回傳字串是沒做的原因（顯示給使用者） */
  function care(which: CatCare): string | null {
    const c = cat.value;
    if (!c) return null;
    const why = store.care(c.id, which);
    refreshLevels();
    if (why) return why;
    if (paused || away.value) return null;
    attend();
    const an = anim.value;
    if (which === "wash") {
      goTo("sit-bath", () => {
        showFx("bubble");
        // 洗好了：甩一甩
        an?.perform("sneeze", now());
        an?.perform("shake", now());
        an?.then("shake");
        an?.settle([["sit", 3], ["loaf", 1]], now());
      });
    } else if (which === "can") goTo("eat", () => showFx("heart"), { eager: true });
    else if (which === "play") {
      if (walking.value) halt();
      showFx("note");
      frolic();
    } else {
      showFx("heart");
      if (an && ready() && !walking.value) {
        // 從面板摸、餵零食：一樣有反應
        an.touch = { region: which === "pet" ? "head" : "chin", side: 1 };
        poke();
        setTimeout(() => {
          if (an.touch) an.touch = null;
        }, FX_MS);
      }
    }
    return null;
  }

  /** 一起看電影：窩到沙發上（第二隻窩在地毯） */
  function cuddle(spot: "nap-sofa" | "nap-rug") {
    if (paused || away.value || !ready() || listless.value) return;
    goTo(spot);
  }

  /** 被電影嚇到：跳起來 */
  function spook() {
    const an = anim.value;
    if (!an || paused || !ready() || walking.value) return;
    if (an.posture === "sleep") an.perform("dream", now());
    else an.perform("hop", now());
    poke();
  }

  /** 你做菜時留了一口：跑去碗那邊吃 */
  function taste(dish: string) {
    const c = cat.value;
    if (!c) return;
    store.taste(c.id, dish);
    refreshLevels();
    if (paused || away.value) return;
    attend();
    goTo("eat", () => showFx("heart"), { eager: true });
  }

  /** 自己瘋玩一陣子 */
  function frolic(ms = 7000) {
    const an = anim.value;
    if (!an || !ready()) return;
    clearTimers();
    act.value = "here";
    an.want("stand", now());
    an.fun = true;
    poke();
    legTimer = setTimeout(() => {
      an.fun = false;
      an.settle([["sit", 2], ["loaf", 1], ["belly", 1]], now());
      resumeLife();
    }, ms);
  }

  /** 心情好的時候偶爾叼金幣或小擺件回來（家裡全部的貓加起來一天最多兩次） */
  async function maybeGift() {
    const c = cat.value;
    if (!c) return;
    const t = new Date();
    const state = rollDay(loadHouseLifeState(t), t);
    const coins = rollCatGift(catLevels(c, t.getTime()), dailyLeft(state, "catGift", CAT_GIFT_DAILY_LIMIT), Math.random, c.affinity, !!c.sickSince);
    if (coins <= 0) return;
    // 雪貂：叼走東西藏起來，要你去找（已經藏了一處就先不藏）
    if (c.species === "ferret" && store.home.value.stash) return;
    const done = countDaily(state, "catGift", CAT_GIFT_DAILY_LIMIT, t);
    if (!done) return;
    saveHouseLifeState(done);
    if (c.species === "ferret") {
      if (store.hide(c.name, Math.round(coins * 1.5))) deps.notify(`${c.name}叼走了什麼東西，藏起來了……找找看`);
      return;
    }
    const finds = deps.unownedFinds();
    const findId = pickCatFind(finds.map((f) => f.id));
    if (findId) {
      deps.grantFind(findId);
      deps.notify(`${c.name}叼了一個${finds.find((f) => f.id === findId)?.name ?? "東西"}回來！已經擺出來了`);
      return;
    }
    await earnCoins(coins, `小屋：${c.name}叼回來的`, "pixel-house:cat:gift");
    deps.notify(`${c.name}叼了東西回來　＋${coins} 金幣`);
  }

  // 跟著他走：他每走一段（站的位置變了），牠就重新找路跟過去。不是一直算，是他動了才算一次
  watch(deps.residentKey, () => {
    if (paused || dead || !started || !cat.value || away.value || mode.value !== "free") return;
    if (act.value !== CAT_FOLLOW) {
      // 他從旁邊走過：轉頭看一下
      const r = deps.residentSpot();
      if (!walking.value && r.room === me.room) lookAt(stripX(r), r.y - 60, 2200);
      return;
    }
    if (walking.value) {
      const at = spotNow();
      if (seg && !seg.s.jump) Object.assign(me, at);
      seg = null;
      tween.set(me.y);
      moveMs.value = 0;
    }
    if (legTimer) clearTimeout(legTimer);
    legTimer = null;
    travel(routeTo(CAT_FOLLOW), {}, () => {
      perform(CAT_FOLLOW);
      // 第一次走到之前就被叫去改路：到了才開始算這件事做多久
      if (!nextTimer) schedule(dwell(CAT_FOLLOW));
    });
  });

  const label = computed(() => {
    if (!cat.value) return "";
    if (away.value) return onWalk.value ? "出門散步" : "在醫院";
    if (mode.value === "held") return "被抱著";
    if (mode.value === "play") return "在玩";
    if (walking.value) return "走來走去";
    if (urge.value) return "想上廁所！";
    if (act.value === "eat") return "吃飯";
    if (act.value === LITTER_ACT) return isDog.value ? "在尿布墊上" : "在貓砂盆上";
    if (sick.value) return "生病了，趴著";
    if (listless.value) return "沒精神，趴著";
    if (act.value === HIDE_ACT) return "躲起來了";
    if (act.value === "friend") return "在跟朋友玩";
    if (act.value === "here") return "在你旁邊";
    if (act.value === CAT_RUB) return CAT_RUB_LABEL;
    if (act.value === CAT_FOLLOW) return CAT_FOLLOW_LABEL;
    if (act.value === CAT_WANDER) return CAT_WANDER_LABEL;
    return CAT_ACTS[act.value]?.label ?? "";
  });

  /** 肚子給不給摸（面板、提示用） */
  const bellyOk = computed(() => (cat.value?.affinity ?? 0) >= BELLY_AFFINITY[kind.value]);

  // 換了一隻（或換花色）：做一副新的身體。放在最後面，上面的東西都準備好了才跑第一次
  watch(
    () => (cat.value ? `${cat.value.species}:${cat.value.color}` : ""),
    (key) => {
      const c = cat.value;
      if (!key || !c) {
        anim.value = null;
        return;
      }
      const sp = c.species as RiggedSpecies;
      const an = new PetAnimator(rigOf(sp, c.color), traitsOf(sp, c.color));
      an.onCue = (name) => {
        const text = VOICES[kind.value][name];
        if (text && !paused && deps.inView(me.room)) say(text);
      };
      an.set(restPosture(act.value), facing.value);
      anim.value = an;
      tuneMood();
    },
    { immediate: true, flush: "sync" },
  );

  onScopeDispose(() => {
    dead = true;
    clearTimers();
    for (const t of [fxTimer, awayTimer, voiceTimer, lookTimer]) if (t) clearTimeout(t);
  });

  return {
    catId,
    cat,
    kind,
    isDog,
    onWalk,
    me,
    on,
    depth,
    act,
    walking,
    facing,
    moveMs,
    moveEase,
    mode,
    lift,
    fx,
    fxKey,
    voice,
    levels,
    sick,
    listless,
    urge,
    picked,
    away,
    asleep,
    label,
    bellyOk,
    anim,
    cell,
    setWaker,
    put,
    refreshLevels,
    start,
    pause,
    resume,
    care,
    cuddle,
    spook,
    taste,
    tap,
    react,
    guideToBox,
    trainNow,
    leaving,
    lookAt,
    watchBird,
    stopLook,
    faceTo,
    touchStart,
    touchMove,
    touchEnd,
    pickUp,
    moveHeld,
    putDown,
    come,
    trick,
    greet,
    canGreet,
    social,
    meetNow: meet,
    hold,
    snuggle,
    dash,
    playStart,
    playEnd,
    hiding,
    hideAt,
    fidget,
    popOut,
    nestGone,
    busy,
    runTo,
    leapTo,
    showFx,
    goTo,
  };
}
