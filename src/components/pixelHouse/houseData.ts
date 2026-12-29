/**
 * 像素小屋主頁的固定資料：房間、家具對到哪個 App、他會做的事、轉盤選單。
 *
 * 房間圖在 public/pixel-house/<房間>/（scripts/pixel-house/draw_rooms.py 畫的），座標都是房間格子（130×282）。
 */

export type RoomId = "living" | "bedroom" | "kitchen" | "bath";
/** 四間排成一條左右滑：客廳在中間偏左，廚房在它左邊；臥室右邊的門過去就是浴室 */
export const STRIP_ROOMS: RoomId[] = ["kitchen", "living", "bedroom", "bath"];
/** 一打開看的那一間 */
export const HOME_ROOM: RoomId = "living";
export const ROOM_W = 130;
export const ROOM_H = 282;

export const ROOM_NAMES: Record<RoomId, string> = {
  living: "客廳",
  bedroom: "臥室",
  kitchen: "廚房",
  bath: "浴室",
};

// ===== 家具 =====

/**
 * 家具能放哪：
 * - wall：掛在牆上的，只能在牆上（底部不超過地板線）
 * - floor：站在地上的，底部要在地板上
 * - any：放在別的家具上的小東西（盆栽、杯子、電視…），房間裡哪裡都可以
 * - row：門，只能左右移
 * - fixed：不能移（廚房的磁磚牆面算牆的一部分）
 */
export type ItemZone = "wall" | "floor" | "any" | "row" | "fixed";

const WALL_ITEMS: Record<RoomId, string[]> = {
  living: ["garland", "clock", "window", "curtains", "mailbox", "wall-shelf", "wall-photo"],
  bedroom: ["garland", "photo-landscape", "photo-heart", "wall-shelf", "calendar", "curtains", "window", "clock", "board"],
  kitchen: ["clock", "valance", "window", "spice-rack", "canister-shelf", "hood", "utensil-rack"],
  bath: ["window", "mirror", "towels", "skincare-shelf", "curtain", "shower-head", "vent", "tub-tap"],
};
const ROW_ITEMS: Record<RoomId, string[]> = {
  living: ["door"],
  bedroom: ["door"],
  kitchen: [],
  bath: [],
};
const FIXED_ITEMS: Record<RoomId, string[]> = {
  living: [],
  bedroom: [],
  kitchen: ["tiles"],
  bath: [],
};

export function itemZone(room: RoomId, id: string, defaultBottom: number, floorTop: number): ItemZone {
  if (FIXED_ITEMS[room].includes(id)) return "fixed";
  if (ROW_ITEMS[room].includes(id)) return "row";
  if (WALL_ITEMS[room].includes(id)) return "wall";
  return defaultBottom >= floorTop - 6 ? "floor" : "any";
}

/** 平貼在地上的（地毯、浴墊）：永遠在其他家具和他的下面 */
export const FLAT_ITEMS: Record<RoomId, string[]> = {
  living: ["rug"],
  bedroom: ["rug", "floor-cushion", "cat-feather"],
  kitchen: [],
  bath: ["bath-mat"],
};

/** 排前後時往前挪幾格：椅子的腳比桌腳高一點，但畫的時候是擺在桌子前面（書桌的椅子和書桌之間要坐得下他） */
export const DEPTH_BIAS: Record<RoomId, Record<string, number>> = {
  living: {},
  bedroom: { chair: 3 },
  kitchen: { "chair-left": 2, "chair-right": 2 },
  bath: {},
};

/**
 * 一起移動的家具：拖帶頭的（窗戶、窗簾）整組一起動，拖其他的（窗台上的盆栽、花瓶）只動那一件。
 * 圖還是一件一張，之後商店可以單獨換其中一件的樣式。
 */
export const MOVE_GROUPS: Record<RoomId, { leaders: string[]; members: string[] }[]> = {
  living: [{ leaders: ["window", "curtains"], members: ["window", "curtains", "sill-plant", "vase"] }],
  bedroom: [{ leaders: ["window", "curtains"], members: ["window", "curtains", "sill-plant", "vase"] }],
  kitchen: [{ leaders: ["window", "valance"], members: ["window", "valance"] }],
  bath: [],
};

