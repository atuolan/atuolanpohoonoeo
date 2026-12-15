/**
 * 角色主動發訊息服務
 * 負責管理角色的主動發訊息功能，包括定時檢查、夜間免打擾等
 */

import {
  incrementLocalChatUnreadCount,
  createChatRecord,
  loadChatById,
  refreshChatDerivedMetadata,
  saveChatMetadata,
} from "@/storage/chatStorage";
import { appendMessages, loadMessages } from "@/storage/chatMessageStorage";
import { useCharactersStore } from "@/stores/characters";
import { useChatStore } from "@/stores/chat";
import { pushNotificationService } from "./PushNotificationService";
import {
  getSocialPostsForPrompt,
  publishCharacterPlurk,
} from "./PlurkPostService";
import { applyCharPlurkComment, buildPlurkShareGuideForChat } from "./plurkShareRuntime";
import { pickGenerationToggles } from "@/utils/generationToggles";
import { buildCharAwayPlanNote, buildCharAwayReturnNote, buildCharAwaySneakNote, countLeftSinceSneak, isCharAwayActive } from "./charAway";
import { formatEventTime } from "@/utils/calendarEventFormat";
import { computeChatNow } from "@/utils/fakeTime";
import { toPromptGroupMember, withLiveSubCharSnapshot } from "@/utils/groupMembers";
import type { GroupMember, MultiCharMember } from "@/types/chat";
import type { StoredCharacter } from "@/types/character";
import type { Lorebook } from "@/types/worldinfo";
import { resolveSummaryReadCount, selectSummariesForPrompt } from "@/utils/summarySelection";
import { GENERATION_ERROR_PREFIX, sliceMessagesByTurns } from "@/utils/chatScreenHelpers";
import {
  buildUnrepliedProactiveNote,
  CLOUD_PUSH_MARKERS,
  trimUnrepliedProactiveTail,
} from "@/utils/proactiveHistory";
import { buildEventScanText, selectImportantEventsForPrompt } from "@/utils/importantEventSelection";
import type { ImportantEventsLog } from "@/types/importantEvents";
import { buildCharWalletPromptNote, storyNowForChat } from "@/services/charWallet";
import { buildPicGuide, getCharacterAppearanceTags, getUserAppearanceTags } from "@/utils/picPromptGuide";
import {
  applyPromptRegexToHistory,
  applyWorldInfoRegexToLorebooks,
  chatMessageRole,
  loadPromptRegexContext,
} from "@/services/promptRegex";

/**
 * 角色綁定的世界書＋群組綁定的＋全域世界書，跟聊天帶的一樣。
 * 以前只看角色卡的 extensions.world（導入時不會填），主動訊息從來沒帶到世界書。
 * 主動訊息可能在背景跑，世界書還沒載入就先載入。
 */
/** 看螢幕：組好的提示詞（不送出），交給原生那邊每隔幾分鐘附上螢幕截圖送出 */
export interface ProactivePromptCapture {
  chatId: string;
  characterId: string;
  characterName: string;
  /** PromptBuilder 組好的訊息（最後一則是看螢幕的指示） */
  messages: any[];
  api: import("@/types/settings").APISettings;
  generation: any;
  /** 雲端推送組提示詞時才有：Worker 生成當下要用的資訊 */
  cloudMeta?: CloudPushPromptMeta;
}

/** 雲端推送：Worker 生成當下填時間、寫「已連發幾次」提醒要用的資訊 */
export interface CloudPushPromptMeta {
  /** 同步當下 user 沒回之後角色已經主動傳了幾次 */
  unrepliedCount: number;
  /** user 最後一則訊息的時間 */
  lastUserAt?: number;
  /** 聊天的假時間跟現實差多少（ms）；現實時間是 0 */
  timeOffsetMs: number;
  /** 這個聊天有沒有開感知現實時間 */
  timeAware: boolean;
}

/** 雲端推送：組好但還沒送的請求，交給 Worker 照原樣送出 */
export interface CloudPushPromptRequest {
  chatId: string;
  format: "openai" | "anthropic";
  url: string;
  headers: Record<string, string>;
  body: string;
  meta: CloudPushPromptMeta;
}

async function collectPromptLorebooks(
  characters: StoredCharacter[],
  extraLorebookIds: string[] = [],
): Promise<Lorebook[]> {
  const { useLorebooksStore } = await import("@/stores/lorebooks");
  const lorebooksStore = useLorebooksStore();
  if (lorebooksStore.lorebooks.length === 0) {
    await lorebooksStore.loadLorebooks();
  }
  const result: Lorebook[] = [];
  const ids = [
    ...characters.flatMap((c) => c.lorebookIds ?? []),
    ...extraLorebookIds,
  ];
  for (const id of ids) {
    const lorebook = lorebooksStore.lorebooks.find((lb) => lb.id === id);
    if (lorebook && !result.includes(lorebook)) result.push(lorebook);
  }
  for (const lorebook of lorebooksStore.lorebooks) {
    if (lorebook.isGlobal && !result.includes(lorebook)) result.push(lorebook);
  }
  return result;
}

export interface ProactiveMessageSettings {
  enabled: boolean;
  intervalMinutes: number;
  lastSentTime?: number;
  nextScheduledTime?: number;
  doNotDisturbEnabled: boolean;
  doNotDisturbStart: string;
  doNotDisturbEnd: string;
  showNotification: boolean;
}

export class ProactiveMessageService {
  private static instance: ProactiveMessageService;
  private checkInterval: number | null = null;
  /** 正在處理中的角色 ID 集合，防止同一角色重複觸發 API 呼叫 */
  private pendingCharacters: Set<string> = new Set();
  /** 防止初始檢查邏輯被多次觸發 */
  private initialCheckStarted = false;
  /** 當前用戶正在聊天的角色 ID（在聊天頁面時不觸發主動發訊） */
  private activeChatCharacterId: string | null = null;
  /** 頁面可見性變化的監聽器 */
  private visibilityHandler: (() => void) | null = null;

  private constructor() {}

  /**
   * 通知 UI 層該聊天有新訊息（讓開著的 ChatScreen 即時 reload）
   */
  private _emitChatUpdated(chatId: string) {
    try {
      window.dispatchEvent(
        new CustomEvent("aguaphone:chat-messages-appended", {
          detail: { chatId },
        }),
      );
    } catch {
      // 忽略（非瀏覽器環境 / 測試環境）
    }
  }

  static getInstance(): ProactiveMessageService {
    if (!ProactiveMessageService.instance) {
      ProactiveMessageService.instance = new ProactiveMessageService();
    }
    return ProactiveMessageService.instance;
  }

  /**
   * 啟動定時檢查
   */
  start() {
    if (this.checkInterval) {
      console.log("[ProactiveMessage] Service already started");
      return;
    }

    console.log("[ProactiveMessage] Service starting...");

    // 每分鐘檢查一次
    this.checkInterval = window.setInterval(() => {
      this.checkAllCharacters();
    }, 60000);

    // 防止初始檢查邏輯被多次觸發（toggleEnabled / triggerNow 都會呼叫 start()）
    if (this.initialCheckStarted) {
      console.log(
        "[ProactiveMessage] Initial check already started, skipping retry logic",
      );
      return;
    }
    this.initialCheckStarted = true;

    // 延遲首次檢查，等待 characters 載入
    // 使用更積極的重試策略
    let retryCount = 0;
    const maxRetries = 10;
    const retryInterval = 2000; // 2 秒

    const initialCheck = () => {
      const characterStore = useCharactersStore();

      if (characterStore.characters && characterStore.characters.length > 0) {
        console.log("[ProactiveMessage] Characters loaded, starting checks");
        this.checkAllCharacters();
      } else if (retryCount < maxRetries) {
        retryCount++;
        console.log(
          `[ProactiveMessage] Waiting for characters to load... (attempt ${retryCount}/${maxRetries})`,
        );
        setTimeout(initialCheck, retryInterval);
      } else {
        console.warn(
          "[ProactiveMessage] Characters not loaded after max retries, will check on next interval",
        );
      }
    };

    // 延遲 1 秒後開始首次檢查
    setTimeout(initialCheck, 1000);

    console.log("[ProactiveMessage] Service started");
  }

  /**
   * 停止定時檢查
   */
  stop() {
    if (this.checkInterval) {
      clearInterval(this.checkInterval);
      this.checkInterval = null;
      console.log("[ProactiveMessage] Service stopped");
    }
  }

  /**
   * 檢查所有角色
   */
  private async checkAllCharacters() {
    try {
      const characterStore = useCharactersStore();

      // 確保 characters 已載入
      if (
        !characterStore.characters ||
        characterStore.characters.length === 0
      ) {
        console.log("[ProactiveMessage] Characters not loaded yet, waiting...");
        return;
      }

      const now = Date.now();
      let checkedCount = 0;
      let enabledCount = 0;

      for (const character of characterStore.characters) {
        const settings = character.proactiveMessageSettings;
        if (!settings?.enabled) continue;

        enabledCount++;
        checkedCount++;

        // 跳過用戶當前正在聊天的角色（用戶在線上，不需要主動發訊）
        if (this.activeChatCharacterId === character.id) {
          console.log(
            `[ProactiveMessage] Character ${character.id} 用戶正在聊天中，跳過主動發訊`,
          );
          continue;
        }

        // 檢查是否該發送（跳過正在處理中的角色，防止重複 API 呼叫）
        if (this.pendingCharacters.has(character.id)) {
          console.log(
            `[ProactiveMessage] Character ${character.id} is already being processed, skipping`,
          );
          continue;
        }
        if (this.shouldSendMessage(settings, now)) {
          // 檢查封鎖狀態：被封鎖的角色不發送主動訊息
          try {
            const { shouldBlockProactiveMessage } = await import("@/services/BlockService");
            const { db: blockDb, DB_STORES: blockStores } = await import("@/db/database");
            const charChats = (await blockDb.getAll<any>(blockStores.CHATS))
              .filter((c: any) => c.characterId === character.id && !c.isGroupChat);
            if (charChats.length > 0 && charChats.every((c: any) => c.archivedAt)) {
              continue;
            }
            const blocked = charChats.some((c: any) => shouldBlockProactiveMessage(c));
            if (blocked) {
              console.log(`[ProactiveMessage] 角色 ${character.id} 處於封鎖狀態，跳過主動發訊`);
              continue;
            }
            if (charChats.some((c: any) => isCharAwayActive(c.charAway))) {
              console.log(`[ProactiveMessage] 角色 ${character.id} 暫時離開中，跳過主動發訊`);
              continue;
            }
          } catch (err) {
            console.warn('[ProactiveMessage] 封鎖狀態檢查失敗，繼續發送:', err);
          }
          await this.sendProactiveMessage(character.id, settings);
        }
      }

      if (checkedCount > 0) {
        console.log(
          `[ProactiveMessage] Checked ${checkedCount} characters with proactive messaging enabled (${enabledCount} total enabled)`,
        );
      }
    } catch (error) {
      console.error("[ProactiveMessage] Error checking characters:", error);
    }
  }

  /**
   * 判斷是否該發送訊息
   */
  private shouldSendMessage(
    settings: ProactiveMessageSettings,
    now: number,
  ): boolean {
    // 檢查是否在夜間免打擾時段
    if (this.isInDoNotDisturbTime(settings)) {
      return false;
    }

    // 檢查時間間隔
    const nextTime = settings.nextScheduledTime || 0;
    return now >= nextTime;
  }

