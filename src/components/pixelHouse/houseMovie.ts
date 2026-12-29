/**
 * 一起看電影：類型、他的反應、票根。這裡只有內容和算的部分（不碰畫面、不碰存檔），好測。
 *
 * - 沙發面對玩家，所以「螢幕」在玩家這一側：房間關燈，光照在他臉上
 * - 片子放到一半會有「瞬間」（嚇到、大笑、偷看你…）：幾秒內按一樣的反應、或點他，就是同步一次
 * - 看完兩個人各打各的分數，留下一張票根；也可以寫進書影記錄
 * - 省電：只存幾點開始；瞬間用一次性的 setTimeout 排，看不到就不排。他說的話都是寫好的，不呼叫 AI
 */

export type GenreId = "horror" | "romance" | "comedy" | "action" | "anime" | "mystery" | "tear" | "docu";
/** 看到什麼：前五種下面有按鈕可以一起反應；peek 他在偷看你、doze 他打瞌睡（點他） */
export type Reaction = "laugh" | "scare" | "cry" | "love" | "wow";
export type BeatKind = Reaction | "peek" | "doze" | "talk";

export const REACTIONS: { id: Reaction; name: string }[] = [
  { id: "laugh", name: "好笑" },
  { id: "scare", name: "嚇到" },
  { id: "cry", name: "想哭" },
  { id: "love", name: "心動" },
  { id: "wow", name: "好帥" },
];

export interface GenreDef {
  id: GenreId;
  name: string;
  /** 照在房間裡的光：兩種顏色輪流 */
  glow: [string, string];
  /** 各種瞬間多常出現 */
  beats: Partial<Record<Reaction, number>>;
  /** 平常的碎念 */
  talk: string[];
  /** 他挑的片子 */
  picks: string[];
}

export const GENRES: GenreDef[] = [
  { id: "horror", name: "恐怖", glow: ["#6f8fd6", "#c0405a"], beats: { scare: 6, laugh: 1 }, talk: ["不要進去啊…", "那扇門剛剛是關的吧", "我沒有怕，我只是冷", "燈可以開一點點嗎"], picks: ["七夜怪談", "鬼入侵", "咒"] },
  { id: "romance", name: "愛情", glow: ["#f7a8b8", "#f6cf9a"], beats: { love: 5, cry: 2, laugh: 1 }, talk: ["他們怎麼還不講清楚", "這家咖啡廳我們也去過", "換作是我就追出去了"], picks: ["愛在黎明破曉時", "真愛每一天", "樂來越愛你"] },
  { id: "comedy", name: "喜劇", glow: ["#ffe08a", "#a5dcf0"], beats: { laugh: 7, wow: 1 }, talk: ["等一下，這段很好笑", "這個人好像我同事", "他絕對會跌倒"], picks: ["功夫", "歡迎來到布達佩斯大飯店", "小鬼當家"] },
  { id: "action", name: "動作", glow: ["#ffb066", "#8fc4ff"], beats: { wow: 6, scare: 2, laugh: 1 }, talk: ["這個我也會", "車子又爆了", "後面！後面有人！"], picks: ["捍衛戰士", "瘋狂麥斯", "不可能的任務"] },
  { id: "anime", name: "動畫", glow: ["#9ee3c4", "#f7b0dc"], beats: { wow: 3, laugh: 3, cry: 2, love: 1 }, talk: ["畫得好漂亮", "這首歌我會唱", "吃的看起來都好好吃"], picks: ["龍貓", "你的名字", "可可夜總會"] },
  { id: "mystery", name: "懸疑", glow: ["#84a7c9", "#c9bf84"], beats: { scare: 4, wow: 3 }, talk: ["我覺得兇手是管家", "剛剛那個杯子換位置了", "等等，不對喔", "我改猜那個鄰居"], picks: ["全面啟動", "鋒迴路轉", "寄生上流"] },
  { id: "tear", name: "感人", glow: ["#8fb4e8", "#f0d2a8"], beats: { cry: 6, love: 2 }, talk: ["不要演這種的啦", "爺爺不可以有事", "我眼睛進沙子"], picks: ["忠犬八公", "可可夜總會", "刺激1995"] },
  { id: "docu", name: "紀錄片", glow: ["#8fd0a0", "#9cc7ea"], beats: { wow: 5, laugh: 1 }, talk: ["企鵝好忙喔", "原來章魚有三個心臟", "這個旁白好催眠"], picks: ["我的章魚老師", "地球脈動", "企鵝寶貝"] },
];
export const GENRE_BY_ID = Object.fromEntries(GENRES.map((g) => [g.id, g])) as Record<GenreId, GenreDef>;