/** 拖這件時要一起動的家具（含自己）；不是帶頭的就只有自己 */
export function moveGroupOf(room: RoomId, id: string): string[] {
  return MOVE_GROUPS[room].find((g) => g.leaders.includes(id))?.members ?? [id];
}

/** 晚上換成夜景的家具（items/<id>-night.png，draw_rooms.py 一起畫的） */
export const NIGHT_ITEMS: Record<RoomId, string[]> = {
  living: ["window"],
  bedroom: ["window"],
  kitchen: ["window"],
  bath: ["window"],
};

/** 有未讀訊息時換成 items/<id>-full.png 的家具（信箱露出一封信；draw_rooms.py 一起畫的） */
export const MAIL_ITEMS: Record<RoomId, string[]> = {
  living: ["mailbox"],
  bedroom: [],
  kitchen: [],
  bath: [],
};

/** 他睡在裡面時換成 items/<id>-sleep.png 的家具（床的被子鼓起來） */
export const SLEEP_ITEMS: Record<RoomId, string[]> = {
  living: [],
  bedroom: ["bed"],
  kitchen: [],
  bath: [],
};

/**
 * 擺件：擺件商店買的（public/pixel-house/decor/decor.json，scripts/pixel-house/draw/decor.py 畫的）。
 * 買了出現在 room 的 (x, y)，之後跟其他家具一樣可以搬。
 */
export interface DecorDef {
  id: string;
  name: string;
  price: number;
  room: RoomId;
  x: number;
  y: number;
  w: number;
  h: number;
  /** 掛在牆上的 */
  wall: boolean;
  /** 貓叼回來的：商店不賣，只能等貓帶回家 */
  catOnly?: boolean;
}

/**
 * 家具的款式（換色、換花樣）：擺件商店「換款式」買的（public/pixel-house/skins/skins.json，scripts/pixel-house/draw/skins.py 畫的）。
 * 跟原本的家具一樣大；圖在 skins/<room>/<item>/<id>.png，原本有睡覺、有信、晚上的圖的也一起畫了（<id>-sleep.png…）。
 */
export interface SkinDef {
  room: RoomId;
  /** 哪件家具（房間原本的家具或擺件的 id） */
  item: string;
  itemName: string;
  id: string;
  name: string;
  price: number;
  /** 原本那張圖（相對 public/pixel-house/） */
  base: string;
  w: number;
  h: number;
}

/** 款式的 key：房間:家具 */
export function skinSlot(room: RoomId, item: string): string {
  return `${room}:${item}`;
}

/** 點家具打開的東西：App（handleNavigate 的 id）、幾個 App 選一個、或滑到浴室 */
export type FurnitureAction =
  | { kind: "app"; app: string; to: string }
  | { kind: "choose"; to: string; options: { app: string; label: string }[] }
  | { kind: "enter-bath"; to: string }
  /** 哄他睡、叫他起床（houseCare.ts） */
  | { kind: "bed"; to: string }
  /** 泡澡；有養貓狗時也可以幫牠洗 */
  | { kind: "tub"; to: string }
  /** 打開衣櫃，從這個部位開始 */
  | { kind: "wardrobe"; to: string; slot: string }
  /** 小屋自己的功能 */
  | { kind: "panel"; panel: HousePanel; to: string };

/** 小屋自己的功能（各自一個面板）：做菜、購物清單、一起看電影、他的日記、洗衣和換季、記帳 */
export type HousePanel = "cook" | "shopping" | "movie" | "diary" | "laundry" | "ledger";

