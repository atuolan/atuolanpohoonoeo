/**
 * 所有動物共用的一個時鐘：每隻自己說「多久之後要換下一格」，這裡只排一個計時器、排到最早的那一隻。
 * 看不到的（在別間、被關掉）不算；全部都不用動的時候計時器就不開。切到背景時整個停掉。
 */
export interface Actor {
  /** 在畫面上嗎（不在就先不算） */
  visible: () => boolean;
  /** 畫現在這一格，回傳多久之後要畫下一格（毫秒） */
  step: (now: number) => number;
}

/** 時間差不多的一起畫，少醒幾次 */
const TOGETHER_MS = 9;
/** 太久以後的不排（減少動態時回傳很大的數字） */
const FAR_MS = 600_000;

export type PetClock = ReturnType<typeof createPetClock>;

export function createPetClock(clock: () => number = () => performance.now()) {
  const due = new Map<Actor, number>();
  let timer: ReturnType<typeof setTimeout> | null = null;
  let timerAt = 0;
  let running = false;

  function plan() {
    if (!running) return;
    let next = Infinity;
    for (const [a, t] of due) if (t < next && a.visible()) next = t;
    if (next === Infinity) {
      if (timer) clearTimeout(timer);
      timer = null;
      return;
    }
    if (timer && Math.abs(timerAt - next) < 1) return;
    if (timer) clearTimeout(timer);
    const wait = next - clock();
    if (wait > FAR_MS) {
      timer = null;
      return;
    }
    timerAt = next;
    timer = setTimeout(tick, Math.max(0, wait));
  }

  function tick() {
    timer = null;
    const now = clock();
    for (const [a, t] of [...due]) {
      if (t > now + TOGETHER_MS || !a.visible()) continue;
      const wait = a.step(now);
      // 照原本排的時間往下加，不會越來越慢；落後太多就從現在算
      if (due.has(a)) due.set(a, Math.max(now + 8, (now - t < 60 ? t : now) + wait));
    }
    plan();
  }

  return {
    add(a: Actor) {
      due.set(a, 0);
      plan();
    },
    remove(a: Actor) {
      due.delete(a);
      plan();
    },
    /** 有事發生（被點、滑到這間）：馬上畫，不等排好的時間 */
    wake(a?: Actor) {
      if (a) {
        if (due.has(a)) due.set(a, 0);
      } else for (const k of due.keys()) due.set(k, 0);
      plan();
    },
    start() {
      running = true;
      plan();
    },
    stop() {
      running = false;
      if (timer) clearTimeout(timer);
      timer = null;
    },
    now: clock,
  };
}
