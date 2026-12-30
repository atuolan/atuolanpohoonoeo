<script setup lang="ts">
/**
 * 像素小屋主頁：廚房｜客廳｜臥室｜浴室
 *
 * - 四間排成一條左右滑，放開會停在最近的那一間；一打開在客廳，臥室右邊的門過去就是浴室
 * - 下面一排固定的常用 App、「小屋」（換外觀、擺件商店、移動家具、怎麼玩）、「全部 App」
 * - 家具也是 App 的入口：可以點的右上角有小亮點；長按房間進入編輯，可以拖動家具（牆上的在牆上、地上的在地上）
 * - 他自己在屋裡走來走去，跟聊天裡的真實狀態連動（睡覺、忙碌、出門、約會）
 */
import { CHAT_UNREAD_CHANGED_EVENT, loadAllChats, loadChatsByCharacter, resolvePreferredDirectChat } from "@/storage/chatStorage";
import { loadDateSession } from "@/services/dateOuting";
import { useCharactersStore } from "@/stores";
import { useUserStore } from "@/stores/user";
import { createMediaLog } from "@/types/mediaLog";
import { GENRE_BY_ID } from "./houseMovie";
import { useHomeBadgesStore } from "@/stores/homeBadges";
import { computed, nextTick, onMounted, onUnmounted, reactive, ref, shallowRef, watch } from "vue";
import { GIFTS, GIFT_ART, type GiftKind } from "./houseLines";
import { PAW_ROWS, pixelSvg, SHADE_DX, SHADE_DY, shadedSvg, STAR_ROWS } from "./pixelArt";
import HouseCatSheet from "./HouseCatSheet.vue";
import HouseCage from "./HouseCage.vue";
import HouseCook from "./HouseCook.vue";
import HouseShopping from "./HouseShopping.vue";
import HouseDiary from "./HouseDiary.vue";
import HouseLaundry from "./HouseLaundry.vue";
import HouseLedger from "./HouseLedger.vue";
import { GOAL_COINS, isFull } from "./houseLedger";
import { peakFrame, TV_FRAME_S, TV_FRAMES, TV_GLASS, TV_SHOWS, tvShow } from "./houseTv";
import { useHouseLedger } from "./useHouseLedger";
import LaundryLine from "./LaundryLine.vue";
import { useHouseLaundry } from "./useHouseLaundry";
import { DIARY_LINES, pickOf } from "./houseDiary";
import { useHouseDiary } from "./useHouseDiary";
import HouseMovie from "./HouseMovie.vue";
import FoodIcon from "./FoodIcon.vue";
import { spriteSize as foodSize } from "./cook/draw";
import { RECIPE_BY_ID, type DishId } from "./houseKitchen";
import { MOVIE_ACT, useHouseMovie } from "./useHouseMovie";
import { EAT_ACT, useHouseKitchen, type CookResult } from "./useHouseKitchen";
import HousePet, { type PetMenuPick } from "./HousePet.vue";
import HousePetToy from "./HousePetToy.vue";
import PixelActor from "./PixelActor.vue";
import { cagedPalette, GliderRider, makeCaged, type CagedPet, type CageCue } from "./petAnim/caged";
import { createPetClock } from "./petAnim/clock";
import type { TrickDef } from "./petMood";
import {
  awayUntil,
  BOWL_ART,
  BOWL_PALETTE,
  BOWL_SPOT,
  cagedPose,
  catLevels,
  CLOTHES_ACT,
  catListless,
  FRONT_SPOTS,
  gliderOut,
  hungryBelow,
  SPECIES_COLORS,
  WANDER_SPOTS,
  type CatCare,
  type PetColor,
  type PetSpecies,
} from "./houseCat";
import {
  CAGE_ART,
  CAGE_DEFS,
  CAGE_H,
  CAGE_PALETTE,
  CAGE_W,
  cageTopRow,
  DOG_BOWL_PALETTE,
  PAD_ART,
  STASH_ART,
  walkerArt,
  type CagedSpecies,
} from "./petArt";
import {
  BOX_FULL_NEAT,
  CAGE_SPOTS,
  DOG_BOWL_SPOT,
  FERRET_BOWL_SPOT,
  ICON_ART,
  LITTER_ART,
  LITTER_SPOT,
  MAX_WALKERS,
  MESS_BY_ID,
  MESS_SIZE,
  PAD_SPOT,
  roams,
  SPECIES_INFO,
  STASH_BY_ID,
} from "./petHome";
import { useHouseCat, type HouseCat } from "./useHouseCat";
import { usePetHome } from "./usePetHome";
import { DIRT_BY_ID, choreAct, choreDirtId, cleanToolOf, dirtAt, dirtStand, type CleanTool } from "./houseChores";
import type { WetInk, WetSpot } from "./houseMess";
import { useMessFx } from "./useMessFx";
import { useHouseChores } from "./useHouseChores";
import { BATH_BALLS, bathProblem, BUBBLE_ROWS, FOAM_DX, FOAM_DY, FOAM_H, FOAM_W, foamPalette, foamRows, type BathBall, type CareNow } from "./houseCare";
import { useHideSeek } from "./useHideSeek";
import { useHouseCare } from "./useHouseCare";
import { useHouseInteract } from "./useHouseInteract";
import HouseAppsSheet from "./HouseAppsSheet.vue";
import HouseDockEditor from "./HouseDockEditor.vue";
import HouseDecorShop from "./HouseDecorShop.vue";
import HouseDock from "./HouseDock.vue";
import HouseGuide, { type GuideAction } from "./HouseGuide.vue";
import HouseLight from "./HouseLight.vue";
import HouseRoom from "./HouseRoom.vue";
import HouseWindow from "./HouseWindow.vue";
import HouseWardrobe from "./HouseWardrobe.vue";
import type { PartSlot } from "./wardrobeData";
import PixelWaveMenu, { type MenuTodo } from "./PixelWaveMenu.vue";
import { houseTodos, type Ledger, type TodoIcon } from "./houseTodo";
import { loadTodayLedger } from "./wardrobeShop";
import type { PickerNews } from "./HouseNewsPicker.vue";
import { logHouseNews, buildNewsShare, HOUSE_NEWS_EVENT, loadNews, markTold, newsFor, newsHouseText, saveNews, type HouseNews } from "./houseNews";
import { houseNewsTime } from "@/utils/houseNewsShare";
import { sendHouseNewsToChat } from "@/services/houseNewsChat";
import {
  ACTS,
  CHAR_HEIGHT,
  FURNITURE_ACTIONS,
  HOME_ROOM,
  itemZone,
  moveGroupOf,
  ROOM_H,
  ROOM_NAMES,
  ROOM_W,
  SEAT_DROP,
  SEAT_LEGS,
  SIT_BODY,
  SIT_FEET,
  STRIP_ROOMS,
  type DecorDef,
  type SkinDef,
  type FurnitureAction,
  type HousePanel,
  type ItemZone,
  type RoomId,
} from "./houseData";
import { clampGroupMove, clampPlacement, followAnchor, pickDefaultResident, residentStatus, sceneAt, snapRoomIndex, stackItems, stripIndex, type ResidentStatus, type Spot } from "./houseLogic";
import type { Seg } from "./petMove";
import { LAYER, zOf } from "./houseDepth";
import { blocksFor, coveredBy, nearestFree, type Block, type Walker } from "./housePath";
import { HIDDEN, hideSpots, openSpot, type PlacedItem } from "./houseSpots";
import { lampOn, type LightState } from "./roomLight";
import { panOf } from "./roomView";
import { getLastHouseRoom, loadCustomParts, loadPixelHouseState, setLastHouseRoom, PIXEL_HOUSE_CHANGED_EVENT, savePixelHouseState, type PixelHouseState } from "./houseState";
import { autoSleepSource, composeLook, partMainColor, SLEEP_POSE, loadDollManifest, loadWardrobeCatalog, type ComposedLook } from "./dollCompose";
import { defaultOutfit, type CustomPart, type DollManifest, type DollPose, type Outfit, type WardrobeCatalog } from "./wardrobeLogic";
import { stripX, useHouseResident } from "./useHouseResident";

const emit = defineEmits<{
  (e: "navigate", page: string, data?: Record<string, unknown>): void;
  (e: "open-global-theme"): void;
}>();

const ASSET = `${import.meta.env.BASE_URL}pixel-house/`;
const ALL_ROOMS: RoomId[] = ["living", "bedroom", "kitchen", "bath"];

// ===== 房間圖 =====
interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}
interface LayoutItem extends Box {
  id: string;
  name: string;
  empty?: boolean;
  /** 商店買的擺件：圖的網址、是不是掛在牆上 */
  src?: string;
  wall?: boolean;
}
interface RoomLayout {
  size: [number, number];
  layers: string[];
  items: LayoutItem[];
  [layer: string]: unknown;
}

const layouts = reactive<Partial<Record<RoomId, RoomLayout>>>({});
const walkSizes = ref<Record<string, { w: number; h: number }>>({});
/** 擺件商店賣的全部擺件 */
const decorDefs = ref<DecorDef[]>([]);
/** 擺件商店「換款式」賣的全部款式 */
const skinDefs = ref<SkinDef[]>([]);

/** 使用者自己畫的分層小人（紙娃娃）：每個動作一組圖層，1 px＝房間 1 格；照他的外觀疊好再顯示 */
const doll = ref<DollManifest | null>(null);
const catalog = ref<WardrobeCatalog | null>(null);
/** 讀過這個身體的紙娃娃了（讀完才決定要用紙娃娃還是暫用的走路圖，不會先閃一下暫用圖） */
const dollChecked = ref(false);

const loaded = ref(false);

async function loadAssets() {
  const results = await Promise.all(
    ALL_ROOMS.map(async (room) => {
      const res = await fetch(`${ASSET}${room}/layout.json`);
      return [room, (await res.json()) as RoomLayout] as const;
    }),
  );
  for (const [room, layout] of results) layouts[room] = layout;
  try {
    decorDefs.value = await (await fetch(`${ASSET}decor/decor.json`)).json();
  } catch {
    decorDefs.value = [];
  }
  try {
    skinDefs.value = await (await fetch(`${ASSET}skins/skins.json`)).json();
  } catch {
    skinDefs.value = [];
  }
  try {
    walkSizes.value = await (await fetch(`${ASSET}chars/walk.json`)).json();
  } catch {
    walkSizes.value = {};
  }
  loaded.value = true;
}

// ===== 存的東西 =====
const state = reactive<PixelHouseState>(loadPixelHouseState());
function persist() {
  savePixelHouseState(JSON.parse(JSON.stringify(state)));
}
/** 設定頁改了光線就跟著換（其他設定回到主頁時才重新讀）；上傳的部位也重讀 */
function onSettingsChanged() {
  const saved = loadPixelHouseState();
  state.timeLight = saved.timeLight;
  state.calm = saved.calm;
  customParts.value = loadCustomParts();
}

function floorTop(room: RoomId): number {
  const f = layouts[room]?.floor as Box | undefined;
  return f ? f.y : 158;
}

/** 這間房的全部家具：原本就有的，加上買了而且擺出來的擺件 */
function layoutItems(room: RoomId): LayoutItem[] {
  const base = layouts[room]?.items ?? [];
  const decor = decorDefs.value
    .filter((d) => d.room === room && state.decor[d.id] === true)
    .map((d) => ({ id: d.id, name: d.name, x: d.x, y: d.y, w: d.w, h: d.h, src: `${ASSET}decor/${d.id}.png`, wall: d.wall }));
  return decor.length ? [...base, ...decor] : base;
}

function defaultsOf(room: RoomId): Record<string, { x: number; y: number }> {
  const out: Record<string, { x: number; y: number }> = {};
  for (const it of layoutItems(room)) out[it.id] = { x: it.x, y: it.y };
  return out;
}

function currentOf(room: RoomId): Record<string, { x: number; y: number }> {
  const out = defaultsOf(room);
  const saved = state.placements[room] ?? {};
  for (const [id, [x, y]] of Object.entries(saved)) if (out[id]) out[id] = { x, y };
  return out;
}

/** 擺出來的一件家具：x、y 是現在的位置 */
interface RenderItem extends LayoutItem, PlacedItem {
  room: RoomId;
  x: number;
  y: number;
  w: number;
  h: number;
  action?: FurnitureAction;
}

/** 有沒有養貓或狗（在下面才建好；浴缸的說明要先知道） */
const catAdopted = ref(false);
/** 有沒有住籠子的（同上：籠子擋路） */
const hasCage = ref(false);
function actionOf(room: RoomId, id: string): FurnitureAction | undefined {
  if (room === "bath" && id === "bathtub" && catAdopted.value) return { kind: "tub", to: "泡澡、幫寵物洗澡" };
  return FURNITURE_ACTIONS[room][id];
}

function itemsOf(room: RoomId): RenderItem[] {
  const layout = layouts[room];
  if (!layout) return [];
  const cur = currentOf(room);
  const ft = floorTop(room);
  const list: RenderItem[] = layoutItems(room)
    .filter((it) => !it.empty)
    .map((it) => ({
      ...it,
      room,
      x: cur[it.id].x,
      y: cur[it.id].y,
      zone: it.wall ? ("wall" as ItemZone) : itemZone(room, it.id, it.y + it.h, ft),
      depth: 0,
      action: actionOf(room, it.id),
    }));
  const { depth, on } = stackItems(room, list);
  for (const it of list) {
    it.depth = depth[it.id] ?? 0;
    it.on = on[it.id];
  }
  // 後面的先畫；一樣前後的維持原本的順序（sort 是穩定的）
  return list.sort((a, b) => a.depth - b.depth);
}

const roomItems = computed(() => {
  const out = {} as Record<RoomId, RenderItem[]>;
  for (const r of ALL_ROOMS) out[r] = itemsOf(r);
  return out;
});

/** 站在地上、走路要繞開的（籠子也算） */
const standing = computed(() => {
  const out = {} as Record<RoomId, (PlacedItem | { id: string; x: number; y: number; w: number; h: number })[]>;
  for (const r of ALL_ROOMS) out[r] = roomItems.value[r].filter((i) => i.zone === "floor" && i.depth > 0 && !i.on);
  if (hasCage.value) out.living = [...out.living, { id: "cage", x: CAGE_SPOTS[0].x, y: CAGE_SPOTS[0].y, w: CAGE_W, h: CAGE_H }];
  return out;
});
const blockMaps = computed(() => {
  const of = (who: Walker) => Object.fromEntries(ALL_ROOMS.map((r) => [r, blocksFor(who, standing.value[r])])) as Record<RoomId, Block[]>;
  const person = of("person");
  // 他看得到地上的髒東西，會繞過去（寵物不管，直接踩）
  for (const b of stepAround.value) person[b.room] = [...person[b.room], b.block];
  return { pet: of("pet"), person };
});
/** 他走路會繞開的髒東西：便便、尿、打翻的、衣服堆（洗完澡的腳印是他自己踩的，不繞） */
const stepAround = computed(() => {
  const list = [...dirtSpots.value.filter((d) => ["k-spill", "t-foam", "b-clothes"].includes(d.id)), ...messSpots.value];
  return list.map(({ room, box: b }) => ({ room, block: { x0: b.x - 4, x1: b.x + b.w + 4, y0: b.y, y1: b.y + b.h + 1 } }));
});
/** 這間的東西腳底在哪幾列：有人走路踩過時換前後（me = 自己，不算） */
function depthLines(room: RoomId, me?: object): number[] {
  const lines = roomItems.value[room].filter((i) => i.depth > 150).map((i) => i.depth);
  if (room === "living" && hasCage.value) lines.push(CAGE_SPOTS[0].y + CAGE_H);
  if (room === "kitchen") lines.push(...[BOWL_SPOT, DOG_BOWL_SPOT, FERRET_BOWL_SPOT].map((b) => b.y + BOWL_ART.empty.length + 0.5));
  if (life.me !== me && life.me.room === room) lines.push(life.me.y);
  for (const k of kitties) if (k.me !== me && k.cat.value && k.me.room === room && !k.on.value) lines.push(k.me.y);
  return lines;
}

/** 牆和地板。要用 computed 記住同一份：每次給新的陣列，滑動時四間房的家具會每一格都重算一遍 */
const roomLayers = computed(
  () =>
    Object.fromEntries(
      STRIP_ROOMS.map((room) => {
        const layout = layouts[room];
        return [room, layout ? layout.layers.map((name) => ({ name, box: layout[name] as Box })) : []];
      }),
    ) as Record<RoomId, { name: string; box: Box }[]>,
);

// ===== 尺寸：房間高度撐滿畫面 =====
const root = ref<HTMLElement | null>(null);
const stageW = ref(390);
const stageH = ref(844);
const s = computed(() => stageH.value / ROOM_H);
const roomPx = computed(() => ROOM_W * s.value);
const stripPx = computed(() => roomPx.value * STRIP_ROOMS.length);
const maxScroll = computed(() => Math.max(0, stripPx.value - stageW.value));
const stripOffset = computed(() => (stripPx.value < stageW.value ? (stageW.value - stripPx.value) / 2 : 0));
const u = (n: number) => n * s.value;

let resizeObs: ResizeObserver | null = null;
function measure() {
  const el = root.value;
  if (!el) return;
  stageW.value = el.clientWidth || 390;
  stageH.value = el.clientHeight || 844;
  scrollX.value = clampScroll(scrollX.value);
}

// ===== 左右滑 =====
const scrollX = ref(0);
const clampScroll = (v: number) => Math.min(Math.max(v, 0), maxScroll.value);
let anim = 0;

function stopAnim() {
  if (anim) cancelAnimationFrame(anim);
  anim = 0;
}

function animateTo(target: number, ms = 420) {
  stopAnim();
  const from = scrollX.value;
  const to = clampScroll(target);
  // 時間一律用 requestAnimationFrame 給的，不跟 performance.now() 混用
  let t0: number | null = null;
  const step = (t: number) => {
    if (t0 === null) t0 = t;
    const k = Math.min(1, Math.max(0, (t - t0) / ms));
    const e = 1 - Math.pow(1 - k, 3);
    scrollX.value = from + (to - from) * e;
    anim = k < 1 ? requestAnimationFrame(step) : 0;
  };
  anim = requestAnimationFrame(step);
}

/** 畫面中間是哪一間 */
const viewIdx = computed(() => {
  // 四間都看得到（寬螢幕）就算在客廳
  if (maxScroll.value <= 2) return stripIndex(HOME_ROOM);
  const center = scrollX.value + stageW.value / 2 - stripOffset.value;
  return Math.min(Math.max(Math.floor(center / roomPx.value), 0), STRIP_ROOMS.length - 1);
});

function scrollToRoom(idx: number, ms = 420) {
  const target = idx * roomPx.value + roomPx.value / 2 - stageW.value / 2;
  if (ms === 0) {
    stopAnim();
    scrollX.value = clampScroll(target);
  } else animateTo(target, ms);
}

// ===== 時間的光線 =====
const now = ref(new Date());
const scene = computed(() => sceneAt(now.value));
/** 白天不用疊光：整個畫面的混色很耗電，不需要就不放 */
const lightOn = computed(() => state.timeLight && scene.value !== "day");
/** 每間的光：晚上他在哪間就開哪間的燈，客廳留一盞；睡了全關，只剩月光 */
const lights = computed(() => {
  const him = { home: isHome.value, asleep: lying.value, room: life.walking.value ? life.heading.value : life.me.room };
  const watching = isHome.value && !life.walking.value ? ({ tv: "tv", game: "tv", pc: "monitor" } as const)[life.act.value] : undefined;
  return STRIP_ROOMS.map((room) => ({
    room,
    state: { scene: scene.value, on: lampOn(room, scene.value, him) && !(room === "living" && movie.watching.value), screen: (room === "living" && movie.watching.value ? "tv" : room === life.me.room && watching) || null } as LightState,
  }));
});

// ===== 遠近：窗外、房間中間的隔牆 =====
/** 畫面中間在橫條上的第幾格 */
const viewCenter = computed(() => (scrollX.value + stageW.value / 2 - stripOffset.value) / s.value);
/** 隔牆離你比房間近，滑動時走得比較快；停在一間的時候在畫面外面（寬螢幕看得到好幾間，就不放） */
const POST_SPEED = 1.2;
const POST_W = 26;
const posts = computed(() => {
  if (stageW.value > roomPx.value * 1.9) return [];
  return [1, 2, 3].flatMap((n) => {
    const x = stageW.value / 2 + u((n * ROOM_W - viewCenter.value) * POST_SPEED - POST_W / 2);
    return x > -u(POST_W) && x < stageW.value ? [{ n, src: `${ASSET}view/post-${n}.png`, style: { width: `${u(POST_W)}px`, transform: `translate3d(${x}px, 0, 0)` } }] : [];
  });
});
/** 這間的窗戶看得到、可以有小鳥飛過 */
const windowLively = (room: RoomId) => pageOn.value && loaded.value && !still.value && !state.calm && !editMode.value && STRIP_ROOMS[viewIdx.value] === room;
/** 窗外有東西飛過：醒著的寵物轉頭看；窗台上的貓會「喀喀喀」 */
function onFlyer(room: RoomId, at: { x: number; y: number; kind: "bird" | "star" }) {
  const x = stripX({ room, x: at.x });
  for (const k of kitties) {
    if (!k.cat.value || k.me.room !== room || k.kind.value === "ferret") continue;
    k.watchBird(x, at.y, at.kind === "bird");
  }
}

// ===== 住在小屋的他 =====
const charactersStore = useCharactersStore();
const residentId = ref<string | null>(null);
const residentChatId = ref<string | null>(null);
const status = ref<ResidentStatus>("home");
const unread = ref(0);
const resident = computed(() => charactersStore.characters.find((c) => c.id === residentId.value) ?? null);

// ===== 他的外觀（每個角色一套） =====
const customParts = ref<CustomPart[]>(loadCustomParts());
const residentOutfit = computed<Outfit>(() => (residentId.value && state.looks[residentId.value]) || defaultOutfit(state.look));
const currentBase = computed(() => residentOutfit.value.base);
const pronoun = computed(() => (currentBase.value === "girl" ? "她" : "他"));
const composedLook = ref<ComposedLook | null>(null);

watch(
  currentBase,
  async (base) => {
    dollChecked.value = false;
    const [d, c] = await Promise.all([loadDollManifest(`${ASSET}chars/`, base), loadWardrobeCatalog(`${ASSET}chars/`, base)]);
    if (currentBase.value !== base) return;
    doll.value = d;
    catalog.value = c;
    dollChecked.value = true;
  },
  { immediate: true },
);

watch(
  () => [doll.value, JSON.stringify(residentOutfit.value), customParts.value] as const,
  async () => {
    const d = doll.value;
    if (!d) {
      composedLook.value = null;
      return;
    }
    const want = residentOutfit.value;
    const look = await composeLook(d, `${ASSET}chars/${want.base}/`, want, customParts.value);
    if (JSON.stringify(residentOutfit.value) === JSON.stringify(want) && doll.value === d) composedLook.value = look;
  },
  { immediate: true },
);

const residentName = computed(() => resident.value?.nickname || resident.value?.data?.name || "他");
const wardrobeOpen = ref(false);

// ===== 擺件商店 =====
const decorOpen = ref(false);
/** 買了（或收起來的再擺出來）：出現在預設的位置 */
function onDecorChange(next: Record<string, boolean>) {
  state.decor = next;
  persist();
}
/** 買了款式、換款式 */
function onSkinsChange(next: { owned: string[]; worn: Record<string, string> }) {
  state.ownedSkins = next.owned;
  state.skins = next.worn;
  persist();
}
/** 每間房的家具換了哪個款式：家具 id → 款式 id */
const roomSkins = computed(() => {
  const out = {} as Record<RoomId, Record<string, string>>;
  for (const r of ALL_ROOMS) out[r] = {};
  for (const [slot, id] of Object.entries(state.skins)) {
    const [room, item] = slot.split(":") as [RoomId, string];
    if (out[room]) out[room][item] = id;
  }
  return out;
});
/** 去看：關掉商店，滑到那間房，那件家具閃一下 */
function showItem(room: RoomId, id: string) {
  decorOpen.value = false;
  scrollToRoom(stripIndex(room));
  flashKey.value = `${room}:${id}`;
  setTimeout(() => {
    if (flashKey.value === `${room}:${id}`) flashKey.value = null;
  }, 1200);
}
function showDecor(id: string) {
  const d = decorDefs.value.find((x) => x.id === id);
  if (d) showItem(d.room, id);
  else decorOpen.value = false;
}
const wardrobeSlot = ref<PartSlot | null>(null);
function openWardrobe(slot: PartSlot | null) {
  // 沒人住就沒有衣櫃（下面的提示會說到設定選一位）
  if (!residentId.value) return;
  wardrobeSlot.value = slot;
  wardrobeOpen.value = true;
}

/** 衣櫃存好了：記到這個角色 */
function saveOutfit(outfit: Outfit) {
  if (!residentId.value) return;
  state.looks[residentId.value] = JSON.parse(JSON.stringify(outfit)) as Outfit;
  persist();
}

