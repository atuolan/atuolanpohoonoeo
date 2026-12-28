// 診斷報告的「主頁」段落：桌面組件讀出幾個、實際畫出幾個、哪張圖片沒載到、當時的尺寸。
//
// 為了查「主頁空白」：玩家要離開主頁才打得開 Debug，那時主頁已經從畫面上拿掉了，
// 所以離開主頁、切到背景、重新整理的當下都先量一次。量到的只留文字，存進 localStorage，
// 重新整理之後才想到要回報也還看得到。
//
// 這個檔不認識 store，資料由 WhiteboardCanvas 交過來。圖片網址只留主機（路徑可能夾著金鑰）。

const STORAGE_KEY = "aguaphone:home-snapshots";
/** 這次加上前兩次開啟 */
const MAX_RUNS = 3;
const MAX_LISTED = 8;
/** 等桌布測試最多這麼久：再久 iPhone 會當成不是使用者按的，複製會失敗 */
const PROBE_WAIT_MS = 300;

export interface HomeWidgetInfo {
  id: string;
  type: string;
  label?: string;
  /** 主題包擺位暫時藏起來的，本來就不會畫 */
  hiddenByTheme?: boolean;
}

export interface HomeWallpaperInfo {
  type: string;
  value: string;
  blur: number;
  opacity: number;
}

/** 量的時候需要知道的主頁狀態 */
export interface HomeState {
  loaded: boolean;
  widgets: HomeWidgetInfo[];
  scale: number;
  scrollX: number;
  canvasWidth: number;
  gridRows: number;
  wallpaper: HomeWallpaperInfo;
  /** 夜晚模式不用桌布，強制深色底 */
  nightMode: boolean;
}

export type ImageState = "ok" | "failed" | "loading";

export interface HomeImageMeasure {
  widget: string;
  source: string;
  state: ImageState;
  width: number;
  height: number;
}

export interface HomeWidgetMeasure {
  name: string;
  /** missing：頁面上沒有；empty：外框在、裡面是空的；invisible：尺寸 0 或透明 */
  render: "ok" | "missing" | "empty" | "invisible";
  onScreen: boolean;
  /** 中心點被別的東西蓋住時，蓋住它的是什麼 */
  coveredBy?: string;
}

export interface HomeMeasure {
  loaded: boolean;
  hiddenByTheme: number;
  widgets: HomeWidgetMeasure[];
  images: HomeImageMeasure[];
  wallpaper: { type: string; source: string; blur: number; opacity: number; painted: string };
  nightMode: boolean;
  window: { width: number; height: number; dpr: number };
  viewport: { width: number; height: number; opacity: number };
  scale: number;
  scrollX: number;
  canvasWidth: number;
  gridRows: number;
  /** 進主頁多久了 */
  staySeconds: number;
}

export interface HomeSnapshot {
  at: number;
  lines: string[];
}

// ===== 純文字處理 =====