  /**
   * 判斷是否在夜間免打擾時段
   */
  private isInDoNotDisturbTime(settings: ProactiveMessageSettings): boolean {
    if (!settings.doNotDisturbEnabled) return false;

    const now = new Date();
    const currentMinutes = now.getHours() * 60 + now.getMinutes();

    const [startH, startM] = settings.doNotDisturbStart.split(":").map(Number);
    const [endH, endM] = settings.doNotDisturbEnd.split(":").map(Number);
    const startMinutes = startH * 60 + startM;
    const endMinutes = endH * 60 + endM;

    // 處理跨日情況（例如 22:00 - 08:00）
    if (startMinutes > endMinutes) {
      return currentMinutes >= startMinutes || currentMinutes < endMinutes;
    }

    return currentMinutes >= startMinutes && currentMinutes < endMinutes;
  }

  /**
   * 立即發送主動訊息（公開方法，用於測試按鈕）
   */
  async sendProactiveMessageNow(characterId: string) {
    const settings = this.getSettings(characterId);
    if (!settings) {
      console.warn(
        "[ProactiveMessage] No settings found for character:",
        characterId,
      );
      return;
    }

    // 直接調用私有方法發送訊息
    await this.sendProactiveMessage(characterId, settings);
  }

  /**
   * 聊天「+」選單：手動讓角色主動發一條訊息
   * - 不需要開啟定時主動發訊（沒設定就用臨時設定）
   * - 不寫回排程欄位，不會影響 / 開啟定時排程
   * - 發進目前打開的這個聊天
   *
   * 回傳 { ok, reason }：ok=false 時 reason 為 'busy'（該角色正在生成中）或其他原因
   */
  async sendManualProactiveMessage(
    characterId: string,
    chatId?: string,
  ): Promise<{ ok: boolean; reason?: string }> {
    if (this.pendingCharacters.has(characterId)) {
      return { ok: false, reason: 'busy' }
    }

    const stored = this.getSettings(characterId)
    const settings: ProactiveMessageSettings = stored
      ? { ...stored }
      : {
          enabled: false,
          intervalMinutes: 60,
          doNotDisturbEnabled: false,
          doNotDisturbStart: '00:00',
          doNotDisturbEnd: '06:00',
          showNotification: false,
        }

    let beforeCount = 0
    const { getMessageCount } = await import('@/storage/chatMessageStorage')
    if (chatId) beforeCount = await getMessageCount(chatId).catch(() => 0)

    try {
      await this.sendProactiveMessage(characterId, settings, {
        skipScheduleUpdate: true,
        targetChatId: chatId,
      })
    } catch (err) {
      return { ok: false, reason: String(err) }
    }

    if (!chatId) return { ok: true }
    const afterCount = await getMessageCount(chatId).catch(() => beforeCount)
    return afterCount > beforeCount
      ? { ok: true }
      : { ok: false, reason: 'no message appended' }
  }

  /**
   * 封鎖系統專用：觸發角色主動發一條訊息
   * 不依賴 proactiveMessageSettings，即使角色沒開主動訊息也能發
   *
   * 回傳 { ok, reason }：
   * - ok=true 表示 AI 確實在最近的聊天中追加了至少一條訊息
   * - ok=false 表示 sendProactiveMessage 因 silent return（API key 缺、並發、通話中、空回應…）
   *   或內部錯誤而沒寫入訊息；reason 帶上可能原因方便日誌排查
   */
  async sendBlockedProactiveMessage(
    characterId: string,
  ): Promise<{ ok: boolean; reason?: string }> {
    // 使用臨時 settings，不影響正常排程
    const tempSettings: ProactiveMessageSettings = {
      enabled: true,
      intervalMinutes: 15,
      doNotDisturbEnabled: false,
      doNotDisturbStart: '00:00',
      doNotDisturbEnd: '06:00',
      showNotification: true,
    }

    // 先找出該角色最近的單聊（同 sendProactiveMessage 內部邏輯），記下訊息數
    let chatId = ''
    let beforeCount = 0
    try {
      const { db, DB_STORES } = await import('@/db/database')
      const { getMessageCount } = await import('@/storage/chatMessageStorage')
      const allChats = await db.getAll<any>(DB_STORES.CHATS)
      const characterChats = allChats
        .filter((c: any) => c.characterId === characterId && !c.isGroupChat)
        .sort((a: any, b: any) => (b.updatedAt || 0) - (a.updatedAt || 0))
      const targetChat = characterChats[0]
      if (targetChat) {
        chatId = targetChat.id
        beforeCount = await getMessageCount(chatId).catch(() => 0)
      }
    } catch (lookupErr) {
      console.warn('[ProactiveMessage] sendBlockedProactiveMessage: 預檢查找聊天失敗', lookupErr)
    }

    try {
      await this.sendProactiveMessage(characterId, tempSettings)
    } catch (err) {
      return { ok: false, reason: `sendProactiveMessage threw: ${String(err)}` }
    }

    // 對照 messageCount 判斷是否真的追加了訊息
    if (!chatId) {
      // 沒找到既有聊天 → sendProactiveMessage 內部會新建一個 chat，這邊無法精準對照；
      // 退而求其次：再撈一次最新聊天比對
      try {
        const { db, DB_STORES } = await import('@/db/database')
        const { getMessageCount } = await import('@/storage/chatMessageStorage')
        const allChats = await db.getAll<any>(DB_STORES.CHATS)
        const recreated = allChats
          .filter((c: any) => c.characterId === characterId && !c.isGroupChat)
          .sort((a: any, b: any) => (b.updatedAt || 0) - (a.updatedAt || 0))[0]
        if (recreated) {
          const cnt = await getMessageCount(recreated.id).catch(() => 0)
          return cnt > 0 ? { ok: true } : { ok: false, reason: 'no message appended' }
        }
        return { ok: false, reason: 'chat not found after send' }
      } catch (postErr) {
        return { ok: false, reason: `post-check failed: ${String(postErr)}` }
      }
    }

    try {
      const { getMessageCount } = await import('@/storage/chatMessageStorage')
      const afterCount = await getMessageCount(chatId).catch(() => beforeCount)
      if (afterCount > beforeCount) return { ok: true }
      return { ok: false, reason: 'no message appended (silent return inside sendProactiveMessage)' }
    } catch (postErr) {
      return { ok: false, reason: `post-check failed: ${String(postErr)}` }
    }
  }

  /**
   * 角色暫時離開回來後：接著回 user 留下的訊息 / 未接來電
   *
   * 只發進指定的聊天（targetChatId），不寫回排程欄位。
   * 回傳 true 表示確實有追加訊息。
   */
  async sendCharAwayReturnReply(chatId: string): Promise<boolean> {
    return this.sendCharAwayFollowUp(
      chatId,
      '你剛忙完回來，看到對方在你忙的時候留的訊息或未接來電，現在回應對方。',
    )
  }

  /**
   * 角色忙碌時抽空看手機：回 user 留下的訊息 / 未接來電
   *
   * 回傳 true 表示確實有追加訊息。
   */
  async sendCharAwayPeekReply(chatId: string): Promise<boolean> {
    return this.sendCharAwayFollowUp(
      chatId,
      '你還在忙，趁空檔看了手機，看到對方的訊息或未接來電，現在簡短回應對方。',
    )
  }

  /**
   * 看螢幕：用跟主動訊息一樣的方式組好提示詞（人設、世界書、總結、最近聊天…），
   * 最後一則是 instruction；不送 AI、不寫訊息。交給原生那邊附上螢幕截圖再送。
   */
  async buildScreenWatchPrompt(
    chatId: string,
    instruction: string,
  ): Promise<ProactivePromptCapture | null> {
    const characterId = await this.characterIdOfChat(chatId);
    if (!characterId) return null;
    let capture: ProactivePromptCapture | null = null;
    await this.sendProactiveMessage(characterId, this.eventTriggeredSettings(false), {
      skipScheduleUpdate: true,
      targetChatId: chatId,
      customTopicInstruction: instruction,
      buildOnly: (c) => {
        capture = c;
      },
    });
    return capture;
  }

  /**
   * 雲端推送：照本機主動訊息組好整份請求（人設、世界書、提示詞預設、總結設定的輪數和總結數都一樣），
   * 交給 Worker 在 App 關著時送出。會變的時間和「已連發幾次」先放記號，Worker 生成當下填。
   */
  async buildCloudPushRequest(characterId: string): Promise<CloudPushPromptRequest | null> {
    let capture: ProactivePromptCapture | null = null;
    await this.sendProactiveMessage(characterId, this.eventTriggeredSettings(false), {
      skipScheduleUpdate: true,
      cloudPushBuild: true,
      buildOnly: (c) => {
        capture = c;
      },
    });
    const built = capture as ProactivePromptCapture | null;
    if (!built?.cloudMeta) return null;
    const { OpenAICompatibleClient } = await import("@/api/OpenAICompatible");
    // 雲端直接打 API，不走 App 的 CORS 代理
    const client = new OpenAICompatibleClient({ ...built.api, directConnect: true });
    const pending = client.buildPendingRequest({
      messages: built.messages,
      settings: built.generation,
      adjustLastMessageRole: true,
    });
    return {
      chatId: built.chatId,
      format: pending.format,
      url: pending.url,
      headers: pending.headers,
      body: pending.body,
      meta: built.cloudMeta,
    };
  }

  /**
   * 雲端推送：Worker 在 App 關著時生成的回覆，拉回來後照一般主動訊息的流程寫進聊天
   * （解析 <msg>、心聲、噗浪、行事曆、未讀數都一樣），不再送 AI。寫進去了才回 true。
   */
  async deliverCloudPushReply(characterId: string, aiContent: string, at: number): Promise<boolean> {
    if (!aiContent.trim()) return false;
    const { db, DB_STORES } = await import("@/db/database");
    const { getMessageCount } = await import("@/storage/chatMessageStorage");
    const chats = (await db.getAll<any>(DB_STORES.CHATS))
      .filter((c) => c.characterId === characterId && !c.isGroupChat && !c.archivedAt)
      .sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
    const chatId = chats[0]?.id;
    if (!chatId) return false;
    const beforeCount = await getMessageCount(chatId).catch(() => 0);
    await this.sendProactiveMessage(characterId, this.eventTriggeredSettings(false), {
      skipScheduleUpdate: true,
      targetChatId: chatId,
      precomputedAiContent: aiContent,
      messageTime: at,
    });
    const afterCount = await getMessageCount(chatId).catch(() => beforeCount);
    return afterCount > beforeCount;
  }

  /**
   * 看螢幕：iOS 擴充元件在背景生成好的回覆，回到 App 時照一般主動訊息的流程寫進聊天
   * （解析 <msg>、噗浪、行事曆、未讀數都一樣），不再送 AI。
   */
  async deliverScreenWatchReply(chatId: string, aiContent: string, at: number): Promise<boolean> {
    const characterId = await this.characterIdOfChat(chatId);
    if (!characterId || !aiContent.trim()) return false;
    const { getMessageCount } = await import("@/storage/chatMessageStorage");
    const beforeCount = await getMessageCount(chatId).catch(() => 0);
    await this.sendProactiveMessage(characterId, this.eventTriggeredSettings(false), {
      skipScheduleUpdate: true,
      targetChatId: chatId,
      precomputedAiContent: aiContent,
      messageTime: at,
    });
    const afterCount = await getMessageCount(chatId).catch(() => beforeCount);
    return afterCount > beforeCount;
  }

  private async characterIdOfChat(chatId: string): Promise<string | null> {
    try {
      const { db, DB_STORES } = await import("@/db/database");
      const chat = await db.get<any>(DB_STORES.CHATS, chatId);
      return chat?.characterId && !chat.isGroupChat ? chat.characterId : null;
    } catch (err) {
      console.warn("[ProactiveMessage] 讀取聊天失敗", err);
      return null;
    }
  }