export const MOVIE_LENGTHS: { min: number; name: string }[] = [
  { min: 10, name: "短片" },
  { min: 45, name: "一集" },
  { min: 120, name: "電影" },
];

/** 瞬間來了他說的 */
export const BEAT_LINES: Record<Exclude<BeatKind, "talk">, string[]> = {
  laugh: ["哈哈哈哈", "不行，太好笑了", "他真的跌倒了"],
  scare: ["哇！！", "嚇死我了！", "啊！不要突然出來！"],
  cry: ["…我沒哭", "面紙呢", "好可憐喔"],
  love: ["親下去啊！", "好甜…", "這句我要學起來"],
  wow: ["哇靠，好帥", "再倒回去看一次！", "這鏡頭太強了"],
  peek: ["（偷看你）"],
  doze: ["…Zzz"],
};
/** 你跟他同步了 */
export const SYNC_LINES: Record<Exclude<BeatKind, "talk">, string[]> = {
  laugh: ["你也笑了哈哈", "我們笑點一樣欸"],
  scare: ["你也嚇到了對吧", "手借我抓一下"],
  cry: ["面紙分你一半", "靠過來一點"],
  love: ["…你看螢幕啦", "我們也很甜好不好"],
  wow: ["對吧！超帥的", "就知道你會喜歡"],
  peek: ["被你抓到了", "我哪有在看你"],
  doze: ["我沒睡！我有在看！", "演到哪了…"],
};
/** 沒事你自己按反應 */
export const ALONE_LINES: Record<Reaction, string[]> = {
  laugh: ["嗯？哪裡好笑", "你笑點好奇怪"],
  scare: ["怎麼了怎麼了", "我在這裡啦"],
  cry: ["還沒演到哭的地方吧", "怎麼了，過來"],
  love: ["在說主角還是我", "嘿嘿"],
  wow: ["那個是配角欸", "有我帥嗎"],
};
export const POPCORN_LINES = ["啊～", "接到了！", "再一顆", "你一顆我一顆", "甜的這邊比較多"];

/** 一個瞬間給你幾毫秒反應 */
export const BEAT_WINDOW_MS = 6500;
/** 第一個瞬間多久後來、之後隔多久 */
export const FIRST_BEAT_MS = 7000;
export function nextBeatMs(rand: () => number = Math.random): number {
  return 18_000 + rand() * 32_000;
}

/** 這次是什麼瞬間。progress：片子放到幾成；late：晚上了（會打瞌睡） */
export function pickBeat(genre: GenreId, progress: number, late: boolean, rand: () => number = Math.random): BeatKind {
  const g = GENRE_BY_ID[genre];
  const list: [BeatKind, number][] = [...(Object.entries(g.beats) as [Reaction, number][]), ["peek", 1.6], ["talk", 3.5]];
  if (progress > 0.35 && (late || genre === "docu")) list.push(["doze", 1.8]);
  const total = list.reduce((n, [, w]) => n + w, 0);
  let r = rand() * total;
  for (const [k, w] of list) if ((r -= w) < 0) return k;
  return "talk";
}

export function pick<T>(list: readonly T[], rand: () => number = Math.random): T {
  return list[Math.min(list.length - 1, Math.floor(rand() * list.length))];
}

// ===== 他打的分數 =====

function hash(text: string): number {
  let h = 2166136261;
  for (const ch of text) h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0;
  return h;
}

