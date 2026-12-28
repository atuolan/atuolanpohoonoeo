/**
 * 小屋裡誰在前面、誰在後面：整條房間只有一套順序，家具、他、寵物、碗、籠子、球全部照「腳底在哪一列」排。
 *
 * 越靠近畫面下面＝離你越近＝蓋住後面的。放在別件東西上面的（桌上的杯子、沙發上的貓）跟著下面那件。
 * 排出來直接當 z-index 用，所以寵物鑽到桌子底下、繞到沙發後面時，每件家具自己就會蓋對。
 */
import { onScopeDispose, ref } from "vue";
import type { MoveEase } from "./petMove";

// ===== 一層一層 =====

/** z-index：由後到前。地上站著的東西用 zOf() */
export const LAYER = {
  /** 掛在牆上的東西的影子 */
  wallShade: 1,
  /** 牆上的東西 */
  wall: 2,
  /** 平貼在地上的（地毯、浴墊） */
  flat: 40,
  /** 家具底下的影子（要蓋在地毯上） */
  floorShade: 50,
  /** 地上的水漬、碎屑 */
  mark: 60,
  /** 這之後是照腳底排的東西 */
  stand: 100,
  /** 房間之間的隔牆：離你最近，走過去的人從它後面經過 */
  post: 1500,
  /** 頭上的泡泡、愛心、小選單：一定看得到 */
  over: 1600,
  /** 拿在手上的（被抱著的寵物、逗貓棒） */
  held: 1700,
  /** 玩玩具時接手指的透明板 */
  pad: 1800,
  /** 「？」的標籤 */
  label: 1900,
} as const;

/** 腳底在第幾列 → z-index。負的 = 牆上，0 = 平貼地上；一格分四層，椅子、浴缸才夾得住人 */
export function zOf(depth: number): number {
  if (depth < 0) return LAYER.wall;
  if (depth === 0) return LAYER.flat;
  return LAYER.stand + Math.round(depth * 4);
}

// ===== 走路途中換層 =====

export interface DepthStep {
  /** 出發後幾毫秒 */
  at: number;
  depth: number;
}

/** 走了多遠（0～1）→ 花了多少時間（0～1）：petMove 的加速、減速倒過來算 */
const TIME_AT: Record<MoveEase, (u: number) => number> = {
  linear: (u) => u,
  in: (u) => Math.sqrt(u),
  out: (u) => 1 - Math.sqrt(1 - u),
};

/**
 * 從第 y0 列走到第 y1 列，途中什麼時候換層：腳踩過別的東西的底線那一刻才換，不會提早跑到前面或晚一步。
 * @param lines 路上那些東西的底線
 */
export function depthSteps(y0: number, y1: number, ms: number, ease: MoveEase, lines: number[]): DepthStep[] {
  const down = y1 > y0;
  const lo = Math.min(y0, y1);
  const hi = Math.max(y0, y1);
  const out: DepthStep[] = [];
  const hits = [...new Set(lines)].filter((l) => l > lo && l <= hi).sort((a, b) => (down ? a - b : b - a));
  for (const l of hits) {
    const at = Math.round(TIME_AT[ease]((l - y0) / (y1 - y0)) * ms);
    // 往前走：踩到底線就在它前面；往後走：離開底線就到它後面
    out.push({ at, depth: down ? l : l - 0.25 });
  }
  return out;
}

/** 走動的人（他、寵物）現在排在第幾列。走路時只在踩過別的東西的底線那一刻換，用一次性的計時器 */
export function useDepth(y: number) {
  const depth = ref(y);
  let timer: ReturnType<typeof setTimeout> | null = null;
  const stop = () => {
    if (timer) clearTimeout(timer);
    timer = null;
  };
  /** 站定了 */
  function set(at: number) {
    stop();
    depth.value = at;
  }
  /** 開始走一段 */
  function run(y0: number, y1: number, ms: number, ease: MoveEase, lines: number[]) {
    set(y0);
    const steps = depthSteps(y0, y1, ms, ease, lines);
    const go = (i: number, t: number) => {
      const s = steps[i];
      if (!s) return;
      timer = setTimeout(() => {
        depth.value = s.depth;
        go(i + 1, s.at);
      }, s.at - t);
    };
    go(0, 0);
  }
  onScopeDispose(stop);
  return { depth, set, run };
}