const life = useHouseResident({
  scene,
  status,
  calm: computed(() => state.calm),
  current: currentOf,
  defaults: defaultsOf,
  blocks: (room) => blockMaps.value.person[room],
  lines: (room): number[] => depthLines(room, life.me),
  depthOf: (room, id) => roomItems.value[room].find((i) => i.id === id)?.depth,
  // 打掃：髒污那邊決定要不要去、去哪一處（chores 在下面才建好，所以包一層）
  // 站的位置照髒污現在在哪算（家具搬過、旁邊擋住了就換最近踩得到的地方）
  extraAct: (key) => {
    const act = choreAct(key);
    const d = DIRT_BY_ID[choreDirtId(key) ?? ""];
    if (!act || !d || !layouts[d.room]) return act;
    const want = dirtStand(d, dirtAt(d, currentOf(d.room), defaultsOf(d.room)));
    const at = act.pose === "back" ? want : nearestFree(d.room, want, blockMaps.value.person[d.room]);
    return { ...act, x: at.x, y: at.y, anchor: undefined };
  },
  // 桌上有你做的菜：先去吃
  pickExtra: (current, room) => food?.pickExtra(current) ?? laundry?.pickExtra(current) ?? chores?.pickExtra(current, room) ?? null,
  // 哄他睡了就一直睡（care 也在下面）
  hold: () => care?.hold() ?? movie?.hold() ?? null,
});

async function ensureResident() {
  if (!charactersStore.characters.length) {
    try {
      await charactersStore.loadCharacters();
    } catch {
      // 讀不到角色就當沒人住
    }
  }
  const exists = (id: string | null) => !!id && charactersStore.characters.some((c) => c.id === id);
  if (exists(state.residentCharId)) {
    residentId.value = state.residentCharId;
    return;
  }
  // 第一次用（或原本的角色被刪了）：最近聊過的那位，之後固定
  const picked = pickDefaultResident(await loadAllChats());
  residentId.value = exists(picked) ? picked : null;
  if (residentId.value) {
    state.residentCharId = residentId.value;
    persist();
  }
}

async function refreshResident() {
  const id = residentId.value;
  if (!id) return;
  try {
    const chat = await resolvePreferredDirectChat(id);
    residentChatId.value = chat?.id ?? null;
    let dateOngoing = false;
    if (chat) {
      const session = await loadDateSession(chat.id);
      dateOngoing = session?.status === "ongoing";
    }
    const chats = await loadChatsByCharacter(id, { isGroupChat: false });
    unread.value = chats.reduce((sum, c) => sum + Math.max(0, c.unreadCount || 0), 0);
    status.value = residentStatus(chat?.charAway, dateOngoing);
    // 他在聊天裡忙完、暫離回來了：帶錢回來（每一趟只發一次）
    void chores.settleWork(chat?.charAway);
  } catch (err) {
    console.warn("[PixelHouse] 讀角色狀態失敗", err);
  }
}

watch(status, (next, prev) => {
  if (!loaded.value || !residentId.value) return;
  // 陪狗散步中：回來的時間到了 syncWalk 會照當時的狀態讓他進門
  if (walkUntil.value > Date.now() && next !== "away" && next !== "date") return;
  life.onStatusChange(next, prev);
});

function openChat() {
  if (editMode.value) return;
  if (!residentId.value) return;
  emit("navigate", "chat", { chatId: residentChatId.value ?? undefined, characterId: residentId.value });
}

// ===== 他的樣子 =====
const frame = ref(0);
let frameTimer: ReturnType<typeof setInterval> | null = null;

const isHome = computed(() => !!residentId.value && life.home.value && loaded.value);
const meAct = computed(() => ACTS[life.act.value] ?? choreAct(life.act.value));
const lying = computed(() => !life.walking.value && life.act.value === "sleep");

// ===== 跟他互動：點他冒出「聊天／摸頭」、摸頭、頭上冒話、他留東西 =====
const play = useHouseInteract({
  act: life.act,
  walking: life.walking,
  scene,
  free: computed(() => isHome.value && status.value === "home"),
  sleeping: lying,
  pronoun,
  charId: residentId,
});

// ===== 家事和每日收入：髒污、信箱每天一封信、他忙完帶錢回來 =====
const chores = useHouseChores({
  act: life.act,
  walking: life.walking,
  scene,
  free: computed(() => isHome.value && status.value === "home"),
  pronoun,
  notify: play.showNotice,
  charId: residentId,
  // 寵物的便便他看到也會清（pets 在下面才建好，所以包一層）
  messes: () => pets.home.value.messes,
  cleanMess: (id, by) => pets.cleanMess(id, by),
  swept: (id) => sweepAway(id, "shine"),
});

// ===== 廚房：做菜、購物清單、他出門買菜 =====
const food = useHouseKitchen({
  charId: residentId,
  pronoun,
  act: life.act,
  walking: life.walking,
  free: computed(() => residentFree.value && status.value === "home"),
  ask: life.ask,
  speak: play.speak,
  react: play.react,
  notify: play.showNotice,
});

// ===== 洗衣服、四季的衣服 =====
/** 他現在穿的是什麼顏色：曬衣繩上掛的就是這幾件（打開洗衣面板時才量） */
const clothColors = ref<{ shirt: string; jacket: string | null; pants: string }>({ shirt: "#9ccbe8", jacket: null, pants: "#6f7a94" });
async function measureClothes() {
  const d = doll.value;
  const want = residentOutfit.value;
  if (!d) return;
  const of = (slot: string) => partMainColor(d, `${ASSET}chars/${want.base}/`, want, customParts.value, slot).catch(() => null);
  const [shirt, jacket, pants] = await Promise.all([of("shirt"), of("jacket"), of("pants")]);
  clothColors.value = { shirt: shirt ?? "#9ccbe8", jacket, pants: pants ?? "#6f7a94" };
}
async function previewOutfit(o: Outfit): Promise<string> {
  const d = o.base === currentBase.value ? doll.value : await loadDollManifest(`${ASSET}chars/`, o.base);
  return d ? ((await composeLook(d, `${ASSET}chars/${o.base}/`, o, customParts.value)).front?.[0] ?? "") : "";
}
const laundry = useHouseLaundry({
  charId: residentId,
  pronoun,
  act: life.act,
  walking: life.walking,
  free: computed(() => residentFree.value && status.value === "home"),
  speak: play.speak,
  react: play.react,
  notify: play.showNotice,
  outfit: residentOutfit,
  skins: () => state.skins,
  colors: clothColors,
  wear: (outfit, skins) => {
    // 只換買過的款式
    if (skins) state.skins = Object.fromEntries(Object.entries(skins).filter(([slot, id]) => state.ownedSkins.includes(`${slot}:${id}`)));
    saveOutfit(outfit);
  },
  basketDone: () => {
    if ("t-laundry" in chores.dirt.value) void chores.clean("t-laundry", "user");
  },
});
// ===== 記帳 =====
const book = useHouseLedger();
/** 養了存錢筒的話，餐桌右邊擺一隻小豬 */
const pigSpot = computed(() => {
  const goal = book.meta.value.goal;
  const table = goal ? roomItems.value.kitchen.find((i) => i.id === "table") : undefined;
  if (!goal || !table) return null;
  const size = foodSize("pig-small");
  return { full: isFull(goal), style: { ...boxStyle("kitchen", { x: table.x + table.w - size.w + 3, y: table.y + 3 - size.h, ...size }), zIndex: zOf(table.depth) + 1 } };
});
function pigSmashed() {
  play.showNotice(`存滿了！小豬敲開　＋${GOAL_COINS} 金幣`, true);
  if (himFree.value) play.react("happy", "你做到了！");
}

/** 浴室牆上的曬衣繩（排風扇和窗戶中間那塊空的牆） */
const linePlace = computed(() => ({ ...boxStyle("bath", { x: 23, y: 34, w: 76, h: 24 }), zIndex: LAYER.wall }));
const lineLabel = computed(() => (laundry.dry.value ? "收衣服" : `衣服還沒乾，大約 ${laundry.waiting.value}`));
function showLine() {
  panel.value = null;
  scrollToRoom(stripIndex("bath"));
  // 乾了：先滑過去看到衣服，再收
  if (laundry.dry.value) setTimeout(() => laundry.collect(), 650);
}

// ===== 照顧他：點床哄睡／叫起床、點浴缸泡澡 =====
const careNow = (): CareNow => ({
  resident: !!residentId.value,
  home: isHome.value && !walkUntil.value,
  status: status.value,
  act: life.act.value,
  walking: life.walking.value,
  pronoun: pronoun.value,
});
const care = useHouseCare({
  charId: residentId,
  care: careNow,
  act: life.act,
  walking: life.walking,
  home: life.home,
  ask: life.ask,
  moveOn: life.moveOn,
  speak: play.speak,
  react: play.react,
  notify: play.showNotice,
});
/** 泡在浴缸裡（走到了才算） */
const soaking = computed(() => !life.walking.value && life.act.value === "soak");

/** 浴缸裡的水或泡泡（圖照沐浴球換色，用過的留著） */
const bathImageCache = new Map<string, { foam: string; bubble: string }>();
function bathImages(ball: BathBall) {
  let imgs = bathImageCache.get(ball.id);
  if (!imgs) {
    const palette = foamPalette(ball);
    imgs = { foam: pixelSvg(foamRows(ball.price === 0), palette), bubble: pixelSvg(BUBBLE_ROWS, palette) };
    bathImageCache.set(ball.id, imgs);
  }
  return imgs;
}
const bathView = computed(() => {
  const ball = care.bath.value;
  const tub = ball ? roomItems.value.bath.find((i) => i.id === "bathtub") : undefined;
  if (!ball || !tub) return null;
  const x = stripX({ room: "bath", x: tub.x }) + FOAM_DX;
  const y = tub.y + FOAM_DY;
  const left = u(x) + stripOffset.value - scrollX.value;
  // 放水：從水龍頭流到水面。水龍頭被搬走了（不在浴缸正上方）就不畫
  const tap = roomItems.value.bath.find((i) => i.id === "tub-tap");
  const mouth = tap ? { x: tap.x + 6 - tub.x - FOAM_DX, y: tap.y + tap.h - 1 - y } : null;
  const pouring = !soaking.value && !!mouth && mouth.x >= 0 && mouth.x <= FOAM_W - 2 && mouth.y < 0;
  return {
    ...bathImages(ball),
    water: pouring && mouth ? { left: `${u(mouth.x)}px`, top: `${u(mouth.y)}px`, width: `${u(2)}px`, height: `${u(FOAM_H - 2 - mouth.y)}px` } : null,
    plain: ball.price === 0,
    offscreen: left + u(FOAM_W) < 0 || left > stageW.value,
    style: { left: `${u(x)}px`, top: `${u(y)}px`, width: `${u(FOAM_W)}px`, height: `${u(FOAM_H)}px`, zIndex: zOf(tub.depth) + 2 },
  };
});

/**
 * 地上的小東西（碗、貓砂盆、便便、灰塵）排在哪一層：照底部排；flat = 平貼在地上的。
 * 剛好被家具蓋住就放到那件家具前面，不然會點不到。
 */
function propZ(room: RoomId, box: Box, flat = false): number {
  const base = box.y + box.h;
  const items = roomItems.value[room];
  if (coveredBy({ x: box.x + box.w / 2, y: base }, box.w, box.h, items) > HIDDEN) {
    const over = items.filter((i) => i.depth > base && i.x < box.x + box.w && i.x + i.w > box.x && i.y < base);
    return zOf(Math.max(...over.map((i) => i.depth))) + 1;
  }
  return flat ? LAYER.mark : zOf(base + 0.5);
}
const sizeOf = (rows: string[]) => ({ w: rows[0].length, h: rows.length });
const boxStyle = (room: RoomId, b: Box) => ({ left: `${u(stripX({ room, x: b.x }))}px`, top: `${u(b.y)}px`, width: `${u(b.w)}px`, height: `${u(b.h)}px` });
/** 地上的小東西的位置、大小、哪一層（圖一格＝房間一格）。shade：圖右邊和下面多了影子（shadedSvg） */
function propStyle(at: { room: RoomId; x: number; y: number }, size: { w: number; h: number }, opts: { flat?: boolean; shade?: boolean } = {}) {
  const box = { x: at.x, y: at.y, ...size };
  const drawn = opts.shade ? { ...box, w: box.w + SHADE_DX, h: box.h + SHADE_DY } : box;
  return { ...boxStyle(at.room, drawn), zIndex: propZ(at.room, box, opts.flat) };
}

const starImage = pixelSvg(STAR_ROWS, { w: "#fffaf2", y: "#f7dc92" });
const messImage = (name: string) => `${ASSET}mess/${name}.png`;
/** 他正在清的那一處 */
const working = computed(() => (life.walking.value ? null : chores.doing.value));

/**
 * 髒污畫在哪。圖照真正的前後排（沙發後面的灰塵球只露出頭、餅乾在餐桌底下），
 * 點的地方另外放一個透明的按鈕：被家具蓋住的時候放到那件家具前面，才點得到。
 */
const dirtSpots = computed(() =>
  Object.keys(chores.dirt.value).flatMap((id) => {
    const def = DIRT_BY_ID[id];
    if (!def || !layouts[def.room]) return [];
    const { room, w, h } = def;
    const box = { ...dirtAt(def, currentOf(room), defaultsOf(room)), w, h };
    const host = roomItems.value[room].find((i) => i.id === def.anchor);
    const z = def.lies === "on" && host ? zOf(host.depth) + 1 : def.lies === "flat" ? LAYER.mark : zOf(box.y + h + 0.5 - (def.soft ?? 0));
    return [
      {
        id,
        room,
        box,
        label: `${ROOM_NAMES[room]}有點髒，點了打掃`,
        src: messImage(id),
        style: { ...boxStyle(room, box), zIndex: z },
        hit: Math.max(z, propZ(room, box, def.lies === "flat")),
      },
    ];
  }),
);

// ===== 寵物（貓狗最多三隻、倉鼠最多三隻；用品、貓砂盆、便便、看醫生、散步在 usePetHome） =====
const pets = usePetHome({ notify: play.showNotice, pronoun, charId: residentId });
/** 系統設定「減少動態」：寵物換姿勢不播過場、不做小動作 */
const still = ref(typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches);
/** 全部寵物共用的一個時鐘（只排一個計時器，看不到的不算） */
const petClock = createPetClock();
const catDeps = {
  scene,
  calm: computed(() => state.calm),
  current: currentOf,
  defaults: defaultsOf,
  items: (room: RoomId) => roomItems.value[room],
  blocks: (room: RoomId) => blockMaps.value.pet[room],
  residentHome: computed(() => isHome.value),
  residentAsleep: computed(() => isHome.value && lying.value),
  residentSpot: () => ({ room: life.me.room, x: life.me.x, y: life.me.y }),
  residentKey: computed(() => `${life.me.room}:${life.me.x}:${life.me.y}`),
  inView: (room: RoomId) => STRIP_ROOMS[viewIdx.value] === room,
  hides: (room: RoomId, kind: string, w: number, h: number) => hideSpots(room, roomItems.value[room], blockMaps.value.pet[room], w, h, kind === "cat"),
  unownedFinds: () => decorDefs.value.filter((d) => d.catOnly && !(d.id in state.decor)).map((d) => ({ id: d.id, name: d.name })),
  grantFind: (id: string) => {
    state.decor = { ...state.decor, [id]: true };
    persist();
  },
  notify: play.showNotice,
  pack: () => kitties,
  tread: (who: string, from: Spot, seg: Seg) => messFx.tread(who, from, seg),
  halted: (who: string) => messFx.halt(who),
  // 床邊那堆衣服的中間；已經有別隻窩著就讓牠
  nest: () => {
    const heap = dirtSpots.value.find((d) => d.id === "b-clothes");
    if (!heap || kitties.some((k) => k.cat.value && k.act.value === CLOTHES_ACT)) return null;
    return { room: heap.room, x: heap.box.x + 18, y: heap.box.y + 13 };
  },
};
/** 會在家裡走的（貓、狗）照領養的順序排；倉鼠住籠子，不在這裡 */
const walkerIds = computed(() => pets.home.value.cats.filter(roams).map((c) => c.id));
/** 三格，每格一隻貓或狗（還沒養的格子什麼都不做） */
const kitties: HouseCat[] = Array.from({ length: MAX_WALKERS }, (_, i) =>
  useHouseCat(computed(() => walkerIds.value[i] ?? null), pets, { ...catDeps, lines: (room: RoomId) => depthLines(room, kitties?.[i]?.me) }, i),
);
watch(() => walkerIds.value.length > 0, (v) => (catAdopted.value = v), { immediate: true });
watch(() => pets.home.value.cats.some((c) => !roams(c)), (v) => (hasCage.value = v), { immediate: true });
const kittyOf = (id: string) => kitties.find((k) => k.catId.value === id);
const hasSpecies = (sp: PetSpecies) => pets.home.value.cats.some((c) => c.species === sp);
const hasCat = computed(() => hasSpecies("cat"));
const hasDog = computed(() => hasSpecies("dog"));
const hasFerret = computed(() => hasSpecies("ferret"));
/** 貓砂盆：貓和雪貂共用 */
const hasLitterUser = computed(() => hasCat.value || hasFerret.value);

/** 點碗、點浴缸：沒做成的原因顯示在下面那一列 */
function onBowlTap(kind: "cat" | "dog" | "ferret" = "cat") {
  const id = kind === "dog" ? "dogFood" : kind === "ferret" ? "ferretFood" : "kibble";
  const n = pets.home.value.stock[id];
  const food = kind === "dog" ? "狗糧" : kind === "ferret" ? "雪貂糧" : "貓糧";
  if (n <= 0) {
    play.showNotice(`${food}吃完了，買一點吧`);
    openCatSheet("supplies");
  } else play.showNotice(`碗裡有${food}，餓了會自己來吃（還有 ${n} 份）`);
}
function washFromTub() {
  const c = pets.dirtiest();
  if (!c) return;
  const why = kittyOf(c.id)?.care("wash");
  if (why) play.showNotice(why);
}
/** 點浴缸：選他要泡什麼；有養貓狗雪貂時也可以幫最髒的那隻洗 */
function onTubTap(name: string) {
  const pet = pets.dirtiest();
  const why = bathProblem(careNow());
  if (!pet && why) {
    play.showNotice(why, true);
    return;
  }
  choosing.value = {
    name: why ? `${name}（${why}）` : name,
    options: [
      ...(pet ? [{ app: WASH_OPTION, label: `幫${pet.name}洗澡` }] : []),
      ...(why ? [] : BATH_BALLS.map((b) => ({ app: `${BATH_OPTION}${b.id}`, label: b.price ? `${b.name}　${b.price} 金幣` : `${pet ? `讓${pronoun.value}` : ""}泡${b.name}` }))),
    ],
  };
}
/** 點床：哄睡、叫起床；他在聊天裡真的睡著就帶你去聊天 */
function onBedTap() {
  if (care.tapBed().do !== "chat") return;
  choosing.value = { name: `${pronoun.value}在聊天裡睡著了`, options: [{ app: WAKE_IN_CHAT, label: `去聊天留言，叫${pronoun.value}起床` }] };
}
/** 點貓砂盆：有貓在等著上廁所就帶牠過去，不然就是鏟一鏟 */
function onLitterTap() {
  if (kitties.some((k) => k.guideToBox())) return;
  if (pets.home.value.box > 0) pets.scoop();
  else if (pets.home.value.stock.litter <= 0) {
    play.showNotice("沒有貓砂了，買一點吧");
    openCatSheet("supplies");
  } else play.showNotice(`貓砂盆很乾淨（貓砂還有 ${pets.home.value.stock.litter} 次）`);
}
/** 點尿布墊：有狗在等著上廁所就帶牠過去 */
function onPadTap() {
  if (kitties.some((k) => k.isDog.value && k.guideToBox())) return;
  const n = pets.home.value.stock.pad;
  if (n <= 0) {
    play.showNotice("沒有尿布墊了，買一點吧");
    openCatSheet("supplies");
  } else play.showNotice(`狗想上廁所時，點牠再點這裡（尿布墊還有 ${n} 片）`);
}

// ----- 直接跟牠互動：點了冒小選單、抱起來放到別處、玩玩具 -----

/** 牠頭上的小選單 */
const petMenu = ref<{ id: string; mode: "main" | "trick" | "play" | "cage" } | null>(null);
/** 手指放下去之前選單是不是就開著（再點一次是收起來） */
let menuWas = "";
/** 正在被抱著的那隻 */
const heldPet = shallowRef<HouseCat | null>(null);
/** 正在玩的那隻、提示 */
const toyPet = shallowRef<HouseCat | null>(null);
const toyHint = ref("");
const toyRef = ref<InstanceType<typeof HousePetToy> | null>(null);

/** 選單開著、抱著、在玩：左右箭頭先收起來（會蓋到選單，也會不小心點到） */
const petBusy = computed(() => !!(petMenu.value || heldPet.value || toyPet.value));

/** 螢幕上的點 → 橫條上的房間格子 */
function toHouse(clientX: number, clientY: number) {
  const r = root.value?.getBoundingClientRect();
  return { x: (clientX - (r?.left ?? 0) - stripOffset.value + scrollX.value) / s.value, y: (clientY - (r?.top ?? 0) + lift.value) / s.value };
}
/** 你面前：那間空著的地板（家具搬過去擋住了就換一個地方） */
function frontSpot(room: RoomId = STRIP_ROOMS[viewIdx.value]): { room: RoomId; x: number; y: number } {
  const [x, y] = FRONT_SPOTS[room];
  return openSpot(room, { x, y }, 24, 20, roomItems.value[room], blockMaps.value.pet[room]);
}

function onPetPress(k: HouseCat) {
  menuWas = petMenu.value?.id === k.catId.value ? k.catId.value! : "";
  petMenu.value = null;
  play.closeMenu();
}
function onPetTap(k: HouseCat) {
  const c = k.cat.value;
  if (editMode.value || !c || k.tap()) return;
  if (seek.playing.value) {
    if (seek.pet.value === k) seek.spotted();
    return;
  }
  // 自己躲起來的：被你找到了
  if (k.hiding.value) {
    k.popOut();
    play.showNotice(`找到${c.name}了！`);
    return;
  }
  k.react();
  if (menuWas !== c.id) petMenu.value = { id: c.id, mode: "main" };
  menuWas = "";
}
function onPetMenu(k: HouseCat, what: PetMenuPick) {
  const c = k.cat.value;
  if (!c) return;
  if (what === "trick" || what === "play") {
    petMenu.value = { id: c.id, mode: what };
    return;
  }
  petMenu.value = null;
  if (what === "care") openCatSheet(c.id);
  else if (what === "come") {
    if (!k.come(frontSpot()) && k.listless.value) play.showNotice(`${c.name}沒精神，不想動`);
  } else if (what === "hide") startSeek(k);
  else startToy(k);
}
function onPetTrick(k: HouseCat, t: TrickDef) {
  const c = k.cat.value;
  if (!c) return;
  if (c.affinity < t.affinity) {
    play.showNotice(`${c.name}還不會「${t.name}」，親密度到 ${t.affinity} 才肯做（現在 ${Math.floor(c.affinity)}）`);
    k.react();
    return;
  }
  petMenu.value = null;
  if (k.listless.value) play.showNotice(`${c.name}沒精神，先照顧一下吧`);
  else k.trick(t.id);
}

/** 抱著牠的時候可以放的地方 */
interface DropZone {
  id: "wash" | "eat" | "toilet";
  label: string;
  x: number;
  y: number;
  w: number;
  h: number;
}
const dropZones = computed<DropZone[]>(() => {
  const k = heldPet.value;
  const c = k?.cat.value;
  if (!k || !c) return [];
  const at = (spot: { room: RoomId; x: number; y: number }, art: string[]) => ({ x: stripX(spot), y: spot.y, w: art[0].length, h: art.length });
  const tub = roomItems.value.bath.find((i) => i.id === "bathtub");
  const bowl = c.species === "dog" ? DOG_BOWL_SPOT : c.species === "ferret" ? FERRET_BOWL_SPOT : BOWL_SPOT;
  return [
    { id: "eat", label: "吃飯", ...at(bowl, BOWL_ART.empty) },
    c.species === "dog" ? { id: "toilet", label: "上廁所", ...at(PAD_SPOT, PAD_ART.ready.rows) } : { id: "toilet", label: "上廁所", ...at(LITTER_SPOT, LITTER_ART.clean.rows) },
    ...(tub ? [{ id: "wash" as const, label: "洗澡", x: stripX({ room: "bath", x: tub.x }), y: tub.y, w: tub.w, h: tub.h }] : []),
  ];
});
/** 現在在哪一個上面 */
const dropOn = computed(() => {
  const k = heldPet.value;
  if (!k) return null;
  const x = stripX(k.me);
  const y = k.me.y - k.lift.value - 5;
  return dropZones.value.find((z) => x > z.x - 7 && x < z.x + z.w + 7 && y > z.y - 9 && y < z.y + z.h + 9) ?? null;
});
/** 抱著牠停在哪件家具上面（沙發、床、窗台）：放手就待在那裡 */
const heldOn = computed(() => {
  const k = heldPet.value;
  return k?.on.value ? roomItems.value[k.me.room].find((i) => i.id === k.on.value)?.name : undefined;
});
/** 放手的時候在哪一個上面（heldPet 清掉之後就算不出來了，先記著） */
let droppedOn: DropZone | null = null;
function onPetHeld(k: HouseCat, on: boolean) {
  if (!on) droppedOn = dropOn.value;
  heldPet.value = on ? k : null;
}
function onPetEdge(dir: -1 | 1) {
  const to = viewIdx.value + dir;
  if (to >= 0 && to < STRIP_ROOMS.length && maxScroll.value > 2) scrollToRoom(to, 320);
}
function onPetDrop(k: HouseCat) {
  const zone = droppedOn;
  const c = k.cat.value;
  if (!c) return;
  const no = (why: string) => {
    play.showNotice(why);
    return false;
  };
  k.putDown(() => {
    if (!zone) return false;
    if (zone.id === "wash") {
      const why = k.care("wash");
      return why ? no(why) : true;
    }
    if (zone.id === "eat") {
      const food = SPECIES_INFO[c.species].food;
      if (pets.home.value.stock[food] <= 0) return no("碗裡沒有飼料了，買一點吧");
      if (catLevels(c, Date.now()).food >= hungryBelow(c.species)) return no(`${c.name}還不餓`);
      k.goTo("eat");
      return true;
    }
    return k.guideToBox() || no(`${c.name}現在不想上廁所`);
  });
}

