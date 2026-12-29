/**
 * 洗衣服和四季的衣服：存檔、付錢、他自己收衣服、換季（規則和內容在 houseLaundry.ts）。
 *
 * 省電：曬衣服只記幾點乾，沒有計時器；小屋打開、切回來、按繩子的時候才看一次。
 */
import { computed, ref, watch, type Ref } from "vue";
import { clockWentBack, loadHouseLifeState, payCapped, saveHouseLifeState } from "./houseLife";
import {
  checkSeason,
  dryMs,
  emptyCloset,
  FIND_COINS,
  FOLD_PAY,
  hangItems,
  HE_TAKES_MS,
  isDry,
  LAUNDRY_DAILY_CAP,
  LAUNDRY_LINES,
  nextNote,
  NOTES,
  pickLine,
  PINK,
  SEASON_LINES,
  SEASON_NAMES,
  seasonOf,
  starsOf,
  waitText,
  wearSet,
  type Closet,
  type FindId,
  type LaundryState,
  type Season,
  type Stars,
} from "./houseLaundry";
import { SAY_MS, type PatMood } from "./houseLines";
import { logHouseNews } from "./houseNews";
import { earnCoins } from "./wardrobeShop";
import type { Outfit } from "./wardrobeLogic";

/** 他去收曬好的衣服 */
export const TAKE_ACT = "take-laundry";

export interface WashResult {
  stars: Stars;
  find: FindId;
  /** 小紙條寫什麼（撿到紙條才有） */
  note: string | null;
  /** 找到的零錢 */
  coins: number;
  pink: boolean;
  /** 幾毫秒後乾 */
  dry: number;
}

