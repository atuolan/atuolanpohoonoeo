/**
 * 照顧他：哄睡／叫起床、泡澡（規則和內容在 houseCare.ts）。
 *
 * 省電：沒有自己的計時器。哄睡只記「睡到幾點」，他換下一件事時才對時間；
 * 泡澡就是他做的一件事，做完（或被叫去做別的）水就放掉。
 */
import { ref, watch, type Ref } from "vue";
import { loadHouseLifeState, saveHouseLifeState } from "./houseLife";
import { logHouseNews } from "./houseNews";
import { SAY_MS, type PatMood } from "./houseLines";
import {
  bathBall,
  bathProblem,
  bedTap,
  isTucked,
  pickCareLine,
  tuckUntil,
  wakeLineKind,
  type BathBall,
  type BedTap,
  type CareNow,
  type TuckState,
} from "./houseCare";
import { sceneAt } from "./houseLogic";
import { earnCoins, payCoins } from "./wardrobeShop";

export function useHouseCare(deps: {
  charId: Ref<string | null>;
  care: () => CareNow;
  act: Ref<string>;
  walking: Ref<boolean>;
  /** 他還在小屋裡（出門就不在） */
  home: Ref<boolean>;
  /** 叫他去做這件事；不在家、在忙、真的在睡時做不到，回傳 false */
  ask: (act: string) => boolean;
  /** 不做現在這件了，換一件 */
  moveOn: () => void;
  speak: (text: string, ms: number) => void;
  react: (mood: PatMood, text: string) => void;
  notify: (text: string, now?: boolean) => void;
}) {
  const tuck = ref<TuckState | null>(loadHouseLifeState().tuck);
  /** 現在浴缸裡放的是什麼（null = 沒放水） */
  const bath = ref<BathBall | null>(null);
  let paying = false;

  function setTuck(next: TuckState | null) {
    tuck.value = next;
    saveHouseLifeState({ ...loadHouseLifeState(), tuck: next });
  }

  /** 他被交代一直做的事：哄睡之後睡到早上 */
  function hold(): string | null {
    return isTucked(tuck.value, deps.charId.value, Date.now()) ? "sleep" : null;
  }

  /** 點床。他在聊天裡真的睡著時由畫面那邊帶去聊天 */
  function tapBed(): BedTap {
    const tap = bedTap(deps.care());
    const charId = deps.charId.value;
    if (tap.do === "none") deps.notify(tap.why, true);
    else if (tap.do === "wake") {
      if (tuck.value) setTuck(null);
      const kind = wakeLineKind(new Date());
      deps.moveOn();
      deps.react(kind === "wakeNight" ? "sleepy" : "happy", pickCareLine(kind));
    } else if (tap.do === "tuck" && charId) {
      const now = new Date();
      // 先叫他去，真的去了才記
      if (!deps.ask("sleep")) return tap;
      setTuck({ charId, until: tuckUntil(now) });
      const night = sceneAt(now) === "night";
      deps.speak(pickCareLine(night ? "tuck" : "nap"), SAY_MS);
      logHouseNews(night ? "{user}哄{char}睡覺" : "{user}哄{char}睡午覺", "char", charId);
    }
    return tap;
  }

  /** 放水叫他來泡澡；沐浴球先付錢 */
  async function runBath(id: string) {
    const ball = bathBall(id);
    const charId = deps.charId.value;
    if (!ball || !charId || paying) return;
    const why = bathProblem(deps.care());
    if (why) {
      deps.notify(why, true);
      return;
    }
    paying = true;
    try {
      const itemId = `pixel-house:bath:${ball.id}`;
      const paid = await payCoins(ball.price, `小屋：${ball.name}`, itemId);
      if (!paid.ok) {
        deps.notify(paid.error === "insufficient_funds" ? `金幣不夠（${ball.name}要 ${ball.price} 金幣）` : "付款失敗，再試一次", true);
        return;
      }
      if (!deps.ask("soak")) {
        // 付錢的這一下他剛好出門或去忙了：錢還回去
        await earnCoins(ball.price, `小屋：退回${ball.name}`, itemId);
        deps.notify(bathProblem(deps.care()) ?? "他現在沒辦法泡澡", true);
        return;
      }
      bath.value = ball;
      const { pronoun } = deps.care();
      deps.notify(ball.price > 0 ? `放好熱水，丟了一顆${ball.name}，${pronoun}來泡澡了　−${ball.price} 金幣` : `放好熱水，${pronoun}來泡澡了`, true);
      logHouseNews(ball.price > 0 ? `{user}放了${ball.name}，{char}泡了個澡` : "{user}放好熱水，{char}泡了個澡", "char", charId);
    } finally {
      paying = false;
    }
  }

  // 走到浴缸、泡進去了：說這顆沐浴球的味道
  watch(deps.walking, (now, was) => {
    if (was && !now && deps.act.value === "soak" && bath.value) deps.speak(bath.value.line, SAY_MS);
  });

  watch(deps.act, (next, prev) => {
    if (prev === "soak") {
      const soaked = !!bath.value;
      bath.value = null;
      // 泡到一半被哄去睡：說的是晚安，不蓋掉
      if (soaked && deps.home.value && next !== "sleep") deps.speak(pickCareLine("bathDone"), SAY_MS);
    }
    // 睡到時間到了，自己起床
    if (prev === "sleep" && next !== "sleep" && tuck.value && Date.now() >= tuck.value.until) {
      const mine = tuck.value.charId === deps.charId.value;
      setTuck(null);
      if (mine && deps.home.value) deps.speak(pickCareLine(wakeLineKind(new Date())), SAY_MS);
    }
  });

  // 出門了：水放掉
  watch(deps.home, (home) => {
    if (!home) bath.value = null;
  });

  return { bath, hold, tapBed, runBath };
}
