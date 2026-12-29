/**
 * 他的日記：藏在臥室的相框後面。這裡是「偷看」的規則和他說的話（不碰畫面），好測。
 *
 * 玩法像一二三木頭人：按住慢慢把相框推開；他快回頭時會先「嗯？」一下，回頭那一刻還按著就被抓到。
 * 被抓三次他就投降，自己拿給你看：玩得好不好都看得到日記，不會卡住。
 */

export type Look = "away" | "turning" | "looking";
export type SneakEnd = "sneaked" | "gaveUp";

/** 推開要按多久（秒，沒被打斷的話） */
export const SNEAK_SEC = 7;
/** 他「嗯？」到真的回頭之間幾秒：看到再放手來得及 */
export const WARN_SEC = 0.6;
export const CAUGHT_MAX = 3;

export class Sneak {
  /** 相框推開多少（0～1） */
  slide = 0;
  look: Look = "away";
  caught = 0;
  end: SneakEnd | null = null;
  /** 剛被抓到：這幾秒按了沒用 */
  freeze = 0;
  t = 0;
  private left: number;
  constructor(private readonly rand: () => number = Math.random) {
    // 一開始先讓你推一下
    this.left = 1.6 + rand() * 1.4;
  }
  /** 回傳這一格發生的事 */
  tick(dt: number, hold: boolean): "caught" | "turning" | "looking" | "away" | null {
    if (this.end) return null;
    this.t += dt;
    let ev: "caught" | "turning" | "looking" | "away" | null = null;
    this.left -= dt;
    if (this.left <= 0) {
      if (this.look === "away") {
        this.look = "turning";
        this.left = WARN_SEC;
        ev = "turning";
      } else if (this.look === "turning" && this.rand() < 0.75) {
        this.look = "looking";
        this.left = 0.9 + this.rand() * 0.9;
        ev = "looking";
      } else {
        // 看完了，或只是動一下脖子（假動作）
        this.look = "away";
        // 推得越開，他回頭越頻繁
        this.left = 1.1 + this.rand() * (2.4 - this.slide * 1.2);
        ev = "away";
      }
    }
    if (this.freeze > 0) {
      this.freeze -= dt;
      return ev;
    }
    if (hold && this.look === "looking") {
      this.caught++;
      this.slide = Math.max(0, this.slide - 0.3);
      this.freeze = 1.2;
      this.left = Math.max(this.left, 1.1);
      if (this.caught >= CAUGHT_MAX) this.end = "gaveUp";
      return "caught";
    }
    if (hold) this.slide = Math.min(1, this.slide + dt / SNEAK_SEC);
    // 放手：相框會慢慢滑回去一點
    else this.slide = Math.max(0, this.slide - dt * 0.03);
    if (this.slide >= 1) this.end = "sneaked";
    return ev;
  }
}

export const DIARY_LINES = {
  turning: ["嗯？", "什麼聲音", "…？"],
  caught: ["你在幹嘛", "相框歪了嗎", "你手放在哪裡"],
  gaveUp: "好啦好啦，拿去，不准笑",
  /** 直接問他 */
  ask: ["…好啦，你看，不准唸出來", "可以，我先轉過去", "只能看，不能拍照"],
  /** 被抓到、問過他：看完他說的 */
  after: ["不准笑", "寫得很亂吧", "那天我是認真的", "…你看完了？"],
  /** 沒被發現：過一下他才覺得怪怪的 */
  unaware: ["相框怎麼有點歪", "我的本子是不是動過", "怎麼覺得有人在笑"],
};
export const pickOf = (list: readonly string[], rand: () => number = Math.random) => list[Math.min(list.length - 1, Math.floor(rand() * list.length))];

/** 有沒有沒看過的：最新那篇比上次看的新 */
export function hasUnread(pages: ReadonlyArray<{ createdAt: number }>, seenAt: number): boolean {
  return pages.some((p) => p.createdAt > seenAt);
}

/** 清單上的第一句話：去掉記號、換行 */
export function firstLine(text: string, max = 34): string {
  const t = text.replace(/[#*_>`~]/g, "").replace(/\s+/g, " ").trim();
  return t.length > max ? `${t.slice(0, max)}…` : t;
}