export function useHouseLaundry(deps: {
  charId: Ref<string | null>;
  pronoun: Ref<string>;
  act: Ref<string>;
  walking: Ref<boolean>;
  free: Ref<boolean>;
  speak: (text: string, ms: number) => void;
  react: (mood: PatMood, text: string) => void;
  notify: (text: string, now?: boolean) => void;
  outfit: Ref<Outfit>;
  skins: () => Record<string, string>;
  /** 他衣服的顏色（從紙娃娃量的） */
  colors: Ref<{ shirt: string; jacket: string | null; pants: string }>;
  wear: (outfit: Outfit, skins: Record<string, string> | null) => void;
  /** 洗衣籃上那堆髒衣服一起洗掉 */
  basketDone: () => void;
}) {
  const laundry = ref<LaundryState>(loadHouseLifeState().laundry);
  const now = ref(Date.now());
  const season = computed<Season>(() => seasonOf(new Date(now.value)));

  function patch(next: Partial<LaundryState>) {
    const state = loadHouseLifeState();
    laundry.value = { ...state.laundry, ...next };
    saveHouseLifeState({ ...state, laundry: laundry.value });
  }

  // ===== 曬衣繩 =====

  const line = computed(() => laundry.value.line);
  const dry = computed(() => !!line.value && isDry(line.value, now.value));
  const waiting = computed(() => (line.value && !dry.value ? waitText(line.value.dryAt - now.value) : ""));
  /** 正在收：衣服一件一件跳下來，收完才清掉 */
  const folding = ref(false);

  /** 洗完了：掛上去。scores 是三個步驟，最後一個是擰乾 */
  async function finish(scores: number[], pink: boolean, find: FindId): Promise<WashResult | null> {
    if (laundry.value.line) return null;
    const at = Date.now();
    now.value = at;
    const stars = starsOf(scores);
    const ms = dryMs(season.value, scores[2] ?? 0);
    const noteId = find === "note" ? nextNote(laundry.value.notes) : -1;
    patch({
      line: { at, dryAt: at + ms, items: hangItems(deps.colors.value, pink), stars },
      notes: noteId < 0 || laundry.value.notes.includes(noteId) ? laundry.value.notes : [...laundry.value.notes, noteId],
    });
    deps.basketDone();
    logHouseNews(pink ? "{user}洗衣服混到一隻紅襪子，{char}的衣服全變粉紅色了" : "{user}幫{char}洗了衣服，晾在浴室", "user");
    let coins = 0;
    if (find === "coin") {
      const { state, paid } = payCapped(loadHouseLifeState(), "laundry", LAUNDRY_DAILY_CAP, FIND_COINS, new Date());
      saveHouseLifeState(state);
      coins = paid;
      if (paid) await earnCoins(paid, "小屋：口袋裡找到的零錢", "pixel-house:laundry:find");
    }
    return { stars, find, note: noteId < 0 ? null : noteText(noteId), coins, pink, dry: ms };
  }
  const noteText = (id: number) => NOTES[id] ?? "";

  /** 收衣服：乾了才收得了。真的清掉在 taken（動畫播完） */
  function collect(): boolean {
    now.value = Date.now();
    if (!line.value || folding.value) return false;
    if (!dry.value) {
      deps.notify(`衣服還是濕的，大約 ${waiting.value}後乾`, true);
      return false;
    }
    folding.value = true;
    return true;
  }
  let by: "user" | "char" = "user";
  async function taken() {
    const l = line.value;
    folding.value = false;
    if (!l) return;
    const pink = l.items.some((i) => i.kind === "shirt" && i.color === PINK);
    const who = by;
    by = "user";
    patch({ line: null });
    const { state, paid } = payCapped(loadHouseLifeState(), "laundry", LAUNDRY_DAILY_CAP, FOLD_PAY[l.stars], new Date());
    saveHouseLifeState(state);
    if (paid) await earnCoins(paid, "小屋：衣服曬乾收好了", "pixel-house:laundry:fold");
    deps.notify(`${who === "char" ? `${deps.pronoun.value}把衣服收好了` : "衣服收好了"}${paid ? `　＋${paid} 金幣` : ""}`, true);
    logHouseNews(who === "char" ? "{char}把曬乾的衣服收進來摺好了" : "{user}把曬乾的衣服收好了", who, who === "char" ? (deps.charId.value ?? undefined) : undefined);
    if (deps.free.value) {
      const text = pink ? LAUNDRY_LINES.pink : pickLine(LAUNDRY_LINES.fold);
      if (who === "char") deps.speak(text, SAY_MS);
      else deps.react("happy", text);
    }
  }

  /** 挑下一件事之前：乾了很久都沒人收，他去收 */
  function pickExtra(current: string): string | null {
    const l = laundry.value.line;
    return l && deps.free.value && current !== TAKE_ACT && !folding.value && Date.now() - l.dryAt > HE_TAKES_MS && !clockWentBack(loadHouseLifeState(), new Date()) ? TAKE_ACT : null;
  }
  watch(
    () => deps.act.value === TAKE_ACT && !deps.walking.value,
    (there) => {
      if (there && collect()) by = "char";
    },
  );

  // ===== 四季的衣服 =====

  const closet = computed<Closet>(() => (deps.charId.value && laundry.value.closets[deps.charId.value]) || emptyCloset());
  function setCloset(next: Partial<Closet>) {
    const id = deps.charId.value;
    if (!id) return;
    patch({ closets: { ...laundry.value.closets, [id]: { ...closet.value, ...next } } });
  }
  /** 把現在穿的存成這一季的。home：家裡家具的款式也一起存 */
  function saveSet(s: Season, home: boolean) {
    const outfit = JSON.parse(JSON.stringify(deps.outfit.value)) as Outfit;
    setCloset({ sets: { ...closet.value.sets, [s]: { outfit, skins: home ? { ...deps.skins() } : null } } });
    deps.notify(`存好了：${SEASON_NAMES[s]}的衣服`, true);
  }
  function wearSeason(s: Season) {
    const set = closet.value.sets[s];
    if (!set) return;
    deps.wear(wearSet(set, deps.outfit.value), set.skins);
    if (deps.free.value) deps.react("happy", SEASON_LINES[s]);
  }
  /** 打開小屋、切回來：看一下是不是換季了 */
  function refresh() {
    laundry.value = loadHouseLifeState().laundry;
    now.value = Date.now();
    if (!deps.charId.value) return;
    const got = checkSeason(closet.value, season.value);
    if (got.closet === closet.value) return;
    setCloset({ last: got.closet.last });
    if (!got.turned) return;
    const name = SEASON_NAMES[season.value];
    if (got.wear) {
      wearSeason(season.value);
      deps.notify(`${name}到了，${deps.pronoun.value}換上${name}的衣服`);
      logHouseNews(`${name}到了，{char}把${name}的衣服拿出來穿`, "char", deps.charId.value);
    } else deps.notify(`${name}到了，點浴室的毛巾可以幫${deps.pronoun.value}換季`);
  }

  return { laundry, line, dry, waiting, folding, season, closet, finish, collect, taken, pickExtra, saveSet, wearSeason, setAuto: (auto: boolean) => setCloset({ auto }), refresh };
}
