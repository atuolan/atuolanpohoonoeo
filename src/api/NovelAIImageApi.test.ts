import { afterEach, describe, expect, it, vi } from "vitest";
import {
  applySavedNovelAIImageSettings,
  buildPromptParts,
  buildPromptWithTags,
  createDefaultNovelAIImageSettings,
  DEFAULT_NEGATIVE_PROMPT,
  estimateNaiTokens,
  fitPromptToLimit,
  generateImage,
  NAI_PROMPT_TOKEN_LIMIT,
  getQualityPresetOptions,
  getUcPresetOptions,
  type NovelAIImageSettings,
  splitPromptUnits,
} from "./NovelAIImageApi";

// 1x1 PNG
const PNG_BASE64 =
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFBQIAX8jx0gAAAABJRU5ErkJggg==";

function pngResponse(): Response {
  const bytes = Uint8Array.from(atob(PNG_BASE64), (c) => c.charCodeAt(0));
  return new Response(bytes, { status: 200, headers: { "Content-Type": "image/png" } });
}

function makeSettings(overrides: Partial<NovelAIImageSettings> = {}): NovelAIImageSettings {
  return {
    ...createDefaultNovelAIImageSettings(),
    enabled: true,
    apiKey: "pst-test",
    useProxy: false,
    seed: 123,
    ...overrides,
  };
}

