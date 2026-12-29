/**
 * 一起看電影：開始、放片、瞬間、看完打分數（內容和規則在 houseMovie.ts）。
 *
 * 省電：只有「看得到客廳、他坐在沙發上」才排瞬間，一次排一個；片子放完也是一次性的 setTimeout。
 */
import { computed, onUnmounted, ref, watch, type Ref } from "vue";
import { loadHouseLifeState, saveHouseLifeState } from "./houseLife";
import { SAY_MS, type PatMood } from "./houseLines";
import {
  addTicket,
  ALONE_LINES,
  BEAT_LINES,
  BEAT_WINDOW_MS,
  FIRST_BEAT_MS,
  GENRE_BY_ID,
  hisNote,
  hisStars,
  nextBeatMs,
  NOTE_MAX,
  pick,
  pickBeat,
  POPCORN_LINES,
  SYNC_LINES,
  TITLE_MAX,
  type BeatKind,
  type GenreId,
  type MovieNow,
  type Reaction,
  type Ticket,
} from "./houseMovie";
import { logHouseNews } from "./houseNews";

/** 他坐在沙發上看電影 */
export const MOVIE_ACT = "movie";

export function useHouseMovie(deps: {
  charId: Ref<string | null>;
  pronoun: Ref<string>;
  act: Ref<string>;
  walking: Ref<boolean>;
  home: Ref<boolean>;
  /** 約得到他 */
  free: Ref<boolean>;
  /** 躺在床上 */
  lying: Ref<boolean>;
  /** 畫面上看得到客廳（小屋開著、在前景、停在客廳、沒有蓋著別的面板） */
  visible: Ref<boolean>;
  late: Ref<boolean>;
  ask: (act: string) => boolean;
  /** 不看了：換一件事做 */
  moveOn: () => void;
  speak: (text: string, ms: number) => void;
  react: (mood: PatMood, text: string) => void;
  notify: (text: string, now?: boolean) => void;
  /** 寵物也有反應：跑來窩著、被嚇到 */
  gather: () => void;
  startle: () => void;
}) {
  const saved = loadHouseLifeState().movie;
  const now = ref<MovieNow | null>(saved.now);
  const tickets = ref<Ticket[]>(saved.tickets);
  /** 片子放完了（還沒打分數） */
  const over = ref(false);
  /** 正在發生的瞬間 */
  const beat = ref<{ kind: Exclude<BeatKind, "talk">; key: number } | null>(null);
  /** 他身體的反應：嚇到縮一下、笑到抖 */
  const body = ref<"jolt" | "laugh" | null>(null);
  let key = 0;
  let beatTimer: ReturnType<typeof setTimeout> | null = null;
  let windowTimer: ReturnType<typeof setTimeout> | null = null;
  let bodyTimer: ReturnType<typeof setTimeout> | null = null;
  let endTimer: ReturnType<typeof setTimeout> | null = null;

  function patch(next: { now?: MovieNow | null; tickets?: Ticket[] }) {
    const state = loadHouseLifeState();
    const movie = { ...state.movie, ...next };
    now.value = movie.now;
    tickets.value = movie.tickets;
    saveHouseLifeState({ ...state, movie });
  }

  /** 他坐好了、燈關了 */
  const watching = computed(() => !!now.value && deps.home.value && deps.act.value === MOVIE_ACT && !deps.walking.value);
  const genre = computed(() => (now.value ? GENRE_BY_ID[now.value.genre] : null));

  /** 排放完的那一下（切到背景時不排，回來再對） */
  function sync() {
    if (endTimer) clearTimeout(endTimer);
    endTimer = null;
    const m = now.value;
    over.value = !!m && Date.now() >= m.at + m.ms;
    if (m && !over.value && deps.visible.value) endTimer = setTimeout(sync, m.at + m.ms - Date.now() + 50);
  }

  function clearBeat() {
    if (beatTimer) clearTimeout(beatTimer);
    if (windowTimer) clearTimeout(windowTimer);
    beatTimer = windowTimer = null;
    beat.value = null;
  }
  const live = computed(() => watching.value && deps.visible.value && !over.value);
  watch(live, (on) => {
    clearBeat();
    if (on) beatTimer = setTimeout(playBeat, FIRST_BEAT_MS);
  });
  watch(deps.visible, sync, { immediate: true });
  watch(over, (v) => {
    if (v) deps.notify("片尾曲了");
  });

  function shake(kind: "jolt" | "laugh") {
    body.value = kind;
    if (bodyTimer) clearTimeout(bodyTimer);
    bodyTimer = setTimeout(() => (body.value = null), kind === "jolt" ? 700 : 1500);
  }

  function playBeat() {
    beatTimer = null;
    const m = now.value;
    if (!m || !live.value) return;
    const kind = pickBeat(m.genre, (Date.now() - m.at) / m.ms, deps.late.value);
    if (kind === "talk") {
      deps.speak(pick(GENRE_BY_ID[m.genre].talk), SAY_MS);
      beatTimer = setTimeout(playBeat, nextBeatMs() * 0.7);
      return;
    }
    beat.value = { kind, key: ++key };
    deps.speak(pick(BEAT_LINES[kind]), BEAT_WINDOW_MS);
    if (kind === "scare") {
      shake("jolt");
      deps.startle();
    } else if (kind === "laugh") shake("laugh");
    windowTimer = setTimeout(() => {
      windowTimer = null;
      beat.value = null;
      beatTimer = setTimeout(playBeat, nextBeatMs());
    }, BEAT_WINDOW_MS);
  }

  /** 跟他同步了 */
  function inSync(kind: Exclude<BeatKind, "talk">) {
    clearBeat();
    if (now.value) patch({ now: { ...now.value, sync: now.value.sync + 1 } });
    deps.react("happy", pick(SYNC_LINES[kind]));
    if (kind === "laugh") shake("laugh");
    if (kind === "doze") shake("jolt");
    if (live.value) beatTimer = setTimeout(playBeat, nextBeatMs());
  }

  let aloneAt = 0;
  /** 你按了反應。回傳有沒有跟他同步 */
  function respond(kind: Reaction): boolean {
    if (!watching.value) return false;
    if (beat.value?.kind === kind) {
      inSync(kind);
      return true;
    }
    // 沒事自己按：他看你一眼（不要每一下都回）
    if (!beat.value && Date.now() - aloneAt > 5000) {
      aloneAt = Date.now();
      deps.speak(pick(ALONE_LINES[kind]), SAY_MS);
    }
    return false;
  }

  /** 看電影時點他：正在發生什麼就算同步。回傳有沒有用掉這一下 */
  function tapHim(): boolean {
    if (!live.value || !beat.value) return false;
    inSync(beat.value.kind);
    return true;
  }

  let fed = 0;
  /** 丟一顆爆米花給他 */
  function popcorn() {
    if (!watching.value) return;
    fed++;
    if (fed % 9 === 0 && !beat.value) deps.react("happy", "啊，手碰到了");
    else if (fed % 3 === 1 && !beat.value) deps.speak(pick(POPCORN_LINES), 1600);
  }

  /** 開始放。回傳他有沒有過來 */
  function start(film: { title: string; genre: GenreId; min: number; logId?: string }): boolean {
    const title = film.title.trim().slice(0, TITLE_MAX) || `一部${GENRE_BY_ID[film.genre].name}片`;
    if (!deps.charId.value || !deps.free.value) {
      deps.notify(`${deps.pronoun.value}現在沒空，晚點再約`, true);
      return false;
    }
    fed = 0;
    patch({ now: { title, genre: film.genre, at: Date.now(), ms: film.min * 60_000, charId: deps.charId.value, sync: 0, ...(film.logId ? { logId: film.logId } : {}) } });
    sync();
    const up = deps.lying.value;
    deps.ask(MOVIE_ACT);
    deps.speak(up ? "等我一下，我起來了" : "來了來了，我去關燈", SAY_MS);
    deps.gather();
    return true;
  }

  /** 看到一半不看了：不留票根 */
  function cancel() {
    clearBeat();
    patch({ now: null });
    sync();
    if (deps.act.value === MOVIE_ACT) deps.moveOn();
  }

  /** 他這次給幾顆、說什麼（打開打分數的面板時算一次） */
  function hisSide(): { stars: number; note: string } {
    const m = now.value;
    if (!m) return { stars: 3, note: "" };
    const stars = hisStars(m.title, m.genre, m.charId, m.sync);
    return { stars, note: hisNote(stars, m.sync) };
  }

  /** 看完了：收票根 */
  function finish(mine: number, note: string, his: number): { ticket: Ticket; logId?: string } | null {
    const m = now.value;
    if (!m) return null;
    const ticket: Ticket = { id: `t${m.at.toString(36)}`, title: m.title, genre: m.genre, at: m.at, charId: m.charId, mine, his, note: note.trim().slice(0, NOTE_MAX), sync: m.sync };
    clearBeat();
    patch({ now: null, tickets: addTicket(tickets.value.filter((t) => t.id !== ticket.id), ticket) });
    sync();
    logHouseNews(`{user}和{char}一起看了《${m.title}》${mine ? `，{user}給${mine}顆星、` : "，"}{char}給${his}顆星`, "user");
    if (deps.act.value === MOVIE_ACT) deps.moveOn();
    return { ticket, logId: m.logId };
  }
  const dropTicket = (id: string) => patch({ tickets: tickets.value.filter((t) => t.id !== id) });

  /** 他挑下一件事之前：片子還在放就繼續看 */
  const hold = () => (now.value && !over.value && now.value.charId === deps.charId.value ? MOVIE_ACT : null);

  function refresh() {
    const m = loadHouseLifeState().movie;
    now.value = m.now;
    tickets.value = m.tickets;
    sync();
  }

  onUnmounted(() => {
    clearBeat();
    if (bodyTimer) clearTimeout(bodyTimer);
    if (endTimer) clearTimeout(endTimer);
  });

  return { now, tickets, over, beat, body, watching, genre, start, cancel, respond, tapHim, popcorn, hisSide, finish, dropTicket, hold, refresh };
}
