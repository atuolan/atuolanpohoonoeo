import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { shouldBackupLocalStorageKey } from "@/services/backupCoverage";
import { describeHomeMeasure, describeImageSource, parseStoredSnapshots, type HomeMeasure } from "./homeDiagnostics";

const measure = (over: Partial<HomeMeasure> = {}): HomeMeasure => ({
  loaded: true,
  hiddenByTheme: 0,
  widgets: [
    { name: "clock", render: "ok", onScreen: true },
    { name: "App「訊息」", render: "ok", onScreen: true },
    { name: "todo", render: "ok", onScreen: false },
  ],
  images: [{ widget: "App「訊息」", source: "內嵌圖 20 KB", state: "ok", width: 160, height: 160 }],
  wallpaper: { type: "gradient", source: "", blur: 0, opacity: 100, painted: "漸層" },
  nightMode: false,
  window: { width: 390, height: 844, dpr: 3 },
  viewport: { width: 390, height: 844, opacity: 1 },
  scale: 1.1,
  scrollX: 540,
  canvasWidth: 1440,
  gridRows: 43,
  staySeconds: 5,
  ...over,
});
const warnings = (m: HomeMeasure) => describeHomeMeasure(m).filter((l) => l.startsWith("⚠"));

describe("圖片來源", () => {
  it("外部網址只留主機，不留路徑和金鑰", () => {
    expect(describeImageSource("https://i.example.com/a/b.png?token=abcdef123")).toBe("i.example.com");
  });
  it("內嵌圖只說大小", () => {
    expect(describeImageSource(`data:image/png;base64,${"A".repeat(20480)}`)).toBe("內嵌圖 20 KB");
  });
  it("本站的圖留檔名", () => {
    expect(describeImageSource("https://me.test/img/x.png", "https://me.test")).toBe("本站 x.png");
    expect(describeImageSource("/img/x.png")).toBe("本站 x.png");
  });
  it("奇怪的內容不會丟錯", () => {
    expect(describeImageSource("")).toBe("（沒有網址）");
    expect(describeImageSource("https://")).toBe("（網址格式不對）");
  });
});

describe("主頁狀況轉文字", () => {
  it("正常時沒有 ⚠，數得出讀出、畫出、看得到幾個", () => {
    expect(warnings(measure())).toEqual([]);
    expect(describeHomeMeasure(measure())[0]).toContain("讀出 3 個｜畫出 3 個｜目前這一屏看得到 2 個");
  });

  it("組件沒畫出來、是空的、看不見，各自列出名字", () => {
    const lines = warnings(
      measure({
        widgets: [
          { name: "clock", render: "missing", onScreen: false },
          { name: "App「訊息」", render: "empty", onScreen: true },
          { name: "polaroid", render: "invisible", onScreen: true },
        ],
      }),
    );
    expect(lines).toEqual([
      "⚠ 目前這一屏一個組件都沒有",
      "⚠ 頁面上找不到：clock",
      "⚠ 外框在、裡面是空的：App「訊息」",
      "⚠ 尺寸是 0 或透明：polaroid",
    ]);
  });

  it("還沒讀完時不說「一個組件都沒有」", () => {
    expect(warnings(measure({ loaded: false, widgets: [] }))).toEqual(["⚠ 桌面資料還沒讀完（進主頁 5.0 秒）"]);
  });

  it("失敗和還在載的圖片寫出是哪個組件、哪個圖床", () => {
    const image = { widget: "polaroid", source: "i.example.com", width: 0, height: 0 };
    const lines = warnings(measure({ images: [{ ...image, state: "failed" }, { ...image, widget: "sticker", state: "loading" }] }));
    expect(lines).toEqual(["⚠ 圖片載入失敗：polaroid（i.example.com）", "⚠ 圖片還在載：sticker（i.example.com）"]);
  });

  it("太多個只列前幾個，並寫總數", () => {
    const widgets = Array.from({ length: 20 }, (_, i) => ({ name: `w${i}`, render: "missing" as const, onScreen: false }));
    const line = warnings(measure({ widgets })).find((l) => l.includes("頁面上找不到"));
    expect(line).toContain("w7…共 20 個");
    expect(line).not.toContain("w8、");
  });

  it("換頁動畫卡住（整頁透明）會標出來", () => {
    expect(warnings(measure({ viewport: { width: 390, height: 844, opacity: 0 } }))).toEqual(["⚠ 整個主頁不透明度只有 0.00"]);
  });

  it("被蓋住時寫出蓋住它的東西", () => {
    const lines = describeHomeMeasure(measure({ widgets: [{ name: "clock", render: "ok", onScreen: true, coveredBy: ".mask" }] }));
    expect(lines).toContain("這一屏有 1 個被蓋住：.mask");
  });
});

describe("存著的紀錄", () => {
  it("格式不對的丟掉，不影響其他筆", () => {
    expect(parseStoredSnapshots(null)).toEqual([]);
    expect(parseStoredSnapshots("壞掉")).toEqual([]);
    expect(parseStoredSnapshots('{"at":1}')).toEqual([]);
    const good = { at: 1, lines: ["組件"] };
    expect(parseStoredSnapshots(JSON.stringify([good, null, { at: "x", lines: [] }, { at: 2, lines: [3] }]))).toEqual([good]);
  });

  it("不進玩家的備份", () => {
    expect(shouldBackupLocalStorageKey("aguaphone:home-snapshots")).toBe(false);
  });
});

describe("報告的內容", () => {
  beforeEach(() => vi.resetModules());
  afterEach(() => vi.unstubAllGlobals());

  it("這次還沒進主頁時，仍附上之前開啟留下的", async () => {
    const stored = JSON.stringify([{ at: 1_000, lines: ["組件：上次"] }]);
    vi.stubGlobal("localStorage", { getItem: () => stored, setItem: () => undefined });
    const { homeDiagnosticLines } = await import("./homeDiagnostics");
    const lines = await homeDiagnosticLines();
    expect(lines[0]).toBe("這次開啟後還沒有主頁的紀錄");
    expect(lines[1]).toContain("之前那次開啟");
    expect(lines[2]).toBe("組件：上次");
  });

  it("讀不到 localStorage 也不會壞", async () => {
    vi.stubGlobal("localStorage", {
      getItem: () => {
        throw new Error("封鎖");
      },
    });
    const { homeDiagnosticLines } = await import("./homeDiagnostics");
    expect(await homeDiagnosticLines()).toEqual(["這次開啟後還沒有主頁的紀錄"]);
  });
});