/** 他給幾顆星（1～5）：看他喜不喜歡這種類型、這部片，還有你們同步了幾次。同一部片再看一次差不多 */
export function hisStars(title: string, genre: GenreId, charId: string, sync: number): number {
  const taste = (hash(`${charId}|${genre}`) % 100) / 100; // 0～1：喜不喜歡這種
  const film = (hash(`${charId}|${title}`) % 100) / 100;
  return Math.min(5, Math.max(1, Math.round(1.9 + taste * 1.3 + film * 1.2 + Math.min(sync, 5) * 0.3)));
}

const HIS_NOTES: Record<number, string[]> = {
  1: ["我想要回我的兩小時", "還好旁邊是你"],
  2: ["普普，爆米花比較好吃", "下次換我選"],
  3: ["還不錯，可以再看一次", "有幾段很好看"],
  4: ["好看欸，回去路上還會想", "主角演得好好"],
  5: ["今年最好看的一部", "我要再看一次，跟你"],
};
export function hisNote(stars: number, sync: number, rand: () => number = Math.random): string {
  if (sync >= 5 && rand() < 0.5) return "我們連笑的地方都一樣";
  return pick(HIS_NOTES[Math.min(5, Math.max(1, Math.round(stars)))], rand);
}

// ===== 存檔 =====

/** 正在放的片子 */
export interface MovieNow {
  title: string;
  genre: GenreId;
  at: number;
  ms: number;
  charId: string;
  /** 從書影記錄「想看」挑的：看完改那一筆 */
  logId?: string;
  /** 同步幾次 */
  sync: number;
}

/** 票根 */
export interface Ticket {
  id: string;
  title: string;
  genre: GenreId;
  at: number;
  charId: string;
  /** 你給幾顆（0 = 沒打） */
  mine: number;
  his: number;
  note: string;
  sync: number;
}

export interface MovieState {
  now: MovieNow | null;
  tickets: Ticket[];
}

export const TITLE_MAX = 40;
export const NOTE_MAX = 60;
export const TICKETS_MAX = 60;
export const emptyMovie = (): MovieState => ({ now: null, tickets: [] });

const num = (v: unknown, lo: number, hi: number, d: number) => (typeof v === "number" && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d);
const isGenre = (v: unknown): v is GenreId => typeof v === "string" && v in GENRE_BY_ID;
const text = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");

export function parseMovie(raw: unknown, now: number): MovieState {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return emptyMovie();
  const r = raw as Record<string, unknown>;
  const n = r.now as Record<string, unknown> | null | undefined;
  const title = n && typeof n === "object" ? text(n.title, TITLE_MAX) : "";
  const tickets: Ticket[] = [];
  if (Array.isArray(r.tickets)) {
    for (const t of r.tickets as Record<string, unknown>[]) {
      if (!t || typeof t !== "object" || typeof t.id !== "string" || !isGenre(t.genre) || typeof t.at !== "number" || !text(t.title, TITLE_MAX) || tickets.some((o) => o.id === t.id)) continue;
      tickets.push({
        id: t.id,
        title: text(t.title, TITLE_MAX),
        genre: t.genre,
        at: t.at,
        charId: typeof t.charId === "string" ? t.charId : "",
        mine: Math.round(num(t.mine, 0, 5, 0)),
        his: Math.round(num(t.his, 1, 5, 3)),
        note: text(t.note, NOTE_MAX),
        sync: Math.round(num(t.sync, 0, 99, 0)),
      });
      if (tickets.length >= TICKETS_MAX) break;
    }
  }
  return {
    now:
      n && title && isGenre(n.genre) && typeof n.at === "number" && Number.isFinite(n.at) && typeof n.charId === "string"
        ? { title, genre: n.genre, at: Math.min(n.at, now), ms: num(n.ms, 60_000, 4 * 3600_000, 45 * 60_000), charId: n.charId, sync: Math.round(num(n.sync, 0, 99, 0)), ...(typeof n.logId === "string" && n.logId ? { logId: n.logId } : {}) }
        : null,
    tickets,
  };
}

/** 新的票根放最前面 */
export function addTicket(list: ReadonlyArray<Ticket>, t: Ticket): Ticket[] {
  return [t, ...list].slice(0, TICKETS_MAX);
}