/** 開始玩：滑到那一間、拿出玩具 */
function startToy(k: HouseCat) {
  const c = k.cat.value;
  if (!c || toyPet.value) return;
  if (!k.playStart()) {
    play.showNotice(k.listless.value ? `${c.name}沒精神，不想玩` : `${c.name}正在忙，等一下再玩`);
    return;
  }
  menuOpen.value = false;
  scrollToRoom(stripIndex(k.me.room));
  toyPet.value = k;
}
function endToy(score: number) {
  const k = toyPet.value;
  toyPet.value = null;
  const c = k?.cat.value;
  if (!k || !c) return;
  if (!score) return;
  const why = pets.care(c.id, "play");
  k.refreshLevels();
  play.showNotice(why ?? `${c.name}玩得很開心，心情變好了`);
}

// ----- 躲貓貓 -----
/** 晃一下的家具：先清掉再設，同一件連晃兩次也看得到 */
const rustleKey = ref<string | null>(null);
let rustleTimer: ReturnType<typeof setTimeout> | null = null;
function rustle(room: RoomId, id: string) {
  if (rustleTimer) clearTimeout(rustleTimer);
  rustleKey.value = null;
  void nextTick(() => (rustleKey.value = `${room}:${id}`));
  rustleTimer = setTimeout(() => (rustleKey.value = null), 460);
}
const seek = useHideSeek({
  spots: (k, room) => {
    const a = walkerArt(k.cat.value?.species ?? "cat", k.cat.value?.color);
    return catDeps.hides(room, k.kind.value, a.w, a.h);
  },
  viewing: () => STRIP_ROOMS[viewIdx.value],
  rustle,
  tattle: (text) => {
    if (isHome.value && !lying.value && !soaking.value) play.speak(`小聲說：${text}`, 3200);
  },
  done: (k, found, misses, spot) => {
    const c = k.cat.value;
    if (!c) return;
    scrollToRoom(stripIndex(spot.room));
    const why = pets.care(c.id, "play");
    k.refreshLevels();
    const how = !found ? `${c.name}等不及，自己從${spot.where}跳出來了` : misses === 0 ? `一次就找到！${c.name}躲在${spot.where}` : `找到了！${c.name}躲在${spot.where}`;
    play.showNotice(why ? how : `${how}，心情變好了`, true);
  },
});
function startSeek(k: HouseCat) {
  const c = k.cat.value;
  if (!c || toyPet.value || seek.playing.value) return;
  menuOpen.value = false;
  play.closeMenu();
  if (!seek.start(k)) play.showNotice(k.listless.value ? `${c.name}沒精神，不想玩` : k.mode.value === "free" ? `${c.name}找不到地方躲` : `${c.name}正在忙，等一下再玩`);
}

/** 牠或要去的地方在畫面上（走出畫面的路上還看得到，要繼續畫） */
function petOnScreen(k: HouseCat): boolean {
  const on = (at: { room: RoomId; x: number }) => {
    const x = u(stripX(at)) + stripOffset.value - scrollX.value;
    return x > -50 && x < stageW.value + 50;
  };
  return on(k.me) || (!!k.leaving.value && on(k.leaving.value));
}
/** 牠點得到的範圍排在哪：平常在家具上面，看得到就點得到；躲起來、窩在衣服上、站在他後面的時候照原本的前後 */
function petHitZ(k: HouseCat): number {
  const z = zOf(k.depth.value);
  const behindHim = isHome.value && k.me.room === life.me.room && z < meZ.value && Math.abs(k.me.x - life.me.x) < 22;
  return k.hiding.value || behindHim || k.act.value === CLOTHES_ACT ? z : LAYER.over - 5;
}
/** 點了房間裡的某個地方：附近的寵物轉頭看一下 */
function petsLook(clientX: number, clientY: number) {
  if (!walkerIds.value.length) return;
  const h = toHouse(clientX, clientY);
  for (const k of kitties) {
    if (k.cat.value && !k.away.value && k.mode.value === "free" && !k.walking.value && !k.listless.value && petOnScreen(k) && Math.random() < 0.7) k.lookAt(h.x, h.y, 1800);
  }
}

/** 有人回來了：最近的、醒著的寵物跑去迎接 */
function greetAt(spot: { room: RoomId; x: number; y: number }, him: boolean) {
  if (document.hidden || guideOpen.value || toyPet.value) return;
  const dist = (k: HouseCat) => Math.abs(stripX(k.me) - stripX(spot));
  const [first, second] = kitties.filter((k) => k.canGreet()).sort((a, b) => dist(a) - dist(b));
  first?.greet(spot, him);
  // 狗一定會跟著湊熱鬧
  if (second?.isDog.value) second.greet({ ...spot, x: Math.min(ROOM_W - 14, Math.max(14, spot.x + (spot.x > ROOM_W / 2 ? -26 : 26))) }, him);
}
let greetTimer: ReturnType<typeof setTimeout> | null = null;
function greetSoon(ms: number, him: boolean) {
  if (greetTimer) clearTimeout(greetTimer);
  greetTimer = setTimeout(() => {
    greetTimer = null;
    if (him) {
      if (isHome.value) greetAt({ room: life.me.room, x: Math.min(Math.max(life.me.x + (life.me.x > ROOM_W / 2 ? -16 : 16), 12), ROOM_W - 12), y: Math.min(life.me.y + 4, 272) }, true);
    } else greetAt(frontSpot(), false);
  }, ms);
}
watch(isHome, (v, was) => {
  if (v && was === false && started) greetSoon(900, true);
});

const catSheetOpen = ref(false);
const catSheetFocus = ref<string | null>(null);
const catMessage = ref("");
const catBusy = ref(false);
const catNow = ref(Date.now());

const iconImages = Object.fromEntries(Object.entries(ICON_ART).map(([k, a]) => [k, pixelSvg(a.rows, a.palette)])) as Record<keyof typeof ICON_ART, string>;

/** 飼料碗：有養貓才放；有貓糧時碗裡是滿的。貓狗站在碗後面低頭吃，碗排在牠們前面，剛好蓋住下巴 */
const bowlImages = { empty: shadedSvg(BOWL_ART.empty, BOWL_PALETTE), full: shadedSvg(BOWL_ART.full, BOWL_PALETTE) };
const bowlStyle = computed(() => propStyle(BOWL_SPOT, sizeOf(BOWL_ART.empty), { shade: true }));
/** 狗碗：在貓碗右邊，藍色 */
const dogBowlImages = { empty: shadedSvg(BOWL_ART.empty, DOG_BOWL_PALETTE), full: shadedSvg(BOWL_ART.full, DOG_BOWL_PALETTE) };
const dogBowlStyle = computed(() => propStyle(DOG_BOWL_SPOT, sizeOf(BOWL_ART.empty), { shade: true }));

/** 尿布墊（浴室，浴墊下面）：沒有了只剩一個框；有狗等著被帶過去時亮起來 */
const padImages = { ready: pixelSvg(PAD_ART.ready.rows, PAD_ART.ready.palette), empty: pixelSvg(PAD_ART.empty.rows, PAD_ART.empty.palette) };
const padStyle = computed(() => propStyle(PAD_SPOT, sizeOf(PAD_ART.ready.rows), { flat: true }));
const padWanted = computed(() => kitties.some((k) => k.isDog.value && k.picked.value));

/** 籠子（客廳角落，疊起來）：籠子的圖只畫一次，裡面的動物照花色畫 */
const cageImages = Object.fromEntries(Object.entries(CAGE_ART).map(([k, rows]) => [k, pixelSvg(rows, CAGE_PALETTE)])) as Record<keyof typeof CAGE_ART, string>;
const cageBacks = Object.fromEntries(
  (Object.keys(CAGE_DEFS) as CagedSpecies[]).map((sp) => {
    const d = CAGE_DEFS[sp];
    if (sp === "hamster") return [sp, { back: cageImages.back, backOff: cageImages.back, front: cageImages.front }];
    return [sp, { back: pixelSvg(d.back, d.palette), backOff: pixelSvg(d.backOff ?? d.back, d.palette), front: pixelSvg(d.front, d.palette) }];
  }),
) as Record<CagedSpecies, { back: string; backOff: string; front: string }>;
/** 籠子裡的動物：每隻一個，自己過自己的生活（動作在 petAnim/caged.ts） */
const cageActors = new Map<string, CagedPet>();
function cageActor(id: string, species: CagedSpecies): CagedPet {
  const key = `${species}:${id}`;
  let a = cageActors.get(key);
  if (!a) {
    a = makeCaged(species);
    a.onVoice = (text) => sayFrom(id, text);
    cageActors.set(key, a);
  }
  return a;
}
const cagePalettes = new Map<string, Record<string, string>>();
function cagePaletteOf(species: CagedSpecies, color: PetColor) {
  const key = `${species}:${color}`;
  let p = cagePalettes.get(key);
  if (!p) cagePalettes.set(key, (p = cagedPalette(SPECIES_COLORS[species][color]?.palette ?? {})));
  return p;
}
/** 籠子冒出來的字（嗶嗶！）、愛心 */
const cageVoice = ref<{ id: string; text: string } | null>(null);
const cageFx = ref<{ id: string; kind: string; key: number } | null>(null);
let voiceTimer: ReturnType<typeof setTimeout> | null = null;
let cageFxTimer: ReturnType<typeof setTimeout> | null = null;
function sayFrom(id: string, text: string) {
  cageVoice.value = { id, text };
  if (voiceTimer) clearTimeout(voiceTimer);
  voiceTimer = setTimeout(() => (cageVoice.value = null), 1100);
}
/** 有人理籠子裡的那隻：牠馬上反應，冒愛心 */
function cueCage(id: string, what: CageCue) {
  const sp = pets.catById(id)?.species;
  if (!sp) return;
  cageActors.get(`${sp}:${id}`)?.cue(what);
  petClock.wake();
  if (what === "hello" || what === "beep") return;
  cageFx.value = { id, kind: what === "bite" ? "annoyed" : "heart", key: Date.now() };
  if (cageFxTimer) clearTimeout(cageFxTimer);
  cageFxTimer = setTimeout(() => (cageFx.value = null), 1600);
}

/** 蜜袋鼯在他身上的位置：肩上（面向的那一側後面一點）、口袋（腰的高度，只露出上半身） */
const gliderStyle = computed(() => {
  const g = gliderOnHim.value;
  const w = spriteSize.value.w;
  const h = spriteSize.value.h;
  // 坐著的時候他整個往下移
  const drop = u(seatShift.value?.drop ?? sit.value?.cut ?? 0);
  const side = life.facing.value > 0 ? -1 : 1;
  const at = g?.where === "pocket" ? { x: side * w * 0.12, y: -h * 0.36 + drop + u(4) } : { x: side * w * 0.36, y: -h * 0.57 + drop + u(8) };
  const foot = g?.rider.at ?? { x: 0, y: 0 };
  return { left: `${at.x - u(foot.x / 2)}px`, top: `${at.y - u(foot.y / 2 + 0.5)}px`, width: `${u(CAGE_W)}px`, height: `${u(CAGE_H)}px` };
});
const riders = { shoulder: new GliderRider("shoulder"), pocket: new GliderRider("pocket") };
/** 他現在有空讓蜜袋鼯爬上來：在家、醒著、沒在泡澡、沒在陪狗散步 */
const residentFree = computed(() => isHome.value && !lying.value && !soaking.value && !walkUntil.value);
/** 跑到他身上的蜜袋鼯（一次一隻）：晚上在肩上、白天在口袋裡 */
const gliderOnHim = computed(() => {
  const t = now.value.getTime();
  for (const c of pets.home.value.cats) {
    if (c.species !== "glider" || awayUntil(c) > t) continue;
    const where = gliderOut(c, scene.value, catListless(catLevels(c, t), !!c.sickSince), t, residentFree.value);
    if (where) return { cat: c, where, rider: riders[where], palette: cagePaletteOf("glider", c.color) };
  }
  return null;
});

/** 每個籠子現在的樣子。大概在做什麼（跑滾輪、吃、睡）跟著時鐘一分鐘算一次，細的動作在 petAnim/caged.ts */
const cages = computed(() => {
  const t = now.value.getTime();
  const fridge = isHome.value && life.act.value === "fridge" && !life.walking.value;
  // 從最下面那個往上疊：每個貼著下面那個的頂（矮的圍欄上面不會空一截）
  let bottom = CAGE_SPOTS[0].y + CAGE_H;
  return pets.home.value.cats
    .filter((c) => !roams(c))
    .slice(0, CAGE_SPOTS.length)
    .map((c) => {
      const species = c.species as CagedSpecies;
      const spot = { ...CAGE_SPOTS[0], y: bottom - CAGE_H };
      const topRow = cageTopRow(species);
      bottom -= CAGE_H - topRow;
      const away = awayUntil(c) > t;
      const levels = catLevels(c, t);
      const listless = catListless(levels, !!c.sickSince);
      const onHim = gliderOnHim.value?.cat.id === c.id;
      const pose = cagedPose(c, scene.value, listless, t, levels.mood);
      const backs = cageBacks[species];
      const label = away
        ? "在醫院"
        : onHim
          ? `跑到${pronoun.value}身上了`
          : c.sickSince
            ? "生病了"
            : ({ run: "在跑滾輪", sleep: "在睡覺", eat: "在吃東西", popcorn: "開心地跳起來", pouch: "窩在睡袋裡", climb: "在籠子裡爬", coil: "盤著", stretch: "伸長身子" } as Record<string, string>)[pose] ?? "醒著";
      return {
        cat: c,
        species,
        pose,
        actor: away || onHim ? null : cageActor(c.id, species),
        palette: cagePaletteOf(species, c.color),
        back: species === "snake" && c.lampUntil <= t ? backs.backOff : backs.back,
        front: backs.front,
        // 天竺鼠：他開冰箱時嗶嗶叫討菜
        beep: species === "guineaPig" && fridge && !away && !c.sickSince,
        sick: !!c.sickSince && !away,
        /** 籠子看得到的頂端（頭上的圖示、嗶嗶叫的泡泡放這裡） */
        top: u(topRow) - 14,
        x: stripX(spot),
        style: {
          left: `${u(stripX(spot))}px`,
          top: `${u(spot.y)}px`,
          width: `${u(CAGE_W)}px`,
          height: `${u(CAGE_H)}px`,
        },
        z: zOf(CAGE_SPOTS[0].y + CAGE_H),
        label,
      };
    });
});

watch(
  () => cages.value.map((c) => `${c.cat.id}:${c.pose}:${c.beep}`).join(),
  () => {
    for (const c of cages.value) {
      if (!c.actor) continue;
      c.actor.pose = c.pose;
      if (c.beep) cueCage(c.cat.id, "beep");
    }
  },
  { immediate: true },
);

/** 點籠子：天竺鼠在討菜就直接餵一份蔬菜；不然牠過來看你，冒出小選單 */
function onCageTap(c: (typeof cages.value)[number]) {
  if (editMode.value) return;
  const open = menuWas === c.cat.id;
  menuWas = "";
  if (!c.actor) {
    openCatSheet(c.cat.id);
    return;
  }
  if (c.beep) {
    onCageMenu(c, "treat");
    return;
  }
  cueCage(c.cat.id, "hello");
  petMenu.value = open ? null : { id: c.cat.id, mode: "cage" };
}
function cageMenu(species: CagedSpecies) {
  const treat = { hamster: "葵花子", guineaPig: "蔬菜", glider: "麵包蟲", snake: "" }[species];
  return [{ id: "care", label: "照顧" }, { id: "pet", label: "摸摸" }, ...(treat ? [{ id: "treat", label: `餵${treat}` }] : [])];
}
function onCageMenu(c: (typeof cages.value)[number], what: string) {
  const { id, name } = c.cat;
  if (what === "care") {
    petMenu.value = null;
    openCatSheet(id);
    return;
  }
  const why = pets.care(id, what as CatCare);
  if (why === "bite") {
    petMenu.value = null;
    cueCage(id, "bite");
    play.showNotice(`被咬了一口！${name}還跟你不太熟，多餵幾次葵花子`);
    return;
  }
  if (why) {
    play.showNotice(why);
    return;
  }
  cueCage(id, what as CageCue);
  play.showNotice(cageThanks(c.species, what as CatCare, name));
}
/** 照顧完籠子裡的那隻說什麼 */
function cageThanks(sp: CagedSpecies, kind: CatCare, name: string): string {
  if (kind === "wash") return sp === "snake" ? "噴好水了，飼養箱濕濕的" : sp === "glider" ? "籠子清乾淨了" : "換好木屑了，籠子乾乾淨淨";
  if (kind === "treat") return sp === "guineaPig" ? `${name}吃到蔬菜，開心地跳起來` : sp === "glider" ? `${name}抱著麵包蟲吃得好開心` : `${name}抱著葵花子啃得好開心`;
  return sp === "snake" ? `${name}慢慢纏在你手上，涼涼的` : `${name}瞇起眼睛，好像很舒服`;
}

/** 雪貂藏起來的東西：露出一角，點了找到 */
const stashImage = pixelSvg(STASH_ART.rows, STASH_ART.palette);
const stashSpot = computed(() => {
  const st = pets.home.value.stash;
  const spot = st ? STASH_BY_ID[st.spot] : null;
  if (!st || !spot) return null;
  return {
    label: `${spot.where}好像藏了什麼，點了找出來`,
    style: propStyle(spot, sizeOf(STASH_ART.rows)),
  };
});

/** 雪貂的碗：在貓碗左邊，綠色 */
const ferretBowlImages = {
  empty: shadedSvg(BOWL_ART.empty, { ...BOWL_PALETTE, r: "#7FB04A" }),
  full: shadedSvg(BOWL_ART.full, { ...BOWL_PALETTE, r: "#7FB04A" }),
};
const ferretBowlStyle = computed(() => propStyle(FERRET_BOWL_SPOT, sizeOf(BOWL_ART.empty), { shade: true }));
function cageOnScreen(x: number): boolean {
  const left = u(x) + stripOffset.value - scrollX.value;
  return left > -u(CAGE_W) && left < stageW.value;
}

/** 貓砂盆（浴室）：乾淨、髒、沒貓砂 */
const litterImages = Object.fromEntries(Object.entries(LITTER_ART).map(([k, a]) => [k, shadedSvg(a.rows, a.palette)])) as Record<keyof typeof LITTER_ART, string>;
const litterState = computed(() => (pets.home.value.stock.litter <= 0 ? "empty" : pets.home.value.box >= BOX_FULL_NEAT ? "dirty" : "clean"));
const litterStyle = computed(() => propStyle(LITTER_SPOT, sizeOf(LITTER_ART.clean.rows), { shade: true }));
/** 有貓在等著被帶去貓砂盆：貓砂盆亮起來 */
const litterWanted = computed(() => kitties.some((k) => !k.isDog.value && k.picked.value));

/** 地上的便便（點了清掉，沒有錢） */
const messSpots = computed(() =>
  Object.entries(pets.home.value.messes).flatMap(([id, kind]) => {
    const spot = MESS_BY_ID[id];
    if (!spot) return [];
    const box = { x: spot.x, y: spot.y, ...MESS_SIZE[kind] };
    return [{ id, room: spot.room, box, kind, src: messImage(kind), style: propStyle(spot, MESS_SIZE[kind], { flat: kind === "pee" }) }];
  }),
);

// ===== 清掉的那一下、濕腳印 =====

const WET_DIRT: Record<string, WetInk> = { "k-spill": "milk", "t-puddle": "water", "t-foam": "soap" };
/** 地上濕濕的地方：寵物踩過會留下腳印 */
const wetSpots = computed<WetSpot[]>(() => [
  // 濕腳印那一長條只有上面那灘是水
  ...dirtSpots.value.flatMap((d) => (WET_DIRT[d.id] ? [{ room: d.room, ...d.box, h: Math.min(d.box.h, 13), ink: WET_DIRT[d.id] }] : [])),
  ...messSpots.value.flatMap((m) => (m.kind === "pee" ? [{ room: m.room, ...m.box, ink: "pee" as const }] : [])),
]);
const messFx = useMessFx({ still, wet: () => wetSpots.value });
const pawImages = Object.fromEntries(
  Object.entries({ water: "#bfe3f5", milk: "#fffaf2", soap: "#a6dcae", pee: "#ecd06a" }).map(([k, c]) => [k, pixelSvg(PAW_ROWS, { w: c })]),
) as Record<WetInk, string>;
const pawStyle = (p: { room: RoomId; x: number; y: number; delay: number; wet: number }) => ({
  left: `${u(stripX(p) - 2.5)}px`,
  top: `${u(p.y - 3)}px`,
  width: `${u(5)}px`,
  height: `${u(5)}px`,
  zIndex: LAYER.mark,
  animationDelay: `${Math.round(p.delay)}ms`,
  "--wet": 0.35 + p.wet * 0.6,
});

/** 工具放在髒污上：掃把立著，抹布、海綿貼著地 */
const TOOL_SIZE = { broom: { w: 14, h: 32 }, mop: { w: 16, h: 32 }, cloth: { w: 16, h: 10 }, sponge: { w: 15, h: 12 } };
/** hand：他在髒污的哪一邊（1 = 右邊）。桿子往他那邊斜、靠近他那一側掃；0 = 你點的，整片擦過去 */
function toolStyle(box: Box, tool: CleanTool, hand = 0) {
  const t = TOOL_SIZE[tool];
  // 一長條的水漬只擦上面那灘
  const base = Math.min(box.h, 16);
  const room = (box.w - t.w) / 2;
  const reach = hand ? 3 : Math.max(2, room + 2);
  const x = room + hand * Math.max(0, room - 1);
  return { left: `${u(x)}px`, top: `${u(base - t.h + (t.h > 20 ? 1 : -1))}px`, "--lean": `${hand * 22}deg`, width: `${u(t.w)}px`, height: `${u(t.h)}px`, "--reach": `${u(reach)}px`, "--px": `${s.value}px` };
}

type MessLike = { id: string; room: RoomId; box: Box; src: string; style: Record<string, string | number> };
const messById = (id: string): MessLike | undefined => dirtSpots.value.find((d) => d.id === id) ?? messSpots.value.find((m) => m.id === id);
/** 清掉的那一下：擦一擦（或撿起來）、冒亮晶晶。東西已經從存檔拿掉了，這裡只是畫面 */
function sweepAway(id: string, how?: "shine") {
  const m = messById(id);
  if (!m) return;
  const name = how ? null : cleanToolOf(id);
  const tool = name && { src: messImage(`tool-${name}`), name, style: toolStyle(m.box, name) };
  messFx.sweep({ src: m.src, tool, how: how ?? (tool ? "wipe" : "pick"), style: { ...m.style, zIndex: Math.max(Number(m.style.zIndex), zOf(m.box.y + m.box.h)) + 2 } });
}
function cleanDirt(id: string) {
  sweepAway(id);
  void chores.clean(id, "user");
}
function cleanPetMess(id: string) {
  sweepAway(id);
  pets.cleanMess(id);
}

/** 他在清哪一處：拿著工具在上面掃；背對我們洗碗的時候看不到手 */
const broomView = computed(() => {
  const id = working.value;
  const m = id ? messById(id) : undefined;
  const tool = id ? cleanToolOf(id, "resident") : null;
  if (!m || !tool || meAct.value?.pose === "back") return null;
  return { src: messImage(`tool-${tool}`), style: { ...m.style, zIndex: Math.max(Number(m.style.zIndex), meZ.value) + 1 }, inner: toolStyle(m.box, tool, life.me.x > m.box.x + m.box.w / 2 ? 1 : -1) };
});
// 走到了：轉過去對著髒的地方
watch(working, (id) => {
  const m = id ? messById(id) : undefined;
  if (m) life.facing.value = m.box.x + m.box.w / 2 > life.me.x ? 1 : -1;
});
// 衣服收走了：窩在上面的那隻站起來
watch(
  () => "b-clothes" in chores.dirt.value,
  (there) => {
    if (!there) kitties.forEach((k) => k.nestGone());
  },
);