/** 送出一次生成，回傳實際打出去的網址、headers 與解析後的請求 JSON */
async function captureRequest(settings: NovelAIImageSettings, prompt = "1girl, smile") {
  const fetchMock = vi.fn(async () => pngResponse());
  vi.stubGlobal("fetch", fetchMock);
  const result = await generateImage(prompt, settings);
  expect(result.success).toBe(true);
  const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
  let json: Record<string, any>;
  if (init.body instanceof FormData) {
    const part = init.body.get("request") as Blob;
    json = JSON.parse(await part.text());
  } else {
    json = JSON.parse(init.body as string);
  }
  return { url, init, json };
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("官方 NovelAI 請求（params_version 4）", () => {
  it("V5 用 multipart、補品質標籤與 Heavy 負面預設、沒有 Variety Boost", async () => {
    const { url, init, json } = await captureRequest(
      makeSettings({ model: "nai-diffusion-5-full", varietyBoost: true }),
    );
    expect(url).toBe("https://image.novelai.net/ai/generate-image");
    expect(init.body).toBeInstanceOf(FormData);
    expect((init.headers as Record<string, string>)["Content-Type"]).toBeUndefined();

    expect(json.model).toBe("nai-diffusion-5-full");
    expect(json.input).toBe("1girl, smile, very aesthetic, masterpiece, no text");
    const p = json.parameters;
    expect(p.params_version).toBe(4);
    expect(p.ucPresetId).toBe("heavy");
    expect(p.qualityPresetId).toBe("standard");
    expect(p).not.toHaveProperty("ucPreset");
    expect(p).not.toHaveProperty("qualityToggle");
    expect(p.negative_prompt.startsWith("nsfw, lowres, artistic error")).toBe(true);
    expect(p.v4_negative_prompt.caption.base_caption).toBe(p.negative_prompt);
    expect(p.v4_prompt.caption.base_caption).toBe(json.input);
    expect(p.skip_cfg_above_sigma).toBeNull();
    expect(p.straight_alpha).toBe(true);
    expect(p.image_format).toBe("png");
  });

  it("角色和使用者同框：外觀各自放進角色提示詞，正負兩邊數量對齊", async () => {
    const fetchMock = vi.fn(async () => pngResponse());
    vi.stubGlobal("fetch", fetchMock);
    const settings = makeSettings({ model: "nai-diffusion-4-5-full" });
    await generateImage("1boy, 1girl, @char, @user, cafe", settings, {
      characterPrompt: "1boy, black hair",
      userPrompt: "1girl, pink hair",
    });
    const [, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    const json = JSON.parse(await ((init.body as FormData).get("request") as Blob).text());
    const p = json.parameters;
    expect(json.input.startsWith("1boy, 1girl, cafe")).toBe(true);
    expect(json.input).not.toContain("black hair");
    expect(json.input).not.toContain("@char");
    expect(p.v4_prompt.caption.char_captions.map((c: any) => c.char_caption)).toEqual([
      "boy, black hair",
      "girl, pink hair",
    ]);
    expect(p.v4_negative_prompt.caption.char_captions).toHaveLength(2);
    expect(p.characterPrompts.map((c: any) => c.prompt)).toEqual(["boy, black hair", "girl, pink hair"]);
  });

  it("V5 快速版固定 14 步、Euler Ancestral、Heavy", async () => {
    const { json } = await captureRequest(
      makeSettings({
        model: "nai-diffusion-5-full-medium",
        steps: 40,
        sampler: "k_dpmpp_2m",
        ucPresetId: "light",
      }),
    );
    expect(json.parameters.steps).toBe(14);
    expect(json.parameters.sampler).toBe("k_euler_ancestral");
    expect(json.parameters.ucPresetId).toBe("heavy");
  });

  it("V4.5 的 Variety Boost 照面積換算（832×1216 = 58，1024×1024 = 60）", async () => {
    const portrait = await captureRequest(
      makeSettings({ model: "nai-diffusion-4-5-full", width: 832, height: 1216 }),
    );
    expect(portrait.json.parameters.skip_cfg_above_sigma).toBe(58);
    const square = await captureRequest(
      makeSettings({ model: "nai-diffusion-4-5-full", width: 1024, height: 1024 }),
    );
    expect(square.json.parameters.skip_cfg_above_sigma).toBe(60);
  });

  it("負面預設在前、使用者負面在後；提示詞要 nsfw 時拿掉預設裡的 nsfw", async () => {
    const { json } = await captureRequest(
      makeSettings({ model: "nai-diffusion-4-5-full", negativePrompt: "extra arms" }),
      "1girl, nsfw",
    );
    const neg: string = json.parameters.negative_prompt;
    expect(neg.startsWith("lowres, artistic error")).toBe(true);
    expect(neg.endsWith(", extra arms")).toBe(true);
    expect(neg.split(", ")).not.toContain("nsfw");
  });

  it("品質標籤關閉、負面預設選「無」時不加任何東西", async () => {
    const { json } = await captureRequest(
      makeSettings({
        model: "nai-diffusion-4-5-curated",
        qualityPreset: "none",
        ucPresetId: "none",
        negativePrompt: "bad hands",
      }),
    );
    expect(json.input).toBe("1girl, smile");
    expect(json.parameters.negative_prompt).toBe("bad hands");
  });

  it("V4 起把 Native 噪聲排程換成 Karras，Scale 上限 10", async () => {
    const { json } = await captureRequest(
      makeSettings({ model: "nai-diffusion-4-full", noiseSchedule: "native", scale: 15 }),
    );
    expect(json.parameters.noise_schedule).toBe("karras");
    expect(json.parameters.scale).toBe(10);
    expect(json.parameters.legacy_uc).toBe(true);
  });

  it("DDIM 不帶噪聲排程", async () => {
    const { json } = await captureRequest(
      makeSettings({ model: "nai-diffusion-3", sampler: "ddim_v3" }),
    );
    expect(json.parameters).not.toHaveProperty("noise_schedule");
  });
});

describe("第三方 API", () => {
  it("不帶自訂標頭 X-Aguaphone-Client（第三方的 CORS 預檢會擋），走自己的代理才帶", async () => {
    const relay = await captureRequest(
      makeSettings({ apiSource: "openai", customBaseUrl: "https://relay.example.com/v1", openaiModel: "x", useProxy: true }),
    );
    expect(relay.init.headers as Record<string, string>).not.toHaveProperty("X-Aguaphone-Client");

    const proxied = await captureRequest(makeSettings({ apiSource: "official", useProxy: true }));
    expect(proxied.url).toContain("/nai/ai/generate-image");
    expect((proxied.init.headers as Record<string, string>)["X-Aguaphone-Client"]).toBe("aguaphone-pwa");
  });

  it("NovelAI 格式送 JSON（中轉站多半只解析 JSON）", async () => {
    const { url, init, json } = await captureRequest(
      makeSettings({
        apiSource: "nai-compatible",
        customBaseUrl: "https://relay.example.com/",
        model: "nai-diffusion-4-5-full",
      }),
    );
    expect(url).toBe("https://relay.example.com/ai/generate-image");
    expect(typeof init.body).toBe("string");
    expect(json.parameters.params_version).toBe(4);
  });

  it("OpenAI 格式：模型名稱是 NAI 模型才套官方預設", async () => {
    const known = await captureRequest(
      makeSettings({
        apiSource: "openai",
        customBaseUrl: "https://relay.example.com/v1",
        openaiModel: "nai-diffusion-4-5-full",
      }),
    );
    expect(known.url).toBe("https://relay.example.com/v1/images/generations");
    expect(known.json.prompt).toBe("1girl, smile, location, very aesthetic, masterpiece, no text");
    expect(known.json.negative_prompt.startsWith("nsfw, lowres")).toBe(true);

    const other = await captureRequest(
      makeSettings({
        apiSource: "openai",
        customBaseUrl: "https://relay.example.com/v1",
        openaiModel: "some-other-model",
        negativePrompt: "blurry",
      }),
    );
    expect(other.json.prompt).toBe("1girl, smile");
    expect(other.json.negative_prompt).toBe("blurry");
  });
});

describe("舊設定轉換", () => {
  it("舊存檔沒有新欄位時，從 ucPreset／qualityToggle 轉過來", () => {
    const target = createDefaultNovelAIImageSettings();
    applySavedNovelAIImageSettings(target, {
      ucPreset: 3,
      qualityToggle: true,
      scale: 12,
      negativePrompt: "bad hands",
    });
    expect(target.ucPresetId).toBe("none");
    expect(target.qualityPreset).toBe("standard");
    expect(target.scale).toBe(10);

    const target2 = createDefaultNovelAIImageSettings();
    applySavedNovelAIImageSettings(target2, { ucPreset: 1, qualityToggle: false });
    expect(target2.ucPresetId).toBe("light");
    expect(target2.qualityPreset).toBe("none");
  });

  it("從沒改過舊預設（無＋舊負面提示詞）就換成官方 Heavy、負面清空", () => {
    const target = createDefaultNovelAIImageSettings();
    applySavedNovelAIImageSettings(target, {
      ucPreset: 3,
      negativePrompt: DEFAULT_NEGATIVE_PROMPT,
    });
    expect(target.ucPresetId).toBe("heavy");
    expect(target.negativePrompt).toBe("");

    const customized = createDefaultNovelAIImageSettings();
    applySavedNovelAIImageSettings(customized, { ucPreset: 3, negativePrompt: "extra arms" });
    expect(customized.ucPresetId).toBe("none");
    expect(customized.negativePrompt).toBe("extra arms");
  });

  it("已經有新欄位就照存的用", () => {
    const target = createDefaultNovelAIImageSettings();
    applySavedNovelAIImageSettings(target, { ucPresetId: "human", qualityPreset: "light", ucPreset: 0 });
    expect(target.ucPresetId).toBe("human");
    expect(target.qualityPreset).toBe("light");
  });
});

describe("選單選項", () => {
  it("各模型的負面預設與品質標籤選項", () => {
    expect(getUcPresetOptions("nai-diffusion-5-full").map((o) => o.value)).toEqual([
      "heavy",
      "light",
      "furry",
      "human",
      "none",
    ]);
    expect(getUcPresetOptions("nai-diffusion-4-full").map((o) => o.value)).toEqual([
      "heavy",
      "light",
      "none",
    ]);
    expect(getQualityPresetOptions("nai-diffusion-5-curated").map((o) => o.value)).toEqual([
      "standard",
      "light",
      "none",
    ]);
    expect(getQualityPresetOptions("nai-diffusion-4-5-full").map((o) => o.value)).toEqual([
      "standard",
      "none",
    ]);
    expect(getUcPresetOptions("some-other-model")).toEqual([]);
  });
});

describe("提示詞組裝順序", () => {
  it("繪師放最前面：前綴裡的、模型寫的、後綴裡的，再接前綴其餘、角色、使用者、畫面、後綴", () => {
    const settings = makeSettings({
      positivePromptPrefix: "artist:ningen mame, masterpiece",
      positivePromptSuffix: "artist:ciloranko, depth of field",
      useUserTag: true,
    });
    const prompt = buildPromptWithTags(
      "1girl, cafe, 1.2::artist:wlop::, smile",
      settings,
      "long black hair, blue eyes",
      "short brown hair",
    );
    expect(prompt).toBe(
      "artist:ningen mame, 1.2::artist:wlop::, artist:ciloranko, masterpiece, long black hair, blue eyes, short brown hair, 1girl, cafe, smile, depth of field",
    );
  });

  it("標了 @char / @user：只加圖裡那個人的外觀，記號本身拿掉", () => {
    const settings = makeSettings();
    expect(buildPromptWithTags("1girl, @user, selfie", settings, "1boy, black hair", "1girl, pink hair")).toBe(
      "1girl, pink hair, selfie",
    );
    expect(buildPromptWithTags("@char, 1boy, reading", settings, "1boy, black hair", "1girl, pink hair")).toBe(
      "1boy, black hair, reading",
    );
    expect(buildPromptWithTags("no humans, @USER", settings, "", "")).toBe("no humans");
    // 漏了逗號、大小寫、括號包著也認得，旁邊的標籤留著
    expect(buildPromptWithTags("@user 1girl, solo, selfie", settings, "1boy, red hair", "pink hair")).toBe(
      "pink hair, 1girl, solo, selfie",
    );
    expect(buildPromptWithTags("@user1girl, solo, selfie", settings, "1boy, red hair", "pink hair")).toBe(
      "pink hair, 1girl, solo, selfie",
    );
    expect(buildPromptWithTags("@user\u00a01girl, solo", settings, "red hair", "pink hair")).toBe("pink hair, 1girl, solo");
    expect(buildPromptWithTags("1girl, (@User), solo", settings, "red hair", "pink hair")).toBe(
      "pink hair, 1girl, solo",
    );
    // 不是記號的不算：@username、email
    expect(buildPromptWithTags("@username, a@user.com", settings, "red hair")).toBe(
      "red hair, @username, a@user.com",
    );
    // @none：圖裡沒有角色也沒有使用者，誰的外觀都不加
    expect(buildPromptWithTags("@none, scenery, sunset", settings, "1boy, black hair", "1girl, pink hair")).toBe(
      "scenery, sunset",
    );
  });

  it("沒標記的舊提示詞照舊：角色一律加，使用者看「使用 User Tag」", () => {
    expect(buildPromptWithTags("sitting", makeSettings(), "red hair", "pink hair")).toBe("red hair, sitting");
    expect(buildPromptWithTags("sitting", makeSettings({ useUserTag: true }), "red hair", "pink hair")).toBe(
      "red hair, pink hair, sitting",
    );
  });

  it("兩個人同框且能分開時，每個人的外觀放進各自的角色提示詞，不混在一起", () => {
    const parts = buildPromptParts(
      "1boy, 1girl, @char, @user, cafe",
      makeSettings({ positivePromptPrefix: "masterpiece" }),
      "1boy, black hair",
      "1girl, pink hair",
      { separateCharacters: true },
    );
    expect(parts.head).toEqual(["masterpiece"]);
    expect(parts.body).toEqual(["1boy", "1girl", "cafe"]);
    expect(parts.characters).toEqual(["boy, black hair", "girl, pink hair"]);
    // 只有一個人時不分開
    const single = buildPromptParts("1girl, @user", makeSettings(), "1boy", "1girl, pink hair", {
      separateCharacters: true,
    });
    expect(single.characters).toBeUndefined();
    expect(single.head).toEqual(["1girl", "pink hair"]);
  });

  it("沒寫 artist: 的繪師串放前綴，也排在角色外觀前面", () => {
    const settings = makeSettings({ positivePromptPrefix: "0.8::nnmbpx::, healthyman" });
    expect(buildPromptWithTags("sitting", settings, "red hair")).toBe(
      "0.8::nnmbpx::, healthyman, red hair, sitting",
    );
  });

  it("跨逗號的權重群組整段一起搬，不會被拆開", () => {
    const settings = makeSettings();
    expect(buildPromptWithTags("smile, 1.2::artist:a, artist:b::, {artist:c, artist:d}", settings)).toBe(
      "1.2::artist:a, artist:b::, {artist:c, artist:d}, smile",
    );
  });

  it("切群組：括號、:: 沒收尾時退回一般逗號切法", () => {
    expect(splitPromptUnits("a, {b, c}, 2::d, e::, f")).toEqual(["a", "{b, c}", "2::d, e::", "f"]);
    expect(splitPromptUnits("a, {b, c")).toEqual(["a", "{b", "c"]);
    expect(splitPromptUnits("-0.8::feet::, g")).toEqual(["-0.8::feet::", "g"]);
  });

  it("送出的請求也是繪師在最前面", async () => {
    const { json } = await captureRequest(
      makeSettings({ model: "nai-diffusion-4-5-full", qualityPreset: "none" }),
      "1girl, artist:wlop",
    );
    expect(json.input).toBe("artist:wlop, 1girl");
    expect(json.parameters.v4_prompt.caption.base_caption).toBe("artist:wlop, 1girl");
  });
});

describe("提示詞太長時（V4 起上限約 512 token）", () => {
  it("粗估 token：短字 1、長字每 5 個字母 1、標點 1，權重語法不算", () => {
    expect(estimateNaiTokens("1girl, smile")).toBe(1 + 1 + 1 + 1 + 1); // 1 girl , smile </s>
    expect(estimateNaiTokens("masterpiece")).toBe(1 + 3);
    expect(estimateNaiTokens("1.2::smile::")).toBe(estimateNaiTokens("smile"));
  });

  it("沒超過就原樣、品質詞照樣接在最後", () => {
    const parts = { head: ["artist:a", "long hair"], body: ["1girl", "smile"], tail: ["sunset"] };
    expect(fitPromptToLimit(parts, "nai-diffusion-4-5-full", "standard")).toEqual({
      prompt: "artist:a, long hair, 1girl, smile, sunset, location, very aesthetic, masterpiece, no text",
      dropped: [],
    });
  });

  it("超過時從模型寫的畫面尾巴拿掉，繪師、外觀、後綴、品質詞都保住", () => {
    const body = Array.from({ length: 200 }, (_, i) => `tag${i}`);
    const parts = { head: ["artist:a", "long hair"], body, tail: ["sunset"] };
    const { prompt, dropped } = fitPromptToLimit(parts, "nai-diffusion-4-5-full", "standard");
    expect(estimateNaiTokens(prompt)).toBeLessThanOrEqual(NAI_PROMPT_TOKEN_LIMIT);
    expect(prompt.startsWith("artist:a, long hair, tag0, tag1")).toBe(true);
    expect(prompt.endsWith("sunset, location, very aesthetic, masterpiece, no text")).toBe(true);
    expect(dropped.length).toBeGreaterThan(0);
    expect(dropped[dropped.length - 1]).toBe("tag199");
    expect(prompt).not.toContain("tag199");
  });

  it("V3 不剪（不同的上限）", () => {
    const body = Array.from({ length: 200 }, (_, i) => `tag${i}`);
    const { dropped } = fitPromptToLimit({ head: [], body, tail: [] }, "nai-diffusion-3", "standard");
    expect(dropped).toEqual([]);
  });

  it("送出的請求是剪過的版本", async () => {
    const longPrompt = Array.from({ length: 200 }, (_, i) => `tag${i}`).join(", ");
    const { json } = await captureRequest(makeSettings({ model: "nai-diffusion-4-5-full" }), longPrompt);
    expect(json.input).not.toContain("tag199");
    expect(json.input.endsWith("masterpiece, no text")).toBe(true);
    expect(json.parameters.v4_prompt.caption.base_caption).toBe(json.input);
  });
});
