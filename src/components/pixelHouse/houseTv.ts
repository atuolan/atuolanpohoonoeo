/** 客廳的電視在播什麼（圖：public/pixel-house/living/tv-shows.png，一列一個節目、8 格） */
import { GENRE_BY_ID, type BeatKind, type GenreId } from "./houseMovie";

/** 列的順序跟 scripts/pixel-house/draw/tv.py 的 SHOWS 一樣，要一起改 */
export const TV_SHOWS = ["horror", "romance", "comedy", "action", "anime", "mystery", "tear", "docu", "show", "game", "end"] as const;
export type TvShow = (typeof TV_SHOWS)[number];
export const TV_FRAMES = 8;
/** 電視玻璃在電視圖裡的位置（tv.png 是 30×23） */
export const TV_GLASS = { x: 3, y: 3, w: 24, h: 14 };

/** 一格放多久 */
export const TV_FRAME_S = 0.9;
/** 每一種片最精彩的是第幾格：鬼臉、愛心、滑倒、爆炸… */
const PEAK: Record<GenreId, number> = { horror: 6, romance: 6, comedy: 4, action: 5, anime: 6, mystery: 4, tear: 6, docu: 6 };

/** 他嚇到、大笑的那一刻，電視跳到那一格（剛好是這種片的重頭戲才跳）；不用跳就回 null */
export function peakFrame(genre: GenreId | undefined, kind: BeatKind): number | null {
  if (!genre) return null;
  const list = Object.entries(GENRE_BY_ID[genre].beats) as [BeatKind, number][];
  const main = list.reduce((a, b) => (b[1] > a[1] ? b : a));
  return main[0] === kind ? PEAK[genre] : null;
}

/** 一起看電影時播那一種片，播完跑演職員表；平常他在看電視、打電動才亮 */
export function tvShow(s: { watching: boolean; over: boolean; genre: GenreId | undefined; act: string | undefined }): TvShow | null {
  if (s.watching) return s.over ? "end" : (s.genre ?? "show");
  return s.act === "tv" ? "show" : s.act === "game" ? "game" : null;
}