  /** 事件觸發用的臨時設定，不影響正常排程 */
  private eventTriggeredSettings(showNotification: boolean): ProactiveMessageSettings {
    return {
      enabled: true,
      intervalMinutes: 15,
      doNotDisturbEnabled: false,
      doNotDisturbStart: "00:00",
      doNotDisturbEnd: "06:00",
      showNotification,
    };
  }

  private async sendCharAwayFollowUp(chatId: string, instruction: string): Promise<boolean> {
    // 使用臨時 settings，不影響正常排程
    const tempSettings: ProactiveMessageSettings = {
      enabled: true,
      intervalMinutes: 15,
      doNotDisturbEnabled: false,
      doNotDisturbStart: '00:00',
      doNotDisturbEnd: '06:00',
      showNotification: true,
    }

    let characterId = ''
    let beforeCount = 0
    try {
      const { db, DB_STORES } = await import('@/db/database')
      const { getMessageCount } = await import('@/storage/chatMessageStorage')
      const chat = await db.get<any>(DB_STORES.CHATS, chatId)
      if (!chat?.characterId) return false
      characterId = chat.characterId
      beforeCount = await getMessageCount(chatId).catch(() => 0)
    } catch (lookupErr) {
      console.warn('[ProactiveMessage] sendCharAwayFollowUp: 讀取聊天失敗', lookupErr)
      return false
    }

    try {
      await this.sendProactiveMessage(characterId, tempSettings, {
        skipScheduleUpdate: true,
        targetChatId: chatId,
        customTopicInstruction: instruction,
      })
    } catch (err) {
      console.warn('[ProactiveMessage] sendCharAwayFollowUp: 發送失敗', err)
      return false
    }

    try {
      const { getMessageCount } = await import('@/storage/chatMessageStorage')
      const afterCount = await getMessageCount(chatId).catch(() => beforeCount)
      return afterCount > beforeCount
    } catch (postErr) {
      console.warn('[ProactiveMessage] sendCharAwayFollowUp: 對照訊息數失敗', postErr)
      return false
    }
  }

  /**
   * 遊戲遊玩偵測器專用：user 在某遊戲畫面停留滿時間後，
   * 由「最近一次有對話的非群組聊天角色」主動發訊關心遊戲。
   *
   * 不沿用封鎖 / 夜間免打擾 / 通話中 / 活躍 chat 等檢查；
   * 直接照常觸發 sendProactiveMessage（只保留 pendingCharacters 防同角色併發）。
   *
   * @param gameId 遊戲 ID（如 '2048' / 'snake' / 'fishing' ...）
   */
  async sendGamePlayingProactiveMessage(gameId: string) {
    try {
      const { db, DB_STORES } = await import("@/db/database");
      const allChats = await db.getAll<any>(DB_STORES.CHATS);

      // 取最近一次有對話的聊天（包含群聊與單聊，依 updatedAt 排序）
      // 注意：
      // - 普通群聊必須有 groupMetadata.members
      // - 多人卡群聊（isMultiCharCard）成員存在 multiCharMembers，不在 members
      // - 單聊必須有 characterId
      const candidate = allChats
        .filter((c: any) => {
          if (!c || c.archivedAt) return false;
          if (c.isGroupChat) {
            const gm = c.groupMetadata;
            if (!gm) return false;
            if (gm.isMultiCharCard) {
              return (
                Array.isArray(gm.multiCharMembers) &&
                gm.multiCharMembers.length > 0
              );
            }
            return Array.isArray(gm.members) && gm.members.length > 0;
          }
          return typeof c.characterId === "string" && c.characterId.length > 0;
        })
        .sort((a: any, b: any) => (b.updatedAt || 0) - (a.updatedAt || 0))[0];

      if (!candidate) {
        console.log(
          "[ProactiveMessage] sendGamePlayingProactiveMessage: 沒有可用的聊天，跳過",
        );
        return;
      }

      // 中文遊戲名稱對照
      const gameNameMap: Record<string, string> = {
        "2048": "2048",
        snake: "貪吃蛇",
        sudoku: "數獨",
        tetris: "俄羅斯方塊",
        fishing: "釣魚",
        dishwashing: "洗碗",
        gambling: "骰子（賭博）",
        merit: "修行（敲木魚／盤佛珠）",
        "food-roulette": "轉轉飯堂",
      };
      const gameName = gameNameMap[gameId] || gameId;

      // 群聊路徑
      if (candidate.isGroupChat) {
        console.log(
          `[ProactiveMessage] sendGamePlayingProactiveMessage 觸發群聊：chatId=${candidate.id}，遊戲=${gameName}`,
        );
        await this._sendGroupChatGamePlayingMessage(candidate, gameName);
        return;
      }

      // 單聊路徑
      const characterId = candidate.characterId as string;
      const characterStore = useCharactersStore();
      if (
        !characterStore.characters ||
        !characterStore.characters.find((c) => c.id === characterId)
      ) {
        console.log(
          `[ProactiveMessage] sendGamePlayingProactiveMessage: 角色 ${characterId} 不存在，跳過`,
        );
        return;
      }

      // 話題引導只負責「請主動發起對話」這個觸發動機；
      // user 在玩什麼遊戲的具體上下文由 PromptBuilder 的 gamePlayingStatus marker 注入。
      const customTopicInstruction = `<request>【話題引導】請主動傳訊息給用戶，根據系統提示中的當前狀態自然地發起對話，就像你剛好想到一樣，符合你的人設與性格。</request>`;

      const tempSettings: ProactiveMessageSettings = {
        enabled: true,
        intervalMinutes: 15,
        doNotDisturbEnabled: false,
        doNotDisturbStart: "00:00",
        doNotDisturbEnd: "06:00",
        showNotification: true,
      };

      console.log(
        `[ProactiveMessage] sendGamePlayingProactiveMessage 觸發單聊：角色=${characterId}，遊戲=${gameName}`,
      );

      await this.sendProactiveMessage(characterId, tempSettings, {
        customTopicInstruction,
        skipScheduleUpdate: true,
        gamePlayingContext: { gameName },
      });
    } catch (err) {
      console.error(
        "[ProactiveMessage] sendGamePlayingProactiveMessage 失敗:",
        err,
      );
    }
  }

