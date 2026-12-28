import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { nextTick, ref } from "vue";
import {
  BATH_BALLS,
  bathProblem,
  bedTap,
  CARE_LINES,
  FOAM_H,
  FOAM_W,
  foamPalette,
  foamRows,
  isTucked,
  NAP_MS,
  parseTuck,
  tuckUntil,
  wakeLineKind,
  type CareNow,
} from "./houseCare";
import { ACT_WEIGHTS, ACTS } from "./houseData";
import { loadHouseLifeState, parseHouseLifeState } from "./houseLife";
import { loadNews } from "./houseNews";
import { dwellMs } from "./houseLogic";
import { useHouseCare } from "./useHouseCare";
import { earnCoins, payCoins } from "./wardrobeShop";

vi.mock("./wardrobeShop", () => ({ payCoins: vi.fn(), earnCoins: vi.fn() }));

const at = (d: number, h: number, min = 0) => new Date(2026, 11, d, h, min, 0);
const now = (patch: Partial<CareNow> = {}): CareNow => ({ resident: true, home: true, status: "home", act: "tv", walking: false, pronoun: "他", ...patch });

describe("哄睡", () => {
  it("晚上睡到早上七點（過了午夜是同一天），白天、傍晚睡 40 分鐘", () => {
    expect(new Date(tuckUntil(at(10, 22)))).toEqual(at(11, 7));
    expect(new Date(tuckUntil(at(11, 1, 30)))).toEqual(at(11, 7));
    expect(new Date(tuckUntil(at(31, 23)))).toEqual(new Date(2027, 0, 1, 7));
    expect(tuckUntil(at(10, 14))).toBe(at(10, 14).getTime() + NAP_MS);
    expect(tuckUntil(at(10, 18))).toBe(at(10, 18).getTime() + NAP_MS);
  });

  it("只有被哄的那個人在睡，時間到就醒", () => {
    const tuck = { charId: "a", until: at(11, 7).getTime() };
    expect(isTucked(tuck, "a", at(11, 6, 59).getTime())).toBe(true);
    expect(isTucked(tuck, "a", at(11, 7).getTime())).toBe(false);
    expect(isTucked(tuck, "b", at(11, 1).getTime())).toBe(false);
    expect(isTucked(null, "a", 0)).toBe(false);
  });

  it("存檔：格式不對、過期、遠得不合理的都不要；舊存檔沒有這欄也讀得到", () => {
    const t = at(10, 22);
    const ok = { charId: "a", until: at(11, 7).getTime() };
    expect(parseTuck(ok, t.getTime())).toEqual(ok);
    for (const bad of [null, "x", { charId: "", until: ok.until }, { charId: "a", until: "7" }, { charId: "a", until: t.getTime() - 1 }, { charId: "a", until: at(20, 7).getTime() }]) {
      expect(parseTuck(bad, t.getTime())).toBeNull();
    }
    expect(parseHouseLifeState({ tuck: ok }, t).tuck).toEqual(ok);
    expect(parseHouseLifeState({ day: "2026-12-10" }, t).tuck).toBeNull();
  });

  it("醒來說的話照時間", () => {
    expect(wakeLineKind(at(10, 3))).toBe("wakeNight");
    expect(wakeLineKind(at(10, 7))).toBe("wakeMorning");
    expect(wakeLineKind(at(10, 15))).toBe("wakeNap");
    for (const line of Object.values(CARE_LINES).flat()) expect(line.length, line).toBeLessThanOrEqual(14);
  });
});

describe("點床、點浴缸", () => {
  it("醒著就哄睡，小屋裡睡著就叫起床，走去睡的路上不重複叫", () => {
    expect(bedTap(now())).toEqual({ do: "tuck" });
    expect(bedTap(now({ act: "sleep" }))).toEqual({ do: "wake" });
    expect(bedTap(now({ act: "sleep", walking: true })).do).toBe("none");
  });

  it("他在聊天裡真的睡著：帶去聊天，不在小屋叫醒", () => {
    expect(bedTap(now({ status: "sleep", act: "sleep" }))).toEqual({ do: "chat" });
  });

  it("沒人住、不在家、在忙：說原因", () => {
    for (const c of [now({ resident: false }), now({ home: false }), now({ status: "busy", act: "pc" })]) {
      expect(bedTap(c)).toMatchObject({ do: "none", why: expect.stringMatching(/.+/) });
      expect(bathProblem(c)).toBeTruthy();
    }
    expect(bathProblem(now({ act: "sleep" }))).toBe("他在睡覺，醒來再泡");
    expect(bathProblem(now({ act: "soak" }))).toBe("他正在泡澡");
    expect(bathProblem(now({ pronoun: "她" }))).toBeNull();
  });
});

