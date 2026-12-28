/**
 * 摸牠的時候牠喜不喜歡：看摸哪裡、什麼動物、什麼個性、多親。
 * 貓喜歡下巴和臉頰，討厭尾巴和肚子（要很親才給摸），摸太久會煩；狗最愛翻肚子；雪貂喜歡抓背。
 * 都是純函式，畫面那邊照結果演。
 */
import type { CatPersonality } from "./houseCat";
import type { Kind } from "./petAnim/clips";
import type { Region } from "./petAnim/animator";

/** 要多親才肯翻肚子給你摸 */
export const BELLY_AFFINITY: Record<Kind, number> = { cat: 65, dog: 25, ferret: 45 };

const LIKES: Record<Kind, Record<Region, number>> = {
  cat: { chin: 1.3, head: 1, ears: 0.8, back: 0.6, belly: -1.2, paw: -0.7, tail: -1.2 },
  dog: { ears: 1.2, chin: 0.9, head: 0.9, back: 1, belly: 1.5, paw: -0.2, tail: -0.4 },
  ferret: { back: 1.1, chin: 0.8, head: 0.6, ears: 0.4, belly: 0.3, paw: -0.2, tail: -0.5 },
};

/** 喜歡的程度：正的舒服、負的討厭 */
export function likes(kind: Kind, region: Region, affinity: number, personality?: CatPersonality): number {
  let v = LIKES[kind][region];
  if (region === "belly" && kind === "cat" && affinity >= BELLY_AFFINITY.cat) v = 0.8;
  if (personality === "clingy") v += 0.25;
  // 不熟的貓：只給摸頭
  if (kind === "cat" && affinity < 20 && region === "back") v = -0.3;
  return v;
}

export interface PetSession {
  /** 舒服累積了多少、煩累積了多少（房間格子） */
  joy: number;
  annoy: number;
  /** 這次冒了幾次愛心 */
  hearts: number;
}
export const newSession = (): PetSession => ({ joy: 0, annoy: 0, hearts: 0 });

/** 摸這麼長冒一次愛心；煩到這麼多就甩尾巴警告、再下去就不給摸了 */
export const HEART_EVERY = 42;
export const WARN_AT = 34;
export const LEAVE_AT = 95;

export type StrokeResult = "heart" | "warn" | "leave" | "roll" | null;

/** 手指又滑了 dist 格：更新這次摸的狀態，回傳要演什麼（s 會被改掉） */
export function stroke(s: PetSession, dist: number, opts: { kind: Kind; region: Region; affinity: number; personality?: CatPersonality; canRoll: boolean }): StrokeResult {
  const v = likes(opts.kind, opts.region, opts.affinity, opts.personality);
  const before = s.annoy;
  if (v < 0) s.annoy += dist * -v;
  else {
    s.joy += dist * v;
    // 摸對地方，氣會慢慢消；貓摸太久還是會煩（黏人的撐比較久）
    const tired = opts.kind === "cat" && s.joy > (opts.personality === "clingy" ? 900 : 520);
    s.annoy = tired ? s.annoy + dist * 0.35 : Math.max(0, s.annoy - dist * 0.5);
  }
  if (s.annoy >= LEAVE_AT) return "leave";
  if (before < WARN_AT && s.annoy >= WARN_AT) return "warn";
  if (v > 0 && s.joy >= HEART_EVERY * (s.hearts + 1)) {
    s.hearts++;
    // 摸到開心：倒下來翻肚子
    if (opts.canRoll && s.hearts >= 3 && opts.affinity >= BELLY_AFFINITY[opts.kind] && opts.region !== "belly") return "roll";
    return "heart";
  }
  return null;
}

// ===== 把戲 =====

export type TrickId = "sit" | "paw" | "spin" | "down" | "belly" | "speak" | "stand" | "dance";
export interface TrickDef {
  id: TrickId;
  name: string;
  /** 要多親才肯做 */
  affinity: number;
}

const TRICKS: Record<Kind, TrickDef[]> = {
  dog: [
    { id: "sit", name: "坐下", affinity: 0 },
    { id: "paw", name: "握手", affinity: 25 },
    { id: "speak", name: "叫一聲", affinity: 35 },
    { id: "spin", name: "轉圈", affinity: 50 },
    { id: "belly", name: "翻肚", affinity: 65 },
  ],
  cat: [
    { id: "speak", name: "喵一聲", affinity: 0 },
    { id: "paw", name: "擊掌", affinity: 40 },
    { id: "spin", name: "轉圈", affinity: 60 },
    { id: "belly", name: "翻肚", affinity: 75 },
  ],
  ferret: [
    { id: "stand", name: "站高高", affinity: 0 },
    { id: "dance", name: "跳舞", affinity: 30 },
    { id: "spin", name: "轉圈", affinity: 50 },
    { id: "belly", name: "翻肚", affinity: 70 },
  ],
};
export const tricksOf = (kind: Kind) => TRICKS[kind];

/** 叫牠過來會不會理你：狗幾乎都會；貓要看多親（真的聽得懂自己的名字，只是不想理） */
export function comeChance(kind: Kind, affinity: number): number {
  if (kind === "dog") return 1;
  if (kind === "ferret") return 0.75 + affinity / 400;
  return Math.min(1, 0.45 + affinity / 130);
}