  /**
   * 群聊版本的「在玩遊戲」主動關心訊息
   * 簡化版：只處理一般文字訊息（含 sticker / voice），不處理 group-action / dm / 來電請求等複雜標籤
   */
  private async _sendGroupChatGamePlayingMessage(
    groupChat: any,
    gameName: string,
  ): Promise<void> {
    const lockKey = `group:${groupChat.id}`;
    if (this.pendingCharacters.has(lockKey)) {
      console.log(
        "[ProactiveMessage] _sendGroupChatGamePlayingMessage: 群聊已在處理中，跳過",
      );
      return;
    }
    this.pendingCharacters.add(lockKey);

    try {
      const characterStore = useCharactersStore();
      const groupMetadata = groupChat.groupMetadata;
      if (!groupMetadata) {
        console.warn(
          "[ProactiveMessage] _sendGroupChatGamePlayingMessage: 缺少 groupMetadata，跳過",
          { chatId: groupChat.id, name: groupChat.name },
        );
        return;
      }

      const isMultiCharCard = !!groupMetadata.isMultiCharCard;

      // ===== 確認成員存在 =====
      if (isMultiCharCard) {
        if (
          !Array.isArray(groupMetadata.multiCharMembers) ||
          groupMetadata.multiCharMembers.length === 0
        ) {
          console.warn(
            "[ProactiveMessage] _sendGroupChatGamePlayingMessage: 多人卡群聊沒有 multiCharMembers，跳過",
            { chatId: groupChat.id, name: groupChat.name },
          );
          return;
        }
      } else {
        if (
          !Array.isArray(groupMetadata.members) ||
          groupMetadata.members.length === 0
        ) {
          console.warn(
            "[ProactiveMessage] _sendGroupChatGamePlayingMessage: 普通群聊沒有 members，跳過",
            { chatId: groupChat.id, name: groupChat.name },
          );
          return;
        }
      }

      // ===== 解析 lead character 與 groupMembers =====
      // 普通群聊：用第一個非禁言成員當作 PromptBuilder 的 character；groupMembers 由真實角色組成
      // 多人卡：用 chat.characterId（宿主卡）當作 character；groupMembers 不傳，PromptBuilder 走 multiCharMembers 路徑
      let leadCharacter: any = null;
      let groupMembers: any[] | undefined;

      if (isMultiCharCard) {
        const hostId = groupChat.characterId;
        leadCharacter = characterStore.characters.find(
          (c) => c.id === hostId,
        );
        if (!leadCharacter) {
          console.warn(
            "[ProactiveMessage] _sendGroupChatGamePlayingMessage: 多人卡找不到宿主角色（chat.characterId）",
            { chatId: groupChat.id, hostCharacterId: hostId },
          );
          return;
        }
        groupMembers = undefined; // 多人卡走 multiCharMembers 路徑
      } else {
        // 虛擬成員（手動 / persona / 引入）也是群成員，人設存在成員身上
        groupMembers = (groupMetadata.members as GroupMember[]).map((m) =>
          toPromptGroupMember(m, characterStore.characters),
        );

        // 組 prompt 用的角色卡：優先挑沒被禁言、角色卡還在的成員
        const realMembers = (groupMetadata.members as GroupMember[]).filter(
          (m) =>
            !m.isVirtual &&
            characterStore.characters.some((c) => c.id === m.characterId),
        );
        const leadMember =
          realMembers.find((m) => !m.isMuted) || realMembers[0];
        leadCharacter = leadMember
          ? characterStore.characters.find(
              (c) => c.id === leadMember.characterId,
            )
          : undefined;
        if (!leadCharacter) {
          console.warn(
            "[ProactiveMessage] _sendGroupChatGamePlayingMessage: 找不到 leadCharacter",
          );
          return;
        }
      }

      // 載入歷史訊息
      const existingMessages = await loadMessages(groupChat.id);

      // 話題引導訊息
      const topicInstruction = `<request>【話題引導】用戶現在正在玩小遊戲。請從群聊成員中挑選 1-2 個合適的角色（非禁言）主動傳訊息給用戶，根據系統提示中的「在玩遊戲狀態」自然地問候並可選擇分享自己的遊戲經驗，符合各自人設。請使用 <msg name="角色名">內容</msg> 格式。</request>`;
      const topicMessage = {
        id: crypto.randomUUID(),
        sender: "user" as const,
        name: "System",
        content: topicInstruction,
        is_user: true,
        status: "sent" as const,
        createdAt: Date.now(),
        updatedAt: Date.now(),
      };
      const messagesWithTopic = [...existingMessages, topicMessage];

      // ===== 準備依賴 =====
      const { useSettingsStore } = await import("@/stores/settings");
      const { useUserStore } = await import("@/stores/user");
      const { usePromptManagerStore } = await import("@/stores/promptManager");
      const settingsStore = useSettingsStore();
      const userStore = useUserStore();
      const promptManagerStore = usePromptManagerStore();
      await promptManagerStore.loadConfig();

      const taskConfig = settingsStore.getAPIForTask("chat");
      if (!taskConfig.api.apiKey) {
        console.warn("[ProactiveMessage] API Key not configured");
        return;
      }

      const currentPersona = userStore.currentPersona;
      // 普通群：還在群裡、角色卡還在的成員；多人卡：卡本身
      const lorebookCharacters = groupMetadata.isMultiCharCard
        ? [leadCharacter]
        : (groupMetadata.members as GroupMember[])
            .filter((m) => !m.isVirtual)
            .map((m) => characterStore.characters.find((c) => c.id === m.characterId))
            .filter((c): c is StoredCharacter => !!c);
      const characterLorebooks = await collectPromptLorebooks(
        lorebookCharacters,
        groupMetadata.lorebookIds ?? [],
      );
      const regexContext = await loadPromptRegexContext(
        [leadCharacter],
        {
          characterName: leadCharacter.data.name,
          userName: currentPersona?.name || "User",
        },
        groupChat.disabledRegexIds,
      );

      const chatSettings = {
        maxContextLength: taskConfig.generation.maxContextLength,
        maxResponseLength: taskConfig.generation.maxTokens,
        temperature: taskConfig.generation.temperature,
        topP: taskConfig.generation.topP,
        frequencyPenalty: taskConfig.generation.frequencyPenalty,
        presencePenalty: taskConfig.generation.presencePenalty,
        repetitionPenalty: 1.0,
        stopSequences: [],
        streaming: false, // 群聊主動關心使用非串流，簡化處理
        useStreamingWindow: false,
        ...pickGenerationToggles(taskConfig.generation),
      };

      const { PromptBuilder } = await import("@/engine/prompt/PromptBuilder");
      const { useChatVariablesStore } = await import("@/stores/chatVariables");
      const groupChatOverrides = useChatVariablesStore().presetForChat(groupChat.id, groupChat);
      const promptBuilder = new PromptBuilder({
        character: leadCharacter,
        lorebooks: applyWorldInfoRegexToLorebooks(characterLorebooks, regexContext),
        // 「僅提示詞」正則套用到歷史訊息；話題引導是給 AI 的指示，不套用
        messages: applyPromptRegexToHistory(
          messagesWithTopic,
          (m) => (m === topicMessage ? null : chatMessageRole(m)),
          regexContext,
        ),
        settings: chatSettings,
        userName: currentPersona?.name || "User",
        userPersona: currentPersona?.description,
        userSecrets: currentPersona?.secrets,
        powerDynamic: currentPersona?.powerDynamic,
        promptManagerConfig: promptManagerStore.config,
        chatPromptToggles: groupChatOverrides.chatPromptToggles,
        chatLocalPrompts: groupChatOverrides.chatLocalPrompts,
        enableRealTimeAwareness: groupChat.enableRealTimeAwareness !== false,
        fakeTimeOverride:
          (groupChat.fakeTimeMode ?? "real") !== "real"
            ? computeChatNow(groupChat)
            : undefined,
        fakeTimeMode: groupChat.fakeTimeMode ?? "real",
        groupChatMode: true,
        groupMembers,
        groupName: groupMetadata.groupName,
        socialPosts: await getSocialPostsForPrompt(
          groupMembers ? groupMembers.map((m) => m.characterId) : [leadCharacter.id],
        ),
        isMultiCharCard: !!groupMetadata.isMultiCharCard,
        multiCharMembers: groupMetadata.isMultiCharCard
          ? (groupMetadata.multiCharMembers as MultiCharMember[]).map((m) =>
              withLiveSubCharSnapshot(m, characterStore.characters),
            )
          : undefined,
        gamePlayingContext: { gameName },
      });

      const promptData = await promptBuilder.build();

      const { OpenAICompatibleClient } = await import("@/api/OpenAICompatible");
      const client = new OpenAICompatibleClient(taskConfig.api);
      const result = await client.generate({
        messages: promptData.messages,
        settings: chatSettings,
        apiSettings: taskConfig.api,
        adjustLastMessageRole: true,
      });
      const aiContent = result?.content || "";
      if (!aiContent) {
        console.warn(
          "[ProactiveMessage] _sendGroupChatGamePlayingMessage: AI 回覆為空，跳過",
        );
        return;
      }

      // 解析群聊回覆
      const { parseGroupChatResponse } = await import(
        "@/services/ResponseParser"
      );
      const parsed = parseGroupChatResponse(aiContent, {
        disabledRegexIds: groupChat.disabledRegexIds,
      });
      if (!parsed.messages.length) {
        console.warn(
          "[ProactiveMessage] _sendGroupChatGamePlayingMessage: 解析後沒有訊息，跳過",
        );
        return;
      }

      // 名稱 → characterId 解析（容錯：比對暱稱 / 本名 / 群暱稱）
      // 多人卡：用 multiCharMembers 的 multi_xxx ID 與 name 比對
      // 普通群聊：用 groupMembers 的 nickname / name / originalName 比對
      function resolveSenderId(senderName: string): {
        characterId?: string;
        canonicalName: string;
      } {
        const lower = (senderName || "").trim().toLowerCase();
        if (isMultiCharCard) {
          for (const sub of groupMetadata.multiCharMembers || []) {
            if ((sub.name || "").toLowerCase() === lower) {
              return { characterId: sub.id, canonicalName: sub.name };
            }
          }
          return { canonicalName: senderName };
        }
        for (const m of groupMembers || []) {
          const aliases = [m.nickname, m.name, m.originalName].filter(
            Boolean,
          ) as string[];
          if (aliases.some((a) => a.toLowerCase() === lower)) {
            return { characterId: m.characterId, canonicalName: m.name };
          }
        }
        return { canonicalName: senderName };
      }

      const now = Date.now();
      const newMessages: any[] = [];
      let textCount = 0;
      let skipCount = 0;
      for (let i = 0; i < parsed.messages.length; i++) {
        const pm: any = parsed.messages[i];
        // 簡化版：跳過複雜標籤（group-action / dm / 來電 / recall / 紅包認領）
        if (
          pm.isGroupAction ||
          pm.isPrivateMessage ||
          pm.isGroupCallRequest ||
          pm.isGroupCallResponse ||
          pm.isRecall ||
          pm.isRedpacketClaim ||
          pm.isDiceRoll
        ) {
          skipCount++;
          continue;
        }
        const { characterId: senderCharId, canonicalName } = resolveSenderId(
          pm.senderName || "",
        );
        // 被禁言的成員不能發言
        if (
          senderCharId &&
          groupMembers?.some((m) => m.characterId === senderCharId && m.isMuted)
        ) {
          skipCount++;
          continue;
        }
        const baseMsg: any = {
          id: crypto.randomUUID(),
          sender: "assistant" as const,
          name: canonicalName,
          content: pm.content || "",
          is_user: false,
          status: "sent" as const,
          createdAt: now + i,
          updatedAt: now + i,
          senderCharacterId: senderCharId,
          senderCharacterName: canonicalName,
          ...(pm.thought && { thought: pm.thought }),
          ...(pm.isVoice && { isVoice: true, voiceContent: pm.voiceContent }),
          ...(pm.isStickerMsg && {
            isStickerMsg: true,
            stickerMeaning: pm.stickerMeaning,
          }),
          ...(pm.isAiImage && {
            isAiImage: true,
            imageDescription: pm.imageDescription,
            imagePrompt: pm.imagePrompt,
            imageNegativePrompt: pm.imageNegativePrompt,
            messageType: "descriptive-image" as const,
            imageCaption: pm.imageDescription,
          }),
        };
        newMessages.push(baseMsg);
        textCount++;
      }

      if (skipCount > 0) {
        console.log(
          `[ProactiveMessage] _sendGroupChatGamePlayingMessage: 跳過 ${skipCount} 個複雜標籤訊息（簡化版不處理）`,
        );
      }
      if (newMessages.length === 0) {
        console.warn(
          "[ProactiveMessage] _sendGroupChatGamePlayingMessage: 沒有可儲存的純文字訊息",
        );
        return;
      }

      for (const m of newMessages) {
        m.storyTime = computeChatNow(groupChat, new Date(m.createdAt)).getTime();
      }
      await appendMessages(groupChat.id, newMessages);
      await refreshChatDerivedMetadata(groupChat.id);
      await incrementLocalChatUnreadCount(groupChat.id, newMessages.length);
      this._emitChatUpdated(groupChat.id);

      // 發通知（用第一條訊息）
      try {
        const { useNotificationStore } = await import(
          "@/stores/notification"
        );
        const notificationStore = useNotificationStore();
        const first = newMessages[0];
        const groupName = groupMetadata.groupName || "群聊";
        notificationStore.notifyChatMessage(
          `${first.name}（${groupName}）`,
          first.content || "",
          groupChat.id,
          first.senderCharacterId || "",
          undefined,
        );
      } catch (notifErr) {
        console.warn(
          "[ProactiveMessage] _sendGroupChatGamePlayingMessage: 通知發送失敗（非致命）:",
          notifErr,
        );
      }

      console.log(
        `[ProactiveMessage] _sendGroupChatGamePlayingMessage: 已寫入 ${textCount} 條訊息到群聊 ${groupChat.id}`,
      );
    } catch (err) {
      console.error(
        "[ProactiveMessage] _sendGroupChatGamePlayingMessage 失敗:",
        err,
      );
    } finally {
      this.pendingCharacters.delete(lockKey);
    }
  }