describe("泡澡", () => {
  it("清水免費、沐浴球要錢，id 不重複", () => {
    expect(BATH_BALLS[0]).toMatchObject({ id: "plain", price: 0 });
    expect(BATH_BALLS.slice(1).every((b) => b.price > 0)).toBe(true);
    expect(new Set(BATH_BALLS.map((b) => b.id)).size).toBe(BATH_BALLS.length);
  });

  it("泡泡的圖寬高固定、每個字元都有顏色，下面那排沒有洞", () => {
    for (const plain of [true, false]) {
      const rows = foamRows(plain);
      expect(rows).toHaveLength(FOAM_H);
      for (const r of rows) expect(r).toHaveLength(FOAM_W);
      expect(rows[FOAM_H - 1]).not.toContain(".");
      const palette = foamPalette(BATH_BALLS[1]);
      for (const ch of new Set(rows.join("").replace(/\./g, ""))) expect(palette[ch], ch).toMatch(/^#/);
    }
  });

  it("他不會自己挑到泡澡；「少走動」也不會泡好幾分鐘", () => {
    expect(ACTS.soak.room).toBe("bath");
    for (const w of Object.values(ACT_WEIGHTS)) expect(w.soak).toBeUndefined();
    expect(dwellMs("soak", () => 1, true)).toBe(120_000);
  });
});

describe("照顧他的流程", () => {
  let store: Record<string, string>;
  beforeEach(() => {
    store = {};
    vi.stubGlobal("localStorage", { getItem: (k: string) => store[k] ?? null, setItem: (k: string, v: string) => void (store[k] = v) });
    vi.useFakeTimers({ now: at(10, 22) });
    vi.mocked(payCoins).mockReset().mockResolvedValue({ ok: true, balance: 100 });
    vi.mocked(earnCoins).mockReset().mockResolvedValue(100);
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  function setup() {
    const act = ref("tv");
    const walking = ref(false);
    const home = ref(true);
    const said: string[] = [];
    const notices: string[] = [];
    const ask = vi.fn((key: string) => {
      act.value = key;
      walking.value = true;
      return true;
    });
    const moveOn = vi.fn(() => void (act.value = "brush"));
    const care = useHouseCare({
      charId: ref("a"),
      care: () => now({ act: act.value, walking: walking.value, home: home.value }),
      act,
      walking,
      home,
      ask,
      moveOn,
      speak: (t) => said.push(t),
      react: (_m, t) => said.push(t),
      notify: (t) => notices.push(t),
    });
    return { care, act, walking, home, said, notices, ask, moveOn };
  }

  it("哄睡：關掉小屋再開還在睡，再點一次叫起床", async () => {
    const h = setup();
    h.care.tapBed();
    h.walking.value = false;
    await nextTick();
    expect(h.care.hold()).toBe("sleep");
    expect(CARE_LINES.tuck).toContain(h.said[0]);
    expect(setup().care.hold()).toBe("sleep");
    expect(loadNews()[0]).toMatchObject({ text: "{user}哄{char}睡覺", charId: "a" });

    h.care.tapBed();
    expect(h.moveOn).toHaveBeenCalledOnce();
    expect(h.care.hold()).toBeNull();
    expect(loadHouseLifeState().tuck).toBeNull();
    await nextTick();
    expect(h.said).toHaveLength(2);
    expect(CARE_LINES.wakeNight).toContain(h.said[1]);
  });

  it("睡到早上自己起床，說早安", async () => {
    const h = setup();
    h.care.tapBed();
    h.walking.value = false;
    await nextTick();
    vi.setSystemTime(at(11, 7, 2));
    expect(h.care.hold()).toBeNull();
    h.act.value = "brush";
    await nextTick();
    expect(CARE_LINES.wakeMorning).toContain(h.said[h.said.length - 1]);
    expect(loadHouseLifeState().tuck).toBeNull();
  });

  it("泡澡：付錢、放水，泡進去說話，泡完水放掉", async () => {
    const h = setup();
    await h.care.runBath("sakura");
    expect(payCoins).toHaveBeenCalledWith(60, "小屋：櫻花沐浴球", "pixel-house:bath:sakura");
    expect(h.ask).toHaveBeenCalledWith("soak");
    expect(h.care.bath.value?.id).toBe("sakura");
    await nextTick();
    h.walking.value = false;
    await nextTick();
    expect(h.said).toEqual(["好香，像在賞花"]);
    h.act.value = "tv";
    await nextTick();
    expect(h.care.bath.value).toBeNull();
    expect(CARE_LINES.bathDone).toContain(h.said[h.said.length - 1]);
  });

  it("錢不夠：不放水、不叫他、不記事", async () => {
    vi.mocked(payCoins).mockResolvedValue({ ok: false, error: "insufficient_funds" });
    const h = setup();
    await h.care.runBath("mint");
    expect(h.ask).not.toHaveBeenCalled();
    expect(h.care.bath.value).toBeNull();
    expect(h.notices[0]).toContain("金幣不夠");
    expect(loadNews()).toEqual([]);
  });

  it("連點兩下只付一次；付完他剛好出門就退錢", async () => {
    const h = setup();
    await Promise.all([h.care.runBath("mint"), h.care.runBath("mint")]);
    expect(payCoins).toHaveBeenCalledOnce();
    const g = setup();
    g.ask.mockReturnValue(false);
    await g.care.runBath("yuzu");
    expect(earnCoins).toHaveBeenCalledWith(60, "小屋：退回柚子沐浴球", "pixel-house:bath:yuzu");
    expect(g.care.bath.value).toBeNull();
  });

  it("泡到一半出門：水放掉", async () => {
    const h = setup();
    await h.care.runBath("plain");
    h.home.value = false;
    await nextTick();
    expect(h.care.bath.value).toBeNull();
  });
});