/** 圖片來源的簡短說法：內嵌圖只說大小，外部網址只留主機 */
export function describeImageSource(src: string, origin = ""): string {
  if (!src) return "（沒有網址）";
  if (src.startsWith("data:")) return `內嵌圖 ${Math.max(1, Math.round(src.length / 1024))} KB`;
  if (src.startsWith("blob:")) return "暫存圖（blob）";
  try {
    const url = new URL(src, origin || "http://localhost");
    if (url.origin === origin || !/^https?:\/\//i.test(src)) return `本站 ${url.pathname.split("/").pop()}`;
    return url.host;
  } catch {
    return "（網址格式不對）";
  }
}

const listNames = (names: string[]) =>
  names.slice(0, MAX_LISTED).join("、") + (names.length > MAX_LISTED ? `…共 ${names.length} 個` : "");

const megabytes = (pixels: number) => Math.round((pixels * 4) / 1024 / 1024);

/** 量到的東西 → 報告裡的幾行；看起來不對的以 ⚠ 開頭 */
export function describeHomeMeasure(m: HomeMeasure): string[] {
  const lines: string[] = [];
  const by = (render: HomeWidgetMeasure["render"]) => m.widgets.filter((w) => w.render === render);
  const drawn = by("ok");
  const onScreen = drawn.filter((w) => w.onScreen);
  const covered = onScreen.filter((w) => w.coveredBy);

  const themeNote = m.hiddenByTheme ? `，另外 ${m.hiddenByTheme} 個被主題包藏起來` : "";
  if (!m.loaded) lines.push(`⚠ 桌面資料還沒讀完（進主頁 ${m.staySeconds.toFixed(1)} 秒）`);
  lines.push(
    `組件：讀出 ${m.widgets.length} 個${themeNote}｜畫出 ${drawn.length} 個｜目前這一屏看得到 ${onScreen.length} 個` +
      `｜進主頁 ${m.staySeconds.toFixed(1)} 秒`,
  );
  if (m.loaded && !onScreen.length) lines.push("⚠ 目前這一屏一個組件都沒有");
  const problems: [HomeWidgetMeasure["render"], string][] = [
    ["missing", "頁面上找不到"],
    ["empty", "外框在、裡面是空的"],
    ["invisible", "尺寸是 0 或透明"],
  ];
  for (const [render, text] of problems) {
    const names = by(render).map((w) => w.name);
    if (names.length) lines.push(`⚠ ${text}：${listNames(names)}`);
  }
  if (covered.length) {
    const covers = [...new Set(covered.map((w) => w.coveredBy as string))];
    lines.push(`這一屏有 ${covered.length} 個被蓋住：${listNames(covers)}`);
  }

  const failed = m.images.filter((i) => i.state === "failed");
  const loading = m.images.filter((i) => i.state === "loading");
  const pixels = m.images.reduce((sum, i) => sum + i.width * i.height, 0);
  lines.push(
    `圖片：${m.images.length} 張｜載好 ${m.images.length - failed.length - loading.length}` +
      `｜失敗 ${failed.length}｜還在載 ${loading.length}｜解開後約 ${megabytes(pixels)} MB`,
  );
  const imageNames = (list: HomeImageMeasure[]) => listNames(list.map((i) => `${i.widget}（${i.source}）`));
  if (failed.length) lines.push(`⚠ 圖片載入失敗：${imageNames(failed)}`);
  if (loading.length) lines.push(`⚠ 圖片還在載：${imageNames(loading)}`);

  lines.push(
    `桌布：${m.wallpaper.type}${m.wallpaper.source ? `（${m.wallpaper.source}）` : ""}` +
      `｜不透明 ${m.wallpaper.opacity}%｜模糊 ${m.wallpaper.blur}px｜畫面上實際是 ${m.wallpaper.painted}` +
      (m.nightMode ? "（夜晚模式，不用桌布）" : ""),
  );

  if (m.viewport.opacity < 0.95) lines.push(`⚠ 整個主頁不透明度只有 ${m.viewport.opacity.toFixed(2)}`);
  const maxScroll = Math.max(0, m.canvasWidth - m.window.width / m.scale);
  const canvasPixels = m.canvasWidth * m.scale * m.viewport.height * m.window.dpr ** 2;
  lines.push(
    `尺寸：視窗 ${m.window.width}×${m.window.height}（dpr ${m.window.dpr}）｜主頁 ${Math.round(m.viewport.width)}×${Math.round(m.viewport.height)}` +
      `｜縮放 ${m.scale.toFixed(2)}｜捲動 ${Math.round(m.scrollX)}／${Math.round(maxScroll)}｜看得到 ${m.gridRows} 格高` +
      `｜桌面圖層約 ${megabytes(canvasPixels)} MB`,
  );
  return lines;
}

// ===== 量測（碰 DOM） =====

const round1 = (n: number) => Math.round(n * 10) / 10;

/** 自己和所有外層的不透明度乘起來（換頁動畫卡住時外層會是透明的） */
function effectiveOpacity(el: Element | null): number {
  let opacity = 1;
  for (let node = el; node; node = node.parentElement) {
    const style = getComputedStyle(node);
    if (style.display === "none" || style.visibility === "hidden") return 0;
    opacity *= Number(style.opacity);
  }
  return opacity;
}

function describeElement(el: Element): string {
  const cls = typeof el.className === "string" ? el.className.trim().split(/\s+/)[0] : "";
  return cls ? `.${cls}` : el.tagName.toLowerCase();
}

function describePaintedBackground(el: Element | null): string {
  if (!el) return "（找不到桌布層）";
  const style = getComputedStyle(el);
  const image = style.backgroundImage;
  if (!image || image === "none") return `純色 ${style.backgroundColor}`;
  return image.includes("url(") ? "圖片" : "漸層";
}

const widgetName = (w: HomeWidgetInfo) => (w.type === "fluid-button" ? `App「${w.label || "沒名字"}」` : w.type);

function measureWidget(info: HomeWidgetInfo, el: Element | undefined, screen: DOMRect): HomeWidgetMeasure {
  const name = widgetName(info);
  if (!el) return { name, render: "missing", onScreen: false };
  const rect = el.getBoundingClientRect();
  const onScreen =
    rect.right > screen.left && rect.left < screen.right && rect.bottom > screen.top && rect.top < screen.bottom;
  const content = el.querySelector(".widget-content")?.firstElementChild;
  if (!content) return { name, render: "empty", onScreen };
  const box = content.getBoundingClientRect();
  const visible = [el, content].every((node) => {
    const style = getComputedStyle(node);
    return style.display !== "none" && style.visibility !== "hidden" && Number(style.opacity) > 0.05;
  });
  if (!visible || box.width < 1 || box.height < 1) return { name, render: "invisible", onScreen };

  const x = rect.left + rect.width / 2;
  const y = rect.top + rect.height / 2;
  let coveredBy: string | undefined;
  if (onScreen && x > 0 && y > 0 && x < window.innerWidth && y < window.innerHeight) {
    const top = document.elementFromPoint(x, y);
    // Debug 視窗自己擋住的不算；使用者本來就可以把組件疊在一起，也不算
    // 組件自己不接點擊時會拿到它的外層，那也不是被蓋住
    if (top && !top.contains(el) && !top.closest(".widget-wrapper, #debug-overlay")) coveredBy = describeElement(top);
  }
  return { name, render: "ok", onScreen, coveredBy };
}

export function measureHome(root: HTMLElement, state: HomeState, enteredAt: number, failedImages: ReadonlyMap<string, string>): HomeMeasure {
  const screen = root.getBoundingClientRect();
  const elements = new Map<string, Element>();
  root.querySelectorAll("[data-widget-id]").forEach((el) => elements.set(el.getAttribute("data-widget-id") ?? "", el));
  const names = new Map(state.widgets.map((w) => [w.id, widgetName(w)]));
  const shown = state.widgets.filter((w) => !w.hiddenByTheme);

  const images: HomeImageMeasure[] = [];
  const listed = new Set<string>();
  root.querySelectorAll("img").forEach((img) => {
    const widget = names.get(img.closest("[data-widget-id]")?.getAttribute("data-widget-id") ?? "") ?? "其他";
    const source = describeImageSource(img.currentSrc || img.src, location.origin);
    const state: ImageState = !img.complete ? "loading" : img.naturalWidth > 0 ? "ok" : "failed";
    listed.add(`${widget}|${source}`);
    images.push({ widget, source, state, width: img.naturalWidth, height: img.naturalHeight });
  });
  // 有些組件圖片一失敗就換成別的顯示，頁面上已經找不到那張圖了
  for (const [key, id] of failedImages) {
    const source = key.slice(id.length + 1);
    const widget = names.get(id) ?? "其他";
    if (listed.has(`${widget}|${source}`)) continue;
    images.push({ widget, source, state: "failed", width: 0, height: 0 });
  }

  const { wallpaper } = state;
  return {
    loaded: state.loaded,
    hiddenByTheme: state.widgets.length - shown.length,
    widgets: shown.map((w) => measureWidget(w, elements.get(w.id), screen)),
    images,
    wallpaper: {
      type: wallpaper.type,
      source: wallpaper.type === "image" ? describeImageSource(wallpaper.value, location.origin) : "",
      blur: wallpaper.blur,
      opacity: wallpaper.opacity,
      painted: describePaintedBackground(root.querySelector(".wallpaper-layer")),
    },
    nightMode: state.nightMode,
    window: { width: window.innerWidth, height: window.innerHeight, dpr: round1(window.devicePixelRatio) },
    viewport: { width: screen.width, height: screen.height, opacity: effectiveOpacity(root) },
    scale: state.scale,
    scrollX: state.scrollX,
    canvasWidth: state.canvasWidth,
    gridRows: state.gridRows,
    staySeconds: (Date.now() - enteredAt) / 1000,
  };
}

// ===== 桌布測試 =====
// 桌布是 CSS 背景，載不到時瀏覽器不會告訴頁面，只能自己另外載一次看看

let wallpaperProbe: { src: string; result: string | null; done: Promise<void> } | null = null;

function probeWallpaper(wallpaper: HomeWallpaperInfo): void {
  if (wallpaper.type !== "image" || !wallpaper.value) {
    wallpaperProbe = null;
    return;
  }
  // 載得到的不重測；失敗過的下次再試
  if (wallpaperProbe?.src === wallpaper.value && !wallpaperProbe.result?.startsWith("⚠")) return;
  const img = new Image();
  const probe: NonNullable<typeof wallpaperProbe> = { src: wallpaper.value, result: null, done: Promise.resolve() };
  probe.done = new Promise((resolve) => {
    img.onload = () => {
      probe.result = `桌布圖另外載一次：載得到，${img.naturalWidth}×${img.naturalHeight}（解開約 ${megabytes(img.naturalWidth * img.naturalHeight)} MB）`;
      resolve();
    };
    img.onerror = () => {
      probe.result = "⚠ 桌布圖另外載一次：載不到";
      resolve();
    };
  });
  img.src = wallpaper.value;
  wallpaperProbe = probe;
}

async function wallpaperProbeLine(): Promise<string | null> {
  if (!wallpaperProbe) return null;
  const probe = wallpaperProbe;
  await Promise.race([probe.done, new Promise((resolve) => setTimeout(resolve, PROBE_WAIT_MS))]);
  return probe.result ?? "⚠ 桌布圖另外載一次：還沒載完";
}

// ===== 紀錄 =====

let current: HomeSnapshot | null = null;
let previousRuns: HomeSnapshot[] | null = null;
let takeLive: (() => HomeSnapshot) | null = null;

/** 讀出存著的紀錄；格式不對就當作沒有 */
export function parseStoredSnapshots(raw: string | null): HomeSnapshot[] {
  if (!raw) return [];
  try {
    const list: unknown = JSON.parse(raw);
    if (!Array.isArray(list)) return [];
    return list.filter(
      (s): s is HomeSnapshot =>
        typeof s?.at === "number" && Array.isArray(s.lines) && s.lines.every((l: unknown) => typeof l === "string"),
    );
  } catch {
    return [];
  }
}

/** 之前幾次開啟留下的（新→舊）；第一次讀的時候這次的還沒存進去 */
function getPreviousRuns(): HomeSnapshot[] {
  if (!previousRuns) {
    try {
      previousRuns = parseStoredSnapshots(localStorage.getItem(STORAGE_KEY)).slice(0, MAX_RUNS - 1);
    } catch {
      previousRuns = [];
    }
  }
  return previousRuns;
}

function remember(snapshot: HomeSnapshot): void {
  current = snapshot;
  const runs = [snapshot, ...getPreviousRuns()];
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(runs));
  } catch {
    /* 空間滿了：這次開啟期間還是看得到 */
  }
}

