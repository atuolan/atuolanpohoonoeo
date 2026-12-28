/**
 * 照顧他：點床哄睡／叫起床、點浴缸泡澡（清水或沐浴球）。這裡只有算的部分和固定的內容（不碰畫面、不碰存檔），好測。
 *
 * - 哄睡只影響小屋：他在小屋裡一直睡到早上（或你叫他），聊天裡照樣會回你。
 *   他在聊天裡真的睡著時，點床是帶你去聊天叫他，不在這裡直接叫醒。
 * - 話都是寫好的句子，不呼叫 AI。
 * - 省電：睡到幾點只存一個時間，他換下一件事時對一下，沒有另外的計時器。
 */
import { sceneAt, type ResidentStatus } from "./houseLogic";

// ===== 哄睡 =====

/** 哄睡到幾點（存檔，關掉小屋再開他還在睡） */
export interface TuckState {
  charId: string;
  until: number;
}

/** 晚上哄睡：睡到早上幾點 */
export const TUCK_WAKE_HOUR = 7;
/** 白天、傍晚哄睡是睡午覺 */
export const NAP_MS = 40 * 60_000;

/** 現在哄他睡，會睡到什麼時候 */
export function tuckUntil(now: Date): number {
  if (sceneAt(now) !== "night") return now.getTime() + NAP_MS;
  const wake = new Date(now);
  wake.setHours(TUCK_WAKE_HOUR, 0, 0, 0);
  if (wake.getTime() <= now.getTime()) wake.setDate(wake.getDate() + 1);
  return wake.getTime();
}

/** 這個人現在是不是被哄睡著 */
export function isTucked(tuck: TuckState | null, charId: string | null | undefined, now: number): boolean {
  return !!tuck && tuck.charId === charId && now < tuck.until;
}

/** 讀存檔：格式不對、離現在太遠（手機時間被改過）的不要，不然他會一直睡 */
export function parseTuck(raw: unknown, now: number): TuckState | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  if (typeof r.charId !== "string" || !r.charId) return null;
  if (typeof r.until !== "number" || !Number.isFinite(r.until)) return null;
  if (r.until <= now || r.until - now > 24 * 60 * 60_000) return null;
  return { charId: r.charId, until: r.until };
}

export type CareLineKind = "tuck" | "nap" | "wakeMorning" | "wakeNight" | "wakeNap" | "bathDone";

export const CARE_LINES: Record<CareLineKind, string[]> = {
  tuck: ["好，晚安", "你也早點睡", "陪我一下再走", "那我睡囉", "晚安，明天見"],
  nap: ["那我瞇一下", "等等記得叫我", "好，躺一下就好", "午覺最棒了"],
  wakeMorning: ["早安", "早…再抱一下棉被", "嗯，起床了", "你起得好早", "早餐吃什麼？"],
  wakeNight: ["唔…天還沒亮", "怎麼了？睡不著嗎", "現在幾點…", "做惡夢了嗎？"],
  wakeNap: ["睡得好飽", "嗯…我睡多久了", "有精神了", "剛剛夢到你了"],
  bathDone: ["泡完好舒服", "全身都暖了", "皮膚滑滑的", "換你去泡了"],
};

export function pickCareLine(kind: CareLineKind, rand: () => number = Math.random): string {
  const lines = CARE_LINES[kind];
  return lines[Math.min(lines.length - 1, Math.floor(rand() * lines.length))];
}

/** 這時候醒來說哪一種話 */
export function wakeLineKind(now: Date): CareLineKind {
  if (sceneAt(now) === "night") return "wakeNight";
  return now.getHours() < 11 ? "wakeMorning" : "wakeNap";
}

// ===== 現在能不能照顧他 =====

export interface CareNow {
  /** 有沒有人住 */
  resident: boolean;
  /** 他在不在家（出門、約會、帶狗散步都不在） */
  home: boolean;
  status: ResidentStatus;
  /** 他在小屋裡做的事、是不是還在走過去 */
  act: string;
  walking: boolean;
  /** 他、她 */
  pronoun: string;
}

export type BedTap = { do: "tuck" } | { do: "wake" } | { do: "chat" } | { do: "none"; why: string };

/** 點床要做什麼 */
export function bedTap(c: CareNow): BedTap {
  const p = c.pronoun;
  if (!c.resident) return { do: "none", why: "還沒有人住進來" };
  if (!c.home) return { do: "none", why: `${p}不在家` };
  // 聊天裡真的睡著了：要到聊天裡叫
  if (c.status === "sleep") return { do: "chat" };
  if (c.status === "busy") return { do: "none", why: `${p}在忙，忙完再哄${p}睡` };
  if (c.act === "sleep") return c.walking ? { do: "none", why: `${p}正要去睡` } : { do: "wake" };
  return { do: "tuck" };
}