function openCatSheet(focus: string | null = null) {
  if (editMode.value) return;
  catMessage.value = "";
  catNow.value = Date.now();
  catSheetFocus.value = focus;
  catSheetOpen.value = true;
}

/** 面板裡的動作：做完重算數值；沒做成的原因顯示在面板 */
async function catAction(run: () => Promise<string | null> | string | null, after?: () => void) {
  if (catBusy.value) return;
  catBusy.value = true;
  // 先清掉：同一句話再出現一次（換一隻摸）也看得到
  catMessage.value = "";
  try {
    const why = await run();
    catMessage.value = why ?? "";
    catNow.value = Date.now();
    if (!why) after?.();
  } finally {
    catBusy.value = false;
  }
}

function adoptCat(name: string, color: PetColor, species: PetSpecies) {
  void catAction(
    () => pets.adopt(name, color, species),
    () => (catMessage.value = ""),
  );
}

function careCat(id: string, kind: CatCare) {
  const k = kittyOf(id);
  if (!k) {
    // 倉鼠：在籠子裡，沒有動畫，照顧完面板留著
    void catAction(() => {
      const why = pets.care(id, kind);
      if (why === "bite") cueCage(id, "bite");
      if (why === "bite") return "被咬了一口！牠還跟你不太熟，多餵幾次葵花子";
      if (why) return why;
      const c = pets.catById(id);
      if (kind === "pet" || kind === "treat") cueCage(id, kind);
      return cageThanks(c?.species as CagedSpecies, kind, c?.name || "牠");
    });
    return;
  }
  void catAction(
    () => k.care(kind),
    () => {
      // 洗澡、罐頭、逗牠有動畫：收起面板讓使用者看得到
      if (kind === "pet" || kind === "treat") return;
      catSheetOpen.value = false;
      scrollToRoom(stripIndex(kind === "wash" ? "bath" : kind === "can" ? BOWL_SPOT.room : k.me.room));
    },
  );
}

function trainCat(id: string) {
  const k = kittyOf(id);
  if (!k) return;
  void catAction(
    () => k.trainNow(),
    () => {
      catSheetOpen.value = false;
      scrollToRoom(stripIndex(k.me.room));
      play.showNotice(`${k.cat.value?.name ?? "牠"}想上廁所了：點牠，再點浴室的${k.isDog.value ? "尿布墊" : "貓砂盆"}`);
    },
  );
}

// ===== 狗散步：他帶狗出門，兩個都不在家 =====

/** 他陪狗散步（或去買菜）到什麼時候（0 = 沒有）。從狗的 outUntil、買菜的 trip 算出來 */
const walkUntil = ref(0);
/** 出門是去買菜 */
const shopping = ref(false);
const walkDogName = ref("狗");
let walkTimer: ReturnType<typeof setTimeout> | null = null;

/** 打開小屋、回到前景時對一下：狗還在外面、還在買菜 → 他也不在家；時間到了 → 他從大門回來 */
function syncWalk() {
  const t = Date.now();
  const out = pets.home.value.cats.filter((c) => c.species === "dog" && c.outUntil > Math.max(c.vetUntil, t));
  const bought = food.settleTrip(t);
  const trip = food.kitchen.value.trip?.until ?? 0;
  const until = Math.max(trip, 0, ...out.map((c) => c.outUntil));
  shopping.value = trip > 0;
  now.value = new Date(t);
  if (bought) play.showNotice(`${pronoun.value}買菜回來了：${bought}，放進冰箱了`);
  if (out.length) walkDogName.value = out.map((c) => c.name).join("、");
  if (walkTimer) clearTimeout(walkTimer);
  walkTimer = null;
  if (until > t) {
    walkUntil.value = until;
    if (life.home.value) life.leave();
    walkTimer = setTimeout(syncWalk, until - t);
    return;
  }
  if (!walkUntil.value) return;
  walkUntil.value = 0;
  if (document.hidden || !residentId.value || !loaded.value) return;
  if (status.value !== "away" && status.value !== "date" && !life.home.value) {
    life.start(true);
    // 買菜回來：先把東西放進冰箱
    if (bought && life.ask("fridge")) carrying.value = true;
  }
}

function walkDog(id: string) {
  void catAction(
    () => {
      if (!isHome.value) return `${pronoun.value}不在家，等${pronoun.value}回來再去散步`;
      if (lying.value || status.value === "sleep") return `${pronoun.value}在睡覺`;
      if (status.value === "busy") return `${pronoun.value}在忙，等一下再去`;
      return pets.walk(id, residentId.value ?? undefined);
    },
    () => {
      catSheetOpen.value = false;
      syncWalk();
    },
  );
}

function onMeTap() {
  if (editMode.value || !residentId.value) return;
  // 看電影時：他在偷看你、打瞌睡、嚇到，點他就是一起反應
  if (movie.tapHim()) return;
  play.toggleMenu();
}

/** 兩個按鈕的位置（相對他的腳）：他靠近畫面邊邊時往裡面挪，不會被切掉 */
const menuLeft = computed(() => {
  const base = lying.value && !sleepUpright.value ? -u(charUnits.value / 2) : 0;
  const x = u(mePos.value.x) + stripOffset.value - scrollX.value + base;
  const half = 74;
  return base + Math.min(Math.max(x, half), Math.max(half, stageW.value - half)) - x;
});

function chatFromMenu() {
  play.closeMenu();
  openChat();
}

/** 他留的東西放在哪（跟著那件家具走）；那間房還沒讀好、家具不見了就不顯示 */
const giftSpots = computed(() =>
  play.gifts.value.flatMap((g) => {
    const def = GIFTS[g.kind];
    const anchor = roomItems.value[def.room]?.find((i) => i.id === def.anchor);
    if (!anchor) return [];
    const art = GIFT_ART[g.kind];
    const left = u(stripX({ room: def.room, x: anchor.x + def.dx }));
    const onScreen = left + stripOffset.value - scrollX.value;
    return [
      {
        kind: g.kind,
        label: g.kind === "note" ? `${pronoun.value}留了一張紙條，點了看` : `${pronoun.value}煮的${g.text}，點了收下`,
        src: giftImages[g.kind],
        // 不在畫面上的不動
        offscreen: onScreen < -40 || onScreen > stageW.value + 40,
        style: {
          left: `${left}px`,
          top: `${u(anchor.y + def.dy)}px`,
          width: `${u(art.rows[0].length)}px`,
          height: `${u(art.rows.length)}px`,
          zIndex: zOf(anchor.depth) + 1,
        },
      },
    ];
  }),
);
const giftImages = Object.fromEntries(Object.entries(GIFT_ART).map(([k, a]) => [k, pixelSvg(a.rows, a.palette)])) as Record<GiftKind, string>;


const spriteSet = computed(() => `${currentBase.value}-${life.facing.value > 0 ? "right" : "left"}`);
const spriteSrc = computed(() => {
  const dir = life.facing.value > 0 ? "right" : "left";
  const n = life.walking.value ? (frame.value % 6) + 1 : 1;
  return `${ASSET}chars/${currentBase.value}/walk-${dir}-${n}.png`;
});
/** 紙娃娃現在用哪個動作：有畫的就用，沒畫的先用正面 */
/** 睡覺的圖還沒畫：用正面站姿自動做的那張（dollCompose，只有頭、閉眼），放在枕頭上 */
const autoSleepFrom = computed(() => (doll.value && !doll.value.poses[SLEEP_POSE] ? autoSleepSource(doll.value) : null));
const autoSleep = computed(() => (lying.value || soaking.value) && !!autoSleepFrom.value);
/** 睡覺時是直的（頭在枕頭上、身體在被子裡）；只有側面圖的舊紙娃娃和暫用的走路圖才轉 90 度躺著 */
const sleepUpright = computed(() => lying.value && !!doll.value && (!!doll.value.poses[SLEEP_POSE] || autoSleepFrom.value === "front"));
const dollPoseKey = computed<string | null>(() => {
  const d = doll.value;
  if (!d) return null;
  if (autoSleep.value) return SLEEP_POSE;
  const dir = life.facing.value > 0 ? "right" : "left";
  // 被摸頭時轉過來看你（正面）
  const want = life.walking.value ? [`walk-${dir}`, "walk", "front"] : play.mood.value ? ["front"] : [meAct.value?.pose ?? "front", "front"];
  for (const k of want) if (d.poses[k]) return k;
  return Object.keys(d.poses)[0] ?? null;
});
const dollPose = computed<DollPose | null>(() => {
  const d = doll.value;
  if (!d || !dollPoseKey.value) return null;
  // 自動做的睡覺圖跟拿來做的那個動作一樣大，只有一格
  if (autoSleep.value && autoSleepFrom.value) return { ...d.poses[autoSleepFrom.value], frames: 1 };
  return d.poses[dollPoseKey.value] ?? null;
});

/** 這個動作疊好的每一格（照他的外觀換好色）；每格都放，只顯示現在這格（換格時不會閃） */
const dollFrames = computed(() => (dollPoseKey.value ? (composedLook.value?.[dollPoseKey.value] ?? []) : []));
/** 好幾格的動作現在在第幾格（frame 每 110ms 加一） */
const dollFrame = computed(() => {
  const p = dollPose.value;
  if (!p?.frames || p.frames < 2) return 0;
  return Math.floor((frame.value * 110) / (p.ms ?? 150)) % p.frames;
});
const dollAnimated = computed(() => (dollPose.value?.frames ?? 1) > 1);
/** 畫的方向跟現在走的方向相反就左右翻 */
const dollFlip = computed(() => {
  const faces = dollPose.value?.faces;
  if (!faces || lying.value) return false;
  return (faces === "left") !== (life.facing.value < 0);
});

/** 小人高幾格：紙娃娃照原尺寸，暫用的走路圖拉成 CHAR_HEIGHT */
const charUnits = computed(() => dollPose.value?.h ?? CHAR_HEIGHT);

/** 坐在哪件家具上（打電腦坐椅子）：走路、躺著、那件家具不在就是站著 */
const seatedOn = computed(() => {
  const seat = life.walking.value || lying.value ? undefined : meAct.value?.seat;
  return seat && roomItems.value[life.me.room].some((i) => i.id === seat) ? seat : null;
});
/** 坐下時往下移幾格、下面藏起來幾格（腳在椅子後面） */
/** 面向你坐在哪件家具上面（沙發、床尾）；沒有紙娃娃（暫用的走路圖）就站著 */
const sittingOn = computed(() => {
  const at = life.walking.value || lying.value || !dollPose.value ? undefined : meAct.value?.on;
  return at && roomItems.value[life.me.room].some((i) => i.id === at) ? at : null;
});
/** 面向你坐著：上半身留幾格、腳留幾格，中間那一截藏起來（上半身往下移 cut 格接上） */
const sit = computed(() => {
  if (!sittingOn.value) return null;
  const h = charUnits.value;
  const body = Math.round(h * SIT_BODY);
  const feet = Math.round(h * SIT_FEET);
  return { body, feet, cut: h - body - feet };
});
const seatShift = computed(() => {
  if (!seatedOn.value) return null;
  const h = charUnits.value;
  return { drop: Math.round(h * SEAT_DROP), legs: Math.round(h * SEAT_LEGS) };
});

const spriteSize = computed(() => {
  const p = dollPose.value;
  if (p) return { w: u(p.w), h: u(p.h) };
  const sz = walkSizes.value[spriteSet.value] ?? { w: 180, h: 312 };
  const h = u(CHAR_HEIGHT);
  return { w: (sz.w / sz.h) * h, h };
});

/** 點得到他的高度：睡覺、泡澡時只露出頭，下面留給床和浴缸（不然點棉被會變成點他） */
const hitH = computed(() => spriteSize.value.h * (autoSleep.value ? 0.5 : 1));

/** 他的腳在畫面上的位置（橫條或浴室裡的座標） */
const mePos = computed(() => {
  if (lying.value && meAct.value.lie) {
    const p = followAnchor(meAct.value.lie, meAct.value.anchor, currentOf("bedroom"), defaultsOf("bedroom"));
    return { x: stripX({ room: "bedroom", x: p.x }), y: p.y };
  }
  return { x: stripX(life.me), y: life.me.y - (life.walking.value ? 0 : (meAct.value?.lift ?? 0)) };
});

// 用位移（transform）移動：不用每一格重新排版，交給顯示晶片處理，比改 left/top 省電
const meStyle = computed(() => ({
  transform: `translate(${u(mePos.value.x)}px, ${u(mePos.value.y)}px)`,
  transition: lying.value ? "none" : `transform ${life.moveMs.value}ms linear`,
}));

const spriteStyle = computed(() => {
  const { w, h } = spriteSize.value;
  const seat = seatShift.value;
  return {
    width: `${w}px`,
    height: `${h}px`,
    left: `${-w / 2}px`,
    top: `${-h + (dollPose.value ? 0 : u(1)) + (seat ? u(seat.drop) : 0) + (sit.value ? u(sit.value.cut) : 0)}px`,
    // 坐著：腳那一段藏起來（在椅子後面；坐沙發的腳另外畫）
    clipPath: seat ? `inset(0 0 ${u(seat.legs)}px 0)` : sit.value ? `inset(0 0 ${h - u(sit.value.body)}px 0)` : undefined,
    // 躺下：先用站姿轉 90 度代替（之後換成睡覺的圖）；紙娃娃沒有走路的圖時，走路一上一下跳
    // 有畫睡覺的圖（已經是躺著的）就不轉
    transform: lying.value
      ? sleepUpright.value
        ? undefined
        : autoSleep.value && dollPose.value?.faces === "right"
          ? "rotate(-90deg) scaleX(-1)"
          : "rotate(-90deg)"
      : dollFlip.value
        ? "scaleX(-1)"
        : dollPose.value && !dollAnimated.value && life.walking.value && frame.value % 2
          ? `translateY(${-u(1)}px)`
          : undefined,
    transformOrigin: lying.value && !sleepUpright.value ? "50% 100%" : undefined,
  };
});

/** 坐沙發時的腳：同一張圖只留最下面那一截 */
const feetStyle = computed(() => {
  if (!sit.value) return undefined;
  const { w, h } = spriteSize.value;
  return { width: `${w}px`, height: `${h}px`, left: `${-w / 2}px`, top: `${-h}px`, clipPath: `inset(${h - u(sit.value.feet)}px 0 0 0)` };
});

const meVisible = computed(() => {
  if (!isHome.value) return false;
  const x = u(mePos.value.x) + stripOffset.value - scrollX.value;
  return x > -20 && x < stageW.value + 20;
});

/** 洗澡時把浴簾拉上：蓋在他和浴缸中間，看得到裡面的影子。浴簾、浴缸搬開了就不拉 */
const curtain = computed(() => {
  if (!isHome.value || life.walking.value || life.act.value !== "shower" || editMode.value) return null;
  const bath = roomItems.value.bath;
  const it = bath.find((i) => i.id === "curtain");
  const tub = bath.find((i) => i.id === "bathtub");
  if (!it || !tub || Math.abs(it.x - tub.x) > 6 || Math.abs(it.y + it.h - tub.y) > 8) return null;
  const skin = roomSkins.value.bath?.curtain;
  return {
    src: skin ? `${ASSET}skins/bath/curtain/${skin}-closed.png` : `${ASSET}bath/items/curtain-closed.png`,
    style: { left: `${u(stripX({ room: "bath", x: it.x }))}px`, top: `${u(it.y)}px`, width: `${u(it.w)}px`, height: `${u(it.h)}px`, zIndex: zOf(tub.depth) - 1 },
  };
});

/** 他排在哪一層：靠牆那排家具（書桌、書櫃、門）永遠在他後面；泡澡時在浴缸後面、坐椅子時在椅子和書桌中間 */
const meZ = computed(() => {
  const room = life.me.room;
  const zItem = (id: string | null | undefined) => {
    const it = id ? roomItems.value[room].find((i) => i.id === id) : undefined;
    return it ? zOf(it.depth) : 0;
  };
  if (lying.value) return zItem("bed");
  const behind = life.walking.value ? 0 : zItem(meAct.value?.behind);
  if (behind) return behind - 2;
  const seat = zItem(seatedOn.value);
  if (seat) return seat - 1;
  return Math.max(zOf(Math.max(life.depth.value, floorTop(room) + 2)), sittingOn.value ? zItem(sittingOn.value) : 0);
});

const steam = computed(() => {
  const a = meAct.value;
  if (!a?.steam || life.walking.value) return null;
  const p = followAnchor(a.steam, a.anchor, currentOf(a.room), defaultsOf(a.room));
  const from = roomItems.value[a.room].find((i) => i.id === a.anchor);
  return { x: stripX({ room: a.room, x: p.x }), y: p.y, z: zOf(from?.depth ?? 0) + 1 };
});

const bubbleText = computed(() => {
  if (play.menuOpen.value || toyPet.value) return "";
  if (play.say.value) return play.say.value;
  if (unread.value > 0) return `💬 ${unread.value > 99 ? "99+" : unread.value}`;
  if (life.walking.value || movie.watching.value) return "";
  return meAct.value?.label ?? "";
});

// ===== 可以點的家具 =====
const showAll = ref(false);
const flashKey = ref<string | null>(null);
const choosing = ref<{ name: string; options: { app: string; label: string }[] } | null>(null);

const ADOPT_OPTION = "__adopt-cat__";
const VET_OPTION = "__vet-cat__:";
const WASH_OPTION = "__wash-pet__";
const BATH_OPTION = "__bath__:";
const WAKE_IN_CHAT = "__wake-in-chat__";
function pickOption(app: string) {
  choosing.value = null;
  if (app === ADOPT_OPTION) openCatSheet("adopt");
  else if (app.startsWith(VET_OPTION)) openCatSheet(app.slice(VET_OPTION.length));
  else if (app === WASH_OPTION) washFromTub();
  else if (app.startsWith(BATH_OPTION)) void care.runBath(app.slice(BATH_OPTION.length));
  else if (app === WAKE_IN_CHAT) openChat();
  else emit("navigate", app);
}

function onItemClick(it: { room: RoomId; id: string; name: string; on?: string; action?: FurnitureAction }) {
  if (seek.playing.value) {
    seek.guess(it.room, it.id, it.on);
    return;
  }
  if (editMode.value || !it.action) return;
  // 信箱裡有今天的信：這次點是收信，不打開訊息
  if (it.room === "living" && it.id === "mailbox" && chores.mailReady.value && chores.takeMail()) return;
  const action = it.action;
  flashKey.value = `${it.room}:${it.id}`;
  setTimeout(() => {
    flashKey.value = null;
    if (action.kind === "enter-bath") scrollToRoom(stripIndex("bath"));
    else if (action.kind === "bed") onBedTap();
    else if (action.kind === "tub") onTubTap(it.name);
    else if (action.kind === "choose") {
      // 還沒養寵物：客廳大門多一個「領養寵物」
      // 有貓生病：大門多一個「帶去看醫生」
      const sickCat = pets.home.value.cats.find((c) => c.sickSince && c.vetUntil <= Date.now());
      const adopt =
        it.room !== "living" || it.id !== "door"
          ? []
          : [
              ...(pets.home.value.cats.length ? [] : [{ app: ADOPT_OPTION, label: "領養寵物" }]),
              ...(sickCat ? [{ app: `${VET_OPTION}${sickCat.id}`, label: `帶${sickCat.name}去看醫生` }] : []),
            ];
      choosing.value = { name: it.name, options: [...action.options, ...adopt] };
    }
    else if (action.kind === "wardrobe") openWardrobe(action.slot as PartSlot);
    else if (action.kind === "panel") openPanel(action.panel);
    else emit("navigate", action.app);
  }, 160);
}

// ===== 小屋自己的面板：做菜、購物清單、一起看電影 =====
function openPanel(p: HousePanel) {
  play.closeMenu();
  petMenu.value = null;
  showAll.value = false;
  now.value = new Date();
  panel.value = p;
  if (p === "diary") void diary.load();
  if (p === "laundry") void measureClothes();
}

/** 他能在旁邊看你做菜：在家、醒著、沒在忙 */
const himFree = computed(() => residentFree.value && status.value === "home");
/** 他的臉（做菜時在旁邊看）：睜眼、閉眼 */
const himFace = computed(() => {
  const look = composedLook.value;
  const open = look?.front?.[0];
  // 自動做的閉眼圖跟正面同一個位置；另外畫的睡覺圖就對不上，不用
  return open ? { open, shut: (!doll.value?.poses[SLEEP_POSE] && look?.[SLEEP_POSE]?.[0]) || null } : null;
});
// ----- 他的日記 -----
const diary = useHouseDiary(residentId);
const himBack = computed(() => {
  const back = composedLook.value?.back?.[0];
  return back && himFace.value ? { back, front: himFace.value.open } : null;
});
/** 相框旁邊露出來的一角：有沒看過的才有 */
const diaryTip = computed(() => {
  const at = diary.unread.value ? roomItems.value.bedroom?.find((i) => i.id === "photo-landscape") : undefined;
  if (!at) return null;
  const size = foodSize("diary");
  return { ...boxStyle("bedroom", { x: at.x - 4, y: at.y + 3, ...size }), zIndex: LAYER.wallShade };
});
let diaryTimer: ReturnType<typeof setTimeout> | null = null;
function afterDiary(how: "sneaked" | "gaveUp" | "asked" | "alone" | "old") {
  if (how === "gaveUp" || how === "asked") {
    if (isHome.value) play.react("happy", pickOf(DIARY_LINES.after));
    logHouseNews("{user}看了{char}的日記，{char}害羞了", "user");
  } else if (how === "sneaked") {
    play.showNotice(`沒有被發現，相框推回去了`, true);
    // 過一下他才覺得怪怪的
    if (diaryTimer) clearTimeout(diaryTimer);
    diaryTimer = setTimeout(() => {
      if (himFree.value && !document.hidden && Math.random() < 0.6) play.speak(pickOf(DIARY_LINES.unaware), 3500);
    }, 9000);
  }
}

/** 會來偷吃的：在家、醒著的貓狗雪貂，最親的那隻 */
const beggar = computed(() => {
  const k = kitties.filter((x) => x.cat.value && !x.away.value && !x.listless.value).sort((a, b) => b.cat.value!.affinity - a.cat.value!.affinity)[0];
  const c = k?.cat.value;
  if (!c) return null;
  // 身體最多的那個顏色當手的顏色，第二多的當影子
  const palette = SPECIES_COLORS[c.species][c.color]?.palette ?? {};
  const count = new Map<string, number>();
  for (const ch of walkerArt(c.species as "cat", c.color).art.sit.join("")) if (palette[ch] && ch !== "o") count.set(palette[ch], (count.get(palette[ch]) ?? 0) + 1);
  const colors = [...count].sort((a, b) => b[1] - a[1]).map((e) => e[0]);
  const main = colors[0] ?? "#fdf9f0";
  return { id: c.id, name: c.name, look: { main, shade: colors[1] ?? main } };
});
function shopFor(dish: DishId | null) {
  if (dish) food.addMissing(dish);
  openPanel("shopping");
}
function serveDish(r: CookResult) {
  food.serve(r.dish, r.stars);
  scrollToRoom(stripIndex("kitchen"));
}
function feedPet(r: CookResult) {
  const k = beggar.value ? kittyOf(beggar.value.id) : undefined;
  k?.taste(RECIPE_BY_ID[r.dish].name);
  scrollToRoom(stripIndex(BOWL_SPOT.room));
}
async function buyFood(him: boolean) {
  if (!(await food.buy(him)) || !him) return;
  panel.value = null;
  scrollToRoom(stripIndex("living"));
  syncWalk();
}
/** 餐桌上你做的菜 */
const servedSpot = computed(() => {
  const s = food.kitchen.value.served;
  const table = s ? roomItems.value.kitchen.find((i) => i.id === "table") : undefined;
  if (!s || !table) return null;
  const size = foodSize(`plate-${s.dish}`);
  const box = { x: table.x + 3, y: table.y + 3 - size.h, ...size };
  return {
    name: `plate-${s.dish}`,
    style: { ...boxStyle("kitchen", box), zIndex: zOf(table.depth) + 1 },
    // 他在吃的時候冒熱氣（平常不動，省電）
    steam: life.act.value === EAT_ACT && !life.walking.value,
  };
});
/** 他剛買菜回來，手上拎著一袋（走到冰箱就放下） */
const carrying = ref(false);
watch([life.act, life.walking], ([act, walking], [, was]) => {
  // 被叫去做別的，或走到冰箱了（剛進門還沒起步的那一下不算）
  if (carrying.value && (act !== "fridge" || (was && !walking))) carrying.value = false;
});
const bagStyle = computed(() => {
  const size = foodSize("bag");
  return { left: `${u(life.facing.value > 0 ? 5 : -5 - size.w)}px`, top: `${-u(size.h + 3)}px` };
});