/** 家具 → 打開什麼。沒列的（或功能還沒做的）點了沒反應，只能在編輯時移動 */
export const FURNITURE_ACTIONS: Record<RoomId, Record<string, FurnitureAction>> = {
  living: {
    tv: { kind: "app", app: "game", to: "遊戲中心" },
    mailbox: { kind: "app", app: "message", to: "訊息" },
    door: { kind: "app", app: "shop", to: "商店" },
    window: { kind: "app", app: "weather", to: "天氣" },
    lamp: { kind: "app", app: "pomodoro", to: "番茄鐘" },
    sofa: { kind: "panel", panel: "movie", to: "一起看電影" },
    dumbbell: { kind: "app", app: "fitness", to: "健身" },
  },
  bedroom: {
    calendar: { kind: "app", app: "calendar", to: "行事曆" },
    window: { kind: "app", app: "weather", to: "天氣" },
    bookshelf: { kind: "app", app: "bookshelf", to: "書架" },
    board: { kind: "app", app: "note-board", to: "便利貼" },
    monitor: { kind: "app", app: "space", to: "噗浪．空間" },
    door: { kind: "enter-bath", to: "去浴室" },
    tv: { kind: "app", app: "game", to: "遊戲中心" },
    "desk-lamp": { kind: "app", app: "pomodoro", to: "番茄鐘" },
    phone: { kind: "app", app: "peek-phone", to: "偷看手機" },
    bed: { kind: "bed", to: "哄睡、叫起床" },
    "floor-box": { kind: "app", app: "settings", to: "設定" },
    "photo-landscape": { kind: "panel", panel: "diary", to: "日記" },
    "photo-heart": { kind: "panel", panel: "diary", to: "日記" },
  },
  kitchen: {
    fridge: { kind: "app", app: "delivery", to: "外賣" },
    stove: { kind: "panel", panel: "cook", to: "做菜" },
    pot: { kind: "panel", panel: "cook", to: "做菜" },
    table: { kind: "panel", panel: "ledger", to: "記帳" },
    "spice-rack": { kind: "panel", panel: "shopping", to: "購物清單" },
    "canister-shelf": { kind: "panel", panel: "shopping", to: "購物清單" },
    window: { kind: "app", app: "weather", to: "天氣" },
  },
  bath: {
    bathtub: { kind: "tub", to: "泡澡" },
    "skincare-shelf": { kind: "app", app: "shop", to: "商店" },
    mirror: { kind: "wardrobe", to: "換外觀", slot: "hair" },
    towels: { kind: "panel", panel: "laundry", to: "洗衣和換季" },
    "laundry-basket": { kind: "wardrobe", to: "換衣服", slot: "shirt" },
    window: { kind: "app", app: "weather", to: "天氣" },
  },
};

/** 小屋裡可以玩的：放在「全部 App」下面，點了直接打開；平常是點那件家具 */
export const HOUSE_PLAYS: { panel: HousePanel; label: string; where: string; icon: string }[] = [
  { panel: "cook", label: "做菜", where: "廚房的爐子", icon: "dish-pancake" },
  { panel: "shopping", label: "購物清單", where: "廚房的調味料架", icon: "bag" },
  { panel: "ledger", label: "記帳", where: "廚房的餐桌", icon: "c-income" },
  { panel: "movie", label: "一起看電影", where: "客廳的沙發", icon: "popcorn" },
  { panel: "diary", label: "日記", where: "臥室的相框", icon: "diary" },
  { panel: "laundry", label: "洗衣和換季", where: "浴室的毛巾", icon: "c-shirt" },
];

// ===== 他會做的事 =====

export type Pose = "stand" | "back" | "happy" | "phone" | "sleep" | "sad";

export interface ActDef {
  room: RoomId;
  /** 站的位置（腳，房間格子）；設計稿的預設擺法下的位置 */
  x: number;
  y: number;
  /** 跟著哪件家具走：家具搬了，站位跟著平移 */
  anchor?: string;
  pose: Pose;
  label: string;
  /** 運動：原地跳 */
  hop?: boolean;
  /** 冒蒸氣的位置（房間格子；跟著 anchor 家具走） */
  steam?: [number, number];
  /** 做這件事時他在這件家具後面（泡在浴缸裡）：這件家具畫在他前面 */
  behind?: string;
  /** 睡覺：腳的位置（房間格子；跟著 anchor 家具走）。只露出頭在枕頭上，身體在鼓起來的被子裡 */
  lie?: [number, number];
  /** 到了之後往上提幾格（坐在浴缸裡，頭要露出缸緣） */
  lift?: number;
  /** 坐在這件家具上面、面向你（沙發、床尾）：腳縮短一截、排在它前面 */
  on?: string;
  /** 坐在這件家具上（椅子）：這件畫在他前面，他往下坐一點、腳藏起來（從背後看只露出椅背上面）。這件家具不在就站著 */
  seat?: string;
}