/** 他現在不能去泡澡的原因；可以就是 null */
export function bathProblem(c: CareNow): string | null {
  const p = c.pronoun;
  if (!c.resident) return "還沒有人住進來";
  if (!c.home) return `${p}不在家`;
  if (c.status === "busy") return `${p}在忙，晚一點再泡`;
  if (c.status === "sleep" || c.act === "sleep") return `${p}在睡覺，醒來再泡`;
  if (c.act === "soak") return c.walking ? `水放好了，${p}正要過去` : `${p}正在泡澡`;
  return null;
}

// ===== 泡澡 =====

export interface BathBall {
  id: string;
  name: string;
  /** 一顆多少金幣；0 = 清水 */
  price: number;
  /** 泡泡：最亮、主色、暗的一邊 */
  colors: [string, string, string];
  /** 泡進去時說的話 */
  line: string;
}

/** 第一個是清水（免費，沒有泡泡）。id 會寫進錢包紀錄，上線後不要改 */
export const BATH_BALLS: BathBall[] = [
  { id: "plain", name: "清水", price: 0, colors: ["#FFFFFF", "#BFE3F2", "#8FC4DC"], line: "水溫剛剛好" },
  { id: "sakura", name: "櫻花沐浴球", price: 60, colors: ["#FFFFFF", "#FBD3DF", "#F0A6BC"], line: "好香，像在賞花" },
  { id: "yuzu", name: "柚子沐浴球", price: 60, colors: ["#FFFFFF", "#FBE7A6", "#EBC565"], line: "柚子的味道好清爽" },
  { id: "mint", name: "薄荷沐浴球", price: 60, colors: ["#FFFFFF", "#CBEFDD", "#93D3B4"], line: "涼涼的，好提神" },
  { id: "lavender", name: "薰衣草沐浴球", price: 60, colors: ["#FFFFFF", "#DDD2F5", "#B49FE0"], line: "好放鬆，快睡著了" },
];

export const bathBall = (id: string): BathBall | undefined => BATH_BALLS.find((b) => b.id === id);

/** 浴缸裡能泡的寬度（浴缸圖是 66 格寬，左右缸緣各留 4 格） */
export const FOAM_W = 58;
export const FOAM_H = 9;
/** 泡泡從浴缸圖的左上角往右、往上多少（下面兩列蓋在缸緣上） */
export const FOAM_DX = 4;
export const FOAM_DY = -5;

/** 一朵一朵的泡泡 [寬, 高]：中間偏左他坐的地方矮一點，臉才看得到 */
const FOAM_PUFFS: [number, number][] = [[7, 5], [8, 8], [9, 3], [9, 4], [9, 8], [8, 6], [8, 4]];

/** 浴缸裡的水面或泡泡（每個字元對 colors：h 亮、m 主色、d 暗） */
export function foamRows(plain: boolean): string[] {
  const grid = Array.from({ length: FOAM_H }, () => Array<string>(FOAM_W).fill("."));
  const bottom = FOAM_H - 1;
  if (plain) {
    // 清水：只有水面兩列和幾道反光
    for (let x = 0; x < FOAM_W; x++) {
      grid[bottom - 1][x] = x % 13 < 5 ? "h" : "m";
      grid[bottom][x] = "d";
    }
    return grid.map((r) => r.join(""));
  }
  let left = 0;
  for (const [w, h] of FOAM_PUFFS) {
    for (let i = 0; i < w; i++) {
      const x = left + i;
      if (x >= FOAM_W) break;
      // 半圓的上緣
      const t = (i + 0.5) / w - 0.5;
      const top = bottom - Math.max(1, Math.round(h * Math.sqrt(1 - 4 * t * t * 0.85))) + 1;
      for (let y = top; y <= bottom; y++) {
        grid[y][x] = y === top ? "h" : i === w - 1 || y === bottom ? "d" : i < w / 2 && y < top + 3 ? "h" : "m";
      }
    }
    left += w;
  }
  return grid.map((r) => r.join(""));
}

export function foamPalette(ball: BathBall): Record<string, string> {
  return { h: ball.colors[0], m: ball.colors[1], d: ball.colors[2] };
}

/** 飄起來的小泡泡 */
export const BUBBLE_ROWS = [".ddd.", "dhm.d", "dm..d", "d...d", ".ddd."];