// ===== 側邊選單、全部 App =====
const menuOpen = ref(false);
const sheetOpen = ref(false);
/** 面板現在是「全部 App」還是「小屋」 */
const sheetMode = ref<"apps" | "house">("apps");
function openSheet(mode: "apps" | "house") {
  menuOpen.value = false;
  showAll.value = false;
  sheetMode.value = mode;
  sheetOpen.value = true;
}
const homeBadges = useHomeBadgesStore();
const badges = computed(() => homeBadges.badges);
/** 有未讀訊息：客廳的信箱露出一封信 */
const hasMail = computed(() => (badges.value.message ?? 0) > 0 || chores.mailReady.value);

/** 下面那一排 App：展開或收成小按鈕，記住 */
function toggleDock() {
  state.dockOpen = !state.dockOpen;
  persist();
}
/** 「小屋 › 常用 App」：換下面那一排放哪幾個 */
const dockEditorOpen = ref(false);
function setDockApps(apps: string[]) {
  state.dockApps = apps;
  persist();
}

// ===== 小屋待辦（右上的轉盤） =====

/** 每一項的小圖：沿用小屋裡本來就有的圖 */
const todoIcons = computed<Record<TodoIcon, string>>(() => ({
  sick: iconImages.sick,
  urge: iconImages.urge,
  poop: messImage("poop"),
  litter: litterImages.dirty,
  walk: pixelSvg(walkerArt("dog", "brown").art["walk-a"], SPECIES_COLORS.dog.brown?.palette ?? {}),
  cage: cageImages.front,
  supply: bowlImages.empty,
  dirt: messImage("l-dust-b"),
  letter: giftImages.note,
  dish: giftImages.dish,
  stash: stashImage,
  diary: pixelSvg(["oooooooo", "obbbbbbo", "obwwwbbo", "obwwwbbo", "obbbbbbo", "obbrbbbo", "obbbbbbo", "oooooooo"], { o: "#5b3a29", b: "#5f86a8", w: "#f3ead6", r: "#e8627a" }),
  cloth: pixelSvg([".oo..oo.", "obboobbo", "obbbbbbo", "oobbbboo", ".obbbbo.", ".obbbbo.", ".obbbbo.", ".oooooo."], { o: "#5b3a29", b: "#9ccbe8" }),
  pig: pixelSvg(["..oooo.o.", ".opppooo.", "opppppppo", "opppkpwwo", "opppppwwo", ".oppppoo.", ".opo.po..", ".oo..oo.."], { o: "#5b3a29", p: "#f2a9a3", k: "#5b3a29", w: "#f9cdc6" }),
}));

/** 跟著時鐘（一分鐘一次）和小屋的狀態重算；沒打開也要算，轉盤上的紅點要用 */
const todoList = computed(() =>
  houseTodos({
    now: now.value.getTime(),
    pets: pets.home.value,
    urging: kitties.flatMap((k) =>
      k.urge.value && k.cat.value ? [{ id: k.cat.value.id, name: k.cat.value.name, room: k.me.room, place: k.isDog.value ? "尿布墊" : "貓砂盆" }] : [],
    ),
    dirt: Object.keys(chores.dirt.value),
    mailReady: chores.mailReady.value,
    gifts: play.gifts.value,
    pronoun: pronoun.value,
    dryClothes: laundry.dry.value,
    newDiary: diary.unread.value,
    pigFull: !!book.meta.value.goal && isFull(book.meta.value.goal),
  }),
);
const menuTodos = computed<MenuTodo[]>(() => todoList.value.map((t) => ({ key: t.key, text: t.text, note: t.note, tone: t.tone, icon: todoIcons.value[t.icon] })));

/** 今天在小屋的收支：打開待辦時讀一次 */
const ledger = ref<Ledger | null>(null);
watch(menuOpen, (open) => {
  if (!open) {
    newsNote.value = "";
    return;
  }
  now.value = new Date();
  void loadTodayLedger().then((l) => (ledger.value = l));
  refreshNews();
});

// ===== 小屋記事：勾幾件告訴他（送進聊天，不叫他馬上回） =====
const newsList = ref<HouseNews[]>([]);
const newsBusy = ref(false);
const newsNote = ref("");
/** 讀記事（打開選單、選單開著時記了新的一件） */
function refreshNews() {
  newsList.value = newsFor(loadNews(), residentId.value);
}
function onNewsLogged() {
  if (menuOpen.value) refreshNews();
}
const menuNews = computed<PickerNews[]>(() => {
  const t = now.value.getTime();
  return newsList.value.map((n) => ({ id: n.id, time: houseNewsTime(n.at, t), text: newsHouseText(n.text, pronoun.value), who: n.who, told: !!n.told }));
});
const newsBlocked = computed(() => {
  if (!residentId.value) return "還沒有人住在小屋";
  if (!residentChatId.value) return `還沒跟${pronoun.value}聊過天`;
  return "";
});
async function tellNews(ids: string[]) {
  const chatId = residentChatId.value;
  if (!chatId || newsBusy.value) return;
  const at = Date.now();
  const share = buildNewsShare(loadNews(at), ids, at);
  if (!share) return;
  newsBusy.value = true;
  try {
    await sendHouseNewsToChat(chatId, share);
    saveNews(markTold(loadNews(at), ids, at));
    refreshNews();
    newsNote.value = `已經告訴${pronoun.value}了，${pronoun.value}下次回話時會看到`;
  } catch {
    newsNote.value = "沒送出去，再試一次";
  } finally {
    newsBusy.value = false;
  }
}

// ===== 從待辦點「可以打掃」「地上的便便」：瞬移到那間、把每一處標出來 =====
type SpotKind = "dirt" | "mess";
/** 標多久（一次性的計時器；清完了就提早收掉） */
const SPOTLIGHT_MS = 15_000;
const spotlight = ref<SpotKind | null>(null);
let spotlightTimer: ReturnType<typeof setTimeout> | null = null;

function spotsOf(kind: SpotKind): { room: RoomId }[] {
  return kind === "dirt" ? dirtSpots.value : messSpots.value;
}

/** 有這種東西的房間裡，離現在看的那間最近的（一樣近就照房間順序） */
function nearestSpotRoom(kind: SpotKind): RoomId | null {
  const rooms = STRIP_ROOMS.filter((r) => spotsOf(kind).some((d) => d.room === r));
  if (!rooms.length) return null;
  const at = viewIdx.value;
  return rooms.reduce((best, r) => (Math.abs(stripIndex(r) - at) < Math.abs(stripIndex(best) - at) ? r : best));
}

function stopSpotlight() {
  if (spotlightTimer) clearTimeout(spotlightTimer);
  spotlightTimer = null;
  spotlight.value = null;
}

function startSpotlight(kind: SpotKind) {
  const room = nearestSpotRoom(kind);
  if (!room) return;
  scrollToRoom(stripIndex(room), 0);
  spotlight.value = kind;
  if (spotlightTimer) clearTimeout(spotlightTimer);
  spotlightTimer = setTimeout(stopSpotlight, SPOTLIGHT_MS);
  const here = spotsOf(kind).filter((d) => d.room === room).length;
  const others = STRIP_ROOMS.filter((r) => r !== room && spotsOf(kind).some((d) => d.room === r)).map((r) => ROOM_NAMES[r]);
  const what = kind === "dirt" ? "處要打掃" : "灘便便";
  play.showNotice(`這間有 ${here} ${what}${others.length ? `，${others.join("、")}也有` : ""}`, true);
}

// 清掉一處：這間清完了、別間還有 → 瞬移到下一間；全部清完就收掉
watch(
  () => (spotlight.value ? spotsOf(spotlight.value).map((d) => d.room).join(",") : ""),
  (rooms, before) => {
    const kind = spotlight.value;
    if (!kind || rooms === before) return;
    if (!rooms) {
      stopSpotlight();
      return;
    }
    const cur = STRIP_ROOMS[viewIdx.value];
    if (!rooms.split(",").includes(cur)) startSpotlight(kind);
  },
);

function onTodo(key: string) {
  const item = todoList.value.find((t) => t.key === key);
  menuOpen.value = false;
  if (!item) return;
  if (key === "dirt" || key === "mess") {
    startSpotlight(key);
    return;
  }
  const go = item.go;
  if (go.kind === "room") scrollToRoom(stripIndex(go.room));
  else if (go.kind === "pet") openCatSheet(go.id);
  else if (go.kind === "panel") openPanel(go.panel);
  else openCatSheet("supplies");
}

function pickSheetApp(app: string) {
  sheetOpen.value = false;
  emit("navigate", app);
}

// ===== 小屋怎麼玩 =====
const guideOpen = ref(false);
function closeGuide() {
  guideOpen.value = false;
  if (!state.guideSeen) {
    state.guideSeen = true;
    persist();
  }
}
/** 說明裡的「試試看」：關掉說明，直接帶去做那件事 */
function tryGuide(action: GuideAction) {
  closeGuide();
  if (action === "show-spots") {
    menuOpen.value = false;
    showAll.value = true;
  } else if (action === "open-dial") {
    showAll.value = false;
    menuOpen.value = true;
  } else if (action === "find-resident") findResident();
  else if (action === "wardrobe") openWardrobe(null);
  else if (action === "cat") openCatSheet();
  else if (action === "edit-layout") enterEdit();
  else if (action === "settings") emit("navigate", "settings");
  else openPanel(action);
}

function backToCanvas() {
  sheetOpen.value = false;
  state.homeStyle = "canvas";
  persist();
}

// ===== 編輯擺設 =====
const editMode = ref(false);
const dragging = ref<string | null>(null);

function enterEdit() {
  toyRef.value?.finish();
  petMenu.value = null;
  editMode.value = true;
  menuOpen.value = false;
  sheetOpen.value = false;
  showAll.value = false;
  choosing.value = null;
  try {
    navigator.vibrate?.(15);
  } catch {
    // 不支援震動就算了
  }
}

function finishEdit() {
  editMode.value = false;
  dragging.value = null;
  persist();
}

function resetRoom() {
  const room: RoomId = STRIP_ROOMS[viewIdx.value];
  delete state.placements[room];
  persist();
}

// ===== 手指：滑、長按、拖家具 =====
interface PointerState {
  id: number;
  startX: number;
  startY: number;
  startScroll: number;
  /** 開始滑的時候在哪一間 */
  startIdx: number;
  lastX: number;
  lastT: number;
  vel: number;
  moved: boolean;
  item?: { room: RoomId; it: RenderItem; ft: number; defY: number; group: RenderItem[] };
}
let ptr: PointerState | null = null;
let longPressTimer: ReturnType<typeof setTimeout> | null = null;
let suppressClick = false;

/** 蓋在房間上的面板（全部 App、衣櫃、擺件商店、側邊選單）：在上面滑不要帶動房間 */
const OVERLAY_SELECTOR = ".ph-edit-bar, .ph-sheet-wrap, .wd-wrap, .ds-wrap, .pw-root, .ph-dock, .ph-dock-fab, .ph-tabs, .hs-wrap, .di-play, .ck-play, .ck-result-wrap";

function onPointerDown(e: PointerEvent) {
  if (ptr || (e.pointerType === "mouse" && e.button !== 0)) return;
  if (!(e.target as HTMLElement | null)?.closest?.(".ph-me-hit, .ph-me-menu")) play.closeMenu();
  petMenu.value = null;
  if ((e.target as HTMLElement | null)?.closest?.(OVERLAY_SELECTOR)) return;
  if (!editMode.value) petsLook(e.clientX, e.clientY);
  stopAnim();
  ptr = {
    id: e.pointerId,
    startX: e.clientX,
    startY: e.clientY,
    startScroll: scrollX.value,
    startIdx: viewIdx.value,
    lastX: e.clientX,
    lastT: performance.now(),
    vel: 0,
    moved: false,
  };
  if (editMode.value) {
    const el = (e.target as HTMLElement | null)?.closest<HTMLElement>("[data-item]");
    const room = el?.dataset.room as RoomId | undefined;
    const it = room ? roomItems.value[room].find((i) => i.id === el?.dataset.item) : undefined;
    if (room && it && it.zone !== "fixed") {
      const def = layoutItems(room).find((i) => i.id === it.id);
      const ids = moveGroupOf(room, it.id);
      const group = ids.length > 1 ? roomItems.value[room].filter((i) => ids.includes(i.id)).map((i) => ({ ...i })) : [];
      ptr.item = { room, it: { ...it }, ft: floorTop(room), defY: def?.y ?? it.y, group };
      dragging.value = `${room}:${it.id}`;
    }
  } else {
    longPressTimer = setTimeout(() => {
      longPressTimer = null;
      if (ptr && !ptr.moved) {
        enterEdit();
        suppressClick = true;
      }
    }, 550);
  }
  window.addEventListener("pointermove", onPointerMove);
  window.addEventListener("pointerup", onPointerUp);
  window.addEventListener("pointercancel", onPointerUp);
}

/** 從寵物身上快速滑出去：接手變成左右換房間 */
function onPetSwipe(e: PointerEvent, from: { x: number; y: number }) {
  if (ptr || editMode.value) return;
  stopAnim();
  const dx = e.clientX - from.x;
  ptr = { id: e.pointerId, startX: from.x, startY: from.y, startScroll: scrollX.value, startIdx: viewIdx.value, lastX: e.clientX, lastT: performance.now(), vel: dx / 130, moved: true };
  scrollX.value = clampScroll(ptr.startScroll - dx);
  window.addEventListener("pointermove", onPointerMove);
  window.addEventListener("pointerup", onPointerUp);
  window.addEventListener("pointercancel", onPointerUp);
}

function onPointerMove(e: PointerEvent) {
  if (!ptr || e.pointerId !== ptr.id) return;
  const dx = e.clientX - ptr.startX;
  const dy = e.clientY - ptr.startY;
  if (!ptr.moved && Math.hypot(dx, dy) > 8) {
    ptr.moved = true;
    if (longPressTimer) clearTimeout(longPressTimer);
    longPressTimer = null;
  }
  if (!ptr.moved) return;
  if (ptr.item) {
    const { room, it, ft, defY, group } = ptr.item;
    if (group.length > 1) {
      // 窗戶和窗簾整組一起動
      const d = clampGroupMove(
        group.map((g) => ({ x: g.x, y: g.y, w: g.w, h: g.h })),
        dx / s.value,
        dy / s.value,
        ft,
      );
      const next = { ...(state.placements[room] ?? {}) };
      for (const g of group) next[g.id] = [g.x + d.dx, g.y + d.dy];
      state.placements[room] = next;
      return;
    }
    const pos = clampPlacement(it.zone, { x: it.x + dx / s.value, y: it.y + dy / s.value, w: it.w, h: it.h }, ft, defY);
    state.placements[room] = { ...(state.placements[room] ?? {}), [it.id]: [pos.x, pos.y] };
    return;
  }
  const t = performance.now();
  const dt = Math.max(1, t - ptr.lastT);
  ptr.vel = 0.8 * ((e.clientX - ptr.lastX) / dt) + 0.2 * ptr.vel;
  ptr.lastX = e.clientX;
  ptr.lastT = t;
  scrollX.value = clampScroll(ptr.startScroll - dx);
}

function onPointerUp(e: PointerEvent) {
  if (!ptr || e.pointerId !== ptr.id) return;
  window.removeEventListener("pointermove", onPointerMove);
  window.removeEventListener("pointerup", onPointerUp);
  window.removeEventListener("pointercancel", onPointerUp);
  if (longPressTimer) clearTimeout(longPressTimer);
  longPressTimer = null;
  const p = ptr;
  ptr = null;
  if (p.item) {
    dragging.value = null;
    if (p.moved) persist();
  } else if (p.moved && maxScroll.value > 2) {
    // 停在最近的那一間（放開前手指停住了就不算速度）
    const vel = performance.now() - p.lastT < 80 ? p.vel : 0;
    const center = scrollX.value + stageW.value / 2 - stripOffset.value;
    scrollToRoom(snapRoomIndex(center, vel, p.startIdx, roomPx.value), 300);
  }
  if (p.moved) suppressClick = true;
  if (suppressClick) setTimeout(() => (suppressClick = false), 0);
}

/** 滑動或長按後放開，不算點到家具 */
function onClickCapture(e: MouseEvent) {
  if (suppressClick) {
    e.stopPropagation();
    e.preventDefault();
    suppressClick = false;
  }
}

// ===== 上面的房間列、下面的提示 =====
const tabs = computed(() => {
  const meTab = isHome.value ? stripIndex(life.me.room) : -1;
  return STRIP_ROOMS.map((room, i) => ({
    room,
    i,
    name: ROOM_NAMES[room],
    current: viewIdx.value === i,
    here: meTab === i,
  }));
});

function goTab(i: number) {
  scrollToRoom(i);
}

const canLeft = computed(() => !editMode.value && scrollX.value > 2);
const canRight = computed(() => !editMode.value && scrollX.value < maxScroll.value - 2);

const meLine = computed(() => {
  const p = pronoun.value;
  if (!residentId.value) return "還沒有人住進來｜到設定 › 主頁 選一位";
  if (status.value === "date") return `${p}出門約會了`;
  if (status.value === "away") return `${p}出門了`;
  if (walkUntil.value) return `${p}${shopping.value ? "出門買菜了" : `帶${walkDogName.value}出門散步了`}，大約 ${Math.max(1, Math.ceil((walkUntil.value - now.value.getTime()) / 60_000))} 分鐘後回來`;
  if (life.walking.value) {
    return life.crossing.value ? `${p}正在走去${ROOM_NAMES[life.heading.value]}` : `${p}在${ROOM_NAMES[life.heading.value]}走動`;
  }
  return `${p}在${ROOM_NAMES[life.me.room]}${meAct.value?.label ?? ""}`;
});

const hint = computed(() => {
  if (editMode.value) return "拖動家具，好了按「完成」";
  if (showAll.value) return "虛線框都可以點";
  if (play.notice.value) return play.notice.value;
  if (!isHome.value || meVisible.value) return meLine.value;
  return `${meLine.value}　去看看 ▸`;
});

function hintTap() {
  if (editMode.value || menuOpen.value || !isHome.value || meVisible.value) return;
  findResident();
}

/** 畫面滑到他在的那一間 */
function findResident() {
  if (!isHome.value) return;
  scrollToRoom(stripIndex(life.me.room));
}

// ===== 開始 =====
const onChatEvent = () => void refreshResident();

/**
 * 瀏覽器把聚焦的按鈕捲進畫面時會捲動 overflow:hidden 的容器，捲回來（左右滑由 scrollX 控制）。
 * 本來就可以捲的（全部 App、衣櫃的清單）不管。
 */
function onNativeScroll(e: Event) {
  const el = e.target as HTMLElement;
  if (!(el instanceof HTMLElement)) return;
  const st = getComputedStyle(el);
  if (/(auto|scroll)/.test(st.overflowY) || /(auto|scroll)/.test(st.overflowX)) return;
  if (el.scrollLeft !== 0) el.scrollLeft = 0;
  if (el.scrollTop !== 0) el.scrollTop = 0;
}
let statusTimer: ReturnType<typeof setInterval> | null = null;
let clockTimer: ReturnType<typeof setInterval> | null = null;

/** 他換腳的計時器：只在他走路時開著，站著不動時不空轉（寵物在 petClock） */
function syncFrameTimer() {
  const want = timersOn && life.walking.value;
  if (want && !frameTimer) frameTimer = setInterval(() => frame.value++, 110);
  else if (!want && frameTimer) {
    clearInterval(frameTimer);
    frameTimer = null;
  }
}
let timersOn = false;
let clockTicks = 0;
watch(life.walking, syncFrameTimer);

function startTimers() {
  stopTimers();
  timersOn = true;
  petClock.start();
  petClock.wake();
  syncFrameTimer();
  clockTimer = setInterval(() => {
    now.value = new Date();
    // 只有倉鼠（沒有會走的貓狗幫忙算）：每 10 分鐘判斷一次生病
    if (++clockTicks % 10 === 0 && pets.home.value.cats.length && !walkerIds.value.length) pets.liveTick();
  }, 60_000);
  statusTimer = setInterval(() => void refreshResident(), 30_000);
}

function stopTimers() {
  timersOn = false;
  petClock.stop();
  if (frameTimer) clearInterval(frameTimer);
  if (statusTimer) clearInterval(statusTimer);
  if (clockTimer) clearInterval(clockTimer);
  frameTimer = statusTimer = clockTimer = null;
}

/** App 切到背景、螢幕關掉（或在玩做菜，房間看不到）：他停下來、計時器全停；回來再繼續 */
function setCooking(on: boolean) {
  if (cooking.value === on) return;
  cooking.value = on;
  onVisibilityChange();
}
function onVisibilityChange() {
  pageOn.value = !document.hidden;
  if (document.hidden || cooking.value) {
    life.pause();
    petMenu.value = heldPet.value = null;
    for (const k of kitties) k.pause();
    pets.flush();
    play.reset();
    stopTimers();
    return;
  }
  if (!started || timersOn) return;
  now.value = new Date();
  chores.open();
  food.refresh();
  movie.refresh();
  laundry.refresh();
  startTimers();
  // 關著的那段時間：牠們自己吃、自己上廁所、可能生病
  pets.catchUp();
  for (const k of kitties) k.resume();
  void refreshResident().then(() => {
    life.resume();
    syncWalk();
  });
}
let started = false;
/** 畫面在前景（切到背景時窗外也停） */
const pageOn = ref(true);

// ===== 一起看電影 =====
const userStore = useUserStore();
const panel = ref<HousePanel | null>(null);
/** 正在玩做菜：房間裡的他和寵物先停下來 */
const cooking = ref(false);
/** 停在客廳、沒有被別的面板蓋住 */
const inLiving = computed(() => STRIP_ROOMS[viewIdx.value] === "living" && !editMode.value && !cooking.value);
/** 約得到他看電影：在家、沒在忙、沒在泡澡；躺著也可以叫起來（真的睡覺時間不行） */
const movieFree = computed(() => isHome.value && !soaking.value && !walkUntil.value && status.value === "home");
const movie = useHouseMovie({
  charId: residentId,
  pronoun,
  act: life.act,
  walking: life.walking,
  home: life.home,
  free: movieFree,
  lying,
  visible: computed(() => pageOn.value && loaded.value && inLiving.value),
  late: computed(() => scene.value === "night"),
  ask: life.ask,
  moveOn: life.moveOn,
  speak: play.speak,
  react: play.react,
  notify: play.showNotice,
  gather: () => {
    const near = kitties.filter((k) => k.cat.value && !k.away.value && k.kind.value !== "ferret").sort((a, b) => b.cat.value!.affinity - a.cat.value!.affinity);
    near[0]?.cuddle("nap-sofa");
    near[1]?.cuddle("nap-rug");
  },
  startle: () => kitties.forEach((k) => k.cat.value && k.me.room === "living" && k.spook()),
});
/** 「想看」的片子：從書影記錄來 */
const movieWants = computed(() => userStore.mediaLogs.filter((l) => l.status === "want" && ["movie", "anime", "drama"].includes(l.mediaType)).slice(-12).reverse().map((l) => ({ id: l.id, title: l.title })));
function startMovie(film: Parameters<typeof movie.start>[0]) {
  now.value = new Date();
  if (!movie.start(film)) return;
  panel.value = null;
  scrollToRoom(stripIndex("living"));
}
async function finishMovie(mine: number, note: string, his: number, log: boolean) {
  const done = movie.finish(mine, note, his);
  if (!done) return;
  play.showNotice("票根收好了：點沙發可以看", true);
  if (!log) return;
  const t = done.ticket;
  const extra = { status: "finished" as const, timestamp: Date.now(), ...(mine ? { rating: mine } : {}), note: [t.note, `和${residentName.value}一起看的`].filter(Boolean).join("，") };
  try {
    // 使用者資料還沒讀好就存，會把原本的蓋掉：先等它讀完
    if (!userStore.personas.length && !userStore.mediaLogs.length) await userStore.loadUserData();
    if (done.logId && userStore.mediaLogs.some((l) => l.id === done.logId)) await userStore.updateMediaLog(done.logId, extra);
    else await userStore.addMediaLog({ ...createMediaLog(t.title, "movie"), ...extra, genre: GENRE_BY_ID[t.genre].name });
  } catch {
    play.showNotice("書影記錄沒存成功，票根有收好");
  }
}
/** 放映中整條房間往上移：沙發剛好在按鈕列上面，不會被蓋住 */
const CINEMA_LIFT = 176;
const lift = computed(() => (movie.now.value && inLiving.value && !menuOpen.value ? CINEMA_LIFT : 0));
/** 茶几上的爆米花（放映中才有） */
const cornSpot = computed(() => {
  const table = movie.now.value ? roomItems.value.living?.find((i) => i.id === "coffee-table") : undefined;
  if (!table) return null;
  const size = foodSize("popcorn");
  const box = { x: table.x + 15, y: table.y + 3 - size.h, ...size };
  return { box, style: { ...boxStyle("living", box), zIndex: zOf(table.depth) + 2 } };
});
/** 電視的畫面：看電影播那一種片，他在看電視、打電動也會亮。看電影時整間變暗，只有電視不變暗 */
const TV_URL = `${import.meta.env.BASE_URL}pixel-house/living/tv-shows.png`;
const tvPlaying = computed(() => tvShow({ watching: movie.watching.value, over: movie.over.value, genre: movie.genre.value?.id, act: isHome.value && !life.walking.value ? life.act.value : undefined }));
/** 他嚇到、大笑的那一刻，電視剛好演到那裡 */
const tvCue = ref({ key: 0, frame: 0 });
watch(
  () => movie.beat.value,
  (b) => {
    const frame = b ? peakFrame(movie.genre.value?.id, b.kind) : null;
    if (b && frame !== null) tvCue.value = { key: b.key, frame };
  },
);
const tvSpot = computed(() => {
  const tv = tvPlaying.value && !editMode.value ? roomItems.value.living?.find((i) => i.id === "tv") : undefined;
  if (!tv || !tvPlaying.value) return null;
  return {
    key: `${tvPlaying.value}-${tvCue.value.key}`,
    style: { ...boxStyle("living", { ...TV_GLASS, x: tv.x + TV_GLASS.x, y: tv.y + TV_GLASS.y }), zIndex: movie.watching.value ? 1591 : zOf(tv.depth) + 1, "--glow": movie.genre.value?.glow[0] ?? "transparent" },
    film: {
      backgroundImage: `url(${TV_URL})`,
      backgroundSize: `100% ${TV_SHOWS.length * 100}%`,
      backgroundPosition: `0 ${(TV_SHOWS.indexOf(tvPlaying.value) / (TV_SHOWS.length - 1)) * 100}%`,
      animationDuration: `${TV_FRAMES * TV_FRAME_S}s`,
      animationDelay: `${-tvCue.value.frame * TV_FRAME_S}s`,
    },
  };
});
/** 飛出去的爆米花：從桶子拋到他嘴邊 */
const kernels = ref<{ key: number; style: Record<string, string> }[]>([]);
let kernelKey = 0;
function throwCorn() {
  const c = cornSpot.value;
  if (!c || !movie.watching.value) return;
  movie.popcorn();
  const x = c.box.x + 4 + Math.random() * 3;
  kernels.value = [
    ...kernels.value.slice(-4),
    {
      key: ++kernelKey,
      style: { left: `${u(stripX({ room: "living", x }))}px`, top: `${u(c.box.y - 2)}px`, "--dx": `${u(life.me.x - 2 - x)}px`, "--dy": `${u(life.me.y - charUnits.value * 0.52 - c.box.y)}px` },
    },
  ];
}
const cinemaStyle = computed(() => {
  const g = movie.genre.value?.glow ?? ["#fff", "#fff"];
  return { left: `${STRIP_ROOMS.indexOf("living") * roomPx.value}px`, width: `${roomPx.value}px`, height: `${u(ROOM_H)}px`, "--a": g[0], "--b": g[1] };
});
/** 他閉著眼：打瞌睡、笑到瞇起來（閉眼的圖疊在臉上） */
const eyesShut = computed(() => (movie.beat.value?.kind === "doze" || movie.body.value === "laugh" ? (himFace.value?.shut ?? null) : null));