  /**
   * 發送主動訊息
   * @param characterId 角色 ID
   * @param settings 主動發訊設定（可為臨時設定）
   * @param options.customTopicInstruction 覆蓋預設的話題引導 instruction
   * @param options.skipScheduleUpdate 跳過 nextScheduledTime / lastSentTime 寫回（事件型觸發用）
   */
  private async sendProactiveMessage(
    characterId: string,
    settings: ProactiveMessageSettings,
    options?: {
      customTopicInstruction?: string;
      skipScheduleUpdate?: boolean;
      gamePlayingContext?: { gameName: string };
      /** 指定要發進哪個聊天（預設該角色最近的單聊） */
      targetChatId?: string;
      /** 看螢幕：只組好提示詞交給呼叫方，不送 AI、不寫訊息 */
      buildOnly?: (capture: ProactivePromptCapture) => void;
      /** 看螢幕：回覆已經在別處（iOS 擴充元件）生成好，不再組提示詞、不送 AI，直接照一般流程寫進聊天 */
      precomputedAiContent?: string;
      /** 訊息時間（預設現在）；看螢幕的回覆用擴充元件生成當下的時間 */
      messageTime?: number;
      /** 雲端推送組提示詞：時間和「已連發幾次」放記號，由 Worker 生成當下填（搭配 buildOnly） */
      cloudPushBuild?: boolean;
    },
  ) {
    // 標記該角色正在處理中，防止 setInterval 重複觸發
    this.pendingCharacters.add(characterId);
    try {
      console.log(
        `[ProactiveMessage] Sending message for character: ${characterId}`,
      );

      // 該角色正在與用戶通話中 → 本次跳過（掛斷後下一輪自然恢復）
      // 避免出現「邊通話邊傳『原本想聽妳聲音，結果你在通話中』」這種尷尬情境
      try {
        const { usePhoneCallStore } = await import("@/stores/phoneCall");
        const phoneCallStore = usePhoneCallStore();
        if (
          phoneCallStore.isActive &&
          phoneCallStore.activeCall?.characterId === characterId
        ) {
          console.log(
            `[ProactiveMessage] 角色 ${characterId} 正在通話中，跳過本次主動訊息`,
          );
          return;
        }
      } catch {
        // phoneCallStore 尚未初始化（例如 app 剛啟動），忽略並繼續
      }

      const characterStore = useCharactersStore();

      // 確保 store 已載入
      if (!characterStore.characters) {
        console.warn("[ProactiveMessage] Characters not loaded yet");
        return;
      }

      const character = characterStore.characters.find(
        (c) => c.id === characterId,
      );
      if (!character) {
        console.warn("[ProactiveMessage] Character not found:", characterId);
        return;
      }

      // 先更新 nextScheduledTime，防止頁面重載後因時間已過期而重複發送
      // 事件型觸發（skipScheduleUpdate）不寫入排程欄位，避免覆蓋 user 真實設定
      if (!options?.skipScheduleUpdate) {
        const earlyNextTime = Date.now() + settings.intervalMinutes * 60 * 1000;
        await characterStore.updateCharacter(characterId, {
          proactiveMessageSettings: {
            ...settings,
            nextScheduledTime: earlyNextTime,
          },
        });
        console.log(
          `[ProactiveMessage] Pre-set nextScheduledTime to ${new Date(earlyNextTime).toLocaleString()} to prevent duplicate sends`,
        );
      }

      // 動態導入 db 和相關類型
      const { db, DB_STORES } = await import("@/db/database");

      // 找到該角色最近的聊天
      const allChats = await db.getAll<any>(DB_STORES.CHATS);
      const directChats = allChats.filter(
        (c) => c.characterId === characterId && !c.isGroupChat,
      );
      // 歸檔的聊天完全安靜；整個角色都歸檔了就不發，也不另開新聊天
      const characterChats = directChats
        .filter((c) => !c.archivedAt)
        .sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
      const targetArchived =
        !!options?.targetChatId &&
        directChats.some((c) => c.id === options.targetChatId && c.archivedAt);
      if (targetArchived || (directChats.length > 0 && characterChats.length === 0)) {
        console.log(`[ProactiveMessage] 角色 ${characterId} 的聊天已歸檔，跳過主動發訊`);
        return;
      }

      let chat = options?.targetChatId
        ? characterChats.find((c) => c.id === options.targetChatId) ||
          characterChats[0]
        : characterChats[0];

      if (!chat) {
        // 如果沒有聊天，創建一個新的
        const charName = character.nickname || character.data.name;
        chat = {
          id: `chat_${Date.now()}`,
          name: `與 ${charName} 的對話`,
          characterId,
          messages: [],
          metadata: {},
          createdAt: Date.now(),
          updatedAt: Date.now(),
        };
        await db.put(DB_STORES.CHATS, JSON.parse(JSON.stringify(chat)));
        console.log(
          `[ProactiveMessage] Created new chat for character: ${characterId}`,
        );
      }

      // 使用話題引導功能，讓角色主動發起對話
      const topicInstruction =
        options?.customTopicInstruction ||
        `<request>【話題引導】請主動向用戶發起對話。根據你們之前的對話歷史（如果有的話），用自然、符合你性格的方式提起一個話題，就像是你自己想到的一樣。如果沒有對話歷史，可以問候用戶或分享你最近的想法，如果在深夜可以預設用戶已經入睡了，但你想分享事情。如果此刻比起直接傳訊息，更像是會發一則噗浪的心情（自言自語、分享日常、想讓用戶看到卻不想直說），也可以順手發噗，甚至只發噗不傳訊息。</request>`;

      // v24：從 chatMessages 表載入訊息（不再用 chat.messages）
      const existingMessages = await loadMessages(chat.id);

      // user 沒回之後角色連發的主動訊息：只留最近幾次（不然模型會照著自己上一則再寫一次，
      // user 真正說過的話也會被擠出視窗），並提醒這次別重複。生成失敗的錯誤氣泡不送。
      const unreplied = trimUnrepliedProactiveTail(
        existingMessages.filter(
          (m) =>
            !(
              m.sender === "assistant" &&
              typeof m.content === "string" &&
              m.content.startsWith(GENERATION_ERROR_PREFIX)
            ),
        ),
      );
      const unrepliedNote = buildUnrepliedProactiveNote({
        userName:
          (await import("@/stores/user")).useUserStore().currentPersona?.name || "User",
        unrepliedBatches: unreplied.unrepliedBatches,
        droppedCount: unreplied.droppedCount,
        lastUserAt: unreplied.lastUserAt,
      });
      if (unreplied.unrepliedBatches > 0) {
        console.log(
          `[ProactiveMessage] 沒回的主動訊息 ${unreplied.unrepliedBatches} 次，省略 ${unreplied.droppedCount} 則`,
        );
      }

      // 添加話題引導訊息（臨時，用於生成後會移除）
      // 雲端推送：結尾放記號，Worker 生成當下換成「已連發幾次、別重複」的提醒；
      // 不帶時間（createdAt 0），不然會被標上同步當下的時間
      const cloudPushBuild = options?.cloudPushBuild === true;
      const topicCreatedAt = cloudPushBuild ? 0 : Date.now();
      const topicMessage = {
        id: crypto.randomUUID(),
        sender: "user" as const,
        name: "System",
        content: cloudPushBuild
          ? `${topicInstruction}${CLOUD_PUSH_MARKERS.note}`
          : unrepliedNote
            ? `${topicInstruction}\n<request>${unrepliedNote}</request>`
            : topicInstruction,
        is_user: true,
        status: "sent" as const,
        createdAt: topicCreatedAt,
        updatedAt: topicCreatedAt,
      };

      // 暫時把 topicMessage 加入記憶體列表以便構建 prompt（不寫入 IDB）
      const messagesWithTopic = [...unreplied.messages, topicMessage];

      // 觸發 AI 生成回應
      const { useSettingsStore } = await import("@/stores/settings");
      const { useAIGenerationStore } = await import("@/stores/aiGeneration");
      const settingsStore = useSettingsStore();
      const aiGenerationStore = useAIGenerationStore();

      // 獲取 API 配置
      const taskConfig = settingsStore.getAPIForTask("chat");
      if (!taskConfig.api.apiKey) {
        console.warn("[ProactiveMessage] API Key not configured");
        return;
      }

      // 開始生成任務（註冊到全局狀態）；只組提示詞時不用
      const generationResult = options?.buildOnly
        ? { success: true as const, error: undefined }
        : aiGenerationStore.startGeneration(
            chat.id,
            "chat",
            {
              characterName: character.nickname || character.data.name,
              characterAvatar: character.avatar,
            },
          );

      if (!generationResult.success) {
        console.warn(
          "[ProactiveMessage] Cannot start generation:",
          generationResult.error,
        );
        // 話題引導訊息只在記憶體中，無需清理
        return;
      }

      // 構建提示詞
      const { PromptBuilder } = await import("@/engine/prompt/PromptBuilder");
      const { useUserStore } = await import("@/stores/user");
      const { usePromptManagerStore } = await import("@/stores/promptManager");

      const userStore = useUserStore();
      const promptManagerStore = usePromptManagerStore();

      // 載入提示詞管理器配置（確保使用用戶自訂的提示詞順序和定義）
      await promptManagerStore.loadConfig();

      // 獲取當前用戶 persona
      const currentPersona = userStore.currentPersona;

      // 獲取角色關聯的世界書（綁定＋全域，跟聊天一樣）
      const characterLorebooks = await collectPromptLorebooks([character]);
      const regexContext = await loadPromptRegexContext(
        [character],
        {
          characterName: character.data.name,
          userName: currentPersona?.name || "User",
        },
        chat.disabledRegexIds,
      );

      // ===== 載入 AI 記憶管理設定（總結設定） =====
      const { createDefaultSummarySettings } = await import("@/types/chat");
      const summarySettings = chat.summarySettings
        ? { ...chat.summarySettings }
        : createDefaultSummarySettings();

      // ===== 根據設定限制讀取的消息數量 =====
      const allMessages = messagesWithTopic;
      const actualCount = summarySettings.actualMessageCount;
      const actualMode = summarySettings.actualMessageMode;
      let messagesToUse: typeof allMessages;

      if (actualMode === "turn") {
        // 按輪次讀取，跟聊天頁同一套規則：一輪 = user 發言 + 角色整段回覆（連著的氣泡只算一輪）。
        // 以前每個角色氣泡各算一輪，主動訊息一次三四個氣泡，幾次沒回就把 user 的話全擠出去了。
        const wrapped = allMessages.map((m) => ({
          role: m.sender === "user" ? "user" : m.sender === "assistant" ? "ai" : "system",
          m,
        }));
        messagesToUse = sliceMessagesByTurns(wrapped, actualCount).map((w) => w.m);
      } else {
        // 按消息數讀取
        messagesToUse = allMessages.slice(-actualCount);
      }

      console.log(
        `[ProactiveMessage] Messages: total=${allMessages.length}, using=${messagesToUse.length} (mode=${actualMode}, count=${actualCount})`,
      );

      // ===== 載入總結數據 =====
      let summariesToSend: Array<{
        id: string;
        content: string;
        createdAt: number;
        coveredUntil?: number;
        isImportant?: boolean;
      }> = [];
      try {
        const allSummaries = await db.getAll<{
          id: string;
          chatId: string;
          characterId: string;
          content: string;
          createdAt: number;
          messageCount: number;
          isImportant?: boolean;
          isManual?: boolean;
          isMeta?: boolean;
          mergedInto?: string;
          coveredUntil?: number;
        }>(DB_STORES.SUMMARIES);

        const chatSummaries = allSummaries.filter((s) => s.chatId === chat.id);

        summariesToSend = selectSummariesForPrompt(
          chatSummaries,
          resolveSummaryReadCount(summarySettings),
        ).map((s) => ({
          id: s.id,
          content: s.content,
          createdAt: s.createdAt,
          coveredUntil: s.coveredUntil,
          isImportant: s.isImportant,
        }));
        console.log(
          `[ProactiveMessage] Summaries: total=${chatSummaries.length}, sending=${summariesToSend.length}`,
        );
      } catch (e) {
        console.error("[ProactiveMessage] Failed to load summaries:", e);
      }

      // ===== 載入重要事件 =====
      let eventsToSend: Array<{
        id: string;
        content: string;
        category?: string;
        priority?: number;
      }> = [];
      try {
        const eventsLog = await db.get<ImportantEventsLog>(
          DB_STORES.IMPORTANT_EVENTS,
          chat.id,
        );

        if (
          eventsLog &&
          eventsLog.settings?.enabled &&
          eventsLog.events?.length > 0
        ) {
          // 常駐的每次都帶；其他看最近聊到什麼
          eventsToSend = selectImportantEventsForPrompt(eventsLog.events, {
            mode: eventsLog.settings.injectMode,
            limit: eventsLog.settings.maxEvents ?? 50,
            scanText: buildEventScanText(messagesToUse),
          });
        }
        console.log(
          `[ProactiveMessage] Important events: sending=${eventsToSend.length}`,
        );
      } catch (e) {
        console.error("[ProactiveMessage] Failed to load important events:", e);
      }

      // 使用全局生成參數
      const chatSettings = {
        maxContextLength: taskConfig.generation.maxContextLength,
        maxResponseLength: taskConfig.generation.maxTokens,
        temperature: taskConfig.generation.temperature,
        topP: taskConfig.generation.topP,
        frequencyPenalty: taskConfig.generation.frequencyPenalty,
        presencePenalty: taskConfig.generation.presencePenalty,
        repetitionPenalty: 1.0,
        stopSequences: [],
        streaming: taskConfig.generation.streamingEnabled,
        useStreamingWindow: taskConfig.generation.useStreamingWindow,
        ...pickGenerationToggles(taskConfig.generation),
      };

      // 進行中通話狀態（若當前 user 正在和別的角色通話，讓本角色知道 user 忙線）
      // 注意：若通話對象 === 當前角色，上面已經 return，所以這裡進到的都是「別人正在通話」
      let ongoingCallContext:
        | { withCurrentCharacter: boolean; durationSeconds: number; isVideo?: boolean }
        | undefined;
      try {
        const { usePhoneCallStore } = await import("@/stores/phoneCall");
        const phoneCallStore = usePhoneCallStore();
        if (phoneCallStore.isActive && phoneCallStore.activeCall) {
          ongoingCallContext = {
            withCurrentCharacter: false,
            durationSeconds: phoneCallStore.callDuration,
            isVideo: phoneCallStore.isVideoCallActive,
          };
        }
      } catch {
        // 忽略
      }

      const { useChatVariablesStore: useChatVariablesStore1v1 } = await import("@/stores/chatVariables");
      const proactiveOverrides = useChatVariablesStore1v1().presetForChat(chat.id, chat);
      // 便簽留言板：這個角色上一張紙條與 user 最新送出的心情；記下這輪帶的心情給 <mood-reply> 對應
      const { getNoteBoardPromptContext } = await import("@/services/noteBoardPrompt");
      const noteBoardContext = await getNoteBoardPromptContext(chat.id);
      // 角色自己的待辦和行程（跟聊天頁帶的一樣）
      const { loadCharPlanner } = await import("@/services/charPlanner");
      const { buildPlannerPromptText, toDateString } = await import("@/utils/charPlanner");
      const proactiveToday = toDateString(computeChatNow(chat));
      const charPlannerText = buildPlannerPromptText(
        (await loadCharPlanner(chat.id)) ?? { todos: [], plans: [] },
        proactiveToday,
        currentPersona?.name || "User",
      );
      // 使用者小手機行事曆上接下來 7 天的行程
      const { listCalendarEvents } = await import("@/services/calendarEvents");
      const { buildUserCalendarPromptText } = await import("@/utils/calendarEventFormat");
      const { shiftDate } = await import("@/utils/charPlanner");
      const userCalendarText =
        buildUserCalendarPromptText(
          await listCalendarEvents(
            { from: proactiveToday, to: shiftDate(proactiveToday, 6) },
            { characterId: character.id, chatId: chat.id },
          ).catch(() => []),
          {
            today: proactiveToday,
            charName: character.data?.name || character.nickname || "角色",
            birthday: currentPersona?.birthday,
            userName: currentPersona?.name,
          },
        ) || undefined;
      // 暫離／睡覺／忙碌期間 user 留了幾則訊息（回來後要他接著回，只算最後一次偷回之後的）
      const awayLeftMessageCount = chat.charAway
        ? countLeftSinceSneak(
            chat.charAway,
            existingMessages
              .filter((m) => m.sentWhileAway === chat.charAway!.id)
              .map((m) => ({
                sentWhileAway: m.sentWhileAway,
                isUser: !!m.is_user,
                at: m.createdAt,
              })),
          )
        : 0;
      const promptBuilder = new PromptBuilder({
        character,
        lorebooks: applyWorldInfoRegexToLorebooks(characterLorebooks, regexContext),
        // 「僅提示詞」正則套用到歷史訊息；話題引導是給 AI 的指示，不套用
        messages: applyPromptRegexToHistory(
          messagesToUse,
          (m) => (m === topicMessage ? null : chatMessageRole(m)),
          regexContext,
        ),
        settings: chatSettings,
        userName: currentPersona?.name || "User",
        userPersona: currentPersona?.description,
        userSecrets: currentPersona?.secrets,
        powerDynamic: currentPersona?.powerDynamic,
        summaries: summariesToSend,
        importantEvents: eventsToSend,
        // 使用用戶自訂的提示詞管理器配置（順序、啟用狀態、角色獨立配置）
        promptManagerConfig: promptManagerStore.config,
        chatPromptToggles: proactiveOverrides.chatPromptToggles,
        chatLocalPrompts: proactiveOverrides.chatLocalPrompts,
        // 從聊天記錄載入感知現實時間設定（默認開啟）
        enableRealTimeAwareness: chat.enableRealTimeAwareness !== false,
        cloudPushTimeTokens: cloudPushBuild,
        fakeTimeOverride:
          (chat.fakeTimeMode ?? "real") !== "real"
            ? computeChatNow(chat)
            : undefined,
        fakeTimeMode: chat.fakeTimeMode ?? "real",
        ongoingCallContext,
        gamePlayingContext: options?.gamePlayingContext,
        socialPosts: await getSocialPostsForPrompt([character.id]),
        charStatus: chat.charStatus?.text,
        charStatusUpdatedAt: chat.charStatus?.updatedAt,
        charAwayReturnNote:
          [
            buildCharAwayReturnNote(chat.charAway, awayLeftMessageCount),
            buildCharAwaySneakNote(chat.charAway, awayLeftMessageCount, { background: true }),
            buildCharAwayPlanNote(chat.charAwayPlan, Date.now()),
          ]
            .filter((note): note is string => !!note)
            .join("\n\n") || undefined,
        charStickyNote: noteBoardContext.charStickyNote,
        userMoodNote: noteBoardContext.moodNote,
        charPlanner: charPlannerText,
        userCalendar: userCalendarText,
        // 角色帳戶餘額（{{charWallet}}，接在轉帳說明後面）
        charWallet: await buildCharWalletPromptNote(
          [{ characterId: character.id, name: character.data?.name || character.nickname || "角色" }],
          storyNowForChat(chat),
        ),
        // 文生圖提示詞寫法（{{picGuide}}）
        picGuide: buildPicGuide(settingsStore.novelAIImage, {
          styleRef: chat.metadata?.imageStyleRef,
          appearanceTags: {
            character: getCharacterAppearanceTags(character),
            user: getUserAppearanceTags(userStore.currentPersona),
            characterName: character.data?.name,
            userName: userStore.currentPersona?.name,
          },
        }),
        // 噗文分享：可以留言的噗＋（有開設定時）最近的噗；面對面模式不帶
        plurkShareGuide: chat.faceToFaceMode
          ? ""
          : await buildPlurkShareGuideForChat({
              characterId: character.id,
              history: existingMessages,
              shareCount: chat.plurkShareCount ?? 0,
            }),
      });

      // 回覆已經生成好時不用組提示詞（組提示詞可能會呼叫向量檢索之類的 API）
      const hasPrecomputed = options?.precomputedAiContent !== undefined;
      const promptData = hasPrecomputed
        ? { messages: [] as any[] }
        : await promptBuilder.build();

      if (options?.buildOnly) {
        options.buildOnly({
          chatId: chat.id,
          characterId,
          characterName: character.nickname || character.data.name,
          messages: promptData.messages,
          api: taskConfig.api,
          generation: chatSettings,
          cloudMeta: cloudPushBuild
            ? {
                unrepliedCount: unreplied.unrepliedBatches,
                lastUserAt: unreplied.lastUserAt,
                timeOffsetMs:
                  (chat.fakeTimeMode ?? "real") !== "real"
                    ? computeChatNow(chat).getTime() - Date.now()
                    : 0,
                timeAware: chat.enableRealTimeAwareness !== false,
              }
            : undefined,
        });
        return;
      }

      // 創建 API 客戶端
      const { OpenAICompatibleClient } = await import("@/api/OpenAICompatible");
      const client = new OpenAICompatibleClient(taskConfig.api);

      let aiContent = "";

      // 動態導入流式視窗和回應解析器
      const { useStreamingWindow } =
        await import("@/composables/useStreamingWindow");
      const { parseAIResponse } = await import("@/services/ResponseParser");
      const streamingWindow = useStreamingWindow();

      try {
        // 根據全局設定決定是否使用串流；回覆已經生成好就直接用
        if (hasPrecomputed) {
          aiContent = options?.precomputedAiContent ?? "";
        } else if (chatSettings.streaming) {
          // 使用串流模式
          console.log("[ProactiveMessage] Using streaming mode");

          // 如果啟用了流式視窗，顯示它
          if (chatSettings.useStreamingWindow) {
            streamingWindow.show(taskConfig.api.model || "", true);
            // 傳入提示詞內容（用於調試面板查看/隱藏）
            streamingWindow.setPromptContent(
              promptData.messages.map((m: any) => ({
                role: String(m.role),
                content:
                  typeof m.content === "string"
                    ? m.content
                    : JSON.stringify(m.content),
                identifier:
                  typeof m.identifier === "string" ? m.identifier : undefined,
                name: typeof m.name === "string" ? m.name : undefined,
              })),
            );
          }

          const streamGenerator = client.generateStream({
            messages: promptData.messages,
            settings: chatSettings,
            apiSettings: taskConfig.api,
            adjustLastMessageRole: true,
          });

          for await (const event of streamGenerator) {
            if (event.type === "token") {
              aiContent += event.token;
              // 更新全局生成狀態
              aiGenerationStore.updateContent(chat.id, aiContent, "chat");
              // 更新流式視窗
              if (chatSettings.useStreamingWindow && event.token) {
                streamingWindow.appendToken(event.token);
              }
            } else if (
              (event as any).type === "usage" &&
              (event as any).usage
            ) {
              // 更新 token 使用量
              if (chatSettings.useStreamingWindow) {
                streamingWindow.setUsage((event as any).usage);
              }
            } else if (event.type === "done") {
              if (event.content) {
                aiContent = event.content;
              }
              // 從 done 事件取得 usage 數據（部分 API 僅在 done 時返回）
              if (chatSettings.useStreamingWindow && (event as any).usage) {
                streamingWindow.setUsage((event as any).usage);
              }
              break;
            } else if (event.type === "error") {
              const errorMsg = event.error || "Unknown streaming error";
              console.error("[ProactiveMessage] Streaming error:", errorMsg);
              aiGenerationStore.setError(chat.id, errorMsg, "chat");
              if (chatSettings.useStreamingWindow) {
                streamingWindow.setError(errorMsg);
              }
              return;
            }
          }

          // 標記流式視窗完成
          if (chatSettings.useStreamingWindow) {
            streamingWindow.setComplete();
          }
        } else {
          // 使用非串流模式
          console.log("[ProactiveMessage] Using non-streaming mode");
          const result = await client.generate({
            messages: promptData.messages,
            settings: chatSettings,
            apiSettings: taskConfig.api,
            adjustLastMessageRole: true,
          });

          if (result && result.content) {
            aiContent = result.content;
          }
        }

        if (aiContent) {
          // 話題引導訊息只在記憶體中，不需要從 IDB 移除

          // 使用 parseAIResponse 解析回應，正確分割 <msg> 標籤
          const parsedResponse = parseAIResponse(aiContent, {
            disabledRegexIds: chat.disabledRegexIds,
          });
          const now = options?.messageTime ?? Date.now();
          const newMessages: any[] = [];

          if (parsedResponse.messages.length > 0) {
            // 將每個解析後的訊息添加為獨立的聊天訊息
            for (let i = 0; i < parsedResponse.messages.length; i++) {
              const parsed = parsedResponse.messages[i];

              // 調試日誌：記錄解析後的消息內容
              console.log(`[ProactiveMessage] Parsed message ${i}:`, {
                content: parsed.content,
                isAiImage: parsed.isAiImage,
                imageDescription: parsed.imageDescription,
                imagePrompt: parsed.imagePrompt,
                isVoice: parsed.isVoice,
                isTimetravel: parsed.isTimetravel,
                isRedpacket: parsed.isRedpacket,
                isLocation: parsed.isLocation,
                isTransfer: parsed.isTransfer,
                isGift: parsed.isGift,
              });

              const normalizedContent =
                parsed.isAiImage && parsed.imageDescription
                  ? `<pic>${parsed.imageDescription}</pic>`
                  : parsed.content;

              const aiMessage = {
                id: crypto.randomUUID(),
                sender: "assistant" as const,
                name: character.data.name,
                content: normalizedContent,
                is_user: false,
                status: "sent" as const,
                createdAt: now + i, // 確保時間順序
                updatedAt: now + i,
                // 保留特殊屬性
                ...(parsed.thought && { thought: parsed.thought }),
                ...(parsed.isVoice && {
                  isVoice: true,
                  voiceContent: parsed.voiceContent,
                }),
                ...(parsed.isTimetravel && {
                  isTimetravel: true,
                  timetravelContent: parsed.timetravelContent,
                }),
                ...(parsed.isRedpacket && {
                  isRedpacket: true,
                  redpacketData: parsed.redpacketData,
                }),
                ...(parsed.isLocation && {
                  isLocation: true,
                  locationContent: parsed.locationContent,
                }),
                ...(parsed.isTransfer && {
                  isTransfer: true,
                  transferType: parsed.transferType,
                  transferAmount: parsed.transferAmount,
                  transferNote: parsed.transferNote,
                  transferStatus: parsed.transferType === "refund" ? ("refunded" as const) : ("pending" as const),
                }),
                ...(parsed.isGift && {
                  isGift: true,
                  giftName: parsed.giftName,
                }),
                ...(parsed.isHtmlBlock && { isHtmlBlock: true }),
                ...(parsed.plurkShare && { plurkShare: parsed.plurkShare }),
                ...(parsed.isAiImage && {
                  isAiImage: true,
                  imageDescription: parsed.imageDescription,
                  imagePrompt: parsed.imagePrompt,
                  imageNegativePrompt: parsed.imageNegativePrompt,
                  messageType: "descriptive-image" as const,
                  imageCaption: parsed.imageDescription,
                }),
              };
              newMessages.push(aiMessage);
            }
            console.log(
              `[ProactiveMessage] Parsed ${parsedResponse.messages.length} messages from AI response`,
            );
          } else if (parsedResponse.hasPlurkPost) {
            // 這次只發了噗浪，沒有聊天訊息
            console.log("[ProactiveMessage] 只發噗浪，不新增聊天訊息");
          } else {
            // 沒有解析出訊息，使用原始內容作為單條訊息
            const aiMessage = {
              id: crypto.randomUUID(),
              sender: "assistant" as const,
              name: character.data.name,
              content: aiContent,
              is_user: false,
              status: "sent" as const,
              createdAt: now,
              updatedAt: now,
            };
            newMessages.push(aiMessage);
            console.log(
              `[ProactiveMessage] No parsed messages, using raw content`,
            );
          }

          // 處理噗浪發文
          if (parsedResponse.hasPlurkPost && parsedResponse.plurkContent) {
            try {
              await publishCharacterPlurk(character, parsedResponse.plurkContent);
            } catch (error) {
              console.error("[ProactiveMessage] 噗浪發文失敗:", error);
            }
          }

          // 角色去分享的噗底下留言（記在這輪最後一則角色訊息上，換輪次時收回／補回）
          if (parsedResponse.plurkComment) {
            try {
              const activity = await applyCharPlurkComment({
                character: {
                  id: character.id,
                  name: character.nickname || character.data?.name || "角色",
                  avatar: character.avatar,
                },
                history: existingMessages,
                comment: parsedResponse.plurkComment,
              });
              if (activity) {
                const target = [...newMessages]
                  .reverse()
                  .find((m) => m.sender === "assistant");
                if (target) target.plurkActivity = activity;
              }
            } catch (error) {
              console.error("[ProactiveMessage] 噗浪留言失敗:", error);
            }
          }

          // 處理來電預約標籤
          if (
            parsedResponse.hasScheduleCall &&
            parsedResponse.scheduleCallData
          ) {
            try {
              // 🟢 額外防禦：再次檢查該角色是否正在通話中（雙重保險）
              const { usePhoneCallStore } = await import("@/stores/phoneCall");
              const phoneCallStore = usePhoneCallStore();
              
              if (phoneCallStore.isActive &&
                  phoneCallStore.activeCall?.characterId === characterId) {
                console.log(
                  "[ProactiveMessage] 該角色正在通話中，忽略 <schedule-call> 標籤（防禦性檢查）",
                  { characterId }
                );
              } else {
                const { getIncomingCallScheduler } =
                  await import("@/services/IncomingCallScheduler");
                const characterInfo = {
                  id: character.id,
                  name: character.nickname || character.data.name,
                  avatar: character.avatar,
                };
                const pendingCall =
                  await getIncomingCallScheduler().schedulePendingCall(
                    parsedResponse.scheduleCallData,
                    characterInfo,
                    chat.id,
                  );
                if (pendingCall) {
                  console.log("[ProactiveMessage] 來電已排程:", {
                    delay: parsedResponse.scheduleCallData.delay,
                    reason: parsedResponse.scheduleCallData.reason,
                    triggerTime: new Date(
                      pendingCall.triggerTime,
                    ).toLocaleString(),
                  });
                }
              }
            } catch (error) {
              console.error("[ProactiveMessage] 來電排程失敗:", error);
            }
          }

          // 處理行事曆事件標籤
          if (
            parsedResponse.hasCalendarEvent &&
            parsedResponse.calendarEvents
          ) {
            try {
              // 跟聊天頁走同一個寫入，時間、跨天的結束日期才不會掉
              const { saveCalendarEventOnce } = await import("@/services/calendarEvents");
              for (const calEvent of parsedResponse.calendarEvents) {
                const { created } = await saveCalendarEventOnce(calEvent, { characterId: character.id, chatId: chat.id });
                // 行事曆裡本來就有：不再插卡片
                if (!created) continue;

                // 插入系統訊息到聊天中
                const calendarMessage = {
                  id: `msg_cal_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
                  sender: "system" as const,
                  content: `[行事曆] 已建立事件：${calEvent.title}（${calEvent.date}${calEvent.startTime ? ` ${formatEventTime(calEvent)}` : ""}）${calEvent.description ? " - " + calEvent.description : ""}`,
                  is_user: false,
                  status: "sent" as const,
                  createdAt: Date.now(),
                  updatedAt: Date.now(),
                  isCalendarEvent: true,
                  calendarEventData: {
                    type: calEvent.type,
                    title: calEvent.title,
                    date: calEvent.date,
                    description: calEvent.description,
                    startTime: calEvent.startTime,
                    endTime: calEvent.endTime,
                    endDate: calEvent.endDate,
                  },
                };
                newMessages.push(calendarMessage);

                console.log("[ProactiveMessage] 行事曆事件已建立:", calEvent);
              }
            } catch (error) {
              console.error("[ProactiveMessage] 行事曆事件建立失敗:", error);
            }
          }

          // 處理角色位置推測標籤
          if (
            parsedResponse.hasCharLocation &&
            parsedResponse.charLocationData
          ) {
            try {
              const { useCharactersStore } = await import("@/stores");
              const charactersStore = useCharactersStore();
              const newLocation = parsedResponse.charLocationData.location;
              const oldLocation = character.worldSettings?.location;
              if (!oldLocation || oldLocation.trim() !== newLocation.trim()) {
                await charactersStore.updateCharacter(character.id, {
                  worldSettings: {
                    ...character.worldSettings,
                    location: newLocation,
                  },
                });
                if (character.worldSettings) {
                  character.worldSettings.location = newLocation;
                } else {
                  character.worldSettings = { location: newLocation };
                }
                console.log(
                  "[ProactiveMessage] 角色位置已更新:",
                  oldLocation || "(無)",
                  "→",
                  newLocation,
                );
              }
            } catch (error) {
              console.error("[ProactiveMessage] 角色位置更新失敗:", error);
            }
          }

          // 處理角色狀態標籤（要在追加訊息之前寫入，聊天頁收到追加事件重新載入時才讀得到）
          if (
            parsedResponse.hasCharStatus &&
            parsedResponse.charStatusData &&
            parsedResponse.charStatusData.text !== chat.charStatus?.text
          ) {
            try {
              const { saveCharStatus } = await import("@/services/charStatus");
              await saveCharStatus(chat.id, {
                text: parsedResponse.charStatusData.text,
                updatedAt: Date.now(),
              });
            } catch (error) {
              console.error("[ProactiveMessage] 角色狀態更新失敗:", error);
            }
          }

          // 處理角色待辦與行程標籤
          try {
            const { parseCharPlannerTags, toDateString } = await import("@/utils/charPlanner");
            const plannerOps = parseCharPlannerTags(aiContent);
            if (plannerOps.length > 0) {
              const { applyCharPlannerOps } = await import("@/services/charPlanner");
              await applyCharPlannerOps(chat.id, character.id, plannerOps, {
                source: "chat",
                today: toDateString(computeChatNow(chat)),
              });
            }
          } catch (error) {
            console.error("[ProactiveMessage] 角色待辦與行程更新失敗:", error);
          }

          // 處理便利貼與回覆心情標籤（釘上便簽留言板，主畫面的心情便籤會貼出小紙條）
          // 回覆心情有字就釘在那則心情底下；沒字只記下回過了；這輪沒帶心情的話，有字就當主動紙條
          const moodReply = parsedResponse.hasMoodReply ? parsedResponse.moodReplyData : undefined;
          if ((parsedResponse.hasStickyNote && parsedResponse.stickyNoteData) || moodReply) {
            try {
              const { addCharNote, markMoodReplied } = await import("@/services/noteBoard");
              const author = {
                chatId: chat.id,
                characterId: character.id,
                characterName: character.nickname || character.data.name,
              };
              if (parsedResponse.hasStickyNote && parsedResponse.stickyNoteData) {
                await addCharNote({ ...author, text: parsedResponse.stickyNoteData.text });
              }
              const moodPostId = noteBoardContext.moodPostId;
              if (moodReply?.text) {
                await addCharNote({ ...author, text: moodReply.text, replyTo: moodPostId ?? undefined });
              } else if (moodReply && moodPostId) {
                await markMoodReplied(moodPostId, chat.id);
              }
            } catch (error) {
              console.error("[ProactiveMessage] 紙條儲存失敗:", error);
            }
          }

          // 更新最後訊息預覽（用於列表顯示）
          const lastParsed =
            parsedResponse.messages.length > 0
              ? parsedResponse.messages[parsedResponse.messages.length - 1]
              : null;
          const previewText = lastParsed
            ? lastParsed.content?.slice(0, 80)
            : aiContent.slice(0, 80);

          // v24：用 appendChatMessages 追加新訊息（無競態風險，不需讀取-修改-寫回）
          for (const m of newMessages) {
            m.storyTime = computeChatNow(chat, new Date(m.createdAt)).getTime();
          }
          await appendMessages(chat.id, newMessages);
          this._emitChatUpdated(chat.id);

          // 更新 chat metadata（不含訊息）
          const freshChat = await loadChatById(chat.id);
          if (freshChat) {
            await refreshChatDerivedMetadata(chat.id);
            await incrementLocalChatUnreadCount(chat.id, newMessages.length);
          } else {
            await refreshChatDerivedMetadata(chat.id);
            await incrementLocalChatUnreadCount(chat.id, newMessages.length);
            console.warn(
              "[ProactiveMessage] Chat 在生成期間從 IDB 消失，重建 metadata",
            );
          }
          console.log(
            `[ProactiveMessage] ★ v24 追加 ${newMessages.length} 條新訊息到 chatMessages 表`,
          );

          // 完成生成任務
          aiGenerationStore.completeGeneration(chat.id, "chat", aiContent);

          // 透過 notification store 發送應用內通知（Toast + 推播）
          // 只發噗浪時沒有聊天訊息，噗浪空間已另外通知
          if (settings.showNotification && newMessages.length > 0) {
            try {
              const { useNotificationStore } =
                await import("@/stores/notification");
              const notificationStore = useNotificationStore();
              const charName = character.nickname || character.data.name;
              const preview = lastParsed ? lastParsed.content || "" : aiContent;
              notificationStore.notifyChatMessage(
                charName,
                preview,
                chat.id,
                characterId,
                character.avatar,
              );

              // iOS PWA 不支援主線程直接發系統通知，透過雲端 Worker 發 Web Push
              // 條件：頁面不可見（後台）或定位保活啟用中（iOS PWA 後台時 visibilityState 可能仍為 visible）
              // 只要不在該角色的聊天頁面就發送，避免前台正在看的時候重複通知
              try {
                const { useCloudPushStore } = await import("@/stores/cloudPush");
                const { useSettingsStore } = await import("@/stores/settings");
                const cloudPushStore = useCloudPushStore();
                const settingsForPush = useSettingsStore();
                const isBackground = document.visibilityState === "hidden" || !document.hasFocus();
                const isKeepAliveActive = settingsForPush.backgroundAudioEnabled;
                if (
                  cloudPushStore.enabled &&
                  cloudPushStore.enabledChannels.includes("webpush") &&
                  (isBackground || isKeepAliveActive)
                ) {
                  const { sendNotifyPush } = await import("@/services/CloudPushService");
                  await sendNotifyPush({
                    characterName: charName,
                    characterId: characterId,
                    chatId: chat.id,
                    content: (preview || "").slice(0, 200),
                  });
                  console.log("[ProactiveMessage] 已透過雲端 Worker 發送 Web Push 通知", {
                    isBackground,
                    isKeepAliveActive,
                    visibilityState: document.visibilityState,
                  });
                }
              } catch (pushErr) {
                console.warn("[ProactiveMessage] 雲端 Web Push 通知失敗（非致命）:", pushErr);
              }
            } catch (notifErr) {
              console.warn(
                "[ProactiveMessage] Failed to send in-app notification:",
                notifErr,
              );
            }
          }

          console.log(`[ProactiveMessage] AI response generated successfully`);
        } else {
          // 沒有生成內容，話題引導訊息只在記憶體中，無需清理
          aiGenerationStore.setError(chat.id, "No content generated", "chat");
        }
      } catch (error) {
        // 發生錯誤時不回寫 IDB：chat 是開頭讀取的快照，此時回寫會覆蓋 ChatScreen 的中間保存
        // topic message 只存在於記憶體快照中，IDB 中從未出現過，無需清理
        aiGenerationStore.setError(chat.id, String(error), "chat");
        // 流式視窗錯誤處理
        if (chatSettings.useStreamingWindow) {
          streamingWindow.setError(String(error));
        }
        throw error;
      }

      // 更新最後發送時間，並重新計算下次預定時間（基於實際發送完成時間）
      // 事件型觸發（skipScheduleUpdate）不寫回排程欄位，避免覆蓋 user 真實設定
      if (!options?.skipScheduleUpdate) {
        const finalNow = Date.now();
        const finalNextTime = finalNow + settings.intervalMinutes * 60 * 1000;

        await characterStore.updateCharacter(characterId, {
          proactiveMessageSettings: {
            ...settings,
            lastSentTime: finalNow,
            nextScheduledTime: finalNextTime,
          },
        });

        console.log(
          `[ProactiveMessage] Message sent successfully. Next time: ${new Date(finalNextTime).toLocaleString()}`,
        );
      } else {
        console.log(
          `[ProactiveMessage] Message sent successfully (skipScheduleUpdate=true，未寫回排程)`,
        );
      }
    } catch (error) {
      console.error("[ProactiveMessage] Failed to send message:", error);
    } finally {
      // 無論成功或失敗，都要移除處理中標記
      this.pendingCharacters.delete(characterId);
      console.log(
        `[ProactiveMessage] Released lock for character: ${characterId}`,
      );
    }
  }

  /**
   * 顯示通知
   */
  private async showNotification(
    characterName: string,
    characterId: string,
    characterAvatar?: string,
  ) {
    try {
      // 使用 pushNotificationService 實例
      const notificationItem = {
        id: `proactive-${characterId}-${Date.now()}`,
        type: "chat_message" as const,
        title: characterName,
        message: "給你發了一條新訊息",
        timestamp: Date.now(),
        createdAt: Date.now(),
        characterId,
        characterName,
        characterAvatar,
        priority: "normal" as const,
        read: false,
      };

      pushNotificationService.send(notificationItem);
    } catch (error) {
      console.error("[ProactiveMessage] Failed to show notification:", error);
    }
  }

  /**
   * 計算下次發送時間
   */
  calculateNextTime(settings: ProactiveMessageSettings): number {
    const now = Date.now();
    let nextTime = now + settings.intervalMinutes * 60 * 1000;

    // 如果計算出的時間在免打擾時段內，則延後到免打擾結束
    if (settings.doNotDisturbEnabled) {
      const nextDate = new Date(nextTime);
      const nextMinutes = nextDate.getHours() * 60 + nextDate.getMinutes();

      const [startH, startM] = settings.doNotDisturbStart
        .split(":")
        .map(Number);
      const [endH, endM] = settings.doNotDisturbEnd.split(":").map(Number);
      const startMinutes = startH * 60 + startM;
      const endMinutes = endH * 60 + endM;

      let isInDND = false;
      if (startMinutes > endMinutes) {
        isInDND = nextMinutes >= startMinutes || nextMinutes < endMinutes;
      } else {
        isInDND = nextMinutes >= startMinutes && nextMinutes < endMinutes;
      }

      if (isInDND) {
        // 延後到免打擾結束時間
        const endTime = new Date(nextDate);
        endTime.setHours(endH, endM, 0, 0);

        // 如果結束時間已過，則延到明天
        if (endTime.getTime() < nextTime) {
          endTime.setDate(endTime.getDate() + 1);
        }

        nextTime = endTime.getTime();
      }
    }

    return nextTime;
  }

  /**
   * 初始化角色的主動發訊息設置
   */
  async initializeSettings(
    characterId: string,
  ): Promise<ProactiveMessageSettings> {
    const settings: ProactiveMessageSettings = {
      enabled: false,
      intervalMinutes: 180, // 預設3小時
      doNotDisturbEnabled: true,
      doNotDisturbStart: "22:00",
      doNotDisturbEnd: "08:00",
      showNotification: true,
    };

    const characterStore = useCharactersStore();
    await characterStore.updateCharacter(characterId, {
      proactiveMessageSettings: settings,
    });

    return settings;
  }

  /**
   * 更新角色的主動發訊息設置
   */
  async updateSettings(
    characterId: string,
    settings: Partial<ProactiveMessageSettings>,
  ) {
    const characterStore = useCharactersStore();
    const character = characterStore.characters.find(
      (c) => c.id === characterId,
    );
    if (!character) return;

    const currentSettings =
      character.proactiveMessageSettings ||
      (await this.initializeSettings(characterId));
    const newSettings: ProactiveMessageSettings = {
      ...currentSettings,
      ...settings,
    };

    // 如果啟用或修改了間隔時間，重新計算下次發送時間
    if (
      settings.enabled !== undefined ||
      settings.intervalMinutes !== undefined
    ) {
      if (newSettings.enabled) {
        // 如果沒有提供 nextScheduledTime，則計算一個
        if (!settings.nextScheduledTime) {
          newSettings.nextScheduledTime = this.calculateNextTime(newSettings);
        }
      } else {
        // 如果禁用，清除下次發送時間
        newSettings.nextScheduledTime = undefined;
      }
    }

    await characterStore.updateCharacter(characterId, {
      proactiveMessageSettings: newSettings,
    });
  }

  /**
   * 獲取角色的設置
   */
  getSettings(characterId: string): ProactiveMessageSettings | undefined {
    const characterStore = useCharactersStore();
    const character = characterStore.characters.find(
      (c) => c.id === characterId,
    );
    return character?.proactiveMessageSettings;
  }

  /**
   * 格式化下次發送時間
   */
  formatNextTime(settings: ProactiveMessageSettings): string {
    if (!settings.enabled || !settings.nextScheduledTime) {
      return "未啟用";
    }

    const nextDate = new Date(settings.nextScheduledTime);
    const now = new Date();

    // 如果是今天
    if (nextDate.toDateString() === now.toDateString()) {
      return `今天 ${nextDate.toLocaleTimeString("zh-TW", { hour: "2-digit", minute: "2-digit" })}`;
    }

    // 如果是明天
    const tomorrow = new Date(now);
    tomorrow.setDate(tomorrow.getDate() + 1);
    if (nextDate.toDateString() === tomorrow.toDateString()) {
      return `明天 ${nextDate.toLocaleTimeString("zh-TW", { hour: "2-digit", minute: "2-digit" })}`;
    }

    // 其他日期
    return nextDate.toLocaleString("zh-TW", {
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
    });
  }

  /**
   * 重置角色的主動發訊息計時器
   * 當用戶與角色聊天時呼叫，從現在起重新計算下次發送時間
   */
  async resetTimer(characterId: string) {
    const settings = this.getSettings(characterId);
    if (!settings?.enabled) return;

    const nextTime = this.calculateNextTime(settings);
    const characterStore = useCharactersStore();
    await characterStore.updateCharacter(characterId, {
      proactiveMessageSettings: {
        ...settings,
        lastSentTime: Date.now(),
        nextScheduledTime: nextTime,
      },
    });
    console.log(
      `[ProactiveMessage] Timer reset for character ${characterId}. Next: ${new Date(nextTime).toLocaleString()}`,
    );
  }

  /**
   * 通知 Service 用戶進入某角色的聊天頁面
   * 進入後：該角色不會觸發主動發訊；進入後台時才開始計時
   */
  enterChat(characterId: string) {
    this.activeChatCharacterId = characterId;

    // 監聽頁面可見性變化：進後台時開始計時，回前台時重置計時器
    if (!this.visibilityHandler) {
      this.visibilityHandler = () => {
        const activeId = this.activeChatCharacterId;
        if (!activeId) return;

        if (document.visibilityState === "hidden") {
          // 進入後台：從現在起開始計算間隔（重置計時器）
          this.resetTimer(activeId).catch(() => {});
          console.log(
            `[ProactiveMessage] 頁面進入後台，角色 ${activeId} 計時器開始計算`,
          );
        } else if (document.visibilityState === "visible") {
          // 回到前台且仍在聊天頁面：重置計時器（不發訊）
          this.resetTimer(activeId).catch(() => {});
          console.log(
            `[ProactiveMessage] 頁面回到前台，角色 ${activeId} 計時器重置`,
          );
        }
      };
      document.addEventListener("visibilitychange", this.visibilityHandler);
    }

    console.log(
      `[ProactiveMessage] 進入角色 ${characterId} 的聊天頁面，暫停主動發訊`,
    );
  }

  /**
   * 通知 Service 用戶離開聊天頁面
   * 離開後：從現在起開始計算間隔，角色恢復主動發訊排程
   */
  leaveChat(characterId: string) {
    if (this.activeChatCharacterId !== characterId) return;

    this.activeChatCharacterId = null;

    // 移除可見性監聽器
    if (this.visibilityHandler) {
      document.removeEventListener("visibilitychange", this.visibilityHandler);
      this.visibilityHandler = null;
    }

    // 從現在起重新計算下次發送時間
    this.resetTimer(characterId).catch(() => {});
    console.log(
      `[ProactiveMessage] 離開角色 ${characterId} 的聊天頁面，計時器從現在開始計算`,
    );
  }
}

// 導出單例
export const proactiveMessageService = ProactiveMessageService.getInstance();