/** 坐下時往下移多少、藏起來多少（都是他身高的幾成）：紙娃娃的腳大約是下面四分之一 */
export const SEAT_DROP = 0.1;
export const SEAT_LEGS = 0.25;
/** 坐在沙發上（正面）：上半身留幾成、腳留幾成，中間那一截（大腿）朝著你，看不到 */
export const SIT_BODY = 33 / 41;
export const SIT_FEET = 5 / 41;

export const ACTS: Record<string, ActDef> = {
  tv: { room: "living", x: 81, y: 158, anchor: "tv", pose: "back", label: "看電視" },
  game: { room: "living", x: 79, y: 162, anchor: "tv", pose: "back", label: "打電動" },
  sofa: { room: "living", x: 47, y: 246, anchor: "sofa", pose: "phone", label: "窩沙發滑手機", on: "sofa" },
  // 你約他一起看電影，不會自己挑到
  movie: { room: "living", x: 47, y: 246, anchor: "sofa", pose: "stand", label: "看電影", on: "sofa" },
  workout: { room: "living", x: 101, y: 253, anchor: "dumbbell", pose: "happy", label: "運動中", hop: true },
  door: { room: "living", x: 114, y: 160, anchor: "door", pose: "back", label: "等外送" },
  // 坐在書桌前的電競椅上（椅子中間；椅子搬了跟著走）
  pc: { room: "bedroom", x: 63, y: 157, anchor: "chair", pose: "back", label: "打電腦", seat: "chair" },
  diary: { room: "bedroom", x: 63, y: 157, anchor: "chair", pose: "back", label: "寫日記", seat: "chair" },
  read: { room: "bedroom", x: 20, y: 160, anchor: "bookshelf", pose: "back", label: "找書看" },
  bedphone: { room: "bedroom", x: 36, y: 238, anchor: "bed", pose: "phone", label: "坐在床邊滑手機", on: "bed" },
  daze: { room: "bedroom", x: 92, y: 196, pose: "sad", label: "發呆" },
  sleep: { room: "bedroom", x: 72, y: 252, anchor: "bed", pose: "sleep", label: "睡覺中", lie: [36, 229] },
  cook: { room: "kitchen", x: 78, y: 158, anchor: "stove", pose: "back", label: "煮飯中", steam: [77, 108] },
  fridge: { room: "kitchen", x: 113, y: 160, anchor: "fridge", pose: "back", label: "找東西吃" },
  dishes: { room: "kitchen", x: 27, y: 158, anchor: "faucet", pose: "back", label: "洗碗中" },
  // 站在餐桌後面、面向前，退後一點讓頭露在桌上的東西上面
  eat: { room: "kitchen", x: 64, y: 232, anchor: "table", pose: "stand", label: "吃飯中" },
  // 吃你端上桌的菜（桌子左邊，藍杯子旁），不會自己挑到
  "eat-dish": { room: "kitchen", x: 32, y: 232, anchor: "table", pose: "stand", label: "吃你做的菜" },
  "take-laundry": { room: "bath", x: 62, y: 166, pose: "back", label: "收衣服" },
  brush: { room: "bath", x: 85, y: 158, anchor: "sink", pose: "back", label: "刷牙中" },
  mirror: { room: "bath", x: 86, y: 162, anchor: "mirror", pose: "happy", label: "照鏡子" },
  shower: { room: "bath", x: 31, y: 150, anchor: "bathtub", pose: "back", label: "洗澡中", steam: [44, 70], behind: "bathtub" },
  // 泡澡（點浴缸放水才會去，不會自己挑到）：用睡覺那張只有頭、閉著眼的圖，下巴剛好在缸緣上
  soak: { room: "bath", x: 30, y: 150, lift: 4, anchor: "bathtub", pose: "sleep", label: "泡澡中", steam: [48, 92], behind: "bathtub" },
};

export type Scene = "day" | "dusk" | "night";