onMounted(async () => {
  measure();
  if (typeof ResizeObserver !== "undefined" && root.value) {
    resizeObs = new ResizeObserver(measure);
    resizeObs.observe(root.value);
  }
  homeBadges.start();
  document.addEventListener("visibilitychange", onVisibilityChange);
  window.addEventListener(CHAT_UNREAD_CHANGED_EVENT, onChatEvent);
  window.addEventListener("aguaphone:chat-messages-appended", onChatEvent);
  window.addEventListener(PIXEL_HOUSE_CHANGED_EVENT, onSettingsChanged);
  window.addEventListener(HOUSE_NEWS_EVENT, onNewsLogged);

  await loadAssets();
  chores.open();
  await ensureResident();
  await refreshResident();
  laundry.refresh();
  void book.loadMeta();
  if (residentId.value && status.value !== "away" && status.value !== "date") life.start();
  pets.catchUp();
  for (const k of kitties) k.start();
  // 關掉小屋時他正陪狗散步：還沒回來的話他也不在家
  syncWalk();
  // 一打開從客廳開始（不跟著他跑；想看他點下面的提示）；從 App 回來接著看剛剛那間
  scrollToRoom(stripIndex(getLastHouseRoom() ?? HOME_ROOM), 0);
  // 第一次打開小屋：先看一次怎麼玩
  if (!state.guideSeen) guideOpen.value = true;
  started = true;
  if (document.hidden) life.pause();
  else {
    startTimers();
    // 你回來了：有寵物跑過來打招呼
    greetSoon(1200, false);
  }
});

onUnmounted(() => {
  if (started) setLastHouseRoom(STRIP_ROOMS[viewIdx.value]);
  stopAnim();
  stopSpotlight();
  resizeObs?.disconnect();
  stopTimers();
  for (const t of [diaryTimer, walkTimer, greetTimer, voiceTimer, cageFxTimer]) if (t) clearTimeout(t);
  document.removeEventListener("visibilitychange", onVisibilityChange);
  if (longPressTimer) clearTimeout(longPressTimer);
  window.removeEventListener(CHAT_UNREAD_CHANGED_EVENT, onChatEvent);
  window.removeEventListener("aguaphone:chat-messages-appended", onChatEvent);
  window.removeEventListener(PIXEL_HOUSE_CHANGED_EVENT, onSettingsChanged);
  window.removeEventListener(HOUSE_NEWS_EVENT, onNewsLogged);
  window.removeEventListener("pointermove", onPointerMove);
  window.removeEventListener("pointerup", onPointerUp);
  window.removeEventListener("pointercancel", onPointerUp);
});

function itemStyle(it: RenderItem) {
  return {
    left: `${u(it.x)}px`,
    top: `${u(it.y)}px`,
    width: `${u(it.w)}px`,
    height: `${u(it.h)}px`,
  };
}

const clickableInView = (room: RoomId) => roomItems.value[room].filter((it) => it.action);

// ===== 「？」的標籤 =====
// 量每個標籤的大小，一起排：快超出畫面左右就往內推、跟別的標籤疊到就往下挪；家具幾乎看不到就不顯示
const LABEL_MARGIN = 8;
const LABEL_GAP = 3;
/** 家具至少要露出這麼多（px）才顯示標籤 */
const LABEL_MIN_VISIBLE = 12;
const labelSizes = reactive<Record<string, { w: number; h: number }>>({});
function measureLabel(key: string, el: unknown) {
  if (!(el instanceof HTMLElement) || !el.offsetWidth) return;
  const cur = labelSizes[key];
  if (!cur || cur.w !== el.offsetWidth || cur.h !== el.offsetHeight) labelSizes[key] = { w: el.offsetWidth, h: el.offsetHeight };
}
/** 這間房的左邊在畫面上的哪裡 */
function roomScreenLeft(room: RoomId): number {
  return stripOffset.value - scrollX.value + stripIndex(room) * roomPx.value;
}

/** 每個標籤在畫面上的位置（x 是畫面座標，y 跟房間同一個座標） */
const labelLayout = computed(() => {
  const out: Record<string, { x: number; y: number } | null> = {};
  if (!showAll.value) return out;
  const rooms: RoomId[] = STRIP_ROOMS;
  const entries: { key: string; x: number; y: number; w: number; h: number }[] = [];
  for (const room of rooms) {
    for (const it of clickableInView(room)) {
      const key = `${room}:${it.id}`;
      const itemL = roomScreenLeft(room) + u(it.x);
      const itemW = u(it.w);
      const shown = Math.min(itemL + itemW, stageW.value) - Math.max(itemL, 0);
      // 露出不到 12px（很小的家具：整件都要露出來）就不顯示；減 0.5 是小數誤差
      if (shown < Math.min(LABEL_MIN_VISIBLE, itemW) - 0.5) {
        out[key] = null;
        continue;
      }
      const size = labelSizes[key] ?? { w: 0, h: 22 };
      const x = Math.max(LABEL_MARGIN, Math.min(itemL, stageW.value - LABEL_MARGIN - size.w));
      entries.push({ key, x, y: Math.max(0, u(it.y) - 20), w: size.w, h: size.h });
    }
  }
  // 由上往下放；疊到上面已經放好的就往下挪到它下面
  entries.sort((a, b) => a.y - b.y || a.x - b.x);
  const placed: { x: number; y: number; w: number; h: number }[] = [];
  const hits = (a: { x: number; y: number; w: number; h: number }) =>
    placed.filter((p) => a.x < p.x + p.w + LABEL_GAP && p.x < a.x + a.w + LABEL_GAP && a.y < p.y + p.h + LABEL_GAP && p.y < a.y + a.h + LABEL_GAP);
  for (const e of entries) {
    let y = e.y;
    for (let i = 0; i < 8; i++) {
      const over = hits({ ...e, y });
      if (!over.length) break;
      y = Math.max(...over.map((p) => p.y + p.h + LABEL_GAP));
    }
    placed.push({ ...e, y });
    out[e.key] = { x: e.x, y };
  }
  return out;
});

function labelStyle(room: RoomId, it: RenderItem) {
  const pos = labelLayout.value[`${room}:${it.id}`];
  if (!pos) return { left: "0px", top: "0px", visibility: "hidden" as const };
  // 標籤放在橫條（或浴室）裡：畫面座標換回那一層的座標
  const layerLeft = stripOffset.value - scrollX.value;
  return { left: `${pos.x - layerLeft}px`, top: `${pos.y}px` };
}
</script>