/**
 * 主頁掛上時呼叫，回傳的函式在主頁「拿掉之前」呼叫（那時還量得到）。
 * 量測失敗不能影響主頁，全部包起來。
 */
export function trackHomeScreen(root: HTMLElement, getState: () => HomeState): () => void {
  const enteredAt = Date.now();
  // 組件 id|來源 → 組件 id
  const failedImages = new Map<string, string>();
  const onImageError = (event: Event) => {
    const img = event.target;
    if (!(img instanceof HTMLImageElement)) return;
    const id = img.closest("[data-widget-id]")?.getAttribute("data-widget-id") ?? "";
    failedImages.set(`${id}|${describeImageSource(img.currentSrc || img.src, location.origin)}`, id);
  };
  const take = (): HomeSnapshot => {
    const state = getState();
    probeWallpaper(state.wallpaper);
    return { at: Date.now(), lines: describeHomeMeasure(measureHome(root, state, enteredAt, failedImages)) };
  };
  const capture = () => {
    try {
      remember(take());
    } catch (err) {
      console.warn("[HomeDiagnostics] 主頁狀況記不下來:", err);
    }
  };
  const onHidden = () => {
    if (document.visibilityState === "hidden") capture();
  };

  // 圖片的 error 事件不會往上傳，要在 capture 階段接
  root.addEventListener("error", onImageError, true);
  document.addEventListener("visibilitychange", onHidden);
  window.addEventListener("pagehide", capture);
  takeLive = take;

  return () => {
    capture();
    takeLive = null;
    root.removeEventListener("error", onImageError, true);
    document.removeEventListener("visibilitychange", onHidden);
    window.removeEventListener("pagehide", capture);
  };
}

const pad = (n: number) => String(n).padStart(2, "0");
const clock = (at: number) => {
  const d = new Date(at);
  return `${d.getMonth() + 1}/${d.getDate()} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
};

/** 組成報告的幾行 */
export async function homeDiagnosticLines(): Promise<string[]> {
  const lines: string[] = [];
  let live: HomeSnapshot | null = null;
  try {
    live = takeLive?.() ?? null;
  } catch (err) {
    lines.push(`⚠ 現在的主頁量不到：${err instanceof Error ? err.message : String(err)}`);
  }
  const snapshot = live ?? current;
  if (snapshot) {
    lines.push(live ? "【現在的主頁】" : `【離開主頁時（${clock(snapshot.at)}）】`, ...snapshot.lines);
    const probe = await wallpaperProbeLine();
    if (probe) lines.push(probe);
  } else {
    lines.push("這次開啟後還沒有主頁的紀錄");
  }
  for (const run of getPreviousRuns()) {
    lines.push(`【之前那次開啟，最後的主頁（${clock(run.at)}）】`, ...run.lines);
  }
  return lines;
}