/** 白天、黃昏、晚上各做什麼的機率（照設計稿） */
export const ACT_WEIGHTS: Record<Scene, Record<string, number>> = {
  night: { sleep: 10, bedphone: 2, diary: 1, brush: 1, shower: 1, fridge: 1 },
  dusk: { cook: 4, eat: 3, diary: 1, dishes: 2, sofa: 2, tv: 2, shower: 2, pc: 2, fridge: 1, door: 1 },
  day: { tv: 2, game: 2, sofa: 3, workout: 1, door: 1, pc: 3, read: 2, bedphone: 2, daze: 1, fridge: 2, cook: 1, dishes: 1, eat: 1, brush: 1, mirror: 1 },
};

/** 走路速度（房間格子／秒） */
export const WALK_SPEED = 30;
/** 小人顯示的高度（房間格子） */
export const CHAR_HEIGHT = 46;

// ===== 小屋裡的 App（「全部 App」、下面那一排的常用 App） =====

export interface HouseApp {
  /** 送給 App.vue handleNavigate 的 id，也是存起來的值 */
  app: string;
  name: string;
  /** 這個 App 的主色：圖示的淡底和線條都從它調出來（houseApps.ts） */
  color: string;
}

/** 小屋裡開得到的每一個 App：「全部 App」照這個順序列，常用 App 也從這裡挑。圖示在 houseApps.ts，到哪裡都同一套 */
export const HOUSE_APPS: HouseApp[] = [
  { app: "message", name: "訊息", color: "#9CCBA0" },
  { app: "character", name: "角色", color: "#F2B79E" },
  { app: "user", name: "使用者", color: "#F0AEBB" },
  { app: "book", name: "世界書", color: "#9FC6E3" },
  { app: "prompt-manager", name: "提示詞", color: "#EBCD86" },
  { app: "settings", name: "設置", color: "#C9BDAE" },
  { app: "phone", name: "電話", color: "#98D0C2" },
  { app: "space", name: "空間", color: "#E3B4DA" },
  { app: "theater", name: "小劇場", color: "#C3ABE0" },
  { app: "fate", name: "占卜", color: "#AEB4E8" },
  { app: "reading", name: "閱讀", color: "#E2C398" },
  { app: "bookshelf", name: "書架", color: "#D3B596" },
  { app: "music", name: "音樂", color: "#F2ABA6" },
  { app: "game", name: "遊戲", color: "#A4D2E6" },
  { app: "fitness", name: "健身", color: "#F2BC90" },
  { app: "shop", name: "商店", color: "#EBCB9A" },
  { app: "calendar", name: "日曆", color: "#EFA9A2" },
  { app: "weather", name: "天氣", color: "#B4CFEE" },
  { app: "pomodoro", name: "番茄鐘", color: "#EDA59C" },
  { app: "note-board", name: "留言板", color: "#EFD98F" },
  { app: "food-log", name: "食記", color: "#BFD79A" },
  { app: "date", name: "約會", color: "#F2B2C6" },
  { app: "peek-phone", name: "頭盔TA", color: "#DDCB80" },
];

/** 沒自訂過時下面那一排放的 App */
export const DEFAULT_HOUSE_DOCK = ["message", "character", "book", "prompt-manager"];
/** 下面那一排最多放幾個（再多字會擠在一起） */
export const HOUSE_DOCK_MAX = 4;

/** 存起來的常用 App 整理一下：只留認得的、不重複、最多 HOUSE_DOCK_MAX 個；一個都沒有就用預設 */
export function parseHouseDock(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [...DEFAULT_HOUSE_DOCK];
  const known = new Set(HOUSE_APPS.map((a) => a.app));
  // 「外賣」併進「商店」了，舊的存檔換成商店
  const ids = raw.filter((id): id is string => typeof id === "string").map((id) => (id === "delivery" ? "shop" : id));
  const apps = [...new Set(ids.filter((id) => known.has(id)))].slice(0, HOUSE_DOCK_MAX);
  return apps.length ? apps : [...DEFAULT_HOUSE_DOCK];
}

/** 下面那一排「小屋」「全部」兩顆的主色 */
export const HOUSE_BUTTON_COLOR = "#EBC08E";
export const ALL_BUTTON_COLOR = "#D6CABB";

export const INK = "#3B2A26";
export const PAPER = "#FBF7EE";
export const BADGE_RED = "#D9453A";