<template>
  <div
    ref="root"
    class="pixel-house"
    :class="{ 'is-editing': editMode }"
    @pointerdown="onPointerDown"
    @click.capture="onClickCapture"
    @scroll.capture="onNativeScroll"
  >
    <!-- 四間房排成一條 -->
    <div
      class="ph-strip"
      :class="{ 'is-lifted': lift }"
      :style="{ width: `${stripPx}px`, transform: `translate3d(${stripOffset - scrollX}px, 0, 0)`, translate: `0 ${-lift}px` }"
    >
      <div
        v-for="(room, idx) in STRIP_ROOMS"
        :key="room"
        class="ph-room"
        :style="{ left: `${idx * roomPx}px`, width: `${roomPx}px` }"
      >
        <!-- 窗外：墊在窗框後面 -->
        <HouseWindow
          v-for="win in roomItems[room].filter((i) => i.id === 'window')"
          :key="win.id"
          :room="room"
          :asset="ASSET"
          :scale="s"
          :win="win"
          :scene="scene"
          :season="laundry.season.value"
          :pan="Math.round(panOf(room, viewCenter))"
          :lively="windowLively(room)"
          @flyer="onFlyer(room, $event)"
        />
        <HouseRoom
          :room="room"
          :asset="ASSET"
          :scale="s"
          :layers="roomLayers[room]"
          :items="roomItems[room]"
          :edit-mode="editMode"
          :dragging="dragging"
          :flash-key="flashKey"
          :rustle-key="rustleKey"
          :seeking="seek.playing.value"
          :scene="scene"
          :has-mail="hasMail"
          :skins="roomSkins[room]"
          :sleeping="sleepUpright && isHome && room === 'bedroom'"
          @item-click="onItemClick"
        />
        <!-- 「？」：所有可以點的地方 -->
        <template v-if="showAll">
          <div v-for="it in clickableInView(room)" :key="`hint-${it.id}`" class="ph-spot" :style="itemStyle(it)" aria-hidden="true"></div>
        </template>
      </div>
      <!-- 「？」的標籤：放在所有房間上面，跨到隔壁房間也不會被切掉 -->
      <template v-if="showAll">
        <template v-for="room in STRIP_ROOMS" :key="`labels-${room}`">
          <div
            v-for="it in clickableInView(room)"
            :key="`label-${room}-${it.id}`"
            :ref="(el) => measureLabel(`${room}:${it.id}`, el)"
            class="ph-spot-label"
            :style="labelStyle(room, it)"
            aria-hidden="true"
          >
            {{ it.name }} → {{ it.action?.to }}
          </div>
        </template>
      </template>

      <!-- 髒污：圖照前後排，點的地方另外放（被家具蓋住也點得到）。他在清的那一處會分幾次變淡 -->
      <template v-if="!editMode">
        <template v-for="d in dirtSpots" :key="`dirt-${d.id}`">
          <img class="ph-mess" :class="{ 'is-scrub': working === d.id }" :src="d.src" :style="d.style" alt="" draggable="false" />
          <button
            class="ph-dirt"
            :class="{ 'is-spot': spotlight === 'dirt' }"
            :style="[d.style, { zIndex: spotlight === 'dirt' ? LAYER.over : d.hit }]"
            :aria-label="d.label"
            @click.stop="cleanDirt(d.id)"
          >
            <span v-if="spotlight === 'dirt'" class="ph-spot-mark" aria-hidden="true"></span>
          </button>
        </template>
        <!-- 踩過水的濕腳印：一個一個出現，慢慢乾掉 -->
        <img v-for="p in messFx.prints.value" :key="`paw-${p.key}`" class="ph-paw" :src="pawImages[p.ink]" :style="pawStyle(p)" alt="" draggable="false" />
        <!-- 他拿著掃把、抹布在清 -->
        <div v-if="broomView" class="ph-ghost" :class="{ 'is-offscreen': !meVisible }" :style="broomView.style" aria-hidden="true">
          <img class="ph-tool is-work" :src="broomView.src" :style="broomView.inner" alt="" draggable="false" />
        </div>
        <!-- 清掉的那一下 -->
        <div v-for="g in messFx.ghosts.value" :key="`gone-${g.key}`" class="ph-ghost" :class="`is-${g.how}`" :style="g.style" aria-hidden="true">
          <img class="ph-ghost-mess" :src="g.src" alt="" draggable="false" />
          <img v-if="g.tool" class="ph-tool" :class="`is-${g.tool.name}`" :src="g.tool.src" :style="g.tool.style" alt="" draggable="false" />
          <img v-for="i in 5" :key="i" class="ph-star" :src="starImage" :style="{ width: `${u(7)}px`, height: `${u(7)}px` }" alt="" draggable="false" />
        </div>
      </template>

      <!-- 他 -->
      <div v-if="isHome" class="ph-me" :class="{ 'is-offscreen': !meVisible }" :style="[meStyle, { zIndex: meZ }]">
        <div v-if="!lying && !seatedOn && !sittingOn && !soaking" class="ph-me-shadow" :style="{ width: `${u(24)}px`, height: `${u(3.4)}px` }"></div>
        <div
          v-if="dollPose"
          class="ph-me-sprite ph-doll"
          :class="{ 'is-hop': !life.walking.value && !soaking && (meAct?.hop || play.mood.value === 'happy'), 'is-busy': !!working, 'is-jolt': movie.body.value === 'jolt', 'is-giggle': movie.body.value === 'laugh' }"
          :style="spriteStyle"
        >
          <img v-for="(src, n) in dollFrames" v-show="n === dollFrame" :key="n" :src="src" alt="" draggable="false" />
          <img v-if="eyesShut && dollPoseKey === 'front'" :src="eyesShut" alt="" draggable="false" />
        </div>
        <img
          v-else-if="dollChecked"
          class="ph-me-sprite"
          :class="{ 'is-hop': !life.walking.value && (meAct?.hop || play.mood.value === 'happy'), 'is-busy': !!working }"
          :src="spriteSrc"
          alt=""
          draggable="false"
          :style="spriteStyle"
        />
        <div v-if="sit && dollFrames.length" class="ph-me-sprite ph-doll" :style="feetStyle"><img :src="dollFrames[dollFrame]" alt="" draggable="false" /></div>
        <!-- 蜜袋鼯跑到他身上：晚上在肩上、白天從口袋探出頭 -->
        <FoodIcon v-if="carrying" class="ph-bag" name="bag" :k="s" :style="bagStyle" />
        <PixelActor v-if="gliderOnHim && !editMode && !(gliderOnHim.where === 'pocket' && dollPoseKey === 'back')" :clock="petClock" :actor="gliderOnHim.rider" :palette="gliderOnHim.palette" :visible="meVisible" class="ph-me-rider" :style="gliderStyle" />
        <button
          class="ph-me-hit"
          :style="{ width: `${spriteSize.w}px`, height: `${hitH}px`, left: `${-spriteSize.w / 2}px`, top: `${-spriteSize.h}px` }"
          :aria-label="`${pronoun}，${meLine}，點了可以聊天或摸頭`"
          :aria-expanded="play.menuOpen.value"
          @click.stop="onMeTap"
        ></button>
      </div>
      <!-- 他頭上的東西（按鈕、愛心、泡泡、Z）：跟著他走，但不會被前面的家具擋住 -->
      <div v-if="isHome" class="ph-me ph-me-top" :class="{ 'is-offscreen': !meVisible }" :style="meStyle">
        <!-- 點他：頭上冒出兩個小按鈕 -->
        <div
          v-if="play.menuOpen.value && !editMode"
          class="ph-me-menu"
          :style="{ top: `${-(lying && !sleepUpright ? u(30) : spriteSize.h) - 44}px`, left: `${menuLeft}px` }"
        >
          <button @click.stop="chatFromMenu">聊天</button>
          <button @click.stop="play.pat()">摸頭</button>
        </div>
        <!-- 摸頭的反應：愛心（開心）、生氣（摸太多）、點點點（睡覺被吵） -->
        <div
          v-if="play.mood.value"
          :key="play.fxKey.value"
          class="ph-fx"
          :class="`is-${play.mood.value}`"
          :style="{ top: `${-(lying && !sleepUpright ? u(26) : spriteSize.h * 0.8)}px`, left: lying && !sleepUpright ? `${-u(charUnits / 2)}px` : undefined }"
          aria-hidden="true"
        >
          <span></span><span></span><span></span>
        </div>
        <div
          v-if="bubbleText && !editMode"
          class="ph-bubble"
          :class="{ 'is-unread': unread > 0 }"
          :style="{ top: `${-(lying && !sleepUpright ? u(30) : spriteSize.h) - 34}px`, left: lying && !sleepUpright ? `${-u(charUnits / 2)}px` : undefined }"
          aria-hidden="true"
        >
          {{ bubbleText }}
        </div>
        <div
          v-if="lying"
          class="ph-zs"
          :style="sleepUpright ? { left: `${u(9)}px`, top: `${-u(charUnits - 8)}px` } : { left: `${-u(charUnits - 6)}px`, top: `${-u(14)}px` }"
          aria-hidden="true"
        >
          <span>Z</span><span>Z</span><span>Z</span>
        </div>
      </div>
      <div
        v-if="isHome && steam"
        class="ph-steam"
        :class="{ 'is-offscreen': !meVisible }"
        :style="{ left: `${u(steam.x)}px`, top: `${u(steam.y)}px`, zIndex: steam.z }"
        aria-hidden="true"
      >
        <i></i><i></i><i></i>
      </div>

      <!-- 拉上的浴簾 -->
      <Transition name="ph-curtain">
        <img v-if="curtain" class="ph-curtain" :src="curtain.src" :style="curtain.style" alt="" draggable="false" />
      </Transition>

      <!-- 浴缸裡的水、泡泡：在他和浴缸前面；他還在走過來時水龍頭開著 -->
      <div v-if="isHome && bathView && !editMode" class="ph-bath" :class="{ 'is-offscreen': bathView.offscreen }" :style="bathView.style" aria-hidden="true">
        <span v-if="bathView.water" class="ph-bath-water" :style="bathView.water"></span>
        <img class="ph-bath-foam" :src="bathView.foam" alt="" draggable="false" />
        <template v-if="soaking && !bathView.plain">
          <img
            v-for="(x, i) in [6, 41, 26, 50]"
            :key="x"
            class="ph-bath-bubble"
            :src="bathView.bubble"
            alt=""
            draggable="false"
            :style="{ left: `${u(x)}px`, top: `${-u(2)}px`, width: `${u(i % 2 ? 3 : 5)}px`, animationDelay: `${i * 0.7}s` }"
          />
        </template>
      </div>

      <template v-if="pets.home.value.cats.length && !editMode">
        <!-- 貓的飼料碗：有貓糧時是滿的 -->
        <button v-if="hasCat" class="ph-bowl" :style="bowlStyle" :aria-label="`貓的飼料碗，貓糧還有 ${pets.home.value.stock.kibble} 份`" @click.stop="onBowlTap('cat')">
          <img :src="pets.home.value.stock.kibble > 0 ? bowlImages.full : bowlImages.empty" alt="" draggable="false" />
        </button>
        <!-- 雪貂的碗（綠色，在貓碗左邊） -->
        <button v-if="hasFerret" class="ph-bowl" :style="ferretBowlStyle" :aria-label="`雪貂的碗，雪貂糧還有 ${pets.home.value.stock.ferretFood} 份`" @click.stop="onBowlTap('ferret')">
          <img :src="pets.home.value.stock.ferretFood > 0 ? ferretBowlImages.full : ferretBowlImages.empty" alt="" draggable="false" />
        </button>
        <!-- 雪貂藏起來的東西 -->
        <button v-if="stashSpot" class="ph-bowl ph-stash" :style="stashSpot.style" :aria-label="stashSpot.label" @click.stop="pets.findStash()">
          <img :src="stashImage" alt="" draggable="false" />
        </button>
        <!-- 狗碗（藍色，在貓碗右邊） -->
        <button v-if="hasDog" class="ph-bowl" :style="dogBowlStyle" :aria-label="`狗碗，狗糧還有 ${pets.home.value.stock.dogFood} 份`" @click.stop="onBowlTap('dog')">
          <img :src="pets.home.value.stock.dogFood > 0 ? dogBowlImages.full : dogBowlImages.empty" alt="" draggable="false" />
        </button>
        <!-- 狗的尿布墊：有狗在等著上廁所時是帶牠過去 -->
        <button
          v-if="hasDog"
          class="ph-bowl ph-litter"
          :class="{ 'is-wanted': padWanted }"
          :style="padStyle"
          :aria-label="padWanted ? '尿布墊，點了帶牠過來' : `尿布墊，還有 ${pets.home.value.stock.pad} 片`"
          @click.stop="onPadTap"
        >
          <img :src="pets.home.value.stock.pad > 0 ? padImages.ready : padImages.empty" alt="" draggable="false" />
        </button>
        <!-- 籠子（倉鼠、天竺鼠、蜜袋鼯、蛇）：疊在客廳角落，最下面那個最後畫（蓋住上面那個的底）。點了打開照顧牠的面板 -->
        <HouseCage
          v-for="c in [...cages].reverse()"
          :key="c.cat.id"
          :name="c.cat.name"
          :label="c.beep ? '在討菜，點了餵一份蔬菜' : c.label"
          :back="c.back"
          :front="c.front"
          :actor="c.actor"
          :palette="c.palette"
          :clock="petClock"
          :visible="cageOnScreen(c.x)"
          :voice="c.beep ? '嗶嗶！' : cageVoice?.id === c.cat.id ? cageVoice.text : ''"
          :sick="c.sick ? iconImages.sick : ''"
          :fx="cageFx?.id === c.cat.id ? cageFx : null"
          :top="c.top"
          :menu="petMenu?.id === c.cat.id ? cageMenu(c.species) : null"
          :screen="petMenu?.id === c.cat.id ? { x: u(c.x + CAGE_W / 2) + stripOffset - scrollX, w: stageW } : null"
          :style="c.style"
          :z="c.z"
          @press="menuWas = petMenu?.id ?? ''"
          @tap="onCageTap(c)"
          @menu="onCageMenu(c, $event)"
        />
        <!-- 貓砂盆：點了鏟一鏟；有貓在等著上廁所時是帶牠過去 -->
        <button
          v-if="hasLitterUser"
          class="ph-bowl ph-litter"
          :class="{ 'is-wanted': litterWanted }"
          :style="litterStyle"
          :aria-label="litterWanted ? '貓砂盆，點了帶牠過來' : `貓砂盆，${litterState === 'dirty' ? '有點髒，點了鏟一鏟' : litterState === 'empty' ? '沒有貓砂' : '很乾淨'}`"
          @click.stop="onLitterTap"
        >
          <img :src="litterImages[litterState]" alt="" draggable="false" />
        </button>
        <!-- 地上的便便：點了清掉 -->
        <button
          v-for="m in messSpots"
          :key="m.id"
          class="ph-dirt"
          :class="{ 'is-spot': spotlight === 'mess' }"
          :style="[m.style, spotlight === 'mess' ? { zIndex: LAYER.over } : {}]"
          aria-label="地上的便便，點了清掉"
          @click.stop="cleanPetMess(m.id)"
        >
          <img :class="{ 'is-scrub': working === m.id }" :src="m.src" alt="" draggable="false" />
          <span v-if="spotlight === 'mess'" class="ph-spot-mark" aria-hidden="true"></span>
        </button>
      </template>

      <!-- 抱著牠的時候可以放的地方 -->
      <div
        v-for="z in dropZones"
        :key="z.id"
        class="ph-drop"
        :class="{ 'is-on': dropOn?.id === z.id }"
        :style="{ left: `${u(z.x - 3)}px`, top: `${u(z.y - 3)}px`, width: `${u(z.w + 6)}px`, height: `${u(z.h + 6)}px` }"
        aria-hidden="true"
      >
        <span>{{ z.label }}</span>
      </div>

      <!-- 會走的寵物：點了冒小選單、滑是摸、按住抱起來；想上廁所時點了是「選牠」 -->
      <template v-if="loaded">
        <template v-for="(k, slot) in kitties" :key="`cat-${slot}`">
          <HousePet
            v-if="k.cat.value && !k.away.value"
            :k="k"
            :clock="petClock"
            :s="s"
            :visible="petOnScreen(k)"
            :z="zOf(k.depth.value)"
            :hit-z="petHitZ(k)"
            :editing="editMode"
            :icons="iconImages"
            :menu="petMenu?.id === k.catId.value && petMenu!.mode !== 'cage' ? petMenu!.mode : null"
            :screen="petMenu?.id === k.catId.value ? { x: u(stripX(k.me)) + stripOffset - scrollX, w: stageW } : null"
            :to-house="toHouse"
            @press="onPetPress(k)"
            @tap="onPetTap(k)"
            @swipe="onPetSwipe"
            @held="onPetHeld(k, $event)"
            @edge="onPetEdge"
            @drop="onPetDrop(k)"
            @menu="onPetMenu(k, $event)"
            @trick="onPetTrick(k, $event)"
          />
        </template>
        <HousePetToy v-if="toyPet" ref="toyRef" :k="toyPet" :s="s" :to-house="toHouse" :home="frontSpot(toyPet.me.room)" :blocks="blockMaps.pet[toyPet.me.room]" @hint="toyHint = $event" @end="endToy" />
      </template>

      <!-- 相框後面露出來的日記本（有新的一篇） -->
      <FoodIcon v-if="diaryTip" name="diary" :k="s" class="ph-served" :style="diaryTip" />

      <!-- 電視的畫面 -->
      <div v-if="tvSpot" class="ph-tv" :class="{ 'is-offscreen': !windowLively('living'), 'is-movie': movie.watching.value }" :style="tvSpot.style" aria-hidden="true"><i :key="tvSpot.key" :style="tvSpot.film"></i></div>

      <!-- 一起看電影：關燈，光從前面照進來 -->
      <button v-if="cornSpot && !editMode" class="ph-corn" :style="cornSpot.style" :aria-label="`爆米花，點了丟一顆給${pronoun}`" @click.stop="throwCorn"><FoodIcon name="popcorn" :k="s" /></button>
      <Transition name="ph-cinema">
        <div v-if="movie.watching.value && !movie.over.value" class="ph-cinema" :class="{ 'is-offscreen': !inLiving || !pageOn, 'is-dim': lightOn }" :style="cinemaStyle" aria-hidden="true">
          <i></i><i></i>
          <b v-if="movie.beat.value && movie.beat.value.kind !== 'doze'" :key="movie.beat.value.key" :class="`is-${movie.beat.value.kind}`"></b>
        </div>
      </Transition>
      <span v-for="k in kernels" :key="`corn-${k.key}`" class="ph-kernel" :style="k.style" aria-hidden="true"><FoodIcon name="kernel" :k="s" /></span>

      <!-- 存錢筒 -->
      <div v-if="pigSpot && !editMode" class="ph-served" :style="pigSpot.style" aria-hidden="true"><FoodIcon name="pig-small" :k="s" /></div>

      <!-- 曬衣繩 -->
      <LaundryLine
        v-if="laundry.line.value && !editMode"
        :items="laundry.line.value.items"
        :dry="laundry.dry.value"
        :folding="laundry.folding.value"
        :k="s"
        :lively="windowLively('bath')"
        :label="lineLabel"
        :style="linePlace"
        @tap="laundry.collect"
        @taken="laundry.taken"
      />

      <!-- 你端上桌的菜：等他來吃 -->
      <div v-if="servedSpot && !editMode" class="ph-served" :style="servedSpot.style" aria-hidden="true">
        <FoodIcon :name="servedSpot.name" :k="s" />
        <template v-if="servedSpot.steam"><i></i><i></i></template>
      </div>

      <!-- 他留給你的東西：點了收下 -->
      <template v-if="!editMode">
        <button
          v-for="g in giftSpots"
          :key="`gift-${g.kind}`"
          class="ph-gift"
          :class="{ 'is-offscreen': g.offscreen }"
          :style="g.style"
          :aria-label="g.label"
          @click.stop="play.collect(g.kind)"
        >
          <img :src="g.src" alt="" draggable="false" />
        </button>
      </template>
    </div>

    <!-- 房間中間的隔牆：離你最近，滑動時從眼前掠過 -->
    <img v-for="p in posts" :key="`post-${p.n}`" class="ph-post" :src="p.src" :style="p.style" alt="" aria-hidden="true" draggable="false" />

    <!-- 時間的光線（multiply：白色＝不變） -->
    <div v-if="lightOn && loaded" class="ph-light" :class="`is-${scene}`" aria-hidden="true">
      <div class="ph-light-strip" :style="{ width: `${stripPx}px`, transform: `translate3d(${stripOffset - scrollX}px, 0, 0)`, translate: `0 ${-lift}px` }">
        <HouseLight v-for="(l, idx) in lights" :key="l.room" :room="l.room" :items="roomItems[l.room]" :state="l.state" :floor-top="floorTop(l.room)" :style="{ left: `${idx * roomPx}px`, width: `${roomPx}px`, height: `${u(ROOM_H)}px` }" />
      </div>
    </div>

    <!-- 躲貓貓：閉上眼睛數三下 -->
    <Transition name="ph-eyes">
      <div v-if="seek.stage.value === 'count'" class="ph-eyes" aria-hidden="true">
        <span></span><span></span>
        <b :key="seek.count.value">{{ seek.count.value }}</b>
      </div>
    </Transition>

    <!-- 介面 -->
    <div class="ph-ui">
      <!-- 左右換房間 -->
      <button v-if="canLeft && !petBusy" class="ph-arrow is-left" :aria-label="`去${ROOM_NAMES[STRIP_ROOMS[Math.max(0, viewIdx - 1)]]}`" @click="scrollToRoom(Math.max(0, viewIdx - 1))">◀</button>
      <button v-if="canRight && !petBusy" class="ph-arrow is-right" :aria-label="`去${ROOM_NAMES[STRIP_ROOMS[Math.min(STRIP_ROOMS.length - 1, viewIdx + 1)]]}`" @click="scrollToRoom(Math.min(STRIP_ROOMS.length - 1, viewIdx + 1))">▶</button>

      <!-- 房間列：他在哪間有小紅牌 -->
      <div class="ph-tabs">
        <button
          v-for="t in tabs"
          :key="t.room"
          class="ph-tab"
          :class="{ 'is-current': t.current }"
          :aria-current="t.current ? 'page' : undefined"
          :aria-label="t.name + (t.here ? `，${pronoun}在這裡` : '')"
          @click="goTab(t.i)"
        >
          {{ t.name }}
          <span v-if="t.here" class="ph-tab-here" aria-hidden="true">{{ pronoun }}</span>
        </button>
      </div>

      <button
        v-if="!editMode"
        class="ph-help"
        :class="{ 'is-on': showAll }"
        :aria-label="showAll ? '隱藏可以點的地方' : '顯示所有可以點的地方'"
        @click="showAll = !showAll"
      >
        ?
      </button>

      <PixelWaveMenu
        v-if="!editMode"
        :open="menuOpen"
        :todos="menuTodos"
        :ledger="ledger"
        :status="meLine"
        :news="menuNews"
        :pronoun="pronoun"
        :news-busy="newsBusy"
        :news-blocked="newsBlocked"
        :news-note="newsNote"
        @tell="tellNews"
        @open-chat="menuOpen = false; openChat()"
        @toggle="menuOpen = !menuOpen; showAll = false"
        @close="menuOpen = false"
        @todo="onTodo"
        @decor="menuOpen = false; decorOpen = true"
        @wardrobe="menuOpen = false; openWardrobe(null)"
        @edit-layout="enterEdit"
      />

      <!-- 下面的提示列 -->
      <div v-if="editMode" class="ph-edit-bar">
        <span class="ph-edit-text">{{ hint }}</span>
        <button class="ph-edit-btn" @click="resetRoom">還原這間</button>
        <button class="ph-edit-btn is-primary" @click="finishEdit">完成</button>
      </div>
      <!-- 放映中：下面是反應按鈕（HouseMovie） -->
      <template v-else-if="movie.now.value && inLiving && !seek.playing.value && !toyPet && !heldPet"></template>
      <!-- 在玩、抱著牠：下面換成怎麼玩 -->
      <div v-else-if="seek.playing.value" class="ph-edit-bar">
        <span class="ph-edit-text" aria-live="polite">{{ seek.line.value }}</span>
        <button class="ph-edit-btn is-primary" @click="seek.quit()">不玩了</button>
      </div>
      <div v-else-if="toyPet || heldPet" class="ph-edit-bar">
        <span class="ph-edit-text" aria-live="polite">{{ toyPet ? toyHint : dropOn ? `放手：${dropOn.label}` : heldOn ? `放手：放在${heldOn}上` : "拖到浴缸、碗、貓砂盆上再放手；拖到邊邊會換房間" }}</span>
        <button v-if="toyPet" class="ph-edit-btn is-primary" @click="toyRef?.finish()">不玩了</button>
      </div>
      <template v-else>
        <!-- 他在哪、在做什麼：在房間列下面；他不在畫面上時點了滑過去。待辦打開時藏起來（會蓋到面板，待辦裡也有寫） -->
        <button v-show="!menuOpen" class="ph-hint" aria-live="polite" @click="hintTap">{{ hint }}</button>
        <!-- 選單打開時藏起來（右下的圓按鈕會蓋到面板） -->
        <!-- v-show 放在外面這層：直接放在元件上，畫面每動一下它都會重算 -->
        <div v-show="!menuOpen" class="ph-dock-wrap"><HouseDock :open="state.dockOpen" :apps="state.dockApps" :badges="badges" @toggle="toggleDock" @pick="emit('navigate', $event)" @house="openSheet('house')" @all="openSheet('apps')" /></div>
      </template>

      <!-- 大門：商店還是外送 -->
      <div v-if="choosing" class="ph-choose-wrap" @click.self="choosing = null">
        <div class="ph-choose" role="dialog" :aria-label="choosing.name">
          <div class="ph-choose-title">{{ choosing.name }}</div>
          <button v-for="o in choosing.options" :key="o.app" class="ph-choose-btn" @click="pickOption(o.app)">
            {{ o.label }}
          </button>
          <button class="ph-choose-btn is-cancel" @click="choosing = null">取消</button>
        </div>
      </div>

      <HouseCook
        :open="panel === 'cook'"
        :kitchen="food.kitchen.value"
        :craving="food.craving.value"
        :pronoun="pronoun"
        :him="himFree"
        :face="himFace"
        :pet="beggar"
        :finish="food.finish"
        @close="panel = panel === 'cook' ? null : panel"
        @playing="setCooking"
        @shop="shopFor"
        @serve="serveDish"
        @sell="(r) => food.sell(r.dish, r.stars)"
        @feed="feedPet"
      />
      <HouseShopping
        :open="panel === 'shopping'"
        :kitchen="food.kitchen.value"
        :pronoun="pronoun"
        :can-go="himFree"
        :now="now.getTime()"
        @close="panel = null"
        @add="food.addOwn"
        @food="food.addFood($event)"
        @toggle="food.toggle"
        @count="food.setCount"
        @remove="food.remove"
        @clear-done="food.clearDone"
        @buy="buyFood"
        @cook="openPanel('cook')"
      />

      <HouseMovie
        :open="panel === 'movie'"
        :now="movie.now.value"
        :over="movie.over.value"
        :tickets="movie.tickets.value"
        :beat="movie.beat.value"
        :watching="movie.watching.value"
        :here="inLiving && loaded && !menuOpen && !panel && !seek.playing.value && !petBusy"
        :pronoun="pronoun"
        :free="movieFree"
        :wants="movieWants"
        :minute="now.getTime()"
        :his-side="movie.hisSide"
        @close="panel = null"
        @start="startMovie"
        @react="movie.respond"
        @cancel="movie.cancel"
        @done="finishMovie"
        @drop="movie.dropTicket"
      />
      <HouseLedger
        :open="panel === 'ledger'"
        :pronoun="pronoun"
        :him="himFree"
        :resident="!!residentId"
        :face="himFace"
        :ledger="book"
        @close="panel = null"
        @smashed="pigSmashed"
      />
      <HouseLaundry
        :open="panel === 'laundry'"
        :pronoun="pronoun"
        :him="himFree"
        :resident="!!residentId"
        :face="himFace"
        :look="{ ...clothColors, pet: beggar?.look ?? null }"
        :jacket="clothColors.jacket"
        :line="laundry.line.value"
        :dry="laundry.dry.value"
        :waiting="laundry.waiting.value"
        :notes="laundry.laundry.value.notes"
        :season="laundry.season.value"
        :closet="laundry.closet.value"
        :preview="previewOutfit"
        :finish="laundry.finish"
        @close="panel = null"
        @playing="setCooking"
        @show="showLine"
        @save="laundry.saveSet"
        @wear="laundry.wearSeason"
        @auto="laundry.setAuto"
        @wardrobe="panel = null; openWardrobe('shirt')"
      />
      <HouseDiary
        :open="panel === 'diary'"
        :char-name="residentName"
        :pronoun="pronoun"
        :pages="diary.pages.value"
        :book="diary.book.value"
        :seen-at="diary.seenAt.value"
        :him="!isHome ? 'away' : lying ? 'asleep' : 'awake'"
        :look="himBack"
        @close="panel = null"
        @seen="diary.markSeen"
        @ask="play.speak($event, 3000)"
        @after="afterDiary"
        @playing="setCooking"
        @favorite="diary.toggleFavorite"
        @chat="panel = null; openChat()"
      />
      <HouseCatSheet
        :open="catSheetOpen"
        :home="pets.home.value"
        :now="catNow"
        :focus="catSheetFocus"
        :message="catMessage"
        :busy="catBusy"
        @close="catSheetOpen = false"
        @adopt="adoptCat"
        @care="careCat"
        @rename="pets.rename"
        @buy="(id) => catAction(() => pets.buy(id))"
        @insurance="catAction(() => pets.buyInsurance())"
        @checkup="(id) => catAction(() => pets.checkup(id))"
        @vet="(id) => catAction(() => pets.goVet(id))"
        @train="trainCat"
        @walk="walkDog"
      />

      <HouseAppsSheet
        :open="sheetOpen"
        :mode="sheetMode"
        :badges="badges"
        @close="sheetOpen = false"
        @pick="pickSheetApp"
        @play="sheetOpen = false; openPanel($event)"
        @edit-layout="enterEdit"
        @wardrobe="sheetOpen = false; openWardrobe(null)"
        @decor="sheetOpen = false; decorOpen = true"
        @cat="sheetOpen = false; openCatSheet()"
        @global-theme="sheetOpen = false; emit('open-global-theme')"
        @back-to-canvas="backToCanvas"
        @guide="sheetOpen = false; guideOpen = true"
        @dock-apps="sheetOpen = false; dockEditorOpen = true"
      />
      <HouseDockEditor :open="dockEditorOpen" :apps="state.dockApps" @close="dockEditorOpen = false" @change="setDockApps" />
      <HouseGuide
        :open="guideOpen"
        :pronoun="pronoun"
        :has-resident="!!residentId"
        :at-home="isHome"
        @close="closeGuide"
        @try="tryGuide"
      />
      <HouseDecorShop
        :open="decorOpen"
        :asset="ASSET"
        :defs="decorDefs"
        :owned="state.decor"
        :skin-defs="skinDefs"
        :owned-skins="state.ownedSkins"
        :worn-skins="state.skins"
        :room-names="ROOM_NAMES"
        @close="decorOpen = false"
        @change="onDecorChange"
        @change-skins="onSkinsChange"
        @show="showDecor"
        @show-item="showItem"
      />
      <HouseWardrobe
        :open="wardrobeOpen"
        :char-name="residentName"
        :outfit="residentOutfit"
        :customs="customParts"
        :asset="ASSET"
        :start-slot="wardrobeSlot"
        @close="wardrobeOpen = false"
        @save="saveOutfit"
        @customs-changed="customParts = $event"
      />
    </div>

    <div v-if="!loaded" class="ph-loading" aria-live="polite">小屋載入中…</div>
  </div>
</template>

<style scoped>
.pixel-house {
  --ph-top: calc(var(--safe-area-inset-top, env(safe-area-inset-top, 0px)) + 12px);
  --ph-bottom: calc(var(--safe-area-inset-bottom, env(safe-area-inset-bottom, 0px)) + 14px);
  /* 介面（按鈕、視窗）用一般字體和圓角；房間和小人維持像素 */
  --ui-ink: #3b2a26;
  --ui-paper: rgba(255, 251, 245, 0.9);
  --ui-glass: rgba(255, 251, 245, 0.78);
  --ui-dark: rgba(52, 37, 33, 0.84);
  --ui-accent: #e8a33d;
  --ui-shadow: 0 6px 18px rgba(43, 30, 27, 0.18), 0 1px 3px rgba(43, 30, 27, 0.14);
  position: absolute;
  inset: 0;
  overflow: hidden;
  overflow: clip;
  background: #3b2a26;
  /* 介面跟著 App 的字體（全局美化可以換） */
  font-family: inherit;
  color: #3b2a26;
  touch-action: none;
  user-select: none;
  -webkit-user-select: none;
  -webkit-touch-callout: none;
}

.ph-strip {
  position: absolute;
  left: 0;
  top: 0;
  height: 100%;
  will-change: transform;
}

.ph-strip,
.ph-light-strip {
  transition: translate 700ms cubic-bezier(0.3, 0.8, 0.3, 1);
}

/* 看電影時往上移，下面空出來的一條 */
.ph-strip::after {
  content: "";
  position: absolute;
  left: 0;
  right: 0;
  top: 100%;
  height: 180px;
  background: #1d1628;
}

/* 不能有 z-index、transform：裡面每件家具要跟他、寵物排在同一條順序裡（houseDepth.ts） */
.ph-room {
  position: absolute;
  top: 0;
  height: 100%;
  overflow: hidden;
  overflow: clip;
}

.ph-spot {
  position: absolute;
  box-sizing: border-box;
  border: 2px dashed rgba(255, 243, 196, 0.95);
  background: rgba(255, 243, 196, 0.12);
  pointer-events: none;
  z-index: 1850;
}

.ph-spot-label {
  position: absolute;
  padding: 2px 8px;
  border-radius: 999px;
  background: var(--ui-dark);
  color: #fff;
  font-size: 12px;
  line-height: 18px;
  white-space: nowrap;
  pointer-events: none;
  /* 在小人上面：按「？」就是要看清楚 */
  z-index: 1900;
  box-shadow: 0 2px 6px rgba(43, 30, 27, 0.25);
}

/* ===== 他 ===== */
/* 站著的時候不用 will-change：走路的 transition 會自己變成圖層 */
.ph-me {
  position: absolute;
  left: 0;
  top: 0;
  width: 0;
  height: 0;
}

.ph-me-top {
  z-index: 1600;
}

.ph-me-shadow {
  position: absolute;
  left: 0;
  top: 0;
  transform: translate(-50%, -60%);
  background: rgba(59, 42, 38, 0.22);
  border-radius: 50%;
  pointer-events: none;
}

.ph-me-sprite {
  position: absolute;
  display: block;
  pointer-events: none;
  -webkit-user-drag: none;
}

.ph-doll img {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  image-rendering: crisp-edges;
  image-rendering: pixelated;
  pointer-events: none;
  -webkit-user-drag: none;
}

.ph-me-sprite.is-hop {
  animation: ph-hop 440ms steps(2, jump-none) infinite;
}

.ph-me-hit {
  position: absolute;
  /* 全域樣式給按鈕 max-width: 100%，外層 .ph-me 寬度是 0，不取消會被壓成 0 寬、點不到 */
  max-width: none;
  padding: 0;
  border: 0;
  background: transparent;
  cursor: pointer;
}

.is-editing .ph-me-hit {
  pointer-events: none;
}

/* 點他冒出來的兩個小按鈕 */
.ph-me-menu {
  position: absolute;
  left: 0;
  transform: translateX(-50%);
  display: flex;
  gap: 6px;
  white-space: nowrap;
  animation: ph-pop 140ms ease-out;
}

.ph-me-menu button {
  min-width: 56px;
  min-height: 36px;
  padding: 0 12px;
  border: 0;
  border-radius: 999px;
  background: rgba(255, 251, 245, 0.97);
  color: var(--ui-ink);
  font-family: inherit;
  font-size: 14px;
  font-weight: 600;
  line-height: 36px;
  box-shadow: var(--ui-shadow);
  cursor: pointer;
}

.ph-me-menu button:active {
  background: #fff1c9;
}

/* 摸頭的反應 */
.ph-fx {
  position: absolute;
  left: 0;
  width: 0;
  height: 0;
  pointer-events: none;
}

.ph-fx span {
  position: absolute;
  font-size: 18px;
  line-height: 1;
  opacity: 0;
  animation: ph-float 900ms ease-out forwards;
}

.ph-fx span::before { content: "♥"; color: #e8627a; text-shadow: 1px 1px 0 #3b2a26; }
.ph-fx.is-annoyed span::before { content: "💢"; text-shadow: none; }
.ph-fx.is-sleepy span::before { content: "…"; color: #fbf7ee; }
.ph-fx span:nth-child(1) { left: -22px; top: 0; }
.ph-fx span:nth-child(2) { left: -4px; top: -14px; animation-delay: 120ms; }
.ph-fx span:nth-child(3) { left: 14px; top: 2px; animation-delay: 240ms; }
/* 生氣、被吵醒只冒一個 */
.ph-fx.is-annoyed span:nth-child(n + 2),
.ph-fx.is-sleepy span:nth-child(n + 2) { display: none; }
.ph-fx.is-annoyed span:nth-child(1),
.ph-fx.is-sleepy span:nth-child(1) { left: 6px; }

/* 他留的東西 */
/* 看電影：整間暗下來；前面（畫面下面）的光一亮一暗，只動透明度 */
.ph-cinema {
  position: absolute;
  top: 0;
  z-index: 1590;
  pointer-events: none;
  /* 上面暗、沙發那一帶亮一點：眼睛會看向他 */
  background: linear-gradient(rgba(17, 14, 38, 0.8), rgba(17, 14, 38, 0.72) 55%, rgba(17, 14, 38, 0.36) 88%);
}
/* 電視的畫面：一列 8 格，一格一格換 */
.ph-tv {
  position: absolute;
  overflow: hidden;
  pointer-events: none;
}
.ph-tv.is-movie {
  box-shadow: 0 0 26px 4px var(--glow);
}
.ph-tv i {
  position: absolute;
  left: 0;
  top: 0;
  width: 800%;
  height: 100%;
  background-repeat: no-repeat;
  image-rendering: crisp-edges;
  image-rendering: pixelated;
  animation: ph-tv 7.2s steps(8) infinite;
}
@keyframes ph-tv {
  to { transform: translateX(-100%); }
}
/* 黃昏、晚上本來就有一層暗，不要疊太黑 */
.ph-cinema.is-dim {
  background: linear-gradient(rgba(17, 14, 38, 0.6), rgba(17, 14, 38, 0.45) 55%, rgba(17, 14, 38, 0.06) 88%);
}
.ph-cinema i {
  position: absolute;
  inset: 0;
  background: radial-gradient(95% 52% at 50% 104%, var(--a), transparent);
  opacity: 0.5;
  animation: ph-flicker 7s steps(1) infinite;
}
.ph-cinema i:nth-of-type(2) {
  background: radial-gradient(95% 52% at 50% 104%, var(--b), transparent);
  animation-name: ph-flicker-b;
  animation-duration: 9s;
}
@keyframes ph-flicker {
  0% { opacity: 0.5; }
  14% { opacity: 0.38; }
  22% { opacity: 0.56; }
  37% { opacity: 0.3; }
  52% { opacity: 0.52; }
  61% { opacity: 0.44; }
  80% { opacity: 0.18; }
  91% { opacity: 0.46; }
}
@keyframes ph-flicker-b {
  0% { opacity: 0.1; }
  18% { opacity: 0.3; }
  33% { opacity: 0.05; }
  55% { opacity: 0.36; }
  70% { opacity: 0.12; }
  86% { opacity: 0.4; }
}
/* 瞬間：整間閃一下那個顏色 */
.ph-cinema b {
  position: absolute;
  inset: 0;
  opacity: 0;
  animation: ph-flash 900ms ease-out;
}
.ph-cinema b.is-scare { background: #e8efff; animation: ph-flash-hard 620ms steps(4); }
.ph-cinema b.is-love, .ph-cinema b.is-peek { background: #f59bb0; }
.ph-cinema b.is-laugh { background: #ffe08a; }
.ph-cinema b.is-cry { background: #7fa4e0; }
.ph-cinema b.is-wow { background: #ffb066; }
@keyframes ph-flash {
  20% { opacity: 0.4; }
  100% { opacity: 0; }
}
@keyframes ph-flash-hard {
  0% { opacity: 0.75; }
  30% { opacity: 0; }
  55% { opacity: 0.5; }
  100% { opacity: 0; }
}
.ph-cinema-enter-active,
.ph-cinema-leave-active {
  transition: opacity 1.2s ease;
}
.ph-cinema-enter-from,
.ph-cinema-leave-to {
  opacity: 0;
}
.ph-corn {
  position: absolute;
  padding: 0;
  border: 0;
  background: none;
  cursor: pointer;
}
/* 桶子很小：點得到的範圍放大 */
.ph-corn::after {
  content: "";
  position: absolute;
  inset: -14px -10px -10px;
}
.ph-corn:active .food-icon {
  transform: translateY(-2px);
}
.ph-kernel {
  position: absolute;
  z-index: 1595;
  pointer-events: none;
  opacity: 0;
  animation: ph-kernel-y 560ms cubic-bezier(0.2, 0.75, 0.5, 1);
}
.ph-kernel > * {
  animation: ph-kernel-x 560ms linear;
}
@keyframes ph-kernel-y {
  0% { opacity: 1; transform: translateY(0); }
  70% { transform: translateY(calc(var(--dy) - 26px)); }
  92% { opacity: 1; }
  100% { opacity: 0; transform: translateY(var(--dy)); }
}
@keyframes ph-kernel-x {
  to { transform: translateX(var(--dx)); }
}
/* 嚇到：彈起來；笑：一直抖 */
.ph-me-sprite.is-jolt {
  animation: ph-jolt 420ms steps(5);
}
.ph-me-sprite.is-giggle {
  animation: ph-giggle 260ms steps(2) 5;
}
@keyframes ph-jolt {
  20% { translate: 0 -14px; }
  55% { translate: -4px 0; }
  75% { translate: 4px 0; }
}
@keyframes ph-giggle {
  50% { translate: 0 -3px; }
}

/* 你端上桌的菜 */
.ph-served {
  position: absolute;
  pointer-events: none;
}
.ph-served i {
  position: absolute;
  left: 32%;
  top: -16px;
  width: 6px;
  height: 12px;
  border-radius: 3px;
  background: rgba(255, 255, 255, 0.75);
  opacity: 0;
  animation: ph-steam 1.98s steps(9) infinite;
}
.ph-served i:nth-of-type(2) {
  left: 58%;
  animation-delay: 0.9s;
}
/* 他買菜回來拎的袋子 */
.ph-bag {
  position: absolute;
}

.ph-gift {
  position: absolute;
  padding: 0;
  border: 0;
  background: transparent;
  cursor: pointer;
  animation: ph-bob 1.2s steps(2, jump-none) infinite;
}

/* 東西很小：點得到的範圍放大到手指好按 */
.ph-gift::after {
  content: "";
  position: absolute;
  left: 50%;
  top: 50%;
  width: 48px;
  height: 48px;
  transform: translate(-50%, -50%);
}

/* 抱著寵物的時候：可以放的地方 */
.ph-drop {
  position: absolute;
  z-index: 1650;
  border: 2px dashed rgba(255, 241, 184, 0.95);
  border-radius: 10px;
  background: rgba(232, 163, 61, 0.14);
  pointer-events: none;
}

.ph-drop span {
  position: absolute;
  left: 50%;
  top: -24px;
  transform: translateX(-50%);
  padding: 1px 8px;
  border-radius: 999px;
  background: rgba(52, 37, 33, 0.84);
  color: #fff;
  font-size: 12px;
  font-weight: 600;
  line-height: 18px;
  white-space: nowrap;
}

.ph-drop.is-on {
  background: rgba(232, 163, 61, 0.42);
}

.ph-drop.is-on span {
  background: #e8a33d;
}

.ph-bowl {
  position: absolute;
  padding: 0;
  border: 0;
  background: transparent;
  cursor: pointer;
}

.ph-bowl::after {
  content: "";
  position: absolute;
  left: 50%;
  top: 50%;
  width: 44px;
  height: 44px;
  transform: translate(-50%, -50%);
}

/* 蜜袋鼯在他身上 */
.ph-me-rider {
  z-index: 1;
}

.ph-litter.is-wanted img {
  filter: drop-shadow(0 0 2px #fff1b8) drop-shadow(0 0 2px #e8a33d);
}

.ph-bowl img {
  display: block;
  width: 100%;
  height: 100%;
  image-rendering: crisp-edges;
  image-rendering: pixelated;
  pointer-events: none;
  -webkit-user-drag: none;
}

/* 髒污 */
.ph-dirt {
  position: absolute;
  padding: 0;
  border: 0;
  background: transparent;
  cursor: pointer;
}

.ph-dirt::after {
  content: "";
  position: absolute;
  left: 50%;
  top: 50%;
  width: 44px;
  height: 44px;
  transform: translate(-50%, -50%);
}

/* 髒污的圖（點的地方是上面那個 .ph-dirt） */
.ph-mess,
.ph-paw,
.ph-ghost {
  position: absolute;
  pointer-events: none;
}

.ph-mess,
.ph-paw,
.ph-ghost img {
  display: block;
  image-rendering: crisp-edges;
  image-rendering: pixelated;
  -webkit-user-drag: none;
}

/* 他在清：分四次變淡（跟 houseLogic 的 CHORE_MS 一樣長） */
.is-scrub {
  animation: ph-scrub 12s linear forwards;
}

@keyframes ph-scrub {
  0%,
  22% {
    opacity: 1;
  }
  24%,
  46% {
    opacity: 0.78;
  }
  48%,
  70% {
    opacity: 0.54;
  }
  72%,
  92% {
    opacity: 0.3;
  }
  94%,
  100% {
    opacity: 0.12;
  }
}

.ph-ghost-mess {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
}

.ph-tool {
  position: absolute;
  transform-origin: 50% 100%;
  animation: ph-wipe 0.6s steps(12) both;
}

/* 掃把左右掃、抹布和海綿來回擦：一格一格動，跟其他像素動畫一樣 */
@keyframes ph-wipe {
  0% {
    transform: translate(calc(var(--reach) * -1), 0) rotate(0);
  }
  33% {
    transform: translate(var(--reach), 0) rotate(0);
  }
  66% {
    transform: translate(calc(var(--reach) * -0.8), var(--px)) rotate(0);
  }
  100% {
    transform: translate(var(--reach), 0) rotate(0);
  }
}

.ph-tool.is-broom {
  animation-name: ph-broom;
}

@keyframes ph-broom {
  0% {
    transform: translateX(calc(var(--reach) * -1)) rotate(14deg);
  }
  33% {
    transform: translateX(var(--reach)) rotate(-14deg);
  }
  66% {
    transform: translateX(calc(var(--reach) * -0.8)) rotate(14deg);
  }
  100% {
    transform: translateX(var(--reach)) rotate(-14deg);
  }
}

/* 他拿著的：桿子往他那邊斜，前端慢慢來回，掃到他走開 */
.ph-tool.is-work {
  animation: ph-work 0.96s steps(4) infinite alternate;
}

@keyframes ph-work {
  from {
    transform: translateX(calc(var(--reach) * -1)) rotate(calc(var(--lean) + 6deg));
  }
  to {
    transform: translateX(var(--reach)) rotate(calc(var(--lean) - 6deg));
  }
}

/* 你點的：工具擦過去，髒污跟著不見；用撿的往上飛走 */
.is-wipe .ph-ghost-mess {
  animation: ph-gone 0.6s steps(4) both;
}
.is-pick .ph-ghost-mess {
  animation: ph-pick 0.45s cubic-bezier(0.3, -0.4, 0.7, 1) both;
}
.is-shine .ph-ghost-mess {
  display: none;
}
@keyframes ph-gone {
  from {
    opacity: 1;
  }
  to {
    opacity: 0;
  }
}

@keyframes ph-pick {
  0% {
    transform: none;
    opacity: 1;
  }
  35% {
    transform: scale(1.1, 0.85);
    opacity: 1;
  }
  100% {
    transform: translateY(-160%) scale(0.5);
    opacity: 0;
  }
}

.ph-star {
  position: absolute;
  opacity: 0;
  margin: -10px 0 0 -10px;
  animation: ph-star 0.36s steps(4) forwards;
}
.ph-star:nth-last-child(1) {
  left: 8%;
  top: 60%;
  animation-delay: 0.36s;
}
.ph-star:nth-last-child(2) {
  left: 88%;
  top: 30%;
  animation-delay: 0.42s;
}
.ph-star:nth-last-child(3) {
  left: 46%;
  top: 0;
  animation-delay: 0.48s;
}
.ph-star:nth-last-child(4) {
  left: 70%;
  top: 90%;
  animation-delay: 0.52s;
}
.ph-star:nth-last-child(5) {
  left: 26%;
  top: 20%;
  animation-delay: 0.54s;
}
.is-shine .ph-star {
  animation-delay: 0s;
}
.is-shine .ph-star:nth-last-child(even) {
  animation-delay: 0.16s;
}

@keyframes ph-star {
  0% {
    transform: scale(0.2);
    opacity: 1;
  }
  50% {
    transform: scale(1);
    opacity: 1;
  }
  100% {
    transform: scale(0.3);
    opacity: 0;
  }
}

/* 濕腳印：時間到才踩下去，然後慢慢乾 */
.ph-paw {
  opacity: 0;
  animation: ph-dry 9s linear both;
}

@keyframes ph-dry {
  0% {
    opacity: 0;
  }
  1% {
    opacity: var(--wet);
  }
  40% {
    opacity: var(--wet);
  }
  100% {
    opacity: 0;
  }
}

/* 他在掃地、擦地：身體跟著左右晃一格 */
.ph-me-sprite.is-busy {
  animation: ph-busy 0.96s steps(1) infinite;
}

@keyframes ph-busy {
  0% {
    translate: 0 0;
  }
  50% {
    translate: 2px 0;
  }
}

/* 一圈白框慢慢擴散＋上面一個往下指的箭頭（只動 transform、opacity） */
.ph-spot-mark {
  position: absolute;
  inset: -6px;
  border: 2px solid #fff;
  border-radius: 10px;
  box-shadow:
    0 0 0 2px rgba(224, 83, 63, 0.9),
    0 2px 8px rgba(30, 20, 18, 0.35);
  pointer-events: none;
  animation: ph-spot-ring 1.2s ease-out infinite;
}

.ph-spot-mark::after {
  content: "";
  position: absolute;
  left: 50%;
  bottom: calc(100% + 6px);
  width: 0;
  height: 0;
  margin-left: -8px;
  border-left: 8px solid transparent;
  border-right: 8px solid transparent;
  border-top: 11px solid #e0533f;
  filter: drop-shadow(0 0 1px #fff) drop-shadow(0 1px 1px #fff);
  animation: ph-spot-arrow 0.8s ease-in-out infinite alternate;
}

@keyframes ph-spot-ring {
  0% {
    transform: scale(0.85);
    opacity: 1;
  }
  100% {
    transform: scale(1.25);
    opacity: 0.35;
  }
}

@keyframes ph-spot-arrow {
  from {
    transform: translateY(-4px);
  }
  to {
    transform: translateY(2px);
  }
}

@media (prefers-reduced-motion: reduce) {
  .ph-spot-mark,
  .ph-spot-mark::after {
    animation: none;
  }
}

.ph-dirt img,
.ph-gift img {
  display: block;
  width: 100%;
  height: 100%;
  image-rendering: crisp-edges;
  image-rendering: pixelated;
  pointer-events: none;
  -webkit-user-drag: none;
}

.ph-bubble {
  position: absolute;
  left: 0;
  transform: translateX(-50%);
  padding: 4px 10px;
  border-radius: 12px;
  background: rgba(255, 251, 245, 0.96);
  color: var(--ui-ink);
  font-size: 13px;
  font-weight: 500;
  line-height: 18px;
  white-space: nowrap;
  pointer-events: none;
  box-shadow: var(--ui-shadow);
}

.ph-bubble::after {
  content: "";
  position: absolute;
  left: 50%;
  bottom: -5px;
  width: 10px;
  height: 10px;
  margin-left: -5px;
  background: inherit;
  transform: rotate(45deg);
  border-radius: 0 0 3px 0;
}

.ph-bubble.is-unread {
  background: #fff1c9;
}

.ph-zs {
  position: absolute;
  left: 10px;
  top: -70px;
  width: 0;
  height: 0;
  pointer-events: none;
}

.ph-zs span {
  position: absolute;
  color: #fff3c4;
  font-family: "DotGothic16", sans-serif;
  text-shadow: 2px 2px 0 #3b2a26;
  line-height: 1;
  animation: ph-z 1.8s linear infinite;
}

.ph-zs span:nth-child(1) { left: 0; top: 0; font-size: 16px; }
.ph-zs span:nth-child(2) { left: 18px; top: -30px; font-size: 22px; animation-delay: 0.3s; }
.ph-zs span:nth-child(3) { left: 36px; top: -62px; font-size: 28px; animation-delay: 0.6s; }

.ph-steam {
  position: absolute;
  width: 0;
  height: 0;
  pointer-events: none;
}

.ph-steam i {
  position: absolute;
  width: 9px;
  height: 9px;
  background: #fff;
  animation: ph-steam 1.98s steps(9) infinite;
}

.ph-steam i:nth-child(1) { left: -15px; }
.ph-steam i:nth-child(2) { left: -3px; animation-delay: 0.66s; }
.ph-steam i:nth-child(3) { left: 9px; animation-delay: 1.32s; }

/* 浴簾：從左邊收著的那一疊拉開 */
.ph-curtain {
  position: absolute;
  max-width: none;
  transform-origin: 0 0;
  image-rendering: crisp-edges;
  image-rendering: pixelated;
  pointer-events: none;
}

.ph-curtain-enter-active,
.ph-curtain-leave-active {
  transition: transform 620ms steps(9);
}

.ph-curtain-enter-from,
.ph-curtain-leave-to {
  transform: scaleX(0.24);
}

/* 浴缸裡的水和泡泡：排在浴缸前面 */
.ph-bath {
  position: absolute;
  pointer-events: none;
}

.ph-bath-water {
  position: absolute;
  background: linear-gradient(90deg, #d8f0f9 50%, #a5d5e8 50%);
  animation: ph-bath-water 400ms steps(1) infinite;
}

.ph-bath-foam {
  position: relative;
  display: block;
  width: 100%;
  height: 100%;
  image-rendering: crisp-edges;
  image-rendering: pixelated;
}

.ph-bath-bubble {
  position: absolute;
  opacity: 0;
  animation: ph-bath-bubble 2.8s steps(14) infinite;
}

.ph-dock-wrap {
  display: contents;
}

/* ===== 隔牆、光線 ===== */
.ph-post {
  position: absolute;
  left: 0;
  top: 0;
  height: 100%;
  max-width: none;
  will-change: transform;
  image-rendering: crisp-edges;
  image-rendering: pixelated;
  pointer-events: none;
}

.ph-light {
  position: absolute;
  inset: 0;
  overflow: hidden;
  mix-blend-mode: multiply;
  pointer-events: none;
}

/* 橫條外面（寬螢幕兩邊）也一樣暗 */
.ph-light.is-dusk {
  background: #f0cbb8;
}

.ph-light.is-night {
  background: #a8afdb;
}

.ph-light-strip {
  position: absolute;
  left: 0;
  top: 0;
  height: 100%;
  will-change: transform;
}

.ph-light-strip canvas {
  position: absolute;
  top: 0;
  image-rendering: crisp-edges;
  image-rendering: pixelated;
}

/* ===== 躲貓貓：眼皮 ===== */
.ph-eyes {
  position: absolute;
  inset: 0;
  overflow: hidden;
}

.ph-eyes span {
  position: absolute;
  left: 0;
  right: 0;
  height: 50.5%;
  background: #2b1e1b;
  transition: transform 240ms steps(6);
}

.ph-eyes span:nth-child(1) {
  top: 0;
}

.ph-eyes span:nth-child(2) {
  bottom: 0;
}

.ph-eyes-enter-from span:nth-child(1),
.ph-eyes-leave-to span:nth-child(1) {
  transform: translateY(-100%);
}

.ph-eyes-enter-from span:nth-child(2),
.ph-eyes-leave-to span:nth-child(2) {
  transform: translateY(100%);
}

.ph-eyes-enter-active,
.ph-eyes-leave-active {
  transition: opacity 240ms;
}

.ph-eyes b {
  position: absolute;
  left: 50%;
  top: 46%;
  color: #fff3c4;
  font-size: 72px;
  line-height: 1;
  transform: translate(-50%, -50%);
  animation: ph-count 700ms steps(8) both;
}

.ph-eyes-leave-active b {
  visibility: hidden;
}

@keyframes ph-count {
  0% { opacity: 0; transform: translate(-50%, -50%) scale(1.6); }
  30%, 100% { opacity: 1; transform: translate(-50%, -50%) scale(1); }
}

/* ===== 介面 ===== */
.ph-ui {
  position: absolute;
  inset: 0;
  pointer-events: none;
}

.ph-ui > * {
  pointer-events: auto;
}

.ph-tabs {
  position: absolute;
  left: 12px;
  top: var(--ph-top);
  display: flex;
  gap: 2px;
  padding: 4px;
  border-radius: 999px;
  background: var(--ui-glass);
  -webkit-backdrop-filter: blur(10px);
  backdrop-filter: blur(10px);
  box-shadow: var(--ui-shadow);
}

.ph-tab {
  position: relative;
  height: 36px;
  min-width: 48px;
  padding: 0 11px;
  border: 0;
  border-radius: 999px;
  background: transparent;
  color: var(--ui-ink);
  font-family: inherit;
  font-size: 15px;
  font-weight: 500;
  cursor: pointer;
  transition: background 160ms ease, color 160ms ease;
}

.ph-tab.is-current {
  background: var(--ui-ink);
  color: #fff;
}

.ph-tab-here {
  position: absolute;
  right: -2px;
  top: -6px;
  min-width: 18px;
  height: 18px;
  padding: 0 4px;
  box-sizing: border-box;
  border-radius: 999px;
  background: #e0533f;
  color: #fff;
  font-size: 11px;
  font-weight: 600;
  line-height: 18px;
  white-space: nowrap;
  box-shadow: 0 0 0 2px #fff;
}

.ph-help {
  position: absolute;
  right: 76px;
  top: var(--ph-top);
  width: 44px;
  height: 44px;
  padding: 0;
  border: 0;
  border-radius: 50%;
  background: var(--ui-glass);
  -webkit-backdrop-filter: blur(10px);
  backdrop-filter: blur(10px);
  color: var(--ui-ink);
  font-family: inherit;
  font-size: 19px;
  font-weight: 600;
  line-height: 20px;
  cursor: pointer;
  box-shadow: var(--ui-shadow);
}

.ph-help.is-on {
  background: var(--ui-ink);
  color: #fff;
}

.ph-ui > .pw-root,
.ph-ui :deep(.pw-root) {
  pointer-events: none;
}

.ph-arrow {
  position: absolute;
  /* 放在地板靠牆那一段（房間第 176 列）：預設的擺法這裡沒有家具，不會蓋住門 */
  top: 62.4%;
  width: 36px;
  height: 36px;
  margin-top: -18px;
  padding: 0;
  border: 0;
  border-radius: 50%;
  background: var(--ui-glass);
  -webkit-backdrop-filter: blur(8px);
  backdrop-filter: blur(8px);
  color: var(--ui-ink);
  font-family: inherit;
  font-size: 13px;
  cursor: pointer;
  box-shadow: var(--ui-shadow);
}

.ph-arrow.is-left { left: 6px; }
.ph-arrow.is-right { right: 6px; }

.ph-hint {
  position: absolute;
  left: 12px;
  top: calc(var(--ph-top) + 52px);
  max-width: calc(100% - 24px);
  min-height: 32px;
  box-sizing: border-box;
  padding: 5px 14px;
  border: 0;
  border-radius: 999px;
  background: var(--ui-dark);
  -webkit-backdrop-filter: blur(10px);
  backdrop-filter: blur(10px);
  color: #fff;
  font-family: inherit;
  font-size: 13px;
  line-height: 18px;
  display: flex;
  align-items: center;
  text-align: left;
  box-shadow: var(--ui-shadow);
  cursor: pointer;
}

.ph-edit-bar {
  position: absolute;
  left: 50%;
  bottom: var(--ph-bottom);
  transform: translateX(-50%);
  width: min(360px, calc(100% - 24px));
  box-sizing: border-box;
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 6px 6px 6px 16px;
  border-radius: 999px;
  background: var(--ui-dark);
  -webkit-backdrop-filter: blur(10px);
  backdrop-filter: blur(10px);
  color: #fff;
  box-shadow: var(--ui-shadow);
}

.ph-edit-text {
  flex: 1;
  font-size: 14px;
  line-height: 18px;
}

.ph-edit-btn {
  height: 34px;
  padding: 0 14px;
  border: 0;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.16);
  color: #fff;
  font-family: inherit;
  font-size: 14px;
  cursor: pointer;
  white-space: nowrap;
}

.ph-edit-btn.is-primary {
  background: var(--ui-accent);
  color: #3b2a26;
  font-weight: 600;
}

.ph-choose-wrap {
  position: absolute;
  inset: 0;
  z-index: 25;
  display: flex;
  align-items: center;
  justify-content: center;
  background: rgba(30, 20, 18, 0.4);
  -webkit-backdrop-filter: blur(2px);
  backdrop-filter: blur(2px);
}

.ph-choose {
  width: 240px;
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 16px;
  border-radius: 20px;
  background: #fffbf5;
  box-shadow: 0 16px 40px rgba(30, 20, 18, 0.28);
}

.ph-choose-title {
  font-size: 16px;
  font-weight: 600;
  text-align: center;
  margin-bottom: 4px;
}

.ph-choose-btn {
  height: 44px;
  border: 0;
  border-radius: 12px;
  background: #f6e2b5;
  color: #3b2a26;
  font-family: inherit;
  font-size: 15px;
  font-weight: 500;
  cursor: pointer;
}

.ph-choose-btn.is-cancel {
  background: transparent;
  color: rgba(59, 42, 38, 0.6);
}

.ph-loading {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  color: #fbf7ee;
  font-size: 15px;
  pointer-events: none;
}

@keyframes ph-hop {
  0% { transform: translateY(0); }
  100% { transform: translateY(-6px); }
}

@keyframes ph-pop {
  from { opacity: 0; transform: translateX(-50%) scale(0.8); }
  to { opacity: 1; transform: translateX(-50%) scale(1); }
}

@keyframes ph-float {
  0% { opacity: 0; transform: translateY(6px) scale(0.6); }
  25% { opacity: 1; transform: translateY(0) scale(1); }
  100% { opacity: 0; transform: translateY(-34px) scale(1); }
}

@keyframes ph-bob {
  0%, 100% { transform: translateY(0); }
  50% { transform: translateY(-3px); }
}

@keyframes ph-z {
  0%, 66% { opacity: 1; }
  67%, 100% { opacity: 0.3; }
}

@keyframes ph-steam {
  0% { transform: translateY(0) scale(1); opacity: 0.85; }
  100% { transform: translateY(-54px) scale(0.5); opacity: 0; }
}

@keyframes ph-bath-water {
  0%, 100% { transform: scaleX(1); }
  50% { transform: scaleX(-1); }
}

@keyframes ph-bath-bubble {
  0% { transform: translate(0, 0); opacity: 0; }
  15% { opacity: 0.95; }
  70% { transform: translate(6px, -44px); opacity: 0.8; }
  100% { transform: translate(0, -64px); opacity: 0; }
}

/* 他不在畫面上（在別間）：跳、Z、蒸氣都先停，滑過去看到了再動 */
.is-offscreen.ph-gift,
.is-offscreen.ph-cinema i,
.is-offscreen.ph-tv i,
.is-offscreen.ph-steam i,
.is-offscreen .ph-bath-bubble,
.is-offscreen .ph-bath-water,
.is-offscreen .ph-zs span,
.is-offscreen .ph-me-sprite.is-hop,
.is-offscreen .ph-me-sprite.is-busy,
.is-offscreen .ph-tool {
  animation-play-state: paused;
}

@media (prefers-reduced-motion: reduce) {
  .ph-strip,
  .ph-light-strip {
    transition: none;
  }
  /* 看電影不閃光 */
  .ph-cinema i,
  .ph-tv i,
  .ph-me-sprite.is-jolt,
  .ph-me-sprite.is-giggle {
    animation: none;
  }
  .ph-cinema b {
    display: none;
  }
  /* 清掉就直接淡出，工具和亮晶晶不出現 */
  .ph-star,
  .ph-ghost:not(.is-shine) .ph-tool:not(.is-work) {
    display: none;
  }
  .ph-tool.is-work,
  .ph-me-sprite.is-busy {
    animation: none;
  }
  .ph-tool.is-work {
    transform: rotate(var(--lean));
  }
  .is-pick .ph-ghost-mess {
    animation-name: ph-gone;
  }

  .ph-me-sprite.is-hop,
  .ph-zs span,
  .ph-steam i,
  .ph-served i,
  .ph-bath-bubble,
  .ph-bath-water,
  .ph-gift,
  .ph-me-menu {
    animation: none;
  }

  /* 愛心不飄，直接顯示 */
  .ph-fx span {
    animation: none;
    opacity: 1;
  }
}
</style>
