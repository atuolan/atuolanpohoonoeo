<script setup lang="ts">
import { getActiveTimbreWeights, MINIMAX_LANGUAGES } from "@/api/MiniMaxTTSApi";
import {
  getDefaultTTSVoice,
  getTTSProvider,
  getTTSProviderName,
  getVoiceOverrideKeys,
  isTTSConfigured,
} from "@/api/ttsProvider";
import {
  applySavedNovelAIImageSettings,
  AVAILABLE_MODELS as novelAIModels,
  AVAILABLE_SAMPLERS as novelAISamplers,
  fetchThirdPartyModels,
  getQualityPresetOptions,
  getUcPresetOptions,
  isV3Model,
  isV5Model,
  PRESET_SIZES as novelAISizePresets,
  resolveQualityPreset,
  resolveUcPresetId,
  supportsVarietyBoost,
} from "@/api/NovelAIImageApi";
import {
  BANANA_MODEL_SUGGESTIONS,
  fetchImageProviderModels,
  GPT_IMAGE_MODEL_SUGGESTIONS,
  IMAGE_PROVIDERS,
  isImageGenReady,
  MJ_VERSION_OPTIONS,
  NIJI_VERSION_OPTIONS,
} from "@/api/ImageGenApi";
import {
  createImageMessage,
  OpenAICompatibleClient,
  type APIMessage,
} from "@/api/OpenAICompatible";
import { MessageBubble } from "@/components/common";
import ChatScreenHeader from "@/components/screens/ChatScreenHeader.vue";
import ChatDetailsScreen from "@/components/screens/ChatDetailsScreen.vue";
import ChatPresetPanel from "@/components/modals/chat-preset/ChatPresetPanel.vue";
import ChatScreenInputArea from "@/components/screens/ChatScreenInputArea.vue";
import HouseNewsSheet from "@/components/pixelHouse/HouseNewsSheet.vue";
import { loadPixelHouseState } from "@/components/pixelHouse/houseState";
import type { HouseNewsShare } from "@/types/houseNews";
import { houseNewsSummary } from "@/utils/houseNewsShare";
import ChatGameModals from "@/components/screens/ChatGameModals.vue";
import GiftDrawer from "@/components/common/GiftDrawer.vue";
import GiftMemoryCard from "@/components/gift/GiftMemoryCard.vue";
import EmpathyDollPanel from "@/components/gift/EmpathyDollPanel.vue";
import { dollLookKey, normalizeDollLook, type DollLook } from "@/data/dollWardrobe";
import {
  describeDollTouches,
  dollRoundOf,
  EMPATHY_DOLL_ITEM_ID,
  EMPATHY_DOLL_NAME,
  formatDollTag,
  loadPendingDollTouches,
  savePendingDollTouches,
  type DollTouch,
} from "@/services/empathyDoll";
import { GIFT_ITEMS, getShopItemById } from "@/data/shopItems";
import { careItemNotice } from "@/services/careItems";
import {
  addGiftMemory,
  updateGiftMemory,
  buildGiftNudgeNote,
  findMemoryForMessage,
  lastGiftToUserAt,
  loadGiftMemories,
  type GiftMemory,
} from "@/services/giftMemories";
import { runAutoGiftDiary } from "@/services/giftDiary";
import { unarchiveChatRowOf } from "@/services/chatArchiveService";
import { formatGiftTag } from "@/utils/giftTag";
import MediaSendDrawer from "@/components/common/MediaSendDrawer.vue";
import AISummaryPanel from "@/components/modals/AISummaryPanel.vue";
import AffinityPanel from "@/components/modals/AffinityPanel.vue";
import AffinityChangeChip from "@/components/chat/AffinityChangeChip.vue";
import ChatInfoModal from "@/components/modals/ChatInfoModal.vue";
import DiaryViewModal from "@/components/modals/DiaryViewModal.vue";
import DiarySticker from "@/components/diary/DiarySticker.vue";
import type { DiaryBook, DiaryPage, DiaryStickerId } from "@/utils/diaryStyle";
import { loadDiaryBook } from "@/services/diaryBook";
import GroupMemberVoices from "@/components/modals/GroupMemberVoices.vue";
import CharPlannerSheet from "@/components/modals/CharPlannerSheet.vue";
import FaceToFacePanel from "@/components/modals/f2f-panel/FaceToFacePanel.vue";
import ChatSkinTryOnBanner from "@/components/common/ChatSkinTryOnBanner.vue";
import FavoriteAudioModal from "@/components/modals/FavoriteAudioModal.vue";
import GameScorePickerModal from "@/components/modals/GameScorePickerModal.vue";
import GroupCallModal from "@/components/modals/GroupCallModal.vue";
import IncomingCallModal from "@/components/modals/IncomingCallModal.vue";
import PersonaEditPanel from "@/components/modals/PersonaEditPanel.vue";
import PhoneCallModal from "@/components/modals/PhoneCallModal.vue";
import ProactiveMessageSettingsModal from "@/components/modals/ProactiveMessageSettingsModal.vue";
import RedPacketVoiceClaimModal from "@/components/modals/RedPacketVoiceClaimModal.vue";
import GroupPlayTutorialOverlay from "@/components/common/GroupPlayTutorialOverlay.vue";
import RoundTableTutorialOverlay from "@/components/common/RoundTableTutorialOverlay.vue";
import CharBusyTutorialOverlay from "@/components/common/CharBusyTutorialOverlay.vue";
import ScreenshotPreviewModal from "@/components/modals/ScreenshotPreviewModal.vue";
import StoryClockReturnDialog from "@/components/modals/StoryClockReturnDialog.vue";
import ForwardTargetPickerModal from "@/components/modals/ForwardTargetPickerModal.vue";
import VideoCallModal from "@/components/modals/VideoCallModal.vue";
import ToolConfirmationModal from "@/components/modals/ToolConfirmationModal.vue";
import ImageSearchPanel from "@/components/panels/ImageSearchPanel.vue";
import QuickBackGame from "@/components/charAway/QuickBackGame.vue";
import { _delay, _escapeRegex, _messageRenderDelay, countTurns, formatClaimAmount, GENERATION_ERROR_PREFIX, getPreviewText, hashString, isGenerationErrorMessage, isShadowBubbleOf, sliceMessagesByTurns } from "@/utils/chatScreenHelpers";
import { findQuotedMessage } from "@/utils/replyQuote";
import { setDebugInfoLine } from "@/utils/debugOverlay";
import { pickGenerationToggles } from "@/utils/generationToggles";
import { diceCommandFromTag, extractDiceTags, formatDiceRoll, parseDiceCommand, runDiceCommand, type DiceTagRequest } from "@/utils/diceRoller";
import { useChatAffinity } from "@/composables/useChatAffinity";
import { useCharAway } from "@/composables/useCharAway";
import { useChatBlock } from "@/composables/useChatBlock";
import { useChatRedpacket } from "@/composables/useChatRedpacket";
import { useChatRegex } from "@/composables/useChatRegex";
import { useChatWeatherModal } from "@/composables/useChatWeatherModal";
import {
  runChatGenerationRequest,
  useChatGeneration,
  type ChatGenerationTokenUsage,
  type ChatTriggerAIResponseOptions,
} from "@/composables/useChatGeneration";
import { bgGenerationPoller } from "@/services/BgGenerationPoller";
import { useSelfHostedSyncStore } from "@/stores/selfHostedSync";
import type { BgGenerationTaskView, StartGenerationRequest } from "@/types/bgGeneration";
import { canCarryRoundSwipes, useChatRegeneration } from "@/composables/useChatRegeneration";
import { useChatAppearance } from "@/composables/useChatAppearance";
import { useChatAudioRecording } from "@/composables/useChatAudioRecording";
import { useChatAvatarChange } from "@/composables/useChatAvatarChange";
import { useChatEventsExtraction } from "@/composables/useChatEventsExtraction";
import { useChatExport } from "@/composables/useChatExport";
import { useChatFakeTime } from "@/composables/useChatFakeTime";
import { resolveStoryTime, stampStoryTimes, computeRealignTarget, STORY_CLOCK_SYNC_THRESHOLD_MS } from "@/utils/fakeTime";
import { fastForwardCharAway } from "@/services/charAwayRuntime";
import { useChatFiles } from "@/composables/useChatFiles";
import {
  enterGameScreen,
  leaveGameScreen,
} from "@/composables/useGamePlayingDetector";
import { useChatGroupCall } from "@/composables/useChatGroupCall";
import { useChatGroupSettings } from "@/composables/useChatGroupSettings";
import { useChatMemorySharing } from "@/composables/useChatMemorySharing";
import { useChatIncomingCalls } from "@/composables/useChatIncomingCalls";
import { useChatInputHelper } from "@/composables/useChatInputHelper";
import { useChatMedia } from "@/composables/useChatMedia";
import { useChatMiniFeatures } from "@/composables/useChatMiniFeatures";
import { useChatMessageActions } from "@/composables/useChatMessageActions";
import { useChatTTS } from "@/composables/useChatTTS";
import { useChatSideEffects } from "@/composables/useChatSideEffects";
import { useChatInit } from "@/composables/useChatInit";
import {
  applyWaimaiParsedResultToMessage,
  buildWaimaiAuthorsNote,
  placeWaimaiProgressChronologically,
} from "@/composables/useChatWaimai";
import { useChatStreamingHandlers } from "@/composables/useChatStreamingHandlers";
import { useChatCleanup } from "@/composables/useChatCleanup";
import { WORLD_CITIES, type CityEntry } from "@/data/worldCities";
import PvButton from "primevue/button";
import PvSelect from "primevue/select";
import PvTag from "primevue/tag";
import { CloudSun, User, Bot, X, MapPin, Wifi, ChevronRight, ChevronDown, ChevronUp, RefreshCcw, ArrowLeft, Search, Clock, Forward, MessagesSquare, Camera, Trash2, ArrowUpToLine } from "lucide-vue-next";
import { useChatMultiDelete } from "@/composables/useChatMultiDelete";
import { useChatPersona } from "@/composables/useChatPersona";
import { useChatPersistence } from "@/composables/useChatPersistence";
import { useChatPlusMenuRouter } from "@/composables/useChatPlusMenuRouter";
import { useChatScreenshot } from "@/composables/useChatScreenshot";
import { useChatForward } from "@/composables/useChatForward";
import { formatForwardedForPrompt } from "@/utils/chatForward";
import {
  buildMentionInstruction,
  describeGroupAction,
  findMentionedNames,
  findRemovedMemberByName,
  getGroupMemberAvatarUrl,
  getGroupMemberBaseName,
  getGroupMemberDisplayName,
  toPromptGroupMember,
  withLiveSubCharSnapshot,
} from "@/utils/groupMembers";
import {
  buildHostMessages,
  buildHostTranscript,
  buildRoundTableInstruction,
  buildSummaryMessages,
  formatRoundTableAssignments,
  buildVoteMessages,
  parseVote,
  tallyVotes,
  isRoundTableActive,
  MODEL_SELF_DESCRIPTION,
  orderRoundTableSpeakers,
  parseHostDecision,
  pickRoundTableMessages,
  sortByRoundTableOrder,
  type RoundTableSpeaker,
} from "@/utils/roundTable";
import { useChatSearch } from "@/composables/useChatSearch";
import { resolveLastSummaryTime, useChatSummaryDiary } from "@/composables/useChatSummaryDiary";
import {
  resolveSummaryReadCount,
  selectSummariesForPrompt,
} from "@/utils/summarySelection";
import { countTurnAiMessages } from "@/utils/unreadCount";
import { useChatTheater } from "@/composables/useChatTheater";
import { useHolidayTrigger } from "@/composables/useHolidayTrigger";
import { specialDayName, userBirthdayHoliday } from "@/utils/userBirthday";
import {
  useStreamingWindow,
  type PromptDebugMessage,
} from "@/composables/useStreamingWindow";
import { db, DB_STORES } from "@/db/database";
import { askChatModelAboutImage, readImageNote, resolveImageBase64 } from "@/services/imageNoteReader";
import {
  createChatRecord,
  deleteChatCascade,
  incrementLocalChatUnreadCount,
  loadChatById,
  loadChatsByCharacter,
  refreshChatDerivedMetadata,
  resolvePreferredDirectChat,
  renameChat,
  setLocalChatUnreadCount,
  setLastActiveChatId,
  toggleChatPinned,
} from "@/storage/chatStorage";
import {
  appendMessages,
  deleteMessage,
  loadMessagePage,
  loadMessageStats,
  loadMessages,
  saveMessages,
} from "@/storage/chatMessageStorage";
import type {
  ChatMessageCursor,
  ChatMessageStats,
} from "@/db/chatMessageStore";
import { PromptBuilder } from "@/engine/prompt/PromptBuilder";
import BlockService from "@/services/BlockService";
import {
  applyHtmlTemplateRules,
  buildHtmlTemplatePrompt,
  hasRenderableHtmlBlock,
} from "@/services/HtmlTemplateEngine";
import { proactiveMessageService } from "@/services/ProactiveMessageService";
import { loadLinkedMemories } from "@/services/linkedMemoryLoader";
import { getRegexedString, regex_placement } from "@/services/RegexEngine";
import {
  needsParsing,
  parseAffinityUpdateTags,
  parseAIResponse,
  parseCalendarEventTags,
  parseFoodRecordTags,
  parseTimeAdvanceTag,
  parseStoryStamps,
  parseTimeJumpTag,
  parseGroupChatResponse,
  type ParsedGroupMessage,
} from "@/services/ResponseParser";
import { createStTemplateContext } from "@/services/StTemplateContextService";
import {
  getNearbyPlaces,
  getWeatherByCity,
  getWeatherByCoords,
} from "@/services/WeatherService";
import {
  useCharactersStore,
  useChatStore,
  useLorebooksStore,
  useMusicStore,
  usePromptManagerStore,
  useSettingsStore,
  useStickerStore,
  useThemeStore,
} from "@/stores";
import { usePhoneCallStore } from "@/stores/phoneCall";
import { useMcpChatTools } from "@/composables/useMcpChatTools";
import ToolActivityRow from "@/components/common/ToolActivityRow.vue";
import DrawSessionCard from "@/components/common/DrawSessionCard.vue";
import PeekNoteNotice from "@/components/common/PeekNoteNotice.vue";
import { parsePeekNote } from "@/utils/peekLinks";
import type { RegexScript } from "@/types/character";
import { BUILTIN_CLEANUP_ITEMS } from "@/utils/builtinCleanup";
import type { LiveToolActivity } from "@/types/toolActivity";
import { finalizeLiveActivity, summarizeToolResult, upsertLiveActivity } from "@/utils/toolActivity";
import type { PendingToolConfirmation } from "@/services/toolCalling/types";
import { getToolHandledActions } from "@/services/toolCalling/tagOverlap";
import { createAppToolServices } from "@/services/toolCalling/appToolServices";
import { listCalendarEvents, saveCalendarEventOnce, withdrawCalendarEvent } from "@/services/calendarEvents";
import { buildUserCalendarPromptText, formatEventTime } from "@/utils/calendarEventFormat";
import type { CalendarEvent } from "@/types/calendar";
import { useRegexScriptsStore } from "@/stores/regexScripts";
import { useUserStore } from "@/stores/user";
import { useFitnessStore } from "@/stores/fitness";
import { settleUserTransfers, unsettleUserTransfers } from "@/utils/transferSettlement";
import { useChatCharWallet } from "@/composables/useChatCharWallet";
import { useChatDate } from "@/composables/useChatDate";
import DateCard from "@/components/date/DateCard.vue";
import DateSpotPicker from "@/components/date/DateSpotPicker.vue";
import { parseDateTags } from "@/utils/dateTags";
import { DATE_REQUEST_GUIDE, formatDuration } from "@/utils/dateLogic";
import { buildCharWalletPromptNote, creditCharWallet } from "@/services/charWallet";
import type {
  Chat,
  ChatAppearance,
  ChatLocationOverride,
  ChatMessage,
  CharStatus,
  FoodRecordRef,
  ForwardedFrom,
  GenerationDiagnostics,
  GenerationContaminationProbeResult,
  ImageStyleRef,
  PlurkActivity,
  RoundTableSettings,
  SubCharSource,
  SubCharUserBinding,
  SubCharAffinitySnapshot,
} from "@/types/chat";
import { useSubCharSources } from "@/composables/useSubCharSources";
import type {
  ChatScreenImageData as ImageData,
  ChatScreenMediaType as MediaType,
  ChatScreenMessage as Message,
  ChatScreenProps as ChatProps,
  PendingInjectedMessage,
} from "@/types/chatScreen";
import { createDefaultChat } from "@/types/chat";
import { formatMediaLogsForPrompt } from "@/types/mediaLog";
import { formatFoodLogsForPrompt } from "@/types/fitness";
import { formatFoodRecordForPrompt } from "@/utils/mealLogs";
import type { Lorebook } from "@/types/worldinfo";
import ejs from "ejs";
import {
  buildPostCallPrompt,
  createCallNotificationCard,
} from "@/utils/postCallReaction";
import {
  convertStoredMessageToUiMessage as mapStoredMessageToUiMessage,
  convertToStorableMessage as mapToStorableMessage,
} from "@/utils/chatMessageMapping";
import { buildChatMetadataFromState } from "@/utils/chatMetadataBuilder";
import { clampEditNoticeChance, DEFAULT_EDIT_NOTICE_CHANCE } from "@/utils/editNotice";
import { saveCharStatus } from "@/services/charStatus";
import {
  assignPicNotes,
  buildOwnImagesInstruction,
  buildPicNoteInstruction,
  describeImageForPrompt,
  extractPicNotes,
  findPrevTurnGeneratedImages,
  findTurnImageMessages,
  MAX_TURN_IMAGES,
  stripPicNote,
} from "@/utils/picNote";
import {
  buildPicGuide,
  buildStyleNotePrompt,
  getCharacterAppearanceTags,
  getUserAppearanceTags,
  parseStyleNoteReply,
} from "@/utils/picPromptGuide";
import { downscaleToolImages } from "@/services/mcp/mcpImages";
import {
  CHAT_TOOLS,
  CHOOSE_IMAGE_TOOL_NAME,
  DANBOORU_TAGS_TOOL_NAME,
  GENERATE_IMAGE_TOOL_NAME,
} from "@/services/toolCalling/chatTools";
import type { ImageToolService } from "@/services/toolCalling/toolServices";
import { isToolAllowed } from "@/services/toolCalling/permissions";
import type { DrawSession, DrawStep } from "@/types/drawSession";
import {
  cloneDrawSession,
  describeDrawSessionForPrompt,
  findDraft,
  findPrevTurnDrawSession,
  finalizeDrawSession,
  isDrawSessionTool,
  listDrafts,
  maxAttempt,
  stepFromToolCall,
  summarizeStepResult,
  upsertDrawStep,
} from "@/utils/drawSession";

const DANBOORU_TAGS_TOOL = CHAT_TOOLS.find((tool) => tool.name === DANBOORU_TAGS_TOOL_NAME);
const GENERATE_IMAGE_TOOL = CHAT_TOOLS.find((tool) => tool.name === GENERATE_IMAGE_TOOL_NAME);
/** 一次回覆最多用「試畫」工具畫幾張 */
const TOOL_DRAWS_PER_REPLY = 6;
import {
  applyCharPlannerOps,
  CHAR_PLANNER_CHANGED_EVENT,
  loadCharPlanner,
  markCharPlannerSeen,
  replaceCharPlannerState,
  replanCharPlannerForRound,
  type CharPlannerChangedDetail,
} from "@/services/charPlanner";
import type { CharPlanner } from "@/types/charPlanner";
import {
  buildPlannerPromptText,
  formatPlanTime,
  parseCharPlannerTags,
  shiftDate,
  toDateString,
} from "@/utils/charPlanner";
import { addCharNote, markMoodReplied } from "@/services/noteBoard";
import { getNoteBoardPromptContext } from "@/services/noteBoardPrompt";
import { createGreetingMessages } from "@/utils/chatGreetingMessages";
import {
  loadAndRepairChatMessages,
  repairSystemSenderRegressionIfNeeded,
} from "@/utils/chatMessageLoading";
import { ensureChatAudioMigrated } from "@/db/messageAudio";
import { chatPerfEnabled, chatPerfMark } from "@/utils/chatPerformanceDebug";
import { shouldReloadAfterGeneration } from "@/utils/chatGenerationReload";
import { resolveBarStyle } from "@/utils/chatAppearanceVars";
import { buildChatSkinAttrs, buildChatSkinVars, resolveChatSkins } from "@/utils/chatSkinResolve";
import { getChatSkinPiece } from "@/data/chatSkins";
import {
  hasMoreHistoryFromMetadata,
  prependUniqueMessages,
  shouldLoadOlderMessages,
} from "@/utils/chatPaging";
import { getTtsAudioRenderKey } from "@/utils/ttsRenderKey";
import { PLURK_SHARE_COUNTS } from "@/utils/plurkShare";
import type { ParsedPlurkComment } from "@/utils/plurkShare";
import type { TTSLanguageMode } from "@/utils/ttsTextSelector";
import {
  computed,
  nextTick,
  onMounted,
  onUnmounted,
  ref,
  toRaw,
  watch,
  watchEffect,
} from "vue";

const props = withDefaults(defineProps<ChatProps>(), {
  chatId: "",
  characterId: "",
  characterName: "角色",
  characterAvatar: "",
  pendingAppearance: undefined,
  pendingMessage: "",
  startPhoneCall: false,
  openDatePicker: false,
  incomingCallReason: "",
});

// Emits
const emit = defineEmits<{
  (e: "back"): void;
  (e: "settings"): void;
  (e: "menu"): void;
  (
    e: "navigate",
    page: "character" | "worldbook" | "settings" | "shop" | "media-log" | "peek-phone",
  ): void;
  (e: "editCharacter", id: string): void;
  (e: "editLorebook", id: string): void;
  (e: "appearanceApplied"): void;
  (e: "pendingMessageConsumed"): void;
  (e: "phoneCallStarted"): void;
  (e: "datePickerOpened"): void;
  (e: "incomingCallConsumed"): void;
  (e: "openChat", chatId: string, characterId: string): void;
  (e: "chatSwitched", chatId: string): void;
  (e: "openPlurkThread", target: { postId: string; commentId?: string }): void;
  (e: "openLiuyaoReading", readingId: string): void;
}>();


const onHeaderSelectPersona = (...args: any[]) => selectPersona(args[0] as string);
const onHeaderOpenGame = (...args: any[]) =>
  openGame(args[0] as "dishwashing" | "fishing" | "gambling" | "merit");
const onHeaderSetFakeTimeMode = (...args: any[]) =>
  setFakeTimeMode(args[0] as "real" | "loop" | "offset" | "story");
const onHeaderUpdateFakeTimeLoopStart = (...args: any[]) =>
  updateFakeTimeLoopStart(args[0] as string);
const onHeaderUpdateFakeTimeLoopEnd = (...args: any[]) =>
  updateFakeTimeLoopEnd(args[0] as string);
const onHeaderAdvanceStoryTime = (...args: any[]) =>
  advanceStoryTime(Number(args[0]));
const onHeaderSetEditNoticeChance = (...args: any[]) =>
  setEditNoticeChance(Number(args[0]));
const onHeaderSetCharAwayEnabled = (...args: any[]) =>
  setCharAwayEnabled(Boolean(args[0]));
const onHeaderSetCharSleepEnabled = (...args: any[]) =>
  setCharSleepEnabled(Boolean(args[0]));
const onHeaderSetCharBusyEnabled = (...args: any[]) =>
  setCharBusyEnabled(Boolean(args[0]));
const onHeaderSetPlurkShareCount = (...args: any[]) =>
  setPlurkShareCount(Number(args[0]));
const onHeaderUpdateOffsetStartDateTime = (...args: any[]) =>
  updateOffsetStartDateTime(args[0] as string);
const onHeaderNavigate = (...args: any[]) =>
  navigateTo(args[0] as "character" | "worldbook" | "settings" | "peek-phone");

// 快捷導航
const showCharacterNavModal = ref(false);
const showWorldbookNavModal = ref(false);

function navigateTo(page: "character" | "worldbook" | "settings" | "peek-phone") {
  showMoreMenu.value = false;
  showRail.value = false;
  
  if (page === "character") {
    if (!isGroupChat.value && currentCharacter.value) {
      showCharacterNavModal.value = true;
    } else {
      emit("navigate", "character");
    }
    return;
  }
  
  if (page === "worldbook") {
    if (!isGroupChat.value && currentCharacter.value && currentCharacter.value.lorebookIds && currentCharacter.value.lorebookIds.length > 0) {
      showWorldbookNavModal.value = true;
    } else {
      emit("navigate", "worldbook");
    }
    return;
  }

  emit("navigate", page);
}

function handleCharacterNavChoice(choice: 'edit' | 'list') {
  showCharacterNavModal.value = false;
  if (choice === 'edit' && currentCharacter.value) {
    emit("editCharacter", currentCharacter.value.id);
  } else {
    emit("navigate", "character");
  }
}

function handleWorldbookNavChoice(choice: 'edit' | 'list') {
  showWorldbookNavModal.value = false;
  if (choice === 'edit' && currentCharacter.value && currentCharacter.value.lorebookIds && currentCharacter.value.lorebookIds.length > 0) {
    emit("editLorebook", currentCharacter.value.lorebookIds[0]);
  } else {
    emit("navigate", "worldbook");
  }
}

// Stores
const chatStore = useChatStore();
const charactersStore = useCharactersStore();
const settingsStore = useSettingsStore();
const themeStore = useThemeStore();
const lorebooksStore = useLorebooksStore();
const stickerStore = useStickerStore();
const userStore = useUserStore();
const fitnessStore = useFitnessStore();
const musicStore = useMusicStore();
const gameEconomyStore = useGameEconomyStore();
const affinityStore = useAffinityStore();
const chatVariablesStore = useChatVariablesStore();
const regexScriptsStore = useRegexScriptsStore();
const phoneCallStore = usePhoneCallStore();
const weatherStore = useWeatherStore();
const selfHostedSyncStore = useSelfHostedSyncStore();

// 通知 Store
import { useNotificationStore } from "@/stores/notification";
const notificationStore = useNotificationStore();

// 全局錢包 ID
const GLOBAL_WALLET_ID = "global";

// 噗浪發文
import {
  getSocialPostsForPrompt,
  publishCharacterPlurk,
} from "@/services/PlurkPostService";
// 噗浪分享：提示詞、角色去留言、換輪次時收回／補回留言
import {
  buildPlurkShareGuideForChat,
  applyCharPlurkComment,
  removePlurkActivity,
  restorePlurkActivity,
} from "@/services/plurkShareRuntime";

// 使用者 Store
import {
  getIncomingCallScheduler,
  type CharacterInfo,
} from "@/services/IncomingCallScheduler";
import type { FoodRecordData, ScheduleCallData } from "@/services/ResponseParser";
import {
  initRedPacketState,
  applyClaim as applyRedpacketClaim,
  canClaim as canClaimRedpacket,
  findClaimableRedPacket,
  userSpokeVoice,
  fuzzyVoiceMatch,
} from "@/services/RedPacketService";
import { useWeatherStore } from "@/stores/weather";
import type { CalendarEventData } from "@/types/calendar";
import type { Holiday } from "@/types/holiday";
import type { PendingCall } from "@/types/incomingCall";
import {
  detectTodayHoliday,
  detectUpcomingHolidays,
  getLunarDateString,
} from "@/utils/holidayDetector";

// ===== 使用者 Persona（由 useChatPersona composable 管理，見下方初始化） =====
// _restoreGlobalPersona → persona.restoreGlobalPersona
// showPersonaSelector, showPersonaEditPanel, chatPersonaOverride, hasPersonaOverride,
// effectivePersona, togglePersonaSelector, selectPersona, openPersonaEditPanel, savePersonaEdit
// 均由 composable 提供

// 當前聊天綁定的 persona ID（用於保存時避免被全局 currentPersonaId 覆蓋）
// 解決切換聊天時的競態條件：組件卸載時的 pending save 可能讀到新聊天的全局 persona
const chatBoundPersonaId = ref<string | null>(null);

const promptManagerStore = usePromptManagerStore();

// 當前聊天 ID
const currentChatId = ref<string | null>(null);
const pendingToolConfirmation = ref<PendingToolConfirmation | null>(null);
/** 本輪的工具狀態：生成中即時顯示；角色訊息出現後改存到該輪第一則角色訊息 */
const liveToolActivity = ref<LiveToolActivity[]>([]);
const { buildChatTools } = useMcpChatTools();
let activeToolDecision: ((decision: "approve" | "reject" | null) => void) | null = null;
const activeChatId = computed(() => currentChatId.value ?? "");
// 現有聊天的完整資料（包含外觀）尚未從 IDB 還原前，不得用初始空狀態回寫 metadata。
const isChatHydrated = ref(false);
// 返回按鈕已發起保存時，卸載清理不再重複發起第二次保存。
const hasStartedExitSave = ref(false);

// ===== AI 生成狀態 composable =====
const {
  isGenerating,
  startChatGeneration,
  updateChatGenerationContent,
  completeChatGeneration,
  setChatGenerationError,
  stopChatGeneration,
  isChatGenerating,
  getChatGenerationTask,
  markRemoteChatGenerationTask,
  setChatGenerationRecoveryLocked,
  isChatGenerationRecoveryLocked,
} = useChatGeneration({ currentChatId });

const isChatInputStrongLocked = computed(
  () => isGenerating.value || isChatGenerationRecoveryLocked(),
);

function normalizeRemoteGenerationEndpoint(endpoint: string): string {
  return endpoint.trim().replace(/\/chat\/completions\/?$/, "").replace(/\/$/, "");
}

function createRemoteGenerationParams(chatSettings: {
  maxResponseLength?: number;
  temperature?: number;
  topP?: number;
}): Record<string, unknown> {
  return {
    max_tokens: chatSettings.maxResponseLength,
    temperature: chatSettings.temperature,
    top_p: chatSettings.topP,
  };
}

// ===== 節日主動祝福觸發 =====
// 進入聊天時，若今天是節日且尚未觸發，角色會主動發送祝福
const holidayChatId = computed(() => currentChatId.value ?? undefined);
useHolidayTrigger(holidayChatId, async (holiday: Holiday) => {
  // 建構節日提示詞，注入到 API prompt 中（不會出現在聊天記錄裡）
  const userName = userStore.currentPersona?.name || "User";
  const charName =
    currentCharacter.value?.data?.name || props.characterName || "角色";
  const isFaceToFace = chatFaceToFaceMode.value;

  const basePrompt = holiday.aiPrompt
    ? holiday.aiPrompt
        .replace(/\{\{user\}\}/g, userName)
        .replace(/\{\{char\}\}/g, charName)
    : `今天是 ${holiday.name}！請讓 ${charName} 祝賀 ${userName} ${holiday.name}快樂。`;

  const fullPrompt = isFaceToFace
    ? `${basePrompt}

要求：
1. 根據目前的劇情脈絡和你與 ${userName} 的關係親密度來決定祝福方式
2. 如果關係還不夠熟，用禮貌但保持距離的方式祝福，不要過度親密
3. 只有在關係夠親密時才考慮使用 <pay> 發紅包，不熟的話不需要
4. 表達符合角色性格的情感，可以用 *動作描寫* 增加氛圍
5. 用面對面模式的敘事風格，自然地融入當前場景`
    : `${basePrompt}

要求：
1. 根據目前的對話脈絡和你與 ${userName} 的關係親密度來決定祝福方式
2. 如果關係還不夠熟，用禮貌但保持距離的方式祝福，不要過度親密
3. 只有在關係夠親密時才考慮使用 <pay> 發紅包，不熟的話不需要
4. 表達符合你性格的情感，語氣要自然真實
5. 可以使用表情符號`;

  await triggerAIResponse({ holidayTriggerPrompt: fullPrompt });
}, () => {
  // 生日優先；同一天也是節日的話合在一起祝
  const holiday = detectTodayHoliday();
  return userBirthdayHoliday(userStore.currentPersona?.birthday, undefined, holiday) ?? holiday;
});

// 群聊相關狀態
const currentChatData = ref<Chat | null>(null);
const isGroupChat = computed(() => currentChatData.value?.isGroupChat === true);
const groupMetadata = computed(() => currentChatData.value?.groupMetadata);
// 是否使用群聊模式的提示詞（多人卡 + 面對面 = 不使用群聊提示詞）
const useGroupChatMode = computed(() => {
  if (groupMetadata.value?.isMultiCharCard && chatFaceToFaceMode.value) {
    return false;
  }
  return isGroupChat.value;
});
// 是否使用群聊解析器（多人卡 + 面對面模式用普通解析器，輸出是小說式一整段）
const useGroupChatParser = computed(() => {
  if (groupMetadata.value?.isMultiCharCard && chatFaceToFaceMode.value) {
    return false;
  }
  return isGroupChat.value;
});
const groupDisplayName = computed(
  () => groupMetadata.value?.groupName || props.characterName,
);
const groupMemberCount = computed(() => {
  if (!groupMetadata.value) return 0;
  // 多人卡模式：從 multiCharMembers 計算
  if (
    groupMetadata.value.isMultiCharCard &&
    groupMetadata.value.multiCharMembers
  ) {
    return groupMetadata.value.multiCharMembers.length;
  }
  return groupMetadata.value.members?.length || 0;
});

// 群聊成員頭像版本鍵（用於 v-memo，當頭像變更時觸發重新渲染）
const groupMemberAvatarVersion = computed(() => {
  const meta = groupMetadata.value;
  if (!meta) return '';
  const subs = (meta.multiCharMembers || []).map(
    (m) => `${m.id}:${m.name}:${(m.avatar || '').slice(-16)}`,
  );
  const virtuals = (meta.members || [])
    .filter((m) => m.isVirtual)
    .map((m) => `${m.characterId}:${(m.avatar || '').slice(-16)}`);
  return [...subs, ...virtuals].join(',');
});

// 被移出成員的版本鍵（v-memo 用）：拉回後「拉回群裡」按鈕要消失
const removedMembersVersion = computed(() =>
  (groupMetadata.value?.removedMembers ?? []).map((m) => m.characterId).join(','),
);

// 群聊成員資訊（用於 ChatInfoModal）
const groupMembersForInfo = computed(() => {
  if (!isGroupChat.value || !groupMetadata.value) return [];

  // 多人卡模式：從 multiCharMembers 構建
  if (
    groupMetadata.value.isMultiCharCard &&
    groupMetadata.value.multiCharMembers
  ) {
    return groupMetadata.value.multiCharMembers.map((member) => ({
      characterId: member.id,
      name: member.name,
      nickname: undefined,
      avatar: member.avatar,
      isAdmin: false,
      isMuted: false,
      subCharSource: member.source,
      isPersonaMember: member.isPersonaMember,
      boundPersonaName:
        member.userBinding?.mode === "bound"
          ? member.userBinding.boundPersonaName
          : undefined,
      relationLabel:
        member.userBinding?.mode === "bound"
          ? member.userBinding.relationLabel
          : undefined,
      affinityEnabled: member.affinity?.enabled,
    }));
  }

  // 普通群聊：角色卡成員的名字、頭像看角色卡；虛擬成員（手動 / persona / 引入）看成員自己
  return groupMetadata.value.members.map((member) => ({
    characterId: member.characterId,
    name: getGroupMemberBaseName(member, charactersStore.characters),
    nickname: member.nickname,
    avatar: getGroupMemberAvatarUrl(member, charactersStore.characters),
    isAdmin: member.isAdmin,
    isMuted: member.isMuted,
    isVirtual: !!member.isVirtual,
    apiProfileId: member.apiProfileId,
    fallbackApiProfileId: member.fallbackApiProfileId,
    isModelSelf: !!member.isModelSelf,
    roundTableUsage: groupMetadata.value?.roundTableUsage?.[member.characterId],
    stance: member.stance,
    assignment: member.assignment,
    subCharSource: member.source,
    isPersonaMember: member.isPersonaMember,
    boundPersonaName:
      member.userBinding?.mode === "bound"
        ? member.userBinding.boundPersonaName
        : undefined,
    relationLabel:
      member.userBinding?.mode === "bound"
        ? member.userBinding.relationLabel
        : undefined,
    affinityEnabled: member.affinity?.enabled,
  }));
});

// @點名的對象：群裡能發言的成員（被禁言的不列；多人卡是子角色）
const mentionCandidates = computed(() =>
  groupMembersForInfo.value
    .filter((m) => !m.isMuted)
    .map((m) => ({
      id: m.characterId,
      name: (m.nickname || m.name || "").trim(),
      avatar: m.avatar || "",
    }))
    .filter((m) => m.name),
);

// 在輸入框最後插入「@名字 」並把焦點放回輸入框
function insertMention(name: string) {
  const text = inputText.value;
  const needsSpace = text.length > 0 && !/\s$/.test(text);
  inputText.value = `${text}${needsSpace ? " " : ""}@${name} `;
  nextTick(() => {
    const el = messageInputRef.value;
    if (!el) return;
    el.focus();
    el.setSelectionRange(el.value.length, el.value.length);
    autoResizeInput();
  });
}

// 群組詳情成員卡片的「在聊天裡 @他」：關掉詳情頁，輸入框補上 @名字
function handleMentionFromDetails(name: string) {
  closeChatDetails();
  insertMention(name);
}

// 訊息資訊（用於 ChatInfoModal，包含 senderCharacterId）
const messagesForInfo = computed(() => {
  return messages.value.map((m) => ({
    id: m.id,
    role: m.role,
    content: m.content,
    timestamp: m.timestamp,
    senderCharacterId: m.senderCharacterId,
    senderCharacterName: m.senderCharacterName,
  }));
});

function resolveGroupMemberByName(
  senderName: string,
  exactOnly = false,
): {
  characterId?: string;
  avatar: string;
  canonicalName: string;
} {
  const rawName = senderName.trim();
  if (!groupMetadata.value || !rawName) {
    return {
      characterId: undefined,
      avatar: "",
      canonicalName: rawName,
    };
  }

  const candidateNames = [
    rawName,
    rawName.replace(/[（(][^）)]*[）)]$/u, "").trim(),
  ].filter((name, index, arr) => !!name && arr.indexOf(name) === index);

  if (
    groupMetadata.value.isMultiCharCard &&
    groupMetadata.value.multiCharMembers
  ) {
    for (const candidate of candidateNames) {
      const member = groupMetadata.value.multiCharMembers.find(
        (m) => m.name === candidate,
      );
      if (member) {
        return {
          characterId: member.id,
          avatar: member.avatar || "",
          canonicalName: member.name,
        };
      }
    }

    return {
      characterId: undefined,
      avatar: "",
      canonicalName: rawName,
    };
  }

  // 第一輪：精確匹配
  for (const candidate of candidateNames) {
    for (const member of groupMetadata.value.members) {
      // 虛擬成員（手動 / persona / 引入無真實卡）：以 member 自帶名稱比對
      if (member.isVirtual) {
        const aliases = [member.nickname, member.name]
          .map((name) => name?.trim())
          .filter(
            (name, index, arr): name is string =>
              !!name && arr.indexOf(name) === index,
          );
        if (aliases.includes(candidate)) {
          return {
            characterId: member.characterId,
            avatar: member.avatar || "",
            canonicalName:
              member.nickname?.trim() || member.name?.trim() || rawName,
          };
        }
        continue;
      }

      const char = charactersStore.characters.find(
        (c) => c.id === member.characterId,
      );
      const aliases = [member.nickname, char?.nickname, char?.data?.name]
        .map((name) => name?.trim())
        .filter((name, index, arr): name is string => !!name && arr.indexOf(name) === index);

      if (aliases.includes(candidate)) {
        return {
          characterId: member.characterId,
          avatar: char?.avatar || "",
          canonicalName: member.nickname?.trim() || char?.nickname?.trim() || char?.data?.name || rawName,
        };
      }
    }
  }

  // 第二輪：部分匹配（當 AI 使用複合名稱中的單一名稱時）
  // 例如：AI 輸出 "雪拉比" 應該匹配到群組成員 "基拉祈和雪拉比"
  // 踢人、禁言這類會改資料的動作不走部分匹配，避免對錯人
  if (exactOnly) {
    return { characterId: undefined, avatar: "", canonicalName: rawName };
  }
  for (const candidate of candidateNames) {
    // 候選名稱至少要有 2 個字元才進行部分匹配，避免誤匹配
    if (candidate.length < 2) continue;

    for (const member of groupMetadata.value.members) {
      if (member.isVirtual) {
        const aliases = [member.nickname, member.name]
          .map((name) => name?.trim())
          .filter((name): name is string => !!name);
        
        // 檢查候選名稱是否為任一別名的子字串
        const matchedAlias = aliases.find((alias) => alias.includes(candidate));
        if (matchedAlias) {
          return {
            characterId: member.characterId,
            avatar: member.avatar || "",
            canonicalName:
              member.nickname?.trim() || member.name?.trim() || rawName,
          };
        }
        continue;
      }

      const char = charactersStore.characters.find(
        (c) => c.id === member.characterId,
      );
      const aliases = [member.nickname, char?.nickname, char?.data?.name]
        .map((name) => name?.trim())
        .filter((name): name is string => !!name);

      // 檢查候選名稱是否為任一別名的子字串
      const matchedAlias = aliases.find((alias) => alias.includes(candidate));
      if (matchedAlias) {
        return {
          characterId: member.characterId,
          avatar: char?.avatar || "",
          canonicalName: member.nickname?.trim() || char?.nickname?.trim() || char?.data?.name || rawName,
        };
      }
    }
  }

  return {
    characterId: undefined,
    avatar: "",
    canonicalName: rawName,
  };
 }

// 群聊輔助：根據角色名稱取得角色頭像
function getGroupMemberAvatar(senderName: string): string {
  return resolveGroupMemberByName(senderName).avatar;
}

// 群聊輔助：根據角色名稱取得角色 ID
function getGroupMemberIdByName(senderName: string): string | undefined {
  return resolveGroupMemberByName(senderName).characterId;
}

/** 群管理動作的結果：applied 生效、blocked 被規則擋下、not-found 對不到人、ignored 不改資料 */
type GroupActionResult = "applied" | "blocked" | "not-found" | "ignored";

// 套用 AI 輸出的群管理動作（改群名、移出、拉回、禁言）。
// 移出與禁言只認完全相同的名字；移出的成員資料保留在 removedMembers，之後可以拉回；
// 群裡至少留 2 位成員。多人卡的子角色是卡的一部分，移出／禁言只當劇情，不改資料
function applyGroupActionToMetadata(parsedMsg: ParsedGroupMessage): GroupActionResult {
  const meta = currentChatData.value?.groupMetadata;
  if (!meta) return "ignored";
  const type = parsedMsg.groupActionType;
  if (type === "rename") {
    const newName = parsedMsg.groupActionValue?.trim();
    if (newName) meta.groupName = newName;
    return "applied";
  }
  if (meta.isMultiCharCard || !parsedMsg.groupActionTarget) return "ignored";

  if (type === "invite") {
    const removed = findRemovedMemberByName(
      meta.removedMembers ?? [],
      parsedMsg.groupActionTarget,
      charactersStore.characters,
    );
    if (!removed) return "not-found";
    restoreRemovedMember(removed.characterId);
    return "applied";
  }

  const targetId = resolveGroupMemberByName(parsedMsg.groupActionTarget, true).characterId;
  const member = targetId
    ? meta.members.find((m) => m.characterId === targetId)
    : undefined;
  if (!member) return "not-found";
  if (type === "kick") {
    if (meta.members.length <= 2) return "blocked";
    meta.members = meta.members.filter((m) => m.characterId !== member.characterId);
    meta.removedMembers = [
      ...(meta.removedMembers ?? []).filter((m) => m.characterId !== member.characterId),
      { ...member, removedAt: Date.now(), removedBy: parsedMsg.groupActionActor || undefined },
    ];
    return "applied";
  }
  if (type === "mute" || type === "unmute") {
    member.isMuted = type === "mute";
    return "applied";
  }
  return "ignored";
}

// 群管理動作要顯示的訊息。移出被規則擋下時改成說明；
// 移出、拉回對不到人時不顯示，畫面不能說有人進出群卻沒有發生
function buildGroupActionMessage(
  parsedMsg: ParsedGroupMessage,
  index: number,
  result: GroupActionResult,
): Message | null {
  const type = parsedMsg.groupActionType;
  const base = { id: `msg_${Date.now()}_${index}`, role: "system" as const, timestamp: Date.now() + index };
  if ((type === "kick" || type === "invite") && result === "not-found") {
    console.log(`[ChatScreen] 群管理 ${type} 對不到成員「${parsedMsg.groupActionTarget}」，略過`);
    return null;
  }
  if (result === "blocked") {
    return {
      ...base,
      content: `${parsedMsg.groupActionActor || "有人"} 想把 ${parsedMsg.groupActionTarget} 移出群聊，但群裡至少要留 2 位成員`,
    };
  }
  return {
    ...base,
    content: "",
    isGroupAction: true,
    groupActionType: type,
    groupActionActor: parsedMsg.groupActionActor,
    groupActionTarget: parsedMsg.groupActionTarget ?? undefined,
    groupActionValue: parsedMsg.groupActionValue ?? undefined,
  };
}

// 把被移出的成員拉回群裡：重新入群，管理員與禁言都重設
function restoreRemovedMember(characterId: string): boolean {
  const meta = currentChatData.value?.groupMetadata;
  const removed = meta?.removedMembers?.find((m) => m.characterId === characterId);
  if (!meta || !removed) return false;
  const { removedAt: _removedAt, removedBy: _removedBy, ...member } = removed;
  meta.removedMembers = meta.removedMembers!.filter((m) => m.characterId !== characterId);
  if (!meta.members.some((m) => m.characterId === characterId)) {
    meta.members.push({ ...member, isAdmin: false, isMuted: false, joinedAt: Date.now() });
  }
  return true;
}

// 使用者自己把人拉回來（聊天裡的按鈕、群組詳情）：留一則群管理訊息，AI 才知道他回來了
async function restoreRemovedMemberByUser(characterId: string) {
  const meta = currentChatData.value?.groupMetadata;
  const removed = meta?.removedMembers?.find((m) => m.characterId === characterId);
  if (!removed || !restoreRemovedMember(characterId)) return;
  messages.value.push({
    id: `msg_${Date.now()}_invite`,
    role: "system",
    content: "",
    timestamp: Date.now(),
    isGroupAction: true,
    groupActionType: "invite",
    groupActionActor: effectivePersona.value?.name || userStore.currentName || "我",
    groupActionTarget: getGroupMemberDisplayName(removed, charactersStore.characters),
  });
  scrollToBottom();
  await saveChatImmediate();
}

// 聊天裡「移出群聊」訊息上的「拉回群裡」（參數是被移出者的名字）
function onRestoreGroupMemberFromMessage(...args: any[]) {
  const removed = findRemovedMemberByName(
    groupMetadata.value?.removedMembers ?? [],
    String(args[0] ?? ""),
    charactersStore.characters,
  );
  if (removed) void restoreRemovedMemberByUser(removed.characterId);
}

// 這個名字是不是已被移出、還沒拉回的成員
function isRemovedMemberName(name?: string): boolean {
  if (!name) return false;
  return !!findRemovedMemberByName(
    groupMetadata.value?.removedMembers ?? [],
    name,
    charactersStore.characters,
  );
}

// 被禁言或已被移出的成員不能在群裡發一般訊息（多人卡沒有禁言和移出）
function isSilencedGroupSender(senderCharId: string | undefined, rawName: string): boolean {
  if (groupMetadata.value?.isMultiCharCard) return false;
  if (senderCharId) {
    return !!groupMetadata.value?.members.find((m) => m.characterId === senderCharId)?.isMuted;
  }
  return isRemovedMemberName(rawName);
}

// 私信要送進哪個角色的私聊：只有真的角色卡才有私聊；
// 多人卡裡引入自角色卡的子角色，送進那張卡的私聊；其他（虛擬成員、本卡子角色）只留在群裡
function resolveDmCharacterId(senderCharId?: string): string | undefined {
  if (!senderCharId) return undefined;
  const exists = (id: string) => charactersStore.characters.some((c) => c.id === id);
  if (exists(senderCharId)) return senderCharId;
  const sub = groupMetadata.value?.multiCharMembers?.find((m) => m.id === senderCharId);
  if (sub?.source === "character" && sub.sourceId && exists(sub.sourceId)) {
    return sub.sourceId;
  }
  return undefined;
}

// 群聊訊息的發送者頭像：先用 ID 找成員（子角色、虛擬成員的頭像存在成員身上），
// 再用名字找，最後才用訊息當時存下的頭像
function getGroupSenderAvatar(message: Message): string {
  const meta = groupMetadata.value;
  const id = message.senderCharacterId;
  if (meta?.isMultiCharCard) {
    const sub = id ? meta.multiCharMembers?.find((m) => m.id === id) : undefined;
    if (sub) return sub.avatar || "";
    const byName = message.senderCharacterName
      ? getGroupMemberAvatar(message.senderCharacterName)
      : "";
    return byName || message.senderCharacterAvatar || "";
  }
  if (id) {
    const member = meta?.members.find((m) => m.characterId === id);
    if (member?.isVirtual) return member.avatar || message.senderCharacterAvatar || "";
    const avatar = getCharacterAvatar(id);
    if (avatar) return avatar;
  }
  return message.senderCharacterAvatar || "";
}

/**
 * 構建群聊記錄數據（用於私信中的群聊記錄卡片）
 * @param msgs 當前群聊訊息列表
 * @param maxRounds 最多取幾輪（預設 15）
 */
function buildGroupChatHistoryData(
  msgs: Message[],
  maxRounds: number = 15,
): ChatMessage["groupChatHistoryData"] | null {
  if (!msgs || msgs.length === 0) return null;

  // 過濾出有效的聊天訊息（排除系統訊息、私信通知等）
  const validMsgs = msgs.filter(
    (m) =>
      m.content &&
      !m.isPrivateMessage &&
      !m.isGroupAction &&
      !m.isRecall &&
      (m.role === "user" || m.role === "ai"),
  );

  // 取最近 maxRounds 條
  const recent = validMsgs.slice(-maxRounds);
  if (recent.length === 0) return null;

  const groupName = groupMetadata.value?.groupName || "群聊";
  const messages = recent.map((m) => {
    const senderName =
      m.role === "user"
        ? userStore.currentPersona?.name || "我"
        : m.senderCharacterName || "角色";
    let content = m.content;
    // 簡化特殊內容
    if (content.startsWith("[sticker:")) {
      content = "[表情]";
    } else if (content.startsWith("<pic>")) {
      content = "[圖片]";
    } else if (content.startsWith("🎤 ")) {
      content = "[語音]";
    }
    return {
      senderName,
      content,
      timestamp: m.timestamp,
      isUser: m.role === "user",
    };
  });

  return { groupName, messages };
}

// 當前角色（用於構建 prompt）
const currentCharacter = computed(() => {
  // 優先使用 characterId 查找
  if (props.characterId) {
    return charactersStore.characters.find((c) => c.id === props.characterId);
  }
  // 備用：使用 characterName 查找
  return charactersStore.characters.find(
    (c) =>
      c.nickname === props.characterName || c.data.name === props.characterName,
  );
});

// 普通群聊組 prompt 用的主角色卡：建群時的第一位成員可能已被移出、角色卡也可能被刪，
// 改用目前還在群裡、角色卡還在的成員（原本那位還在就照用）
const groupPromptHostCharacter = computed(() => {
  const meta = currentChatData.value?.groupMetadata;
  if (!currentChatData.value?.isGroupChat || !meta || meta.isMultiCharCard) {
    return currentCharacter.value;
  }
  const memberIds = meta.members
    .filter((m) => !m.isVirtual)
    .map((m) => m.characterId);
  const ordered =
    props.characterId && memberIds.includes(props.characterId)
      ? [props.characterId, ...memberIds]
      : memberIds;
  for (const id of ordered) {
    const found = charactersStore.characters.find((c) => c.id === id);
    if (found) return found;
  }
  return currentCharacter.value;
});

// 頂欄顯示名稱（即時從 store 讀取，暱稱優先）
const displayCharacterName = computed(() => {
  const char = currentCharacter.value;
  return char?.nickname || char?.data?.name || props.characterName;
});

/** 角色顯示名稱（暱稱優先），與群聊 prompt 的成員名一致；記憶互通用 */
function getCharacterDisplayName(characterId: string): string | undefined {
  const char = charactersStore.characters.find((c) => c.id === characterId);
  return char?.nickname || char?.data?.name;
}

// 根據 characterId 獲取角色頭像
function getCharacterAvatar(characterId: string): string {
  const char = charactersStore.characters.find((c) => c.id === characterId);
  return char?.avatar || "";
}

// 根據 characterId 獲取角色名稱
function getCharacterNameById(characterId: string): string {
  const char = charactersStore.characters.find((c) => c.id === characterId);
  return char?.data?.name || "未知";
}

// 訊息列表（從 store 或新建）
const messages = ref<Message[]>([]);

// ===== 歸檔：在歸檔的聊天裡送出訊息，整列就回到聊天列表 =====
const archiveRestoredShown = ref(false);
const archiveNotice = computed(() => {
  if (currentChatData.value?.archivedAt) return "已歸檔 · 送出訊息就會移回聊天列表";
  return archiveRestoredShown.value ? "已移回聊天列表" : "";
});
// 只認打開這個聊天之後才送出的訊息，載入舊紀錄或切換聊天檔不算
let archiveWatchSince = Date.now();
watch(
  () => currentChatId.value,
  () => {
    archiveWatchSince = Date.now();
    archiveRestoredShown.value = false;
  },
);
watch(
  () => messages.value.length,
  () => {
    const chat = currentChatData.value;
    const chatId = currentChatId.value;
    if (!chat?.archivedAt || !chatId) return;
    const last = messages.value[messages.value.length - 1];
    if (!last || last.role !== "user" || last.isSystemNotification) return;
    if ((last.timestamp || 0) < archiveWatchSince) return;
    chat.archivedAt = 0;
    archiveRestoredShown.value = true;
    setTimeout(() => (archiveRestoredShown.value = false), 4000);
    void unarchiveChatRowOf(chatId).catch((e) =>
      console.error("[ChatArchive] 取消歸檔失敗:", e),
    );
  },
);

// ===== 訊息分頁顯示（性能優化） =====
const MESSAGE_PAGE_SIZE = 50; // 每次載入的訊息數量
const visibleCount = ref(MESSAGE_PAGE_SIZE); // 當前顯示的訊息數量
const isLoadingMore = ref(false); // 是否正在載入更多
const loadMoreSentinelRef = ref<HTMLElement | null>(null); // 頂部哨兵元素
let messagePageBefore: ChatMessageCursor | null = null;
const hasMoreChatMessages = ref(false);
let allMessagesLoaded = false;
let pagingGeneration = 0;
let fullHistoryMessages: Message[] | null = null;
let fullHistoryLoadPromise: Promise<void> | null = null;

// ===== 聊天側效 composable（外賣時間閘門 / pending 注入 / 外部訊息 reload） =====
const {
  waimaiProgressNow,
  isMessageDisplayable,
  markInitialChatLoadDone,
  injectPendingMessage,
} = useChatSideEffects({
  messages,
  pendingMessage: () => props.pendingMessage,
  currentChatId,
  isChatGenerating,
  loadOrCreateChat,
  scrollToBottom,
  saveChatImmediate,
  emitPendingMessageConsumed: () => emit("pendingMessageConsumed"),
});

const SEARCH_CONTEXT_BEFORE_COUNT = 30;
const SEARCH_CONTEXT_AFTER_COUNT = 30;
const MAX_SEARCH_RESULT_ITEMS = 80;
const isSearchContextMode = ref(false);
const searchContextTargetId = ref<string | null>(null);
const searchContextMessages = ref<Message[]>([]);
const searchJumpStatus = ref<"idle" | "loading" | "error">("idle");

function exitSearchContextMode() {
  isSearchContextMode.value = false;
  searchContextTargetId.value = null;
  searchContextMessages.value = [];
  searchJumpStatus.value = "idle";
}

// 可見訊息列表（正常模式只渲染最後 N 條；搜尋定位模式只渲染目標附近上下文）
const visibleMessages = computed(() => {
  const now = waimaiProgressNow.value;
  if (isSearchContextMode.value) {
    return placeWaimaiProgressChronologically(searchContextMessages.value).filter((m) => isMessageDisplayable(m, now));
  }

  const filteredMessages = placeWaimaiProgressChronologically(messages.value).filter((m) => isMessageDisplayable(m, now));
  const total = filteredMessages.length;
  const result = total <= visibleCount.value
    ? filteredMessages
    : filteredMessages.slice(total - visibleCount.value);
  chatPerfMark("visibleMessages:computed", {
    totalMessages: messages.value.length,
    displayableMessages: total,
    visibleCount: visibleCount.value,
    renderedMessages: result.length,
  });
  return result;
});

/** Load the complete history only for workflows that require it (generation,
 * search, export, or a full-fidelity mutation). The initial UI stays page-sized.
 */
async function ensureAllMessagesLoaded(): Promise<void> {
  if (fullHistoryMessages || fullHistoryLoadPromise || !currentChatId.value) {
    if (fullHistoryLoadPromise) await fullHistoryLoadPromise;
    return;
  }

  const chat = currentChatData.value;
  if (!chat) return;
  fullHistoryLoadPromise = (async () => {
    // 舊訊息裡內嵌的語音先搬到 audio-blobs，不然整個聊天的語音都會讀進記憶體（語音多的聊天會閃退）
    await ensureChatAudioMigrated(chat.id);
    const rawMessages = await loadAndRepairChatMessages(chat);
    const historyById = new Map<string, Message>();
    for (const rawMessage of rawMessages) {
      const uiMessage = convertStoredMessageToUiMessage(rawMessage, chat);
      historyById.set(uiMessage.id, uiMessage);
    }
    // Include unsaved messages or edits currently in the UI window.
    for (const uiMessage of messages.value) {
      historyById.set(uiMessage.id, uiMessage);
    }
    fullHistoryMessages = [...historyById.values()].sort(
      (a, b) =>
        (a.timestamp || 0) - (b.timestamp || 0) || a.id.localeCompare(b.id),
    );
    chatPerfMark("loadOrCreate:fullHistoryReady", {
      count: fullHistoryMessages.length,
      uiWindowCount: messages.value.length,
    });
  })();
  try {
    await fullHistoryLoadPromise;
  } finally {
    fullHistoryLoadPromise = null;
  }
}

function getMessageHistory(): Message[] {
  return fullHistoryMessages || messages.value;
}

/** 讀取完整歷史但不寫入 fullHistoryMessages，供總結/日記等背景流程使用。
 * 快取只應存活於單次生成/搜尋期間；背景流程若留下快取，下一輪生成
 * 的 ensureAllMessagesLoaded 會直接沿用，讀到不含新訊息的過期歷史。
 */
async function loadCompleteMessagesSnapshot(): Promise<Message[]> {
  const chat = currentChatData.value;
  let history: Message[];
  if (fullHistoryMessages) {
    // 快取建立後才加入視窗的訊息（如搜尋期間的新回覆）不在快取內，下方會補上
    history = fullHistoryMessages;
  } else if (!chat || allMessagesLoaded || !hasMoreChatMessages.value) {
    // 已載入的視窗已涵蓋全部訊息時不必再讀 IDB
    return messages.value;
  } else {
    await ensureChatAudioMigrated(chat.id);
    const rawMessages = await loadAndRepairChatMessages(chat);
    history = rawMessages.map((m) => convertStoredMessageToUiMessage(m, chat));
  }
  const historyById = new Map<string, Message>();
  for (const uiMessage of history) {
    historyById.set(uiMessage.id, uiMessage);
  }
  for (const uiMessage of messages.value) {
    historyById.set(uiMessage.id, uiMessage);
  }
  return [...historyById.values()].sort(
    (a, b) =>
      (a.timestamp || 0) - (b.timestamp || 0) || a.id.localeCompare(b.id),
  );
}

// 是否還有更早的訊息可以載入
const hasMoreMessages = computed(() => {
  if (isSearchContextMode.value) return false;
  if (allMessagesLoaded) return messages.value.length > visibleCount.value;
  return hasMoreChatMessages.value;
});

// 載入更多歷史訊息（向上滾動時觸發）
async function loadMoreMessages() {
  if (isSearchContextMode.value || isLoadingMore.value || !hasMoreMessages.value) return;
  isLoadingMore.value = true;
  const requestGeneration = pagingGeneration;
  chatPerfMark("loadMore:start", {
    visibleCount: visibleCount.value,
    loadedMessageCount: messages.value.length,
    hasMore: hasMoreMessages.value,
  });

  const container = messagesContainer.value;
  if (!container) {
    isLoadingMore.value = false;
    return;
  }

  // 記錄當前滾動位置，用於載入後恢復
  const prevScrollHeight = container.scrollHeight;
  const prevScrollTop = container.scrollTop;

  if (!allMessagesLoaded && currentChatId.value) {
    try {
      const page = await loadMessagePage(
        currentChatId.value,
        MESSAGE_PAGE_SIZE,
        messagePageBefore,
      );
      if (requestGeneration !== pagingGeneration) {
        isLoadingMore.value = false;
        return;
      }
      const chat = currentChatData.value;
      let addedCount = 0;
      if (chat && page.messages.length > 0) {
        const olderMessages = page.messages.map((m) =>
          convertStoredMessageToUiMessage(m, chat),
        );
        const result = prependUniqueMessages(messages.value, olderMessages);
        messages.value = result.messages;
        addedCount = result.addedCount;
        visibleCount.value = Math.min(
          visibleCount.value + addedCount,
          messages.value.length,
        );
      }
      messagePageBefore = addedCount > 0 ? page.before : null;
      hasMoreChatMessages.value =
        addedCount > 0 &&
        page.before !== null &&
        hasMoreHistoryFromMetadata({
          pageHasMore: page.hasMore,
          metadataCount: currentChatData.value?.messageCount,
          loadedCount: messages.value.length,
        });
      chatPerfMark("loadMore:pageReady", {
        pageCount: page.messages.length,
        addedCount,
        loadedMessageCount: messages.value.length,
        pageHasMore: page.hasMore,
        hasMore: hasMoreChatMessages.value,
      });
    } catch (error) {
      console.warn("[ChatScreen] 分頁載入歷史訊息失敗:", error);
    }
  } else {
    // Full-history workflows keep the existing incremental DOM behavior.
    visibleCount.value = Math.min(
      visibleCount.value + MESSAGE_PAGE_SIZE,
      messages.value.length,
    );
  }

  // 等待 DOM 更新後恢復滾動位置
  nextTick(() => {
    if (requestGeneration !== pagingGeneration) {
      isLoadingMore.value = false;
      return;
    }
    if (container) {
      const newScrollHeight = container.scrollHeight;
      container.scrollTop =
        prevScrollTop + (newScrollHeight - prevScrollHeight);
    }
    isLoadingMore.value = false;
    setupLoadMoreObserver();
    chatPerfMark("loadMore:complete", {
      visibleCount: visibleCount.value,
      loadedMessageCount: messages.value.length,
      hasMore: hasMoreMessages.value,
    });
  });
}

function handleMessagesScroll() {
  const container = messagesContainer.value;
  if (
    !container ||
    !shouldLoadOlderMessages({
      scrollTop: container.scrollTop,
      hasMoreMessages: hasMoreMessages.value,
      isLoadingMore: isLoadingMore.value,
      isSearchContextMode: isSearchContextMode.value,
    })
  ) {
    return;
  }
  void loadMoreMessages();
}

// IntersectionObserver 實例（用於偵測滾動到頂部載入更多）
let _loadMoreObserver: IntersectionObserver | null = null;

function setupLoadMoreObserver() {
  if (_loadMoreObserver) _loadMoreObserver.disconnect();
  _loadMoreObserver = new IntersectionObserver(
    (entries) => {
      if (entries[0]?.isIntersecting && hasMoreMessages.value) {
        loadMoreMessages();
      }
    },
    {
      root: messagesContainer.value,
      rootMargin: "200px 0px 0px 0px", // 提前 200px 觸發
      threshold: 0,
    },
  );
  // 延遲觀察，等待 DOM 渲染
  nextTick(() => {
    if (loadMoreSentinelRef.value && _loadMoreObserver) {
      _loadMoreObserver.observe(loadMoreSentinelRef.value);
    }
  });
}

function cleanupLoadMoreObserver() {
  if (_loadMoreObserver) {
    _loadMoreObserver.disconnect();
    _loadMoreObserver = null;
  }
}

// 最後一條訊息（用於電話模式）
const lastMessage = computed(() => {
  if (messages.value.length === 0) return null;
  return messages.value[messages.value.length - 1];
});

// 輸入框內容
const inputText = ref("");

// 訊息列表容器
const messagesContainer = ref<HTMLElement | null>(null);

// ChatScreen 根元素（用於聊天專屬外觀）
const chatScreenRef = ref<HTMLElement | null>(null);

// 輸入區子元件 ref（用於同步 textarea DOM ref 回 composable）
const inputAreaRef = ref<InstanceType<typeof ChatScreenInputArea> | null>(null);

// 顯示更多選單
const showMoreMenu = ref(false);

// 顯示聊天詳情頁
const showChatDetails = ref(false);
// 關閉詳情會非同步等待 popstate；期間忽略重複點擊，避免一次跨越多筆 history。
let isClosingChatDetails = false;

// 顯示專屬預設面板
const showChatPresetPanel = ref(false);

// 顯示收藏語音管理面板
const showFavoriteAudioModal = ref(false);

// Rail 收合狀態（手機端頂欄按鈕收合）
const showRail = ref(false);

// 暱稱編輯
const showNicknameEdit = ref(false);
const nicknameEditValue = ref("");

// 仿照 OVO 的做法：用獨立的輕量 API 呼叫讓角色決定接受/拒絕
// 不走主聊天流程，避免觸發重複 AI 生成
function startNicknameEdit() {
  const char = currentCharacter.value;
  if (!char) return;
  nicknameEditValue.value = char.nickname || char.data.name || "";
  showNicknameEdit.value = true;
}

async function saveNickname() {
  const char = currentCharacter.value;
  if (!char) return;
  const newNickname = nicknameEditValue.value.trim();
  await charactersStore.updateCharacter(char.id, { nickname: newNickname });
  showNicknameEdit.value = false;
}

function closeNicknameEdit() {
  showNicknameEdit.value = false;
}

function toggleFakeTimePanel() {
  showFakeTimePanel.value = !showFakeTimePanel.value;
  if (showFakeTimePanel.value) fakeTime.refreshDisplay();
}

/**
 * AI 回覆結束後處理劇情時間：
 * - 面對面（劇情時鐘暫停中）：先看時間戳記 <!--t:...-->，開頭是這段開始的時間（泡泡用），結尾是結束的時間（時鐘走到這裡）
 * - 沒有時間戳記：<time-jump> 跳到指定時間、<time-advance> 往後推進
 * 面對面開場那一輪，進入面對面後的訊息都改成新的時間；一般的跳轉只改這一輪 AI 的回覆。
 * 每輪先記下套用前的時鐘（重新生成時還原），套用後的時鐘記在這一輪的 AI 訊息上（換回候選時用）。
 * 重新生成且時鐘有還原時照一般回覆套用；沒還原時只認絕對時間（時間戳記、跳轉），避免重複推進。
 * 回傳是否有改動（需要存檔）。
 */
function applyTimeAfterReply(
  content: string,
  isRegeneration: boolean,
  turnId?: string,
): boolean {
  if (!chatEnableRealTimeAwareness.value) return false;
  const mode = fakeTime.fakeTimeMode.value;
  if (mode !== "offset" && mode !== "story") return false;

  const restored = storyClockRestoredForRegen;
  storyClockRestoredForRegen = false;
  const treatAsFresh = !isRegeneration || restored;

  if (turnId) fakeTime.snapshotBeforeTurn(turnId);
  const openingSince = treatAsFresh ? fakeTime.consumeStoryOpening() : null;
  const openingConsumed = openingSince !== null;

  let changed = false;
  const stamps =
    content && fakeTime.isStoryClockPaused.value
      ? parseStoryStamps(content, fakeTime.getChatNow().getTime())
      : null;
  if (stamps?.start != null) {
    // 泡泡顯示這段開始的時間，時鐘走到這段結束的時間
    fakeTime.setStoryNowMs(stamps.start);
    restampStoryTime(openingSince, turnId);
    if (stamps.end !== null) fakeTime.setStoryNowMs(stamps.end);
    changed = true;
  } else {
    const jumpTarget = content ? parseTimeJumpTag(content) : null;
    if (jumpTarget) {
      if (fakeTime.jumpToTime(jumpTarget) === true) {
        restampStoryTime(openingSince, turnId);
        changed = true;
      }
    } else if (treatAsFresh) {
      const minutes = content ? parseTimeAdvanceTag(content) : null;
      if (minutes && fakeTime.advanceBy(minutes)) changed = true;
    }
  }

  if (turnId) recordStoryClockAfter(turnId);
  return changed || openingConsumed || !!turnId;
}

/** 重新生成前時鐘已還原到那一輪之前（syncRoundStoryClock 設定，下一次 applyTimeAfterReply 取用） */
let storyClockRestoredForRegen = false;

/** 套用完時間後，把時鐘狀態記在這一輪的 AI 訊息上 */
function recordStoryClockAfter(turnId: string) {
  const after = fakeTime.getClockState();
  for (const m of messages.value) {
    if (m.role === "ai" && m.turnId === turnId) m.storyClockAfter = { ...after };
  }
}

/** 一輪回覆被換下時：時鐘還原到那一輪之前；換回舊候選就照它當時的時鐘 */
function syncRoundStoryClock(removed: Message[], restored: Message[]) {
  let changed = false;
  const removedTurnId = removed.find((m) => m.turnId)?.turnId;
  if (removedTurnId && fakeTime.restoreBeforeTurn(removedTurnId)) {
    changed = true;
    storyClockRestoredForRegen = restored.length === 0;
  }
  const restoredAi = restored.find((m) => m.role === "ai" && m.turnId && m.storyClockAfter);
  if (restoredAi && fakeTime.applyRoundAfter(restoredAi.turnId!, restoredAi.storyClockAfter!)) {
    changed = true;
  }
  if (changed) void saveChat();
}

/**
 * 把訊息的劇情時間改成目前的聊天時間：
 * - sinceRealMs：這個現實時間之後的所有對話（面對面開場）
 * - turnId：這一輪 AI 的回覆
 */
function restampStoryTime(sinceRealMs: number | null, turnId?: string) {
  const now = fakeTime.getChatNow().getTime();
  for (const m of messages.value) {
    if (m.role !== "user" && m.role !== "ai") continue;
    const inOpening = sinceRealMs !== null && m.timestamp >= sinceRealMs;
    const inTurn = !!turnId && m.role === "ai" && m.turnId === turnId;
    if (inOpening || inTurn) m.storyTime = now;
  }
}

/** 睡覺／忙碌換算「幾點」用的聊天時間差（沒開感知現實時間為 0） */
function getCharAwayClockShift(): number {
  return chatEnableRealTimeAwareness.value ? fakeTime.getClockShiftMs() : 0;
}

/** 手動調了劇情時間：記下「調過」（進面對面時停在這個時間），跨過起床／忙完時間的就讓他回來 */
async function afterManualStoryTimeChange(shiftBefore: number) {
  fakeTime.markStoryPinned();
  await saveChat();
  const chatId = currentChatId.value;
  const shiftAfter = getCharAwayClockShift();
  if (chatId && shiftAfter > shiftBefore) {
    await fastForwardCharAway(chatId, shiftBefore, shiftAfter);
  }
}

async function advanceStoryTime(minutes: number) {
  const before = getCharAwayClockShift();
  if (fakeTime.advanceBy(minutes)) await afterManualStoryTimeChange(before);
}

/** 劇情時間拉回最後一則訊息的時間（面對面時修正按錯的時間） */
async function resumeStoryFromLastMessage() {
  if (fakeTime.resumeFromLastMessage()) {
    showToast("已接續最後一則訊息的時間");
    await saveChat();
  } else {
    showToast("還沒有可以接續的訊息");
  }
}

/** 劇情時間跳到隔天早上 8 點 */
async function jumpStoryToNextMorning() {
  const before = getCharAwayClockShift();
  const next = new Date(fakeTime.getChatNow());
  next.setDate(next.getDate() + 1);
  next.setHours(8, 0, 0, 0);
  const pad = (n: number) => String(n).padStart(2, "0");
  const target = `${next.getFullYear()}-${pad(next.getMonth() + 1)}-${pad(next.getDate())}T08:00`;
  if (fakeTime.jumpToTime(target) === true) {
    showToast("已跳到隔天早上");
    await afterManualStoryTimeChange(before);
  }
}

/** 面板的對齊按鈕：劇情較慢回到現在，較快跳到之後第一個跟現實同一時刻 */
async function realignStoryToReality() {
  const before = getCharAwayClockShift();
  if (fakeTime.realignToReality()) {
    showToast("已對齊現實時間");
    await afterManualStoryTimeChange(before);
  }
}

// ===== 回到線上：劇情時鐘跟現實差很多時問要怎麼接 =====
const storyReturnPrompt = ref<null | { gapMs: number; storyNow: number; realignTarget: number }>(null);

/** 使用者把面對面切回線上之後呼叫：劇情時鐘跟現實差 10 分鐘以上就跳小視窗 */
function promptStoryClockReturn() {
  if (!chatEnableRealTimeAwareness.value || fakeTime.fakeTimeMode.value !== "story") return;
  if (fakeTime.isStoryClockPaused.value) return;
  const realNow = Date.now();
  const storyNow = fakeTime.getChatNow().getTime();
  const gapMs = storyNow - realNow;
  if (Math.abs(gapMs) < STORY_CLOCK_SYNC_THRESHOLD_MS) return;
  storyReturnPrompt.value = {
    gapMs,
    storyNow,
    realignTarget: computeRealignTarget(storyNow, realNow),
  };
}

/** 小視窗：接續劇情時間（點外面關掉也是這個） */
function keepStoryClock() {
  storyReturnPrompt.value = null;
}

/** 小視窗：回到現實時間／對齊現實的時刻 */
async function confirmStoryClockRealign() {
  storyReturnPrompt.value = null;
  if (fakeTime.realignToReality()) await saveChat();
}

async function setFakeTimeMode(mode: "real" | "loop" | "offset" | "story") {
  fakeTime.setMode(mode);
  await saveChat();
}

async function updateFakeTimeLoopStart(value: string) {
  fakeTime.setLoopRange(value, fakeTime.fakeTimeLoop.value.endDateTime);
  await saveChat();
}

async function updateFakeTimeLoopEnd(value: string) {
  fakeTime.setLoopRange(fakeTime.fakeTimeLoop.value.startDateTime, value);
  await saveChat();
}

async function updateOffsetStartDateTime(value: string) {
  const before = getCharAwayClockShift();
  fakeTime.setOffsetFromDateTime(value);
  await afterManualStoryTimeChange(before);
}

function toggleRail() {
  showRail.value = !showRail.value;
  if (!showRail.value) {
    // 收合時關閉所有子選單
    showMoreMenu.value = false;
    showGameMenu.value = false;
    showChatSettingsMenu.value = false;
    showPersonaSelector.value = false;
  }
}

function closeRail() {
  showRail.value = false;
  showMoreMenu.value = false;
  showGameMenu.value = false;
  showChatSettingsMenu.value = false;
  showPersonaSelector.value = false;
}

// 顯示表情包面板
const showStickerPanel = ref(false);

// ===== AI 記憶管理面板 =====
const showAISummaryPanel = ref(false);
const isGeneratingSummary = ref(false);
const isExtractingEvents = ref(false);
// 聊天專屬總結設定
import { getMacroEngine } from "@/engine/macros/MacroEngine";
import { useAffinityStore } from "@/stores/affinity";
import { useChatVariablesStore } from "@/stores/chatVariables";
import { useChatSkinsStore } from "@/stores/chatSkins";
import { useGameEconomyStore } from "@/stores/gameEconomy";
import {
  createDefaultImportantEventsLog,
  createImportantEvent,
  ImportantEventsLog,
} from "@/types";
import {
  buildEventScanText,
  isPinnedGiftName,
  selectImportantEventsForPrompt,
  type ImportantEventSelectOptions,
} from "@/utils/importantEventSelection";
import {
  createDefaultSummarySettings,
  type SummarySettings,
} from "@/types/chat";
const chatSummarySettings = ref<SummarySettings>(
  createDefaultSummarySettings(),
);
const chatSummaries = ref<
  Array<{
    id: string;
    content: string;
    createdAt: number;
    messageCount: number;
    isImportant?: boolean;
    isManual?: boolean;
    isMeta?: boolean;
    isImported?: boolean;
    mergedInto?: string;
    keywords?: string[];
    coveredFrom?: number;
    coveredUntil?: number;
    sourceCount?: number;
  }>
>([]);
const chatDiaries = ref<
  Array<{
    id: string;
    content: string;
    summary: string;
    createdAt: number;
    messageCount: number;
    isFavorite?: boolean;
    status: "writing" | "ready";
    page?: DiaryPage;
  }>
>([]);

// ===== 日記查看 =====
const viewingDiary = ref<(typeof chatDiaries.value)[number] | null>(null);
/** 角色挑的日記本；還沒挑是 null（用預設樣式） */
const diaryBook = ref<DiaryBook | null>(null);
/** 能翻頁的日記：寫好的，舊到新 */
const readyDiaries = computed(() =>
  chatDiaries.value
    .filter((d) => d.status === "ready")
    .sort((a, b) => a.createdAt - b.createdAt),
);
const viewingDiaryIndex = computed(() =>
  viewingDiary.value ? readyDiaries.value.findIndex((d) => d.id === viewingDiary.value!.id) : -1,
);

function turnDiaryPage(step: number) {
  const next = readyDiaries.value[viewingDiaryIndex.value + step];
  if (next) viewingDiary.value = next;
}

/** 聊天提示的圖示：這篇日記的第一張貼紙 */
function getDiaryNoticeSticker(diaryId: string): DiaryStickerId | undefined {
  return chatDiaries.value.find((d) => d.id === diaryId)?.page?.stickers[0];
}

/** 偷看手機那筆：多選時點了是選取，不展開 */
function handlePeekNoteClick(event: MouseEvent, messageId: string) {
  if (!isSelectingMessages.value) return;
  event.stopPropagation();
  toggleMessageSelection(messageId);
}

function handleViewDiary(diary: any) {
  viewingDiary.value = diary;
}

/** 聊天裡「寫了一篇日記」的提示：群聊不會載入日記列表，找不到就直接讀資料庫 */
async function openDiaryFromNotice(diaryId: string) {
  const diary =
    chatDiaries.value.find((d) => d.id === diaryId) ??
    (await db.get<(typeof chatDiaries.value)[number]>(DB_STORES.DIARIES, diaryId).catch(() => undefined));
  if (diary) viewingDiary.value = diary;
  else showToast("這篇日記已經刪掉了");
}

// ===== 訊息多選（刪除 / 截圖 / 轉發共用） =====
const isSelectingMessages = ref(false);
const selectedMessageIds = ref<string[]>([]);

// ===== 加號選單功能 =====
const showMoreFeatures = ref(false);

// 小屋記事：他住在小屋時，＋選單多一個「小屋記事」，勾幾件家裡的事放進聊天（不叫他馬上回）
const houseNewsOpen = ref(false);
const isHouseResident = ref(false);
function refreshHouseResident() {
  isHouseResident.value = !isGroupChat.value && !!props.characterId && loadPixelHouseState().residentCharId === props.characterId;
}
watch(showMoreFeatures, (open) => {
  if (open) refreshHouseResident();
});
function sendHouseNews(share: HouseNewsShare) {
  injectPendingMessage({ content: houseNewsSummary(share), houseNews: share });
}
const showImageSearchPanel = ref(false);

// ===== 聊天檔案管理 composable =====
const {
  showChatFilesPanel,
  chatFilesList,
  normalChats,
  theaterChats,
  renamingChatId,
  renamingChatName,
  showNewChatConfirm,
  newChatPinToList,
  newChatInheritPreset,
  selectedGreetingIndex,
  availableGreetings,
  isSelectingChats,
  selectedChatIds,
  normalCategoryExpanded,
  theaterCategoryExpanded,
  openChatFilesPanel,
  refreshChatFilesList,
  switchChatFile,
  createNewChatFile,
  togglePinChatToList,
  startRenameChat,
  confirmRenameChat,
  deleteChatFile,
  formatChatFileTime,
  enterSelectMode,
  exitSelectMode,
  toggleChatSelection,
  selectAllInCategory,
  isCategoryAllSelected,
  deleteSelectedChats,
} = useChatFiles({
  messages,
  currentChatId,
  currentChatData,
  currentCharacter,
  isGroupChat,
  characterId: props.characterId,
  characterName: props.characterName,
  showMoreFeatures,
  saveChatImmediate,
  loadOrCreateChat,
  scrollToBottom,
  emit: emit as (e: string, ...args: any[]) => void,
});

// ===== 好感度 composable =====
const {
  _affinityConfig,
  _affinityState,
  showAffinityPanel,
  handleAvatarClick,
  _handleAffinityUpdates,
  rescanAffinityFromMessages,
  resyncAffinityToMessages,
  _loadAffinityForChat,
  onAffinityRollback,
  judgingMessageIds,
  afterAiReply: afterAffinityAiReply,
  affinityChips,
  judgeHintMessageId,
  switchToJudgeMode,
  dismissJudgeHint,
} = useChatAffinity({
  currentChatId,
  messages,
  getNames: () => ({
    char: displayCharacterName.value || "角色",
    user: userStore.currentName || "使用者",
  }),
});

// ===== 多訊息刪除 composable =====
const {
  showBranchConfirm,
  branchPendingMessageId,
  branchCopyMemory,
  branchAffinityMode,
  branchAffinityGreetingIndex,
  branchAvailableGreetings,
  startDeleteMode,
  handleMultiDeleteFromMessage,
  handleBranchFromMessage,
  confirmBranch,
  toggleMessageSelection,
  selectRangeTo,
  deleteSelectedMessages,
  cancelSelection,
} = useChatMultiDelete({
  messages,
  currentChatId,
  currentChatData,
  currentCharacter,
  characterId: props.characterId,
  characterName: props.characterName,
  showMoreMenu,
  isSelectingForDelete: isSelectingMessages,
  selectedMessageIds,
  saveChatImmediate,
  convertToStorableMessage,
  switchChatFile,
  loadCompleteMessages: async () => {
    await ensureAllMessagesLoaded();
    return getMessageHistory();
  },
  onAffinityRollback,
});

async function deleteCurrentChatMessage(messageId: string): Promise<void> {
  await deleteMessage(messageId, { chatId: currentChatId.value || undefined });
}

// ===== Persona composable 初始化 =====
const {
  showPersonaSelector,
  showPersonaEditPanel,
  chatPersonaOverride,
  hasPersonaOverride,
  effectivePersona,
  restoreGlobalPersona: _restoreGlobalPersona,
  togglePersonaSelector,
  selectPersona: _selectPersonaInner,
  openPersonaEditPanel,
  savePersonaEdit,
} = useChatPersona({
  currentChatId,
  showMoreMenu,
  showMoreFeatures,
  saveChatImmediate,
});

// 包裝 selectPersona，同步更新 chatBoundPersonaId
async function selectPersona(personaId: string) {
  chatBoundPersonaId.value = personaId;
  await _selectPersonaInner(personaId);
}

// ===== 封鎖/好友申請 composable =====
const {
  isCharBlocked,
  isBlockedByChar,
  currentBlockedAt,
  showFriendRequestInput,
  friendRequestMessage,
  loadBlockState,
  refreshBlockStateFromStorage,
  shouldShowBlockedIndicator,
  toggleBlockCharacter,
  submitFriendRequest,
} = useChatBlock({
  currentChatId,
  currentChatData,
  messages,
  displayCharacterName,
  currentCharacter,
  characterName: props.characterName,
  effectivePersona,
  userStore,
  scrollToBottom,
  saveChatImmediate,
  showMoreMenu,
  showRail,
});

// ===== Regex 腳本套用 composable =====
// 這個聊天停用的正則（聊天詳情「本聊天的正則」）
const chatDisabledRegexIds = computed<readonly string[]>(
  () => currentChatData.value?.disabledRegexIds ?? [],
);
const {
  getActiveRegexScripts,
  applyAIOutputRegex,
  applyUserInputRegex,
  applyPromptRegex,
  applyWorldInfoRegex,
  processAiOutputTemplate,
} = useChatRegex({
  currentCharacter,
  characterName: props.characterName,
  effectivePersona,
  currentChatId,
  messages,
  _affinityConfig,
  _affinityState,
  disabledRegexIds: chatDisabledRegexIds,
});

// ===== 媒體發送抽屜 =====
const showMediaDrawer = ref(false);

// ===== 禮物面板 =====
const showGiftDrawer = ref(false);

// 獲取最後一條 AI 訊息
const lastAIMessage = computed(() => {
  for (let i = messages.value.length - 1; i >= 0; i--) {
    // 骰子結果、飲食通知這類系統小字不算：繼續生成、滑動切換都要接在角色真正的回覆上
    if (canCarryRoundSwipes(messages.value[i])) {
      return messages.value[i];
    }
  }
  return null;
});

// 當前輪次 ID（user 送出訊息時生成，本輪所有 AI 生成內容都帶此 ID）
const currentTurnId = ref<string>("");

// ===== 重新生成 / swipe composable =====
const {
  handleMessageSwipe,
  handleRegenerate,
  regenerateLastAIResponse,
  attachPendingRoundSwipes,
  handleRoundSwipe,
  clearRoundSwipes,
  continueGeneration,
  clearSwipesOnLastAIMessage,
} = useChatRegeneration({
  messages,
  isGenerating,
  lastAIMessage,
  currentTurnId,
  saveChat,
  deleteMessage: deleteCurrentChatMessage,
  triggerAIResponse,
  onRoundReplaced: async (removed, restored) => {
    // 好感度跟著換上來的那一輪走（重抽時回到這一輪之前，換回覆時用那則回覆的數值）
    const restoredIds = new Set(restored.map((m) => m.id));
    resyncAffinityToMessages(
      removed.map((m) => m.id).filter((id) => !restoredIds.has(id)),
    );
    // 換回的回覆如果是改版前生成的（沒有樓層記錄），補套用它的更新
    if (restored.length > 0) rescanAffinityFromMessages();
    syncRoundStoryClock(removed, restored);
    await syncRoundCalendarEvents(removed, restored);
    await syncRoundPlanner(removed, restored);
    await syncRoundFoodRecords(removed, restored);
    await syncRoundTransfers(removed, restored);
    await syncRoundPlurkComments(removed, restored);
  },
});

// ===== 語音錄音 composable =====
const {
  isRecording,
  recordingDuration,
  recordingVolumeLevel,
  isCancelMode,
  canRecord,
  audioSettings,
  showTextVoiceModal,
  textVoiceInput,
  sendTextAsVoice,
  onMicDown,
  onMicUp,
  startRecording,
  finishRecording,
  showToast,
} = useChatAudioRecording({
  messages,
  isGenerating,
  scrollToBottom,
  saveChatImmediate,
  clearSwipesOnLastAIMessage,
  clearRoundSwipes,
  triggerAIResponse,
});

// ===== 小遊戲 =====
const showGameMenu = ref(false);
const showDishWashingGame = ref(false);
const showFishingGame = ref(false);
const showGamblingGame = ref(false);
const showMeritHub = ref(false);

// ===== 主動發訊息設置 =====
const showProactiveMessageSettings = ref(false);

// ===== 小劇場 composable =====
const {
  showSmallTheaterModal,
  smallTheaterInput,
  theaterStep,
  theaterUseBranch,
  theaterInheritHistory,
  theaterInheritSummary,
  theaterNewChatFile,
  theaterFaceToFaceMode,
  theaterPhoneScript,
  theaterForwardedMessages,
  openTheater,
  theaterChooseBranch,
  theaterConfirmOptions,
  theaterConfirmForwarded,
  confirmSmallTheater,
  cancelSmallTheater,
} = useChatTheater({
  messages,
  currentChatId,
  currentChatData,
  currentCharacter,
  characterId: props.characterId,
  characterName: props.characterName,
  chatId: props.chatId,
  chatSummarySettings,
  userPersonaName: () => userStore.currentPersona?.name || "我",
  scrollToBottom,
  saveChat,
  saveChatImmediate,
  switchChatFile,
  setFaceToFaceMode: (enabled: boolean) => {
    chatFaceToFaceMode.value = enabled;
  },
  triggerAIResponse,
  startNewTurn: () => {
    clearSwipesOnLastAIMessage();
    clearRoundSwipes();
    currentTurnId.value = crypto.randomUUID();
  },
  getCompleteMessages: async () => {
    await ensureAllMessagesLoaded();
    return getMessageHistory();
  },
});

// ===== 假時間 composable =====
const fakeTime = useChatFakeTime({ getLastMessageStoryTime });

/** 最後一則對話訊息（user/ai）的劇情時間，劇情時鐘進入面對面時從這裡接續 */
function getLastMessageStoryTime(): number | null {
  for (let i = messages.value.length - 1; i >= 0; i--) {
    const m = messages.value[i];
    if (m.role !== "user" && m.role !== "ai") continue;
    if (typeof m.timestamp !== "number") continue;
    return resolveStoryTime(m, fakeTime.getLegacyOffsetMs());
  }
  return null;
}

/** 畫面上顯示的訊息時間：使用假時間時顯示劇情時間，跟 AI 看到的一致 */
function getMessageDisplayTime(m: { timestamp: number; storyTime?: number }): number {
  if (!chatEnableRealTimeAwareness.value || fakeTime.fakeTimeMode.value === "real") {
    return m.timestamp;
  }
  return resolveStoryTime(m, fakeTime.getLegacyOffsetMs());
}

// 新訊息建立時就記下劇情時間（storyTime），之後切換模式或跳轉都不會改動已發生訊息的時間。
// 用 sync flush 讓 AI 回覆裡的 <time-jump> 生效前，同一輪的訊息已先標記好。
watch(
  () => messages.value.length,
  () => {
    // 線上有新的對話訊息：清掉「手動調過時間」的記號（進面對面時就照最後一則訊息接續）
    if (stampStoryTimes(messages.value, fakeTime.getChatNow) > 0 && !fakeTime.isStoryClockPaused.value) {
      fakeTime.clearStoryPinned();
    }
  },
  { flush: "sync" },
);

// ===== 遊戲成績 + 話題引導 + 位置分享 + 天氣分享 composable =====
const {
  showGameScorePicker,
  handleGameScoreSelect,
  showTopicPromptModal,
  topicPromptInput,
  showTopicPromptChoiceModal,
  confirmTopicPrompt,
  useHistoryBasedTopic,
  useRandomTopic,
  cancelTopicPrompt,
  showLocationModal,
  locationInput,
  confirmLocation,
  cancelLocation,
  showWeatherModal,
  openWeatherModal,
  sendWeatherMessage,
  cancelWeather,
  weatherSearchQuery,
  weatherSearchResults,
  weatherSearchLoading,
  customWeatherData,
  customWeatherCity,
  charWeatherData,
  charWeatherLoading,
  searchWeatherCities,
  selectWeatherCity,
  clearCustomWeather,
  weatherEditTarget,
  startWeatherEdit,
  cancelWeatherEdit,
  weatherSendTarget,
  weatherPreview,
  formatFullLocation,
  getVirtualLocalTime,
} = useChatMiniFeatures({
  messages,
  scrollToBottom,
  saveChat,
  saveChatImmediate,
  triggerAIResponse,
  currentCharacter,
  getFakeTime: () => fakeTime.getChatNow(),
  getRealTimeAwareness: () =>
    currentChatData.value?.enableRealTimeAwareness ?? true,
});

// 聊天專屬位置覆蓋（null 表示使用全域設定）
const chatLocationOverride = ref<ChatLocationOverride | null>(null);

const hasChatLocationOverride = computed(() => chatLocationOverride.value !== null);

async function resetChatLocationOverride() {
  if (!chatLocationOverride.value) return;
  chatLocationOverride.value = null;
  await saveChatImmediate();
}

// ===== 天氣 modal composable =====
const {
  wmCountry,
  wmSavedCities,
  wmKeepInThisChat,
  weatherCitySheetTarget,
  weatherPreviewExpanded,
  wmCountryOptions,
  detectCountryKey,
  wmFormatCityLabel,
  loadWmSavedCities,
  saveWmSavedCities,
  openWeatherCitySheet,
  closeWeatherCitySheet,
  onWmKeepInThisChatChange,
  applyUserChatLocationOverride,
  upsertMyCity,
  selectWmWorldCity,
  selectWmSavedCity,
  selectWmSearchResult,
  weatherCanSend,
  weatherSendTargetOptions,
  weatherTimeDiffSummary,
  refreshWeatherInModal,
} = useChatWeatherModal({
  currentCharacter,
  weatherStore,
  customWeatherData,
  charWeatherData,
  charWeatherLoading,
  chatLocationOverride,
  weatherSendTarget,
  weatherSearchQuery,
  weatherPreview,
  selectWeatherCity,
  startWeatherEdit,
  cancelWeatherEdit,
  resetChatLocationOverride,
  saveChatImmediate,
  formatFullLocation,
  showToast,
});

watch(showWeatherModal, (v) => {
  if (v) {
    loadWmSavedCities();
    wmKeepInThisChat.value = chatLocationOverride.value !== null;
    weatherPreviewExpanded.value = false;
    const hasUser = !!(customWeatherData.value || weatherStore.weatherData);
    const hasChar = !!charWeatherData.value;
    if (hasUser && hasChar) weatherSendTarget.value = "both";
    else if (hasUser) weatherSendTarget.value = "user";
    else if (hasChar) weatherSendTarget.value = "char";
  } else {
    weatherCitySheetTarget.value = null;
  }
});

// ===== 聊天專屬頭像覆蓋 =====
const charAvatarOverride = ref<string | undefined>(undefined);
const userAvatarOverride = ref<string | undefined>(undefined);

// ===== 情頭系統 =====
const coupleAvatarLibrary = ref<import('@/types/chat').CoupleAvatarEntry[]>([]);
const activeCoupleAvatarId = ref<string | null>(null);

// ===== 角色狀態（AI 用 <char-status> 更新，顯示在頂欄名字下方） =====
const charStatus = ref<CharStatus | null>(null);

// ===== 角色待辦與行程（AI 用 <char-todo>／<char-plan> 更新，頂欄打開「他的今天」看） =====
const charPlanner = ref<CharPlanner | null>(null);
const showPlannerSheet = ref(false);
// 有新的改動、使用者還沒打開看過：頂欄亮小點
const plannerHasNews = computed(() => {
  const p = charPlanner.value;
  if (!p || p.updatedAt <= (p.seenAt ?? 0)) return false;
  return p.todos.some((t) => !t.secret) || p.plans.some((pl) => !pl.secret);
});

async function loadPlannerForChat(chatId: string) {
  charPlanner.value = null;
  try {
    const planner = await loadCharPlanner(chatId);
    if (currentChatId.value === chatId) charPlanner.value = planner;
  } catch (e) {
    console.error("[ChatScreen] 載入角色待辦與行程失敗:", e);
  }
}

// 主動訊息、偷窺手機在背景改了也要跟著更新
function handleCharPlannerChanged(event: Event) {
  const detail = (event as CustomEvent<CharPlannerChangedDetail>).detail;
  if (detail?.chatId === currentChatId.value) charPlanner.value = detail.planner;
}
onMounted(() => window.addEventListener(CHAR_PLANNER_CHANGED_EVENT, handleCharPlannerChanged));
onUnmounted(() => window.removeEventListener(CHAR_PLANNER_CHANGED_EVENT, handleCharPlannerChanged));

/** 聊天的有效日期（有假時間就照假時間） */
function chatToday(): string {
  return toDateString(fakeTime.getChatNow());
}

/** 角色在這個聊天幫使用者記進行事曆的（接下來兩週），「他的今天」裡另外列 */
const plannerHelpedEvents = ref<CalendarEvent[]>([]);

async function openPlannerSheet() {
  closeRail();
  showPlannerSheet.value = true;
  const today = chatToday();
  const calendarScope = { characterId: currentCharacter.value?.id, chatId: currentChatId.value || undefined };
  plannerHelpedEvents.value = (
    await listCalendarEvents({ from: today, to: shiftDate(today, 13) }, calendarScope).catch(() => [])
  ).filter((e) => e.sourceChatId && e.sourceChatId === currentChatId.value);
  const chatId = currentChatId.value;
  if (!chatId || !charPlanner.value) return;
  charPlanner.value = { ...charPlanner.value, seenAt: Date.now() };
  await markCharPlannerSeen(chatId).catch((e) => console.error("[ChatScreen] 記錄看過待辦失敗:", e));
}

/** 使用者在「他的今天」刪掉記錯的 */
async function deletePlannerItem(kind: "todo" | "plan", id: string) {
  const chatId = currentChatId.value;
  const charId = props.characterId || currentCharacter.value?.id;
  if (!chatId || !charId) return;
  try {
    const saved = await replaceCharPlannerState(chatId, charId, (state) =>
      kind === "todo"
        ? { ...state, todos: state.todos.filter((t) => t.id !== id) }
        : { ...state, plans: state.plans.filter((p) => p.id !== id) },
    );
    // 自己刪的不算新消息
    charPlanner.value = { ...saved, seenAt: Date.now() };
    await markCharPlannerSeen(chatId);
  } catch (e) {
    console.error("[ChatScreen] 刪除待辦／行程失敗:", e);
  }
}

/** 回覆裡的待辦、行程標籤（群聊不處理） */
async function handleCharPlannerTags(raw: string, turnId?: string) {
  if (isGroupChat.value) return;
  const ops = parseCharPlannerTags(raw);
  const chatId = currentChatId.value;
  const charId = props.characterId || currentCharacter.value?.id;
  if (ops.length === 0 || !chatId || !charId) return;
  try {
    const knownPlanIds = new Set((charPlanner.value?.plans ?? []).map((p) => p.id));
    const saved = await applyCharPlannerOps(chatId, charId, ops, {
      source: "chat",
      today: chatToday(),
      turnId: turnId || undefined,
    });
    if (!saved || currentChatId.value !== chatId) return;
    charPlanner.value = saved;
    // 新排的、跟使用者一起的行程：插一張卡片，使用者可以按「加到我的行事曆」（秘密的不插）
    const charName = currentCharacter.value?.nickname || currentCharacter.value?.data?.name || props.characterName || "角色";
    for (const plan of saved.plans) {
      if (!plan.withUser || plan.secret || knownPlanIds.has(plan.id)) continue;
      const time = formatPlanTime(plan);
      messages.value.push({
        id: `msg_plan_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        turnId: turnId || undefined,
        role: "system",
        content: `[行程] ${charName} 排了和 ${effectivePersona.value?.name || "User"} 一起的行程：${plan.title}（${plan.date}${time ? ` ${time}` : ""}）`,
        timestamp: Date.now(),
        isCalendarEvent: true,
        calendarEventData: {
          type: "user",
          title: plan.title,
          date: plan.date,
          startTime: plan.time,
          endTime: plan.end,
          description: plan.place,
          plan: { planId: plan.id, characterId: charId, chatId },
        },
      });
    }
  } catch (e) {
    console.error("[ChatScreen] 更新角色待辦與行程失敗:", e);
  }
}

/** 重新生成、換候選回覆：被換下那輪改的待辦、行程換回去，換回來的那輪再套回 */
async function syncRoundPlanner(removed: Message[], restored: Message[]) {
  const chatId = currentChatId.value;
  const removedTurn = removed.find((m) => m.turnId)?.turnId;
  const restoredTurn = restored.find((m) => m.turnId)?.turnId;
  if (!chatId || (!removedTurn && !restoredTurn)) return;
  try {
    const saved = await replanCharPlannerForRound(chatId, removedTurn, restoredTurn);
    if (saved && currentChatId.value === chatId) charPlanner.value = saved;
  } catch (e) {
    console.error("[ChatScreen] 換回角色待辦與行程失敗:", e);
  }
}

async function handleChangeChatUserAvatar(avatar: string | undefined) {
  userAvatarOverride.value = avatar;
  await saveChatImmediate();
}

// ===== 換頭像 composable =====
const {
  moodAvatarUrl,
  showForceAvatarConfirm,
  handleAvatarChange,
  confirmForceAvatar,
  findLastUserImage,
  handleCoupleAvatarAction,
} = useChatAvatarChange({
  messages,
  currentCharacter,
  characterName: props.characterName,
  saveChatImmediate,
  charAvatarOverride,
  userAvatarOverride,
  coupleAvatarLibrary,
  activeCoupleAvatarId,
});

/** 當前顯示的角色頭像（群聊模式優先使用自訂群頭像） */
const displayAvatar = computed(() => {
  // 群聊模式
  if (currentChatData.value?.isGroupChat) {
    // 多人卡模式：使用角色卡本身的頭像
    if (currentChatData.value.groupMetadata?.isMultiCharCard) {
      const char = currentCharacter.value;
      if (char?.avatar) return char.avatar;
      return props.characterAvatar;
    }
    // 普通群聊：優先使用自訂群頭像，否則返回空讓 template 顯示預設群組 SVG
    return currentChatData.value.groupMetadata?.groupAvatar || "";
  }
  if (moodAvatarUrl.value) return moodAvatarUrl.value;
  // 聊天專屬頭像覆蓋（優先於角色卡原始頭像）
  if (charAvatarOverride.value) return charAvatarOverride.value;
  // 從 character store 取最新頭像
  const char = currentCharacter.value;
  if (char?.avatar) return char.avatar;
  return props.characterAvatar;
});

/** 當前顯示的用戶頭像（聊天專屬覆蓋優先於 Persona 頭像） */
const displayUserAvatar = computed(() => {
  if (userAvatarOverride.value) return userAvatarOverride.value;
  return userStore.currentAvatar;
});

// ===== 電話 / 視訊通話 =====
const showVideoCallModal = computed(
  () => phoneCallStore.isVideoCallActive && phoneCallStore.isExpanded,
);
const showPhoneCallModal = computed(
  () =>
    phoneCallStore.isActive &&
    phoneCallStore.isExpanded &&
    !phoneCallStore.isVideoCallActive,
);

// 從 Dock 直接撥打電話：透過 store 啟動通話
watch(
  () => props.startPhoneCall,
  (val) => {
    if (val) {
      phoneCallStore.startCall({
        characterId: props.characterId || "",
        characterName: props.characterName || "角色",
        characterAvatar: props.characterAvatar,
        chatId: currentChatId.value || props.chatId || undefined,
        lastMessageTime: lastMessage.value?.timestamp,
        enablePhoneDecision: enablePhoneDecision.value,
        isIncoming: false,
      });
      emit("phoneCallStarted");
    }
  },
  { immediate: true },
);

watch(
  () => chatStore.currentChat,
  (chat) => {
    if (!chat?.id) {
      return;
    }
    if (currentChatId.value && chat.id !== currentChatId.value) {
      return;
    }

    // chatStore keeps metadata for v24+ chats and intentionally leaves
    // `messages` empty. Never let that metadata update replace the paged UI
    // window (or rehydrate the complete history into Vue's reactive graph).
    if (!isChatHydrated.value) {
      return;
    }

    currentChatId.value = chat.id;
    currentChatData.value = JSON.parse(JSON.stringify(chat));
    if (allMessagesLoaded && Array.isArray(chat.messages) && chat.messages.length > 0) {
      messages.value = JSON.parse(JSON.stringify(chat.messages));
    }
  },
  { deep: true },
);

// 從 App 級別接聽來電：透過 store 啟動來電通話
watch(
  () => props.incomingCallReason,
  (val) => {
    if (val) {
      phoneCallStore.startCall({
        characterId: props.characterId || "",
        characterName: props.characterName || "角色",
        characterAvatar: props.characterAvatar,
        chatId: currentChatId.value || props.chatId || undefined,
        lastMessageTime: lastMessage.value?.timestamp,
        isIncoming: true,
        callReason: val,
      });
      emit("incomingCallConsumed");
    }
  },
  { immediate: true },
);

// ===== 聊天資訊 =====
const showChatInfoModal = ref(false);
const chatInfoStats = ref<ChatMessageStats | null>(null);
const showFakeTimePanel = ref(false);
const timeJumpInput = ref("");
const enablePhoneDecision = ref(true); // 默認開啟角色決定接電話
const chatDoNotDisturb = ref(false); // 聊天專屬勿擾模式
const chatFaceToFaceMode = ref(false); // 聊天專屬面對面模式
// 劇情時鐘：進入面對面就暫停、切回線上從最後的劇情時間繼續走。
// sync flush：切換當下緊接著送出的訊息就能拿到新的時間狀態。
watch(chatFaceToFaceMode, (enabled) => fakeTime.syncFaceToFace(enabled), {
  flush: "sync",
});
const chatCharNarrativePerson = ref<"first" | "third">("first"); // {{char}} 敘事人稱
const chatUserNarrativePerson = ref<"first" | "second" | "third">("second"); // {{user}} 敘事人稱
const chatEnableRealTimeAwareness = ref(true); // 感知現實時間（默認開啟）
const chatEditNoticeChance = ref(DEFAULT_EDIT_NOTICE_CHANCE); // 改字被發現的機率（0–100）
const chatPlurkShareCount = ref(0); // 讓他傳噗給你：提示詞列幾則最近的噗（0＝關閉）
const chatMinimaxTTSEnabled = ref(false); // 聊天專屬 MiniMax TTS（默認關閉）
const showTTSRegenerationChoiceModal = ref(false);
const pendingTTSRegenerationMessageId = ref<string | null>(null);
const chatImageSearchEnabled = ref(true);
const chatSpeakerMode = ref<"user" | "char" | "system">("user");
const showSpeakerModePopover = ref(false);

// 角色暫時離開（<char-away>）：忙碌中不回覆、灰色小字、快回來小遊戲
const charAwayCtl = useCharAway({
  currentChatId,
  messages,
  faceToFace: chatFaceToFaceMode,
  isGroupChat,
  characterName: displayCharacterName,
  isGenerating: () => isGenerating.value,
  triggerAIResponse: () => triggerAIResponse(),
  getClockShiftMs: () => getCharAwayClockShift(),
});
const {
  headerStatusText: charAwayHeaderText,
  quickBackGame: charAwayGame,
  charAwayEnabled,
  charSleepEnabled,
  charBusyEnabled,
} = charAwayCtl;

async function setSpeakerMode(mode: "user" | "char" | "system") {
  chatSpeakerMode.value = mode;
  showSpeakerModePopover.value = false;
  await saveChatImmediate();
}

/**
 * 處理 MessageBubble 拆分請求：依原訊息中的順序，
 * 在源氣泡後面插入「文字 / HTML」shadow 氣泡。
 */

function handleSplitRegexSegments(
  messageId: string,
  segments: Array<{ type: "text" | "html"; content: string }>,
) {
  chatPerfMark("splitRegexSegments:start", {
    messageId,
    segmentCount: segments.length,
    htmlSegmentCount: segments.filter((segment) => segment.type === "html").length,
    totalMessages: messages.value.length,
  });
  const idx = messages.value.findIndex((m) => m.id === messageId);
  if (idx === -1) return;
  const sourceMessage = messages.value[idx];
  const nonEmptySegments = segments.filter((seg) => seg.content.trim());
  const htmlSegmentCount = nonEmptySegments.filter(
    (seg) => seg.type === "html",
  ).length;
  if (htmlSegmentCount === 0) return;

  // 1) 計算期望的 shadow 氣泡（含穩定 ID）
  // ★ 同時為 text 段產生獨立 shadow bubble，避免源氣泡被隱藏後正文消失
  const desired = nonEmptySegments.map((seg, i) => {
    const ordinal = i + 1; // segment 0 留在源氣泡裡
    const sigHash = hashString(seg.content.replace(/\s+/g, " ").trim());
    const id = `${messageId}_seg_${ordinal}_${seg.type}_${sigHash}`;
    return { id, ordinal, seg };
  });

  // 2) 找出當前所有屬於此源訊息的 shadow 氣泡（含舊版相容）
  const existing = messages.value
    .map((msg, index) => ({ msg, index }))
    .filter(({ msg }) => isShadowBubbleOf(msg, messageId));

  // 3) 完全匹配（ID 相同 + 緊接源氣泡 + 順序正確）→ 不動
  const expectedStart = idx + 1;
  const exactMatch =
    existing.length === desired.length &&
    existing.every((e, i) => e.msg.id === desired[i].id) &&
    existing.every((e, i) => {
      const seg = desired[i].seg;
      if (e.msg.content !== seg.content) return false;
      if (seg.type === "html") {
        return e.msg.isHtmlBlock === true && e.msg.htmlContent === seg.content;
      }
      return !e.msg.isHtmlBlock;
    }) &&
    existing.every((e, i) => e.index === expectedStart + i);
  if (exactMatch) return;

  // 4) 不一致就先把舊的 shadow 全部移除（從尾端開始 splice 才不會錯位）
  for (const { index } of [...existing].sort((a, b) => b.index - a.index)) {
    messages.value.splice(index, 1);
  }

  // 5) 重新定位源氣泡（理論上 idx 不變，但保險起見重找）
  const refreshedIdx = messages.value.findIndex((m) => m.id === messageId);
  if (refreshedIdx === -1) return;

  // 6) 依序插入新的 shadow 氣泡
  const newMessages: Message[] = desired.map(({ id, ordinal, seg }) => ({
    id,
    role: sourceMessage.role,
    content: seg.content,
    timestamp: sourceMessage.timestamp + ordinal * 0.001,
    isHtmlBlock: seg.type === "html",
    htmlContent: seg.type === "html" ? seg.content : undefined,
    // 讓 text shadow bubble 繼承源訊息的頭像/名稱，避免顯示錯位
    senderCharacterId: sourceMessage.senderCharacterId,
    senderCharacterName: sourceMessage.senderCharacterName,
    senderCharacterAvatar: sourceMessage.senderCharacterAvatar,
    isShadowSegment: true,
    shadowSourceId: messageId,
    shadowOrdinal: ordinal,
  }));

  messages.value.splice(refreshedIdx + 1, 0, ...newMessages);
  chatPerfMark("splitRegexSegments:mutated", {
    messageId,
    insertedCount: newMessages.length,
    totalMessages: messages.value.length,
  });
  saveChat();
}

const onMessageEdit = (...args: any[]) => handleMessageEdit(args[0] as string);
const onMessageDelete = (...args: any[]) => handleMessageDelete(args[0] as string);
const onMessageCopy = (...args: any[]) => handleMessageCopy(args[0] as string);
const onMessageRegenerate = (...args: any[]) => handleRegenerate(args[0] as string);
const onRoundTableRetell = (...args: any[]) => openRoundTableRetell(args[0] as string);
const onMessageRegenerateImage = (...args: any[]) =>
  handleRegenerateImage(args[0] as string);

// ===== 圖片備註：點開 user 傳的圖按「讀圖」，讓模型重新看圖寫備註（回覆時忘了寫 <pic-note> 用） =====
const readingImageNoteId = ref<string | null>(null);

async function handleReadImageNote(messageId: string) {
  if (readingImageNoteId.value) return;
  const message = messages.value.find((m) => m.id === messageId);
  if (!message?.imageData || !message.imageMimeType) return;
  readingImageNoteId.value = messageId;
  try {
    const base64 = await resolveImageBase64(message.imageData);
    if (!base64) throw new Error("讀不到這張圖片的資料");
    const note = await readImageNote(base64, message.imageMimeType, message.imageCaption);
    // 讀圖期間可能換了聊天，重新找一次
    const target = messages.value.find((m) => m.id === messageId);
    if (!target) return;
    target.imageNote = note;
    await saveChatImmediate();
    showToast("已寫入圖片備註");
  } catch (error) {
    showToast(`讀圖失敗：${error instanceof Error ? error.message : String(error)}`);
  } finally {
    readingImageNoteId.value = null;
  }
}
const onMessageReadImageNote = (...args: any[]) => handleReadImageNote(args[0] as string);

// ===== 畫風參考圖：點開圖片設成這個聊天的畫風參考，看圖調整拿它比對；設定時讓模型寫畫風筆記 =====
const currentImageStyleRef = computed(() => currentChatData.value?.metadata?.imageStyleRef);
const imageGenReadyForStyleRef = computed(() => isImageGenReady(settingsStore.novelAIImage));
const settingStyleRefId = ref<string | null>(null);

/** 改這個聊天的畫風參考（undefined＝取消）並存檔 */
async function updateImageStyleRef(
  next: ImageStyleRef | undefined,
  chatId: string | undefined = currentChatId.value || undefined,
): Promise<boolean> {
  const chat = currentChatData.value;
  if (!chat || !chatId || chat.id !== chatId) return false;
  const metadata = { ...(chat.metadata ?? {}) } as Chat["metadata"];
  if (next) metadata.imageStyleRef = next;
  else delete metadata.imageStyleRef;
  chat.metadata = metadata;
  await saveChatImmediate();
  return true;
}

async function handleToggleStyleRef(messageId: string) {
  if (settingStyleRefId.value) return;
  if (currentImageStyleRef.value?.messageId === messageId) {
    await updateImageStyleRef(undefined);
    showToast("已取消畫風參考");
    return;
  }
  const message = messages.value.find((m) => m.id === messageId);
  if (!message?.imageData || !message.imageMimeType) return;
  const chatId = currentChatId.value || undefined;
  const styleRef: ImageStyleRef = { messageId, mimeType: message.imageMimeType, updatedAt: Date.now() };
  if (!(await updateImageStyleRef(styleRef, chatId))) return;
  settingStyleRefId.value = messageId;
  try {
    const base64 = await resolveImageBase64(message.imageData);
    if (!base64) throw new Error("讀不到這張圖片的資料");
    const reply = await askChatModelAboutImage(buildStyleNotePrompt(), [
      { imageBase64: base64, mimeType: message.imageMimeType },
    ]);
    const note = parseStyleNoteReply(reply);
    // 看畫風期間可能取消或換了別張，確認還是這張才寫入
    if (currentImageStyleRef.value?.messageId !== messageId) return;
    await updateImageStyleRef({ ...currentImageStyleRef.value, ...note, updatedAt: Date.now() }, chatId);
    showToast(note.styleNote ? `已設為畫風參考：${note.styleNote}` : "已設為畫風參考");
  } catch (error) {
    showToast(`已設為畫風參考，但畫風筆記沒寫成：${error instanceof Error ? error.message : String(error)}`);
  } finally {
    settingStyleRefId.value = null;
  }
}
const onMessageToggleStyleRef = (...args: any[]) => handleToggleStyleRef(args[0] as string);

/** 照畫風參考圖畫出滿意的圖：記住那次的繪師串 */
function rememberStyleArtists(messageId: string, artists: string) {
  const styleRef = currentImageStyleRef.value;
  if (!styleRef || styleRef.artists === artists) return;
  if (!messages.value.some((m) => m.id === messageId)) return;
  void updateImageStyleRef({ ...styleRef, artists, updatedAt: Date.now() });
}
const onMessageRegenerateVoice = async (...args: any[]) => {
  const messageId = args[0] as string;
  if (!chatMinimaxTTSEnabled.value) {
    showToast("請先開啟語音合成");
    return;
  }
  if (!isTTSConfigured(settingsStore.minimaxTTS)) {
    showToast(`請先設定 ${ttsProviderName.value} API Key`);
    return;
  }
  pendingTTSRegenerationMessageId.value = messageId;
  showTTSRegenerationChoiceModal.value = true;
};

const cancelTTSRegenerationChoice = () => {
  showTTSRegenerationChoiceModal.value = false;
  pendingTTSRegenerationMessageId.value = null;
};

const confirmTTSRegeneration = async (languageMode: TTSLanguageMode) => {
  const messageId = pendingTTSRegenerationMessageId.value;
  cancelTTSRegenerationChoice();
  if (!messageId) return;

  const result = await regenerateMessageTTS(messageId, languageMode);
  if (result.success) {
    showToast("語音已重新生成");
    return;
  }
  if (result.reason === "duplicate") return;
  if (result.reason === "disabled") {
    showToast("請先開啟語音合成");
    return;
  }
  if (result.reason === "missing-api-key") {
    showToast(`請先設定 ${ttsProviderName.value} API Key`);
    return;
  }
  showToast("語音生成失敗，請重試");
};
const onMessageSwipe = (...args: any[]) =>
  handleMessageSwipe(args[0] as string, args[1] as "prev" | "next");
const onMessageRoundSwipe = (...args: any[]) =>
  handleRoundSwipe(args[0] as string, args[1] as "prev" | "next");
const onMessageReply = (...args: any[]) => handleReplyById(args[0] as string);
const onMessageScrollToReply = (...args: any[]) => scrollToMessage(args[0] as string);
const onMessageMultiDelete = (...args: any[]) => handleMultiDeleteFromMessage(args[0] as string);
const onMessageBranch = (...args: any[]) => handleBranchFromMessage(args[0] as string);
const onMessageAcceptTransfer = (...args: any[]) => handleAcceptTransfer(args[0] as string);
const onMessageRefundTransfer = (...args: any[]) => handleRefundTransfer(args[0] as string);
const onMessageUpdateTranscript = (...args: any[]) =>
  handleUpdateTranscript(args[0] as string, args[1] as string);
const onMessageScreenshot = (...args: any[]) => handleMessageScreenshot(args[0] as string);
const onMessageBatchScreenshot = (...args: any[]) =>
  handleMultiDeleteFromMessage(args[0] as string);
const onMessageForward = (...args: any[]) => openForwardForMessage(args[0] as string);
// 群聊點成員頭像 = @他；私聊照舊開好感度面板
const onMessageAvatarClick = (...args: any[]) => {
  const messageId = args[0] as string;
  if (isGroupChat.value) {
    const msg = messages.value.find((m) => m.id === messageId);
    const target =
      mentionCandidates.value.find((c) => c.id === msg?.senderCharacterId) ||
      mentionCandidates.value.find((c) => c.name === msg?.senderCharacterName?.trim());
    if (target) {
      insertMention(target.name);
      return;
    }
  }
  handleAvatarClick(messageId);
};
const onMessageSplitRegexSegments = (...args: any[]) =>
  handleSplitRegexSegments(
    args[0] as string,
    args[1] as Array<{ type: "text" | "html"; content: string }>,
  );
const onMessageRecall = (...args: any[]) =>
  handleMessageRecall(args[0] as string, args[1] as "seen" | "unseen");
const onMessageCharRecallReveal = (...args: any[]) => handleCharRecallReveal(args[0] as string);
const onMessageAcceptFaceToFaceRequest = (...args: any[]) =>
  handleAcceptFaceToFaceRequest(args[0] as string);
const onMessageRejectFaceToFaceRequest = (...args: any[]) =>
  handleRejectFaceToFaceRequest(args[0] as string);
const onMessageAcceptOnlineModeRequest = (...args: any[]) =>
  handleAcceptOnlineModeRequest(args[0] as string);
const onMessageRejectOnlineModeRequest = (...args: any[]) =>
  handleRejectOnlineModeRequest(args[0] as string);

// ===== 收藏語音處理 =====
const onMessageFavoriteAudio = async (...args: any[]) => {
  const messageId = args[0] as string;
  const message = messages.value.find(m => m.id === messageId);
  const chatId = currentChatId.value;
  if (!message || !chatId) return;

  try {
    const { useFavoriteAudio } = await import('@/composables/useFavoriteAudio');
    const { favoriteUserAudio, favoriteTTSAudio } = useFavoriteAudio();

    // 判斷語音類型並收藏
    if (message.audioBlobId) {
      // 用戶錄音
      await favoriteUserAudio(
        message,
        chatId,
        props.characterId,
        props.characterName,
        displayAvatar.value,
      );
    } else if (message.ttsSegments || message.ttsAudioUrl) {
      // TTS 語音
      await favoriteTTSAudio(
        message,
        chatId,
        props.characterId,
        props.characterName,
        displayAvatar.value,
      );
    }

    // 顯示成功提示
    showToast('語音已收藏 ⭐');
  } catch (error) {
    console.error('收藏語音失敗:', error);
    showToast('收藏失敗，請重試');
  }
};

// ===== 角色帳戶 =====
// 收下角色的轉帳、領角色的紅包從他的帳戶扣；他收下使用者的轉帳入他的帳戶
const charWallet = useChatCharWallet({
  chatId: () => currentChatId.value || props.chatId,
  characterIdOf: (msg) => {
    if (msg.role === "user") return null;
    if (!isGroupChat.value) return props.characterId || currentCharacter.value?.id || null;
    if (groupMetadata.value?.isMultiCharCard || !msg.senderCharacterName) return null;
    const id = resolveGroupMemberByName(msg.senderCharacterName, true).characterId;
    return id && charactersStore.getCharacterById(id) ? id : null;
  },
  storyNow: () => walletStoryNow(),
  userTransferTargetId: () =>
    isGroupChat.value ? null : props.characterId || currentCharacter.value?.id || null,
});

/** 角色帳戶算收入用的劇情時間；輪迴時間會一直回到同幾天，改用現實時間 */
function walletStoryNow(): number {
  return fakeTime.fakeTimeMode.value === "loop" ? Date.now() : fakeTime.getChatNow().getTime();
}

// ===== 紅包 composable =====
const {
  voiceClaimModalState,
  createTransactionClaimNoticeMessage,
  executeUserRedpacketClaim,
  expireOldRedpackets,
  onMessageClaimRedpacket,
  handleVoiceRedpacketSubmit,
  getUserDisplayName,
  getCharacterDisplayNameFromMessage,
  getRedpacketPayerName,
} = useChatRedpacket({
  messages,
  currentCharacter,
  characterName: props.characterName,
  effectivePersona,
  userStore,
  groupMetadata,
  charactersStore,
  saveChatImmediate,
  showToast,
  chargeCharacter: (msg, amount) =>
    charWallet.chargeCharacter(msg, amount, "redpacket", "紅包被領走"),
});

// ===== 約會出門 =====
const dateCtl = useChatDate({
  messages,
  chatId: () => currentChatId.value || props.chatId,
  characterId: () => props.characterId || currentCharacter.value?.id,
  names: () => ({
    userName: getUserDisplayName(),
    charName: currentCharacter.value?.data?.name || props.characterName || "角色",
  }),
  isGroupChat: () => isGroupChat.value,
  chatFaceToFaceMode,
  saveChatImmediate,
  showToast,
  storyNow: () => walletStoryNow(),
  advanceStory: (minutes) => fakeTime.advanceBy(minutes),
  spendUserMoney: async (amount, description) => {
    const result = gameEconomyStore.spendMoney(GLOBAL_WALLET_ID, amount, "other", description);
    if (result.success) await gameEconomyStore.saveState(GLOBAL_WALLET_ID);
    return result.success;
  },
  onReturnedOnline: () => promptStoryClockReturn(),
});
watch(
  () => currentChatId.value || props.chatId,
  () => void dateCtl.load().catch((e) => console.warn("[約會] 載入失敗:", e)),
  { immediate: true },
);

// 從主畫面「約會」進來：等約會狀態載入完再打開選地點
watch(
  () => props.openDatePicker,
  async (open) => {
    if (!open) return;
    emit("datePickerOpened");
    await dateCtl.load().catch(() => undefined);
    dateCtl.openPicker();
  },
  { immediate: true },
);

/** 約會橫幅上的「已經 1 小時 20 分」：跟著畫面上的時鐘更新 */
const dateBannerElapsed = computed(() => {
  void fakeTime.formattedFakeTime.value;
  if (!dateCtl.isOngoing.value) return "";
  const minutes = dateCtl.elapsedMinutes();
  return minutes > 0 ? `已經 ${formatDuration(minutes)}` : "";
});

function endDateFromBanner(): void {
  if (!confirm("結束這次約會？會整理成回憶，然後回到線上聊天。")) return;
  void dateCtl.end().catch((e) => console.error("[約會] 結束失敗:", e));
}

// ===== 來電功能 composable =====
const {
  showIncomingCallModal,
  currentPendingCall,
  isIncomingCallMode,
  incomingCallReason,
  checkPendingCalls,
  handleIncomingCallAccept,
  handleIncomingCallDecline,
  handleIncomingCallMissed,
  handleIncomingPhoneCallEnded,
  startPendingCallChecker,
  stopPendingCallChecker,
  handlePhoneCallClose,
} = useChatIncomingCalls({
  messages,
  currentChatId,
  currentCharacter,
  effectivePersona,
  lastMessage,
  chatDoNotDisturb,
  characterId: props.characterId,
  characterName: props.characterName,
  characterAvatar: props.characterAvatar,
  chatId: props.chatId,
  scrollToBottom,
  handlePhoneCallEnded,
  triggerAIResponse,
});

// ===== 群通話 composable =====
const {
  showGroupCallModal,
  groupCallStartedAt,
  groupCallParticipants,
  groupCallMessages,
  startGroupCall,
  handleGroupCallHangUp,
  handleGroupCallJoin,
  handleGroupCallLeave,
  addGroupCallVoiceMessage,
  handleGroupCallSendMessage,
  handleGroupCallAutoTalk,
  retryGroupCallTurn,
} = useChatGroupCall({
  messages,
  currentChatId,
  currentChatData,
  isGroupChat,
  isGenerating,
  groupMetadata,
  effectivePersona,
  chatEnableRealTimeAwareness,
  getChatNow: fakeTime.getChatNow,
  characterName: props.characterName,
  characterAvatar: props.characterAvatar,
  scrollToBottom,
  saveChatImmediate,
  applyAIOutputRegex,
  getActiveRegexScripts,
  getGroupMemberIdByName,
});

// ===== 群聊成員管理 composable =====
const {
  toggleGroupMemberAdmin,
  toggleGroupMemberMute,
  removeGroupMember,
} = useChatGroupSettings({
  groupMetadata,
});

// 聊天資訊的齒輪：回到群組詳情（成員、群名、世界書都在那裡改）
function openGroupDetailsFromInfo() {
  showChatInfoModal.value = false;
  if (!showChatDetails.value) openChatDetails();
}

// ===== ChatDetailsScreen 群聊內聯編輯：傳入資料與處理函式 =====
// 群頭像（自訂群頭像，與顯示用 displayAvatar 區分）
const detailsGroupAvatar = computed(() => groupMetadata.value?.groupAvatar || "");

// 被移出的成員（群組詳情顯示，可以拉回）
const detailsRemovedMembers = computed(() =>
  (groupMetadata.value?.removedMembers ?? []).map((m) => ({
    characterId: m.characterId,
    name: getGroupMemberDisplayName(m, charactersStore.characters),
    avatar: getGroupMemberAvatarUrl(m, charactersStore.characters),
    removedBy: m.removedBy,
  })),
);

// 刪掉被移出成員的紀錄（即時儲存）
async function handleForgetRemovedMember(characterId: string) {
  const meta = groupMetadata.value;
  if (!meta?.removedMembers) return;
  meta.removedMembers = meta.removedMembers.filter((m) => m.characterId !== characterId);
  await saveChatImmediate();
}

// 群組綁定世界書 id 清單
const detailsGroupLorebookIds = computed(
  () => groupMetadata.value?.lorebookIds || [],
);

// 可綁定的世界書清單
const detailsAvailableLorebooks = computed(() =>
  lorebooksStore.lorebooks.map((lb) => ({
    id: lb.id,
    name: lb.name,
    entries: lb.entries,
  })),
);

// 更新群名稱（即時儲存）
async function handleDetailsUpdateGroupName(name: string) {
  if (!groupMetadata.value) return;
  groupMetadata.value.groupName = name;
  await saveChatImmediate();
}

// 變更群頭像（即時儲存）
async function handleDetailsChangeGroupAvatar(dataUrl: string) {
  if (!groupMetadata.value) return;
  groupMetadata.value.groupAvatar = dataUrl;
  await saveChatImmediate();
}

// 移除群頭像（即時儲存）
async function handleDetailsRemoveGroupAvatar() {
  if (!groupMetadata.value) return;
  groupMetadata.value.groupAvatar = undefined;
  await saveChatImmediate();
}

// 改成員（即時儲存）：角色卡成員改群暱稱；虛擬成員、多人卡子角色改名字與頭像。
// 已載入的訊息一起換成新名字，畫面和送給 AI 的歷史才不會出現舊名字
async function handleDetailsUpdateMember(
  characterId: string,
  patch: { nickname?: string; name?: string; avatar?: string },
) {
  const meta = groupMetadata.value;
  if (!meta) return;
  let displayName: string | undefined;
  if (meta.isMultiCharCard) {
    const sub = meta.multiCharMembers?.find((m) => m.id === characterId);
    if (!sub) return;
    if (patch.name) sub.name = patch.name;
    if (patch.avatar !== undefined) sub.avatar = patch.avatar;
    displayName = sub.name;
  } else {
    const member = meta.members.find((m) => m.characterId === characterId);
    if (!member) return;
    if (member.isVirtual) {
      if (patch.name) member.name = patch.name;
      if (patch.avatar !== undefined) member.avatar = patch.avatar;
    } else if (patch.nickname !== undefined) {
      member.nickname = patch.nickname || undefined;
    }
    displayName = getGroupMemberDisplayName(member, charactersStore.characters);
  }
  for (const m of messages.value) {
    if (m.senderCharacterId === characterId) m.senderCharacterName = displayName;
  }
  await saveChatImmediate();
}

// 移除成員（即時儲存）
async function handleDetailsRemoveMember(characterId: string) {
  removeGroupMember(characterId);
  await saveChatImmediate();
}

// 切換管理員（即時儲存）
async function handleDetailsToggleAdmin(characterId: string) {
  toggleGroupMemberAdmin(characterId);
  await saveChatImmediate();
}

// 切換禁言（即時儲存）
async function handleDetailsToggleMute(characterId: string) {
  toggleGroupMemberMute(characterId);
  await saveChatImmediate();
}

// 切換綁定世界書（直接改 groupMetadata，即時儲存）
async function handleDetailsToggleLorebook(lorebookId: string) {
  if (!groupMetadata.value) return;
  const ids: string[] = groupMetadata.value.lorebookIds || [];
  const idx = ids.indexOf(lorebookId);
  if (idx === -1) {
    groupMetadata.value.lorebookIds = [...ids, lorebookId];
  } else {
    groupMetadata.value.lorebookIds = ids.filter((id) => id !== lorebookId);
  }
  await saveChatImmediate();
}

// 本聊天的正則：列出全域有開的腳本＋角色卡腳本，讓這個聊天各自停用
const detailsRegexScripts = computed(() => {
  const charScripts = currentCharacter.value?.data?.extensions?.regex_scripts ?? [];
  return [
    ...regexScriptsStore.allScripts.map((s) => ({
      id: s.id,
      name: s.scriptName,
      source: s.id.startsWith("__builtin_") ? ("builtin" as const) : ("global" as const),
      disabled: !!s.disabled,
    })),
    ...charScripts.map((s: RegexScript) => ({
      id: s.id,
      name: s.scriptName,
      source: "character" as const,
      disabled: !!s.disabled,
    })),
  ].filter((s) => s.id && !s.disabled);
});

// 內建清理不是腳本，但停用清單共用同一份，面板也放在一起
const detailsRegexItems = computed(() => [
  ...detailsRegexScripts.value,
  ...BUILTIN_CLEANUP_ITEMS.map((item) => ({ ...item, source: "cleanup" as const })),
]);

async function handleDetailsUpdateDisabledRegex(ids: string[]) {
  if (!currentChatData.value) return;
  currentChatData.value.disabledRegexIds = ids.length ? ids : undefined;
  await saveChatImmediate();
}

// 圓桌模式（群組詳情的面板；多人卡不支援）
const detailsRoundTable = computed(() => {
  const meta = groupMetadata.value;
  if (!meta || meta.isMultiCharCard) return undefined;
  return {
    enabled: meta.roundTable?.enabled === true,
    maxSpeakersPerRound: meta.roundTable?.maxSpeakersPerRound ?? 0,
    order: meta.roundTable?.order ?? ("relay" as const),
    hostApiProfileId: meta.roundTable?.hostApiProfileId ?? "",
    discussionStyle: meta.roundTable?.discussionStyle ?? ("chat" as const),
    speakerOrder: meta.roundTable?.speakerOrder ?? [],
  };
});

const detailsApiProfileOptions = computed(() =>
  settingsStore.profiles.map((p) => ({ id: p.id, name: p.name, model: p.api?.model || "" })),
);

async function handleDetailsUpdateRoundTable(patch: Partial<RoundTableSettings>) {
  const meta = groupMetadata.value;
  if (!meta) return;
  const next: RoundTableSettings = { enabled: false, order: "relay", ...meta.roundTable, ...patch };
  if (patch.maxSpeakersPerRound !== undefined) {
    next.maxSpeakersPerRound = Math.max(0, Math.floor(patch.maxSpeakersPerRound)) || undefined;
  }
  if (patch.hostApiProfileId !== undefined) next.hostApiProfileId = patch.hostApiProfileId || undefined;
  meta.roundTable = next;
  await saveChatImmediate();
}

async function handleDetailsUpdateMemberApi(
  characterId: string,
  profileId: string,
  kind: "main" | "fallback" = "main",
) {
  const member = groupMetadata.value?.members.find((m) => m.characterId === characterId);
  if (!member) return;
  if (kind === "fallback") member.fallbackApiProfileId = profileId || undefined;
  else member.apiProfileId = profileId || undefined;
  await saveChatImmediate();
}

/** 圓桌：加入「模型本人」成員（虛擬成員，不演角色，綁指定的 API） */
async function handleDetailsAddModelSelfMember(profileId: string, rawName: string) {
  const meta = groupMetadata.value;
  if (!meta || meta.isMultiCharCard) return;
  const profile = settingsStore.profiles.find((p) => p.id === profileId);
  const baseName = rawName.trim() || profile?.api?.model || profile?.name || "模型";
  const taken = new Set(meta.members.map((m) => getGroupMemberDisplayName(m, charactersStore.characters)));
  let name = baseName;
  for (let n = 2; taken.has(name); n++) name = `${baseName} ${n}`;
  meta.members.push({
    characterId: `gm_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    isAdmin: false,
    isMuted: false,
    joinedAt: Date.now(),
    isVirtual: true,
    name,
    avatar: "",
    source: "inline",
    personaSnapshot: { description: MODEL_SELF_DESCRIPTION },
    isModelSelf: true,
    apiProfileId: profileId || undefined,
  });
  await saveChatImmediate();
}

// 記憶互通設定（群組詳情的面板、私聊詳情的唯讀說明）
const {
  memorySharing: detailsMemorySharing,
  memberLinkOptions: detailsMemberLinkOptions,
  linkedGroupNames: detailsLinkedGroupNames,
  refreshMemorySharing,
  updateMemorySharing: handleDetailsUpdateMemorySharing,
  updateMemberMemoryLink: handleDetailsUpdateMemberMemoryLink,
} = useChatMemorySharing({
  currentChat: currentChatData,
  getCharacterName: getCharacterDisplayName,
  saveChatImmediate,
});

// 開啟詳情頁或成員變動時，重新讀取記憶互通的面板資料
watch(
  () => [showChatDetails.value, groupMetadata.value?.members?.length] as const,
  ([open]) => {
    if (open) void refreshMemorySharing();
  },
);

// 開啟群組詳情時，重新讀取加成員用的聊天清單（其他多人卡、私聊好感度）
watch(showChatDetails, (open) => {
  if (open && isGroupChat.value) void refreshSubcharSources();
});

// 加子角色 emit payload（與 ChatDetailsScreen 對齊）
interface AddSubCharEmitPayload {
  name: string;
  avatar?: string;
  source?: SubCharSource;
  sourceId?: string;
  sourceChatId?: string;
  personaSnapshot?: {
    description?: string;
    personality?: string;
    scenario?: string;
  };
  isPersonaMember?: boolean;
  userBinding?: {
    mode: "none" | "bound";
    boundPersonaId?: string;
    boundPersonaName?: string;
    relationLabel?: string;
    flaunt?: boolean;
  };
  affinity?: {
    enabled: boolean;
    sourceChatId?: string;
  };
}

// 子角色匯入來源清單（角色卡 / 其他多人卡子角色 / persona）
const {
  characterSources: allSubcharCharacterSources,
  multiCharSources: allSubcharMultiCharSources,
  personaSources: allSubcharPersonaSources,
  bindablePersonas: subcharBindablePersonas,
  refresh: refreshSubcharSources,
} = useSubCharSources({
  currentChatId: () => currentChatId.value ?? undefined,
});

// 已經在群裡的來源不再列出，避免同一個人加兩次
// 普通群：角色卡成員看 characterId，引入的成員看 sourceId；多人卡：子角色看 sourceId
const groupSourceIds = computed(() => {
  const meta = groupMetadata.value;
  const ids = new Set<string>();
  if (!meta) return ids;
  const entries: Array<{ id: string; sourceId?: string; isCard: boolean }> =
    meta.isMultiCharCard
      ? (meta.multiCharMembers || []).map((m) => ({ id: m.id, sourceId: m.sourceId, isCard: false }))
      : meta.members.map((m) => ({ id: m.characterId, sourceId: m.sourceId, isCard: !m.isVirtual }));
  for (const e of entries) {
    if (e.isCard) ids.add(e.id);
    if (e.sourceId) ids.add(e.sourceId);
  }
  return ids;
});
const subcharCharacterSources = computed(() =>
  allSubcharCharacterSources.value.filter((c) => !groupSourceIds.value.has(c.id)),
);
const subcharMultiCharSources = computed(() =>
  allSubcharMultiCharSources.value.filter((s) => !groupSourceIds.value.has(s.member.id)),
);
// 你在這個群正在用的人設不能再加成代演成員，不然 AI 會替你本人說話
const subcharPersonaSources = computed(() =>
  allSubcharPersonaSources.value.filter(
    (p) => !groupSourceIds.value.has(p.id) && p.id !== effectivePersona.value?.id,
  ),
);

// 新增子角色（多人卡，即時儲存，支援多來源 + 關係綁定 + 好感度唯讀引入）
async function handleDetailsAddSubchar(payload: AddSubCharEmitPayload) {
  if (!groupMetadata.value) return;
  if (!payload.name?.trim()) return;
  if (!groupMetadata.value.multiCharMembers) {
    groupMetadata.value.multiCharMembers = [];
  }

  const source: SubCharSource = payload.source || "inline";

  // 關係綁定
  let userBinding: SubCharUserBinding | undefined;
  if (payload.userBinding && payload.userBinding.mode === "bound") {
    userBinding = {
      mode: "bound",
      boundPersonaId: payload.userBinding.boundPersonaId,
      boundPersonaName: payload.userBinding.boundPersonaName,
      relationLabel: payload.userBinding.relationLabel,
      flaunt: payload.userBinding.flaunt,
    };
  } else if (payload.userBinding) {
    userBinding = { mode: "none" };
  }

  // 好感度唯讀快照（引入私聊現值作為 fallback）
  let affinity: SubCharAffinitySnapshot | undefined;
  if (payload.affinity?.enabled && payload.affinity.sourceChatId) {
    const sourceChatId = payload.affinity.sourceChatId;
    let metricsSnapshot:
      | Array<{ name: string; value: string | number; stage?: string }>
      | undefined;
    try {
      await affinityStore.loadState(sourceChatId);
      const snap = affinityStore.getMetricsSnapshot(sourceChatId);
      if (snap.length > 0) {
        metricsSnapshot = snap.map((m) => ({
          name: m.name,
          value: m.value as string | number,
          stage: m.stage ?? undefined,
        }));
      }
    } catch (err) {
      console.warn("[多人卡] 引入好感度快照失敗", err);
    }
    affinity = { enabled: true, sourceChatId, metricsSnapshot };
  } else if (payload.affinity) {
    affinity = { enabled: false };
  }

  groupMetadata.value.multiCharMembers.push({
    id: `multi_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    name: payload.name.trim(),
    avatar: payload.avatar || "",
    source,
    sourceId: payload.sourceId,
    sourceChatId: payload.sourceChatId,
    personaSnapshot: payload.personaSnapshot,
    isPersonaMember: payload.isPersonaMember ?? source === "persona",
    userBinding,
    affinity,
  });
  await saveChatImmediate();
}

// 移除子角色（多人卡，即時儲存）
async function handleDetailsRemoveSubchar(id: string) {
  const meta = groupMetadata.value;
  if (!meta?.multiCharMembers) return;
  meta.multiCharMembers = meta.multiCharMembers.filter((m) => m.id !== id);
  await saveChatImmediate();
}

// 新增成員（普通群聊，即時儲存，支援多來源 + 關係綁定 + 好感度唯讀引入）
// 與多人卡共用 payload；character 來源沿用真實 characterId，其餘來源用虛擬 ID。
async function handleDetailsAddGroupMemberRich(payload: AddSubCharEmitPayload) {
  if (!groupMetadata.value) return;
  if (!payload.name?.trim()) return;
  if (!groupMetadata.value.members) {
    groupMetadata.value.members = [];
  }

  const source: SubCharSource = payload.source || "inline";

  // 關係綁定
  let userBinding: SubCharUserBinding | undefined;
  if (payload.userBinding && payload.userBinding.mode === "bound") {
    userBinding = {
      mode: "bound",
      boundPersonaId: payload.userBinding.boundPersonaId,
      boundPersonaName: payload.userBinding.boundPersonaName,
      relationLabel: payload.userBinding.relationLabel,
      flaunt: payload.userBinding.flaunt,
    };
  } else if (payload.userBinding) {
    userBinding = { mode: "none" };
  }

  // 好感度唯讀快照（引入私聊現值作為 fallback）
  let affinity: SubCharAffinitySnapshot | undefined;
  if (payload.affinity?.enabled && payload.affinity.sourceChatId) {
    const sourceChatId = payload.affinity.sourceChatId;
    let metricsSnapshot:
      | Array<{ name: string; value: string | number; stage?: string }>
      | undefined;
    try {
      await affinityStore.loadState(sourceChatId);
      const snap = affinityStore.getMetricsSnapshot(sourceChatId);
      if (snap.length > 0) {
        metricsSnapshot = snap.map((m) => ({
          name: m.name,
          value: m.value as string | number,
          stage: m.stage ?? undefined,
        }));
      }
    } catch (err) {
      console.warn("[群聊] 引入好感度快照失敗", err);
    }
    affinity = { enabled: true, sourceChatId, metricsSnapshot };
  } else if (payload.affinity) {
    affinity = { enabled: false };
  }

  // character 來源：使用真實 characterId（與舊邏輯相容，可被頭像/人設查找）
  // 其餘來源（inline / multichar / persona）：虛擬成員，用 gm_ ID 承載人設快照
  const isVirtual = source !== "character";
  const memberId = isVirtual
    ? `gm_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`
    : payload.sourceId || `gm_${Date.now()}`;

  // 避免重複加入同一張角色卡
  if (
    !isVirtual &&
    groupMetadata.value.members.some((m) => m.characterId === memberId)
  ) {
    return;
  }

  groupMetadata.value.members.push({
    characterId: memberId,
    isAdmin: false,
    isMuted: false,
    joinedAt: Date.now(),
    isVirtual,
    name: payload.name.trim(),
    avatar: payload.avatar || "",
    source,
    sourceId: payload.sourceId,
    sourceChatId: payload.sourceChatId,
    personaSnapshot: payload.personaSnapshot,
    isPersonaMember: payload.isPersonaMember ?? source === "persona",
    userBinding,
    affinity,
  });
  // 重新加入之前被移出的同一位：已移出名單裡的舊紀錄一併清掉
  if (groupMetadata.value.removedMembers?.length) {
    groupMetadata.value.removedMembers = groupMetadata.value.removedMembers.filter(
      (m) => m.characterId !== memberId && (!payload.sourceId || m.sourceId !== payload.sourceId),
    );
  }
  await saveChatImmediate();
}

// ===== 分享歌曲到聊天 =====
async function handleShareMusicToChat() {
  const musicStore = useMusicStore();
  const track = musicStore.currentTrack;

  if (!track) {
    if (typeof showToast === "function") {
      showToast("目前沒有正在播放的歌曲");
    }
    return;
  }

  const lyrics = await musicStore.ensureLyrics();

  const message: Message = {
    id: `msg_${Date.now()}`,
    role: "user",
    content: `<分享歌曲>${track.name} - ${track.artist}</分享歌曲>${lyrics ? `\n[歌詞]\n${lyrics}` : ""}`,
    timestamp: Date.now(),
    isMusicShare: true,
    musicShareData: {
      name: track.name,
      artist: track.artist,
      album: track.album || "",
      cover: track.cover || "",
      lyrics: lyrics,
    },
  };
  messages.value.push(message);
  scrollToBottom();
  saveChat();
  showMoreFeatures.value = false;
}

// ===== 加號選單路由 + 跳轉魔法 composable =====
const {
  showTimeTravelModal,
  timeTravelInput,
  toggleMoreFeatures,
  handleFeatureClick,
  toggleStickerPanel,
  handleStickerSelect,
  confirmTimeTravel,
  cancelTimeTravel,
} = useChatPlusMenuRouter({
  messages,
  inputText,
  currentChatId,
  chatId: props.chatId,
  characterId: props.characterId,
  characterName: props.characterName,
  characterAvatar: props.characterAvatar,
  isGroupChat,
  enablePhoneDecision,
  lastMessage,
  showMoreFeatures,
  showStickerPanel,
  locationInput,
  showLocationModal,
  showWeatherModal,
  openWeatherModal,
  topicPromptInput,
  showTopicPromptModal,
  showGameScorePicker,
  showImageSearchPanel,
  imageSearchEnabled: chatImageSearchEnabled,
  scrollToBottom,
  saveChat,
  openTheater,
  openChatFilesPanel,
  startGroupCall,
  onShareMusic: handleShareMusicToChat,
  openDatePicker: () => dateCtl.openPicker(),
  sendProactiveNow: () => void handleSendProactiveNow(),
  openHouseNews: () => {
    houseNewsOpen.value = true;
  },
  emit: emit as (e: string, ...args: any[]) => void,
});

// 「+」選單：讓角色現在主動發一條訊息（不需開啟定時主動發訊、不影響排程）
const isSendingProactiveNow = ref(false);
async function handleSendProactiveNow() {
  if (isGroupChat.value || !props.characterId) return;
  if (isSendingProactiveNow.value || isGenerating.value) {
    showToast("角色正在回覆中，請稍候");
    return;
  }
  isSendingProactiveNow.value = true;
  try {
    // 先存檔，確保角色看得到最新的聊天內容
    await saveChatImmediate();
    const result = await proactiveMessageService.sendManualProactiveMessage(
      props.characterId,
      currentChatId.value || props.chatId || undefined,
    );
    if (!result.ok) {
      showToast(result.reason === "busy" ? "角色正在回覆中，請稍候" : "這次沒有發出訊息，請稍後再試");
    }
  } catch (err) {
    console.error("[ChatScreen] 手動主動發訊失敗:", err);
    showToast("發送失敗，請稍後再試");
  } finally {
    isSendingProactiveNow.value = false;
  }
}

const onInputQuickWheel = (...args: any[]) => handleQuickInputWheel(args[0] as WheelEvent);
const onInputInsertQuickAction = (...args: any[]) => insertQuickAction(args[0] as string);
const onInputKeydown = (...args: any[]) => handleKeydown(args[0] as KeyboardEvent);
const onInputMicDown = (...args: any[]) => onMicDown(args[0] as MouseEvent | TouchEvent);
const onInputStartRecording = (...args: any[]) =>
  startRecording(args[0] as MouseEvent | TouchEvent);
const onInputStickerSelect = (...args: any[]) => handleStickerSelect(args[0]);
const onInputFeatureClick = (...args: any[]) => handleFeatureClick(args[0] as string);

// ===== 聊天設定選單 =====
const showChatSettingsMenu = ref(false);

// ===== MiniMax TTS 語音合成 composable =====
const {
  chatMinimaxTTSOverride,
  showMinimaxTTSSettingsModal,
  toggleMinimaxTTS,
  openMinimaxTTSSettings,
  closeMinimaxTTSSettings,
  saveMinimaxTTSSettings,
  processMessageTTS,
  synthesizeMessageTTSSegment,
  regenerateMessageTTS,
} = useChatTTS({
  messages,
  chatMinimaxTTSEnabled,
  showChatSettingsMenu,
  settingsStore,
  saveChat,
  resolveSpeakerId: (name) => resolveGroupMemberByName(name).characterId,
});
/** 訊息的語音按鈕被點了、那段還沒生成：現在才生成（沒聽的句子不花錢） */
async function requestTtsSegment(messageId: string, index: number) {
  const result = await synthesizeMessageTTSSegment(messageId, index);
  if (result.success) return result.audioUrl;
  if (result.reason === "missing-api-key") showToast(`請先設定 ${ttsProviderName.value} API Key`);
  else if (result.reason === "synthesis-failed") showToast("語音生成失敗，請重試");
  return undefined;
}
/** 目前用的語音合成服務商 */
const ttsProvider = computed(() => getTTSProvider(settingsStore.minimaxTTS));
const ttsProviderName = computed(() => getTTSProviderName(settingsStore.minimaxTTS));
/** 覆蓋設定裡這家服務商的音色欄位（MiniMax：voiceId／memberVoices，Fish Audio：fishVoiceId／fishMemberVoices） */
const ttsVoiceKeys = computed(() => getVoiceOverrideKeys(settingsStore.minimaxTTS));
const globalTTSVoice = computed(() => getDefaultTTSVoice(settingsStore.minimaxTTS));
const ttsVoiceIdLabel = computed(() => (ttsProvider.value === "fishaudio" ? "reference_id" : "voice_id"));
/** 全域音色混合實際會送出的音色數（0 表示沒在用混合；Fish Audio 沒有混合） */
const globalTimbreMixCount = computed(() =>
  ttsProvider.value === "fishaudio" ? 0 : getActiveTimbreWeights(settingsStore.minimaxTTS).length,
);
/** 群聊語音設定的成員清單（id 對應訊息的 senderCharacterId） */
const ttsVoiceMembers = computed(() =>
  groupMembersForInfo.value.map((m) => ({
    id: m.characterId,
    name: m.nickname || m.name,
    avatar: m.avatar,
  })),
);
/** 沒設成員音色的人實際會用的聲音 */
const memberVoiceFallbackLabel = computed(() => {
  const groupVoice = chatMinimaxTTSOverride.value[ttsVoiceKeys.value.voice];
  if (groupVoice) return `群組預設音色（${groupVoice}）`;
  if (globalTimbreMixCount.value) return "全域的音色混合";
  return globalTTSVoice.value ? `全域預設音色（${globalTTSVoice.value}）` : "全域預設音色";
});

// ===== 快速輸入助手 composable =====
const {
  isInputFocused,
  messageInputRef,
  isInputExpanded,
  expandedInputRef,
  showQuickActionEditor,
  editingQuickActions,
  newActionLabel,
  newActionText,
  newActionHint,
  quickActions,
  toggleInputExpand,
  closeExpandedInput,
  sendFromExpanded,
  openQuickActionEditor,
  addNewQuickAction,
  removeEditingQuickAction,
  saveQuickActions,
  cancelQuickActionEdit,
  onInputFocus,
  onInputBlur,
  autoResizeInput,
  insertQuickAction,
} = useChatInputHelper({
  inputText,
  sendAndTriggerAI,
});

// 同步子元件 textarea DOM ref 回 composable（autoResize、focus、insertQuickAction 需要直接操作 DOM）
watchEffect(() => {
  if (inputAreaRef.value) {
    messageInputRef.value = inputAreaRef.value.messageTextareaRef ?? null;
    expandedInputRef.value = inputAreaRef.value.expandedTextareaRef ?? null;
  }
});

// ===== 訊息操作 composable =====
const {
  editingMessageId,
  editingContent,
  editingThought,
  editContentTextareaRef,
  editThoughtTextareaRef,
  replyingTo,
  handleMessageClick,
  handleMessageEdit,
  syncModeRequestFieldsFromContent,
  saveEdit,
  cancelEdit,
  handleMessageDelete,
  handleMessageRecall,
  handleUndoRecall,
  handleCharRecallReveal,
  handleAcceptFaceToFaceRequest,
  handleRejectFaceToFaceRequest,
  handleAcceptOnlineModeRequest,
  handleRejectOnlineModeRequest,
  handleMessageCopy,
  handleReplyById,
  cancelReply,
  getReplyToContent,
  getReplyToName,
} = useChatMessageActions({
  messages,
  currentChatId,
  chatFaceToFaceMode,
  editNoticeChance: chatEditNoticeChance,
  displayCharacterName,
  userName: computed(() => userStore.currentName || "用戶"),
  effectivePersona,
  currentCharacter,
  saveChatImmediate,
  onReturnedOnline: () => promptStoryClockReturn(),
  // 單刪：舊聊天（沒有樓層記錄）維持原本「不動數值」，避免刪中間一則把後面的變化也抹掉
  onMessagesDeleted: (ids) => resyncAffinityToMessages(ids, { legacyRollback: false }),
  focusReplyInput: () => {
    const textarea = isInputExpanded.value
      ? expandedInputRef.value
      : messageInputRef.value;
    if (!textarea) return;
    textarea.focus();
    const cursorPosition = textarea.value.length;
    textarea.setSelectionRange(cursorPosition, cursorPosition);
  },
});

/**
 * AI 的 <reply-to> 只寫了原訊息的一小段：找出原訊息接上 ID（引用框顯示名字、點了能跳回原訊息），
 * 並把引用文字換成原訊息全文；找不到就照舊顯示模型寫的字
 * @param history 用來找原訊息的訊息（舊到新），要包含同一輪已經出現的訊息
 */
function resolveAiReplyQuote(
  parsedMsg: { replyToContent?: string; replyToName?: string },
  history: Message[] = messages.value,
): Pick<Message, "replyTo" | "replyToContent"> {
  const quote = parsedMsg.replyToContent;
  if (!quote) return {};
  const target = findQuotedMessage(quote, history, {
    senderName: parsedMsg.replyToName,
    senderNameOf: (m) =>
      m.role === "user"
        ? effectivePersona.value?.name || userStore.currentName
        : m.senderCharacterName || currentCharacter.value?.data?.name,
  });
  if (!target) return { replyToContent: quote };
  return { replyTo: target.id, replyToContent: getPreviewText(target.content) };
}

// 快速輸入助手橫向捲動
function handleQuickInputWheel(e: WheelEvent) {
  const container = e.currentTarget as HTMLElement;
  // 觸控板原生橫向滾動（deltaX）優先，否則將垂直滾輪（deltaY）轉換為橫向
  const delta = e.deltaX !== 0 ? e.deltaX : e.deltaY;
  if (delta === 0) return;
  container.scrollLeft += delta;
}

// ===== 聊天裝扮 =====
const chatSkinsStore = useChatSkinsStore();
const resolvedChatSkins = computed(() => {
  const loadout = gameEconomyStore.getChatSkinLoadout(GLOBAL_WALLET_ID);
  return resolveChatSkins({
    chatId: currentChatId.value,
    owned: loadout.owned,
    equipped: loadout.equipped,
    ownColors: loadout.ownColors,
    chatOverrides: chatSkinsStore.getChatOverrides(currentChatId.value),
    tryOn: chatSkinsStore.tryOn,
  });
});
const chatSkinAttrs = computed(() => buildChatSkinAttrs(resolvedChatSkins.value));
const chatSkinMessageLayout = computed(() => resolvedChatSkins.value.message?.piece.messageLayout);
const chatSkinHidesHeaderAvatar = computed(() => !!resolvedChatSkins.value.header?.piece.hidesHeaderAvatar);
/** 正在這個聊天試穿的部件 */
const chatSkinTryOnPiece = computed(() => {
  const tryOn = chatSkinsStore.tryOn;
  if (!tryOn || tryOn.chatId !== currentChatId.value) return null;
  return getChatSkinPiece(tryOn.pieceId) ?? null;
});

async function buyTryOnChatSkin() {
  const piece = chatSkinTryOnPiece.value;
  if (!piece) return;
  if (!confirm(`用 ${piece.price.toLocaleString()} 買下 ${piece.name}？`)) return;
  const result = gameEconomyStore.purchaseChatSkinPiece(GLOBAL_WALLET_ID, piece.id);
  if (!result.success) {
    showToast(
      result.error === "insufficient_funds" ? "金幣不夠" : result.error === "already_owned" ? "已經擁有這件了" : "買不到這件",
    );
    return;
  }
  gameEconomyStore.equipChatSkin(GLOBAL_WALLET_ID, piece.slot, piece.id);
  await gameEconomyStore.saveState(GLOBAL_WALLET_ID);
  chatSkinsStore.endTryOn();
  const override = chatSkinsStore.getChatOverrides(currentChatId.value).slots?.[piece.slot];
  showToast(override !== undefined && override !== piece.id ? "已裝到全域，這個聊天另外指定了別的" : `已裝上 ${piece.name}`);
}

// 試穿只在那個聊天：換到別的聊天或離開聊天就結束
watch(currentChatId, (_chatId, previousChatId) => {
  if (chatSkinsStore.tryOn && chatSkinsStore.tryOn.chatId === previousChatId) chatSkinsStore.endTryOn();
});
onUnmounted(() => {
  if (chatSkinsStore.tryOn && chatSkinsStore.tryOn.chatId === currentChatId.value) chatSkinsStore.endTryOn();
});

// 外觀設定改了這個聊天的裝扮：寫回聊天資料並存檔
watch(
  () => chatSkinsStore.editRevision,
  () => {
    const chatId = currentChatId.value;
    if (!chatId || chatSkinsStore.lastEditedChatId !== chatId || !currentChatData.value) return;
    const overrides = chatSkinsStore.getChatOverrides(chatId);
    currentChatData.value.skins = Object.keys(overrides).length > 0 ? JSON.parse(JSON.stringify(overrides)) : undefined;
    void saveChat();
  },
);

// ===== 外觀設定 composable =====
const { chatAppearance, saveAppearance, applyChatAppearance } = useChatAppearance({
  chatScreenRef,
  settingsStore,
  themeStore,
  chatStore,
  saveChat,
  getPendingAppearance: () => props.pendingAppearance,
  getSkinVars: () => buildChatSkinVars(resolvedChatSkins.value, settingsStore.nightMode),
  onAppearanceApplied: () => emit("appearanceApplied"),
});
const headerBarStyle = computed(() =>
  resolveBarStyle(chatAppearance.value, "header", themeStore.globalChatAppearance),
);
const inputBarStyle = computed(() =>
  resolveBarStyle(chatAppearance.value, "input", themeStore.globalChatAppearance),
);

// ===== 流式輸出窗口 =====
const streamingWindow = useStreamingWindow();
// 是否正在最小化（用於動畫）— 現在由 App.vue 管理動畫
// 保留 ref 以防其他地方引用
const isMinimizing = ref(false);

// 是否使用流式輸出窗口
const useStreamingWindowEnabled = computed(
  () => settingsStore.generation.useStreamingWindow,
);

// 上次總結/日記的時間戳（用於計算間隔）
const lastSummaryTime = ref<number>(0);
const lastDiaryTime = ref<number>(0);

// ===== 重要事件提取 composable =====
const { triggerAutoEventsExtraction, handleTriggerManualEvents } =
  useChatEventsExtraction({
    messages,
    currentChatId,
    currentCharacter,
    effectivePersona,
    isGenerating,
    isGeneratingSummary,
    isExtractingEvents,
    chatSummarySettings,
    streamingWindow,
    useStreamingWindowEnabled,
    characterName: props.characterName,
    characterAvatar: props.characterAvatar,
  });

// ===== 總結/日記 composable =====
const {
  summaryGeneratingLock,
  diaryGeneratingLock,
  stripOutputTags,
  saveSummary,
  deleteSummaryFromDB,
  saveDiary,
  deleteDiaryFromDB,
  checkAndTriggerSummaryOrDiary,
  handleTriggerManualSummary,
  previewManualSummary,
  handleSummarySettingsSave,
  handleToggleSummaryImportant,
  handleDeleteSummary,
  handleDeleteSelected,
  handleEditSummary,
  handleUpdateSummaryKeywords,
  handleGenerateMetaSummary,
  handleImportSummaries,
  handleToggleDiaryFavorite,
  handleDeleteDiary,
  handleTriggerManualDiary,
  summarizeSingleBatch,
} = useChatSummaryDiary({
  messages,
  currentChatId,
  currentChatData,
  currentCharacter,
  effectivePersona,
  isGenerating,
  isGeneratingSummary,
  chatSummarySettings,
  chatSummaries,
  chatDiaries,
  lastSummaryTime,
  lastDiaryTime,
  streamingWindow,
  useStreamingWindowEnabled,
  characterId: props.characterId,
  characterName: props.characterName,
  characterAvatar: props.characterAvatar,
  chatId: props.chatId,
  saveChat,
  triggerAutoEventsExtraction,
  loadCompleteMessages: loadCompleteMessagesSnapshot,
  getRealTimeAwareness: () => chatEnableRealTimeAwareness.value,
  getChatNow: fakeTime.getChatNow,
  getLegacyOffsetMs: fakeTime.getLegacyOffsetMs,
  onDiaryBookSaved: (book) => {
    diaryBook.value = book;
  },
});

// 是否有 AI 訊息（用於顯示重新生成按鈕）
const hasAIMessages = computed(() =>
  messages.value.some((m) => m.role === "ai"),
);

// 滾動到底部
function scrollToBottom() {
  exitSearchContextMode();
  nextTick(() => {
    if (messagesContainer.value) {
      messagesContainer.value.scrollTop = messagesContainer.value.scrollHeight;
    }
  });
}

// 輸入框聚焦 + 鍵盤彈出後自動滾到底部
function handleInputFocusWithScroll() {
  onInputFocus();
  // 聚焦輸入框時自動關閉表情包面板與更多功能面板
  if (showStickerPanel.value) showStickerPanel.value = false;
  if (showMoreFeatures.value) showMoreFeatures.value = false;
  setTimeout(scrollToBottom, 350);
}

// ===== 搜索功能（composable） =====
const {
  showSearchBar,
  searchQuery,
  searchResults,
  currentSearchIndex,
  openSearchBar: _openSearchBar,
  closeSearchBar: _closeSearchBar,
  performSearch: _performSearch,
  resetVisibleCount,
} = useChatSearch({
  messages,
  getMessages: getMessageHistory,
  visibleCount,
  messagePageSize: MESSAGE_PAGE_SIZE,
  scrollToBottom,
});

// openSearchBar 需要額外關閉 showMoreMenu
function openSearchBar() {
  showMoreMenu.value = false;
  _openSearchBar();
}

function closeSearchBar() {
  exitSearchContextMode();
  _closeSearchBar();
  // Search is the only UI workflow that needs the full cache; release it
  // when the search surface closes so the renderer returns to page-sized state.
  fullHistoryMessages = null;
}

function performSearch() {
  void ensureAllMessagesLoaded().then(() => _performSearch());
}

const searchResultTotal = computed(() => searchResults.value.length);
const searchResultOverflowCount = computed(() =>
  Math.max(0, searchResults.value.length - MAX_SEARCH_RESULT_ITEMS),
);

// 搜尋結果清單項目（含片段文字、角色、時間）
const searchResultItems = computed(() => {
  const query = searchQuery.value.trim().toLowerCase();
  if (!query || searchResults.value.length === 0) return [];
  const msgMap = new Map(getMessageHistory().map((m) => [m.id, m]));
  const SNIPPET_PAD = 28;
  return searchResults.value.slice(0, MAX_SEARCH_RESULT_ITEMS).map((id) => {
    const msg = msgMap.get(id);
    if (!msg) {
      return {
        id,
        role: "ai",
        roleLabel: "?",
        timeLabel: "",
        before: "",
        match: "",
        after: "",
      };
    }
    const content = msg.content || "";
    const lower = content.toLowerCase();
    const pos = lower.indexOf(query);
    const safePos = pos >= 0 ? pos : 0;
    const before = safePos > 0 ? content.slice(Math.max(0, safePos - SNIPPET_PAD), safePos) : "";
    const match = pos >= 0 ? content.slice(safePos, safePos + query.length) : content.slice(0, query.length);
    const afterStart = safePos + query.length;
    const after = content.slice(afterStart, afterStart + SNIPPET_PAD);
    const role = msg.role as "user" | "ai" | "system";
    const roleLabel = role === "user" ? "我" : role === "ai" ? "對方" : "系統";
    const ts = msg.timestamp ? new Date(msg.timestamp) : null;
    const timeLabel = ts
      ? `${ts.getMonth() + 1}/${ts.getDate()} ${String(ts.getHours()).padStart(2, "0")}:${String(ts.getMinutes()).padStart(2, "0")}`
      : "";
    return {
      id,
      role,
      roleLabel,
      timeLabel,
      before: before ? (safePos > SNIPPET_PAD ? "…" + before : before) : "",
      match,
      after: after + (afterStart + SNIPPET_PAD < content.length ? "…" : ""),
    };
  });
});

function scrollRenderedMessageIntoView(messageId: string): boolean {
  const messageElement = document.querySelector(
    `[data-message-id="${CSS.escape(messageId)}"]`,
  );
  if (!messageElement) return false;
  messageElement.scrollIntoView({ behavior: "auto", block: "center" });
  messageElement.classList.add("highlight-message");
  setTimeout(() => {
    messageElement.classList.remove("highlight-message");
  }, 2000);
  return true;
}

async function activateSearchContext(targetMessageId: string): Promise<boolean> {
  const history = getMessageHistory();
  const targetIndex = history.findIndex((m) => m.id === targetMessageId);
  if (targetIndex === -1) return false;

  const start = Math.max(0, targetIndex - SEARCH_CONTEXT_BEFORE_COUNT);
  const end = Math.min(
    history.length,
    targetIndex + SEARCH_CONTEXT_AFTER_COUNT + 1,
  );
  searchContextMessages.value = history.slice(start, end);
  searchContextTargetId.value = targetMessageId;
  isSearchContextMode.value = true;

  await nextTick();
  await nextTick();
  return scrollRenderedMessageIntoView(targetMessageId);
}

// 滾動到指定消息；搜尋/回覆定位時只渲染目標附近上下文，避免一次展開大量歷史訊息
async function scrollToMessage(messageId: string) {
  searchJumpStatus.value = "loading";
  try {
    if (scrollRenderedMessageIntoView(messageId)) {
      searchJumpStatus.value = "idle";
      return;
    }
    const ok = await activateSearchContext(messageId);
    searchJumpStatus.value = ok ? "idle" : "error";
  } catch (error) {
    console.warn("[ChatScreen] 跳轉訊息失敗:", error);
    searchJumpStatus.value = "error";
  }
}

// 點擊結果清單某筆：設定為當前項目並跳轉
function onSearchResultClick(idx: number) {
  if (idx < 0 || idx >= searchResults.value.length) return;
  currentSearchIndex.value = idx;
  scrollToMessage(searchResults.value[idx]);
}

function goToPrevSearchResult() {
  if (searchResults.value.length === 0) return;
  const nextIdx =
    currentSearchIndex.value <= 0
      ? searchResults.value.length - 1
      : currentSearchIndex.value - 1;
  onSearchResultClick(nextIdx);
}

function goToNextSearchResult() {
  if (searchResults.value.length === 0) return;
  const nextIdx =
    currentSearchIndex.value >= searchResults.value.length - 1
      ? 0
      : currentSearchIndex.value + 1;
  onSearchResultClick(nextIdx);
}

// Enter 鍵：若有結果就跳到當前選中筆（預設第 0 筆）
function onSearchEnter() {
  if (searchResults.value.length === 0) return;
  const idx = Math.max(0, currentSearchIndex.value);
  onSearchResultClick(idx);
}

// 群聊骰子機器人：使用者打 .r／.ra 等指令時，接在使用者訊息後面公布擲骰結果
function appendUserDiceRoll(text: string): void {
  if (!isGroupChat.value) return;
  const cmd = parseDiceCommand(text);
  if (!cmd) return;
  const roll = runDiceCommand(cmd, getUserDisplayName());
  if (!roll) {
    showToast("骰子算式看不懂，或一次擲太多顆了");
    return;
  }
  messages.value.push({
    id: `msg_${Date.now()}_dice`,
    role: "user",
    content: formatDiceRoll(roll),
    timestamp: Date.now() + 1,
    isDiceRoll: true,
    diceRoll: roll,
  });
}

// 多人卡面對面：角色的 <dice> 從正文抽出來後，在這輪回覆後面公布結果（帶這輪的 turnId，重新生成時一起刪）
function appendCharDiceRolls(requests: DiceTagRequest[], turnId?: string): void {
  const members = groupMetadata.value?.multiCharMembers ?? [];
  const fallbackName = currentCharacter.value?.data?.name || props.characterName;
  requests.forEach((req, i) => {
    const name = req.name || fallbackName;
    const roll = runDiceCommand(diceCommandFromTag(req), name);
    if (!roll) return;
    const member = members.find((m) => (m.name || "").trim() === name.trim());
    messages.value.push({
      id: `msg_${Date.now()}_${i}_dice`,
      role: "ai",
      content: formatDiceRoll(roll),
      timestamp: Date.now() + i,
      turnId: turnId || undefined,
      senderCharacterId: member?.id,
      senderCharacterName: name,
      senderCharacterAvatar: member?.avatar,
      isDiceRoll: true,
      diceRoll: roll,
    });
  });
}

// 發送訊息（只添加用戶訊息，不觸發 AI）
function addUserMessage() {
  const text = inputText.value.trim();
  if (!text || isGenerating.value) return;

  // 清除整輪滑動候選（進入下一輪後不再需要）
  clearRoundSwipes();

  // 生成新的輪次 ID
  currentTurnId.value = crypto.randomUUID();

  // 依發言模式決定 role：char → ai、system → system、user → user
  const mode = chatSpeakerMode.value;
  const role: "user" | "ai" | "system" =
    mode === "char" ? "ai" : mode === "system" ? "system" : "user";
  const content = mode === "user" ? applyUserInputRegex(text) : text;

  // 共感娃娃累積的碰觸排在這則訊息前面
  if (mode === "user") flushPendingDollTouches();

  const newMessage: Message = {
    id: `msg_${Date.now()}`,
    role,
    content,
    timestamp: Date.now(),
    replyTo: replyingTo.value?.id, // 添加回覆引用
    // 被角色封鎖時，用戶發的訊息標記為「發送失敗」（角色暫時看不到，解封後可見）
    ...(mode === "user" && isBlockedByChar.value
      ? { sentWhileBlocked: true }
      : {}),
    ...(mode === "user" && charAwayCtl.activeAwayId.value
      ? { sentWhileAway: charAwayCtl.activeAwayId.value }
      : {}),
  };
  messages.value.push(newMessage);
  if (mode === "user") appendUserDiceRoll(text);
  inputText.value = "";
  if (currentChatId.value) chatStore.clearDraft(currentChatId.value);
  replyingTo.value = null; // 清除回覆目標
  scrollToBottom();

  // 保存聊天
  saveChat();
}

// 發送訊息並觸發 AI 回覆（點擊發送按鈕時使用）
async function sendAndTriggerAI() {
  if (isChatGenerationRecoveryLocked()) {
    notificationStore.notifySystem("後台生成取回中", "正在取回並落地 HF 後台生成結果，請稍候再發送新訊息。");
    return;
  }

  const text = inputText.value.trim();

  // 發言模式：char / system 時不觸發 AI，直接以對應 role 插入訊息
  if (text && !isGenerating.value && chatSpeakerMode.value !== "user") {
    const mode = chatSpeakerMode.value;
    clearSwipesOnLastAIMessage();
    clearRoundSwipes();
    currentTurnId.value = crypto.randomUUID();
    const newMessage: Message = {
      id: `msg_${Date.now()}`,
      role: mode === "char" ? "ai" : "system",
      content: text,
      timestamp: Date.now(),
      replyTo: replyingTo.value?.id,
    };
    messages.value.push(newMessage);
    inputText.value = "";
    if (currentChatId.value) chatStore.clearDraft(currentChatId.value);
    replyingTo.value = null;
    scrollToBottom();
    await saveChatImmediate();
    return;
  }

  // 如果有輸入內容，先添加用戶訊息
  if (text && !isGenerating.value) {
    // 清理最後一條 AI 訊息的滑動選項（對話繼續後不需要保留其他選項）
    clearSwipesOnLastAIMessage();
    // 清除整輪滑動候選（進入下一輪後不再需要）
    clearRoundSwipes();

    // 生成新的輪次 ID
    currentTurnId.value = crypto.randomUUID();

    // 共感娃娃累積的碰觸排在這則訊息前面
    flushPendingDollTouches();

    // 添加用戶訊息（套用角色 regex_scripts USER_INPUT）
    const userMessage: Message = {
      id: `msg_${Date.now()}`,
      role: "user",
      content: applyUserInputRegex(text),
      timestamp: Date.now(),
      replyTo: replyingTo.value?.id,
      ...(roundTableWhisperTarget.value && isRoundTableActive(groupMetadata.value)
        ? { whisperWith: roundTableWhisperTarget.value.id }
        : {}),
      // 被角色封鎖時，用戶發的訊息標記為「發送失敗」（角色暫時看不到，解封後可見）
      ...(isBlockedByChar.value ? { sentWhileBlocked: true } : {}),
      ...(charAwayCtl.activeAwayId.value
        ? { sentWhileAway: charAwayCtl.activeAwayId.value }
        : {}),
    };
    messages.value.push(userMessage);
    appendUserDiceRoll(text);
    inputText.value = "";
    if (currentChatId.value) chatStore.clearDraft(currentChatId.value);
    replyingTo.value = null;
    scrollToBottom();

    // 先保存用戶訊息到 IDB，防止切頁面後丟失
    await saveChatImmediate();

    // 重置主動發訊息計時器（用戶有互動，重新計算下次自動發訊時間）
    if (props.characterId) {
      proactiveMessageService.resetTimer(props.characterId).catch(() => {});
    }
  }

  // 被角色封鎖期間，不觸發 AI 回覆（訊息已標記 sentWhileBlocked，角色看不到）
  if (isBlockedByChar.value) return;
  // 角色暫時離開中：訊息照存，不呼叫 AI（時間到或催回來後一起回）
  if (charAwayCtl.blocksReply.value) return;

  // 空輸入 + 最後一條是 AI 訊息 → 視為「繼續」（讓 AI 接著說）
  // 但 char / system 發言模式下不觸發繼續，避免誤觸
  if (!text && lastAIMessage.value && chatSpeakerMode.value === "user") {
    const lastMsg = messages.value[messages.value.length - 1];
    // 確認最後一條確實是 AI 訊息（排除中間有系統通知的情況）
    if (lastMsg && lastMsg.role === "ai" && !lastMsg.isStreaming) {
      await continueGeneration();
      return;
    }
  }

  // 空輸入時，char / system 發言模式下不觸發 AI 生成
  if (!text && chatSpeakerMode.value !== "user") return;

  // 空輸入觸發 AI 回覆時（如跳轉魔法後），生成新的輪次 ID
  // 避免與上一輪共用 turnId，否則重新生成時會誤刪上一輪訊息
  if (!text) {
    currentTurnId.value = crypto.randomUUID();
  }

  // 觸發 AI 回覆
  await triggerAIResponse();
}

// 處理按鍵（線上模式：Enter 發送訊息；面對面模式：Enter 換行，不發送）
function handleKeydown(e: KeyboardEvent) {
  if (isChatGenerationRecoveryLocked()) {
    if (e.key === "Enter") {
      e.preventDefault();
      notificationStore.notifySystem("後台生成取回中", "正在取回並落地 HF 後台生成結果，暫時鎖定輸入。");
    }
    return;
  }

  // 面對面模式：Enter 總是換行，不發送訊息
  if (chatFaceToFaceMode.value) {
    // 不阻止默認行為，允許自由換行
    return;
  }

  // 線上模式：Enter 發送訊息（Shift+Enter 換行）
  if (e.key === "Enter" && !e.shiftKey) {
    e.preventDefault();
    // 輸入框為空時，直接觸發 AI 回覆（相當於再按一次發送）
    if (!inputText.value.trim()) {
      sendAndTriggerAI();
    } else {
      addUserMessage();
    }
  }
}

// 日期分隔符：判斷是否顯示
function shouldShowDateSeparator(index: number): boolean {
  if (index === 0) return true;
  const currentMsg = visibleMessages.value[index];
  const prevMsg = visibleMessages.value[index - 1];
  if (!currentMsg || !prevMsg) return false;
  const currentDate = new Date(getMessageDisplayTime(currentMsg)).toDateString();
  const prevDate = new Date(getMessageDisplayTime(prevMsg)).toDateString();
  return currentDate !== prevDate;
}

// 日期分隔符：格式化日期文字（「今天／昨天」以聊天的劇情時間為準）
function getDateSeparatorText(timestamp: number): string {
  const date = new Date(timestamp);
  const today =
    chatEnableRealTimeAwareness.value && fakeTime.fakeTimeMode.value !== "real"
      ? fakeTime.getChatNow()
      : new Date();
  const yesterday = new Date(today);
  yesterday.setDate(yesterday.getDate() - 1);

  if (date.toDateString() === today.toDateString()) {
    return "今天";
  } else if (date.toDateString() === yesterday.toDateString()) {
    return "昨天";
  } else {
    return `${date.getMonth() + 1}月${date.getDate()}日`;
  }
}

// 訊息排版（全域設定）：經典模式 = 每則都有頭像、名字與時間，只在換日時顯示日期分隔
const isClassicMessageLayout = computed(
  () => themeStore.chatMessageLayout === "classic",
);

// 時間分隔：換日，或與上一則相隔超過 30 分鐘時，插入一條置中的時間（取代每則泡泡下的時間）
const TIME_SEPARATOR_GAP_MS = 30 * 60 * 1000;

function shouldShowTimeSeparator(index: number): boolean {
  if (shouldShowDateSeparator(index)) return true;
  if (isClassicMessageLayout.value) return false;
  const currentMsg = visibleMessages.value[index];
  const prevMsg = visibleMessages.value[index - 1];
  if (!currentMsg || !prevMsg) return false;
  return (
    getMessageDisplayTime(currentMsg) - getMessageDisplayTime(prevMsg) >=
    TIME_SEPARATOR_GAP_MS
  );
}

function getTimeSeparatorText(index: number): string {
  const msg = visibleMessages.value[index];
  if (!msg) return "";
  const ts = getMessageDisplayTime(msg);
  if (isClassicMessageLayout.value) return getDateSeparatorText(ts);
  const date = new Date(ts);
  const hhmm = `${String(date.getHours()).padStart(2, "0")}:${String(date.getMinutes()).padStart(2, "0")}`;
  return shouldShowDateSeparator(index)
    ? `${getDateSeparatorText(ts)} ${hhmm}`
    : hhmm;
}

// 連續訊息成組：同一位發送者、中間沒有時間分隔時視為同一組，頭像只顯示在每組最後一則
type MessageGroupPosition = "single" | "first" | "middle" | "last";

function isGroupableMessage(
  m: (typeof visibleMessages.value)[number] | undefined,
): boolean {
  if (!m || (m.role !== "user" && m.role !== "ai")) return false;
  return !(
    m.isSystemNotification ||
    m.isTransactionClaimNotice ||
    m.isDiceRoll ||
    m.isUserRecalled ||
    m.isRecall ||
    m.isGroupAction
  );
}

function getSenderKey(m: (typeof visibleMessages.value)[number]): string {
  if (m.role === "user") return "user";
  return `ai:${m.senderCharacterId || m.senderCharacterName || ""}`;
}

// index 這一則是否接續上一則（同組）
function continuesGroup(index: number): boolean {
  const currentMsg = visibleMessages.value[index];
  const prevMsg = visibleMessages.value[index - 1];
  if (!isGroupableMessage(currentMsg) || !isGroupableMessage(prevMsg)) return false;
  if (shouldShowTimeSeparator(index)) return false;
  // 上一則下方有封鎖提示時不併組，避免收緊間距後重疊
  if (shouldShowBlockedIndicator(prevMsg)) return false;
  return getSenderKey(currentMsg!) === getSenderKey(prevMsg!);
}

function getGroupPosition(index: number): MessageGroupPosition {
  if (isClassicMessageLayout.value) return "single";
  const withPrev = index > 0 && continuesGroup(index);
  const withNext =
    index < visibleMessages.value.length - 1 && continuesGroup(index + 1);
  if (withPrev && withNext) return "middle";
  if (withPrev) return "last";
  if (withNext) return "first";
  return "single";
}

// ===== 截圖 composable =====
const {
  screenshotPreviewUrl,
  screenshotTargetId,
  handleMessageScreenshot,
  handleScreenshotRetake,
  executeBatchScreenshot,
} = useChatScreenshot({
  messages,
  isSelecting: isSelectingMessages,
  selectedIds: selectedMessageIds,
});

/** 「選擇到這裡」：找出訊息列表可視範圍最上方的訊息，選到它為止 */
function selectToVisibleTop() {
  const container = messagesContainer.value;
  if (!container) return;
  const viewTop = container.getBoundingClientRect().top;
  const els = container.querySelectorAll<HTMLElement>("[data-message-id]");
  for (const el of els) {
    if (el.getBoundingClientRect().bottom > viewTop + 4) {
      if (el.dataset.messageId) selectRangeTo(el.dataset.messageId);
      return;
    }
  }
}

// ===== 訊息轉發 composable =====
function getForwardedLabel(from: ForwardedFrom): string {
  return from.senderName === from.chatName
    ? `轉發自 ${from.chatName}`
    : `轉發自 ${from.chatName}・${from.senderName}`;
}
const forwardUserName = computed(
  () => effectivePersona.value?.name || userStore.currentPersona?.name || "我",
);
const forwardSourceChatName = computed(() =>
  isGroupChat.value ? groupDisplayName.value : displayCharacterName.value,
);
const forwardRecordTitle = computed(() =>
  isGroupChat.value
    ? groupDisplayName.value
    : `${forwardUserName.value}和${displayCharacterName.value}`,
);
const {
  showForwardPicker,
  forwardMode,
  forwardMessageIds,
  isForwarding,
  openForward,
  openForwardForMessage,
  closeForwardPicker,
  confirmForward,
} = useChatForward({
  messages,
  currentChatId,
  selectedMessageIds,
  getSourceChatName: () => forwardSourceChatName.value,
  getRecordTitle: () => forwardRecordTitle.value,
  getSenderName: (m) =>
    m.role === "user"
      ? forwardUserName.value
      : isGroupChat.value
        ? m.senderCharacterName || displayCharacterName.value
        : displayCharacterName.value,
  // 與訊息列表的頭像來源一致
  getSenderAvatar: (m) => {
    if (m.role === "user") return displayUserAvatar.value || "";
    if (!isGroupChat.value) return displayAvatar.value || "";
    if (groupMetadata.value?.isMultiCharCard && m.senderCharacterName) {
      return getGroupMemberAvatar(m.senderCharacterName);
    }
    return m.senderCharacterId
      ? getCharacterAvatar(m.senderCharacterId)
      : m.senderCharacterAvatar || "";
  },
  resolveStickerUrl: (name) => stickerStore.findStickerByName(name)?.url,
  saveChatImmediate,
  scrollToBottom,
  cancelSelection,
  showToast,
});

// ===== 媒體發送 composable =====
const {
  isGeneratingImage,
  handleMediaSelect,
  handleImageUpload,
  tryGenerateImageForMessage,
  handleAIGenerateImage,
  drawImageForTool,
  postToolImage,
  findChatImageForTool,
} = useChatMedia({
  messages,
  currentCharacter,
  scrollToBottom,
  saveChat,
  imageSearchEnabled: chatImageSearchEnabled,
  getImageStyleRef: () => currentChatData.value?.metadata?.imageStyleRef,
  getChatId: () => currentChatId.value || undefined,
  onStyleArtistsFound: (messageId, artists) => rememberStyleArtists(messageId, artists),
  // 拿得到畫圖工具時，<pic> 不再跑背後的看圖調整，改由角色自己用工具試畫
  isDrawToolUsable: () => isDrawToolUsable(currentCharacter.value),
});

/** 這個聊天的角色這一輪拿得到「試畫」工具（一對一聊天、有開工具、文生圖設定好、角色沒關掉） */
function isDrawToolUsable(char: typeof currentCharacter.value): boolean {
  if (!char || isGroupChat.value || !GENERATE_IMAGE_TOOL) return false;
  const api = settingsStore.getAPIForTask("chat").api;
  return (
    api.toolsEnabled !== false &&
    api.toolProtocol !== "disabled" &&
    isImageGenReady(settingsStore.novelAIImage) &&
    isToolAllowed(GENERATE_IMAGE_TOOL, true, char.toolPermissions)
  );
}

// ===== 調畫風工作紀錄 =====

/** 這一輪回覆的工作紀錄（生成中顯示在聊天最下面，回覆完掛到訊息上） */
const liveDrawSession = ref<DrawSession | null>(null);

function patchLiveDrawSession(step: Partial<DrawStep> & { id: string }): void {
  const session = liveDrawSession.value ?? { id: `draw_${Date.now()}`, steps: [] };
  liveDrawSession.value = upsertDrawStep(session, step);
}

/** 讀試畫存起來的圖（imageCache），回傳純 base64 */
async function loadDraftBase64(draft: DrawStep): Promise<string> {
  const { getChatImage } = await import("@/db/operations");
  const { resolveImageBase64 } = await import("@/services/imageNoteReader");
  const data = draft.imageRef ? await getChatImage(draft.imageRef) : null;
  const base64 = await resolveImageBase64(data ?? undefined);
  if (!base64) throw new Error(`讀不到試畫 #${draft.attempt} 的圖`);
  return base64;
}

interface ImageToolSession extends ImageToolService {
  /** 回覆結束：沒選過就把最後一張貼進聊天；回傳整理好的工作紀錄（沒有就 null） */
  finish(): Promise<DrawSession | null>;
}

/**
 * 「試畫」「選定試畫」「看聊天裡的圖」工具的服務：每次回覆一個。
 * 試畫記在 liveDrawSession（卡片上看得到），選定的那張才貼進聊天（插在這次回覆的文字前面）。
 * prevSession 是上一輪的工作紀錄：編號接著往下數，也能看、能選上一輪的試畫。
 */
function createImageToolService(
  beforeMessageId: string,
  turnId: string | undefined,
  prevSession: DrawSession | undefined,
  isSameChat: () => boolean,
): ImageToolSession {
  let draws = 0;
  let nextAttempt = maxAttempt(prevSession) + 1;
  const toModelImage = async (image: { imageBase64: string; mimeType: string }) =>
    (await downscaleToolImages([{ mimeType: image.mimeType, data: image.imageBase64 }]))[0];
  const patch = (step: Partial<DrawStep> & { id: string }) => {
    if (isSameChat()) patchLiveDrawSession(step);
  };
  const findAnyDraft = (attempt: number) =>
    findDraft(liveDrawSession.value, attempt) ?? findDraft(prevSession, attempt);

  async function choose(request: { attempt: number; caption?: string }) {
    const draft = findAnyDraft(request.attempt);
    if (!draft) throw new Error(`沒有試畫 #${request.attempt}（只能選這一輪和上一輪畫成的）`);
    if (!isSameChat()) throw new Error("使用者已經離開這個聊天");
    const base64 = await loadDraftBase64(draft);
    const current = liveDrawSession.value;
    const replaced = !!current?.chosenMessageId && messages.value.some((m) => m.id === current.chosenMessageId);
    const messageId = postToolImage({
      imageBase64: base64,
      mimeType: draft.mimeType || "image/png",
      prompt: draft.prompt,
      negativePrompt: draft.negativePrompt,
      caption: request.caption,
      messageId: current?.chosenMessageId,
      turnId,
      beforeMessageId,
    });
    const session = liveDrawSession.value ?? { id: `draw_${Date.now()}`, steps: [] };
    liveDrawSession.value = { ...session, chosenAttempt: request.attempt, chosenMessageId: messageId };
    saveChat();
    return { attempt: request.attempt, replaced };
  }

  return {
    async draw(request, signal) {
      if (draws >= TOOL_DRAWS_PER_REPLY) {
        throw new Error(`這次回覆已經試畫了 ${TOOL_DRAWS_PER_REPLY} 張，不能再畫；用 choose_image 選一張再回覆使用者`);
      }
      draws += 1;
      const attempt = nextAttempt++;
      const stepId = request.toolCallId || `draw_${attempt}`;
      patch({
        id: stepId,
        kind: "draw",
        status: "running",
        at: Date.now(),
        title: "試畫",
        attempt,
        prompt: request.prompt,
        negativePrompt: request.negativePrompt,
        note: request.note,
      });
      const result = await drawImageForTool({ prompt: request.prompt, negativePrompt: request.negativePrompt, signal });
      const { saveChatImage } = await import("@/db/operations");
      const imageRef = await saveChatImage(result.imageBase64, result.mimeType);
      patch({ id: stepId, status: "success", imageRef, mimeType: result.mimeType, autoTags: result.autoTags || undefined });
      return {
        image: await toModelImage(result),
        attempt,
        providerLabel: result.providerLabel,
        autoTags: result.autoTags || undefined,
        remaining: TOOL_DRAWS_PER_REPLY - draws,
      };
    },
    choose,
    async view(request) {
      if (request.draft) {
        const draft = findAnyDraft(request.draft);
        if (!draft) return null;
        const image = await toModelImage({ imageBase64: await loadDraftBase64(draft), mimeType: draft.mimeType || "image/png" });
        return {
          image,
          messageId: "",
          sender: "character",
          nth: 0,
          total: 0,
          prompt: draft.prompt,
          negativePrompt: draft.negativePrompt,
          note: draft.note,
          draft: draft.attempt,
        };
      }
      const entry = await findChatImageForTool(request);
      if (!entry) return null;
      return { ...entry, image: await toModelImage(entry.image) };
    },
    async finish() {
      const live = liveDrawSession.value;
      if (!live || !isSameChat()) return null;
      if (!live.chosenAttempt) {
        const drafts = listDrafts(live);
        const last = drafts[drafts.length - 1];
        if (last?.attempt) {
          await choose({ attempt: last.attempt }).catch((error) => {
            console.warn("[調畫風] 自動貼上最後一張試畫失敗", error);
          });
        }
      }
      return liveDrawSession.value ? finalizeDrawSession(liveDrawSession.value) : null;
    },
  };
}

/** 卡片上按「用這張」：把聊天裡那張圖換成這張試畫 */
async function handlePickDraft(hostMessageId: string, attempt: number): Promise<void> {
  const host = messages.value.find((m) => m.id === hostMessageId);
  const session = host?.drawSession;
  const draft = findDraft(session, attempt);
  if (!host || !session || !draft) return;
  try {
    const base64 = await loadDraftBase64(draft);
    const hostIndex = messages.value.findIndex((m) => m.id === hostMessageId);
    const messageId = postToolImage({
      imageBase64: base64,
      mimeType: draft.mimeType || "image/png",
      prompt: draft.prompt,
      negativePrompt: draft.negativePrompt,
      messageId: session.chosenMessageId,
      turnId: host.turnId,
      // 原本那張被刪掉時，貼在卡片所在訊息的後面
      beforeMessageId: messages.value[hostIndex + 1]?.id,
    });
    const target = messages.value.find((m) => m.id === hostMessageId);
    if (target) {
      target.drawSession = { ...session, chosenAttempt: attempt, chosenMessageId: messageId, pickedByUser: true };
    }
    saveChat();
  } catch (error) {
    showToast(error instanceof Error ? error.message : "換圖失敗");
  }
}

/**
 * 回覆結束（或中斷）時整理這一輪的工作紀錄：沒選圖就貼最後一張，紀錄掛到那張圖的訊息上。
 * 一張都沒畫成時，改記成一般的工具紀錄（膠囊）。
 */
async function settleDrawSession(session: ImageToolSession): Promise<void> {
  const result = await session.finish();
  if (!result) return;
  liveDrawSession.value = null;
  const host = result.chosenMessageId ? messages.value.find((m) => m.id === result.chosenMessageId) : undefined;
  if (host) {
    host.drawSession = cloneDrawSession(result);
    saveChat();
    return;
  }
  for (const step of result.steps) {
    liveToolActivity.value = upsertLiveActivity(liveToolActivity.value, {
      id: step.id,
      toolName: step.kind,
      label: step.kind === "draw" ? `試畫${step.attempt ? ` #${step.attempt}` : ""}` : step.title,
      status: step.status === "running" ? "cancelled" : step.status,
      ...(step.detail ? { summary: step.detail } : {}),
      at: step.at,
    });
  }
}

/** 卡片上按「往這張調」：輸入框補上「#N 比較接近，」讓使用者接著打 */
function handleSteerDraft(attempt: number): void {
  const prefix = `#${attempt} 比較接近，`;
  const text = inputText.value.trim();
  inputText.value = text ? `${prefix}${text}` : prefix;
  nextTick(() => {
    const el = messageInputRef.value;
    if (!el) return;
    el.focus();
    el.setSelectionRange(el.value.length, el.value.length);
    autoResizeInput();
  });
}

// ===== 禮物面板處理 =====

// 打開商城
function handleOpenShop() {
  showGiftDrawer.value = false;
  emit("navigate", "shop");
}

// 處理轉帳
function handleTransfer(amount: number, note: string = "") {
  // 添加用戶轉帳訊息（使用新的 <pay> 格式）
  const message: Message = {
    id: `msg_${Date.now()}`,
    role: "user",
    content: note ? `<pay>${amount}:${note}</pay>` : `<pay>${amount}</pay>`,
    timestamp: Date.now(),
    isTransfer: true,
    transferType: "pay",
    transferAmount: amount,
    transferNote: note || undefined,
    transferStatus: "sent",
  };
  messages.value.push(message);
  scrollToBottom();
  saveChat();
  // 不自動觸發 AI 回覆，讓用戶可以繼續發送其他訊息
}

// 禮物面板發專屬紅包時可以挑的群成員名字
const giftDrawerMemberNames = computed<string[]>(() => {
  const gm = groupMetadata.value;
  if (!isGroupChat.value || !gm) return [];
  if (gm.isMultiCharCard) {
    return (gm.multiCharMembers ?? []).map((m) => (m.name || "").trim()).filter(Boolean);
  }
  return (gm.members ?? [])
    .map((member) => {
      if (member.isVirtual) return (member.name || "").trim();
      const ch = charactersStore.characters.find((c) => c.id === member.characterId);
      return (member.nickname || ch?.nickname || ch?.data?.name || "").trim();
    })
    .filter(Boolean);
});

// 群聊發紅包（錢已經在禮物面板扣掉）
function handleSendRedpacket(data: {
  type: "lucky" | "split" | "exclusive";
  amount: number;
  count: number;
  blessing: string;
  target?: string;
}) {
  const blessing = data.blessing || "恭喜發財，大吉大利";
  const count = data.type === "exclusive" ? 1 : data.count;
  const redpacketData = {
    amount: data.amount.toFixed(2),
    blessing,
    type: data.type,
    count,
    target: data.type === "exclusive" ? data.target : undefined,
  };
  const targetAttr = redpacketData.target ? ` target="${redpacketData.target}"` : "";
  const message: Message = {
    id: `msg_${Date.now()}`,
    role: "user",
    content: `<redpacket type="${data.type}" amount="${redpacketData.amount}" count="${count}"${targetAttr} blessing="${blessing}"/>`,
    timestamp: Date.now(),
    isRedpacket: true,
    redpacketData,
    redpacketState: initRedPacketState(redpacketData),
  };
  messages.value.push(message);
  scrollToBottom();
  saveChat();
  // 跟轉帳一樣不自動觸發 AI 回覆
}

// 處理確認收款（用戶收取 AI 的轉帳）
async function handleAcceptTransfer(messageId: string) {
  const msgIndex = messages.value.findIndex((m) => m.id === messageId);
  if (msgIndex === -1) return;

  const msg = messages.value[msgIndex];
  if (!msg.isTransfer || msg.transferStatus !== "pending") return;

  // 從角色帳戶扣；不夠就收不下（之後他有錢了還能再按一次）
  if (msg.transferAmount) {
    const payerName = getCharacterDisplayNameFromMessage(msg);
    const charged = await charWallet.chargeCharacter(msg, msg.transferAmount, "to_user", "轉帳給你");
    if (!charged.ok) {
      showToast(`${payerName} 的帳戶只剩 $${charged.balance}，轉帳沒有成功`);
      messages.value.push({
        id: `msg_claim_${Date.now()}_wallet_short`,
        role: "user",
        content: `${payerName} 想轉 $${msg.transferAmount}，但帳戶只剩 $${charged.balance}，轉帳沒有成功`,
        timestamp: Date.now(),
        isTransactionClaimNotice: true,
      });
      await saveChatImmediate();
      return;
    }
  }

  // 更新狀態為已收款
  messages.value[msgIndex].transferStatus = "received";

  // 將金額加入用戶錢包
  if (msg.transferAmount) {
    gameEconomyStore.earnMoney(
      GLOBAL_WALLET_ID,
      msg.transferAmount,
      "transfer",
      `收到 ${getCharacterDisplayNameFromMessage(msg)} 的轉帳`,
    );
    await gameEconomyStore.saveState(GLOBAL_WALLET_ID);
    messages.value.push(
      createTransactionClaimNoticeMessage({
        claimerName: getUserDisplayName(),
        payerName: getCharacterDisplayNameFromMessage(msg),
        kind: "轉帳",
        amount: msg.transferAmount,
        idSuffix: "transfer_user",
      }),
    );
  }

  await saveChatImmediate();
}

// 處理退回轉帳（用戶退回 AI 的轉帳，或 AI 退回用戶的轉帳）
async function handleRefundTransfer(messageId: string) {
  const msgIndex = messages.value.findIndex((m) => m.id === messageId);
  if (msgIndex === -1) return;

  const msg = messages.value[msgIndex];
  if (!msg.isTransfer || msg.transferStatus !== "pending") return;

  // 更新狀態為已退回
  messages.value[msgIndex].transferStatus = "refunded";

  // AI 的轉帳被退回，不需要處理金流（虛擬轉帳）
  saveChat();
}

// 處理語音轉文字結果更新
async function handleUpdateTranscript(messageId: string, transcript: string) {
  const msg = messages.value.find((m) => m.id === messageId);
  if (!msg) return;
  msg.audioTranscript = transcript;
  await saveChatImmediate();
}

// 使用者轉給角色的錢：角色回話後沒退回就算收下；<refund> 退的是之前還沒收的那筆，錢退回錢包
async function settleTransfersAfterReply() {
  await expireOldRedpackets();
  const { refunds, changed } = settleUserTransfers(messages.value);
  const walletChanged = await charWallet.syncUserTransfers(messages.value);
  if (!changed && !walletChanged) return;
  for (const { amount } of refunds) {
    gameEconomyStore.earnMoney(
      GLOBAL_WALLET_ID,
      amount,
      "transfer",
      `${props.characterName} 退回了轉帳`,
    );
  }
  if (refunds.length > 0) await gameEconomyStore.saveState(GLOBAL_WALLET_ID);
  await saveChatImmediate();
}

/** 一輪回覆被換下：那一輪做的收下／退回還原（退回的錢收回）；換回來的那一輪再結算一次 */
async function syncRoundTransfers(removed: Message[], restored: Message[]): Promise<void> {
  const restoredIds = new Set(restored.map((m) => m.id));
  const removedIds = new Set(removed.map((m) => m.id).filter((id) => !restoredIds.has(id)));
  const takeBack = unsettleUserTransfers(messages.value, removedIds);
  // 改回還沒收的轉帳，從角色帳戶還原
  if (await charWallet.syncUserTransfers(messages.value)) await saveChatImmediate();
  for (const { amount } of takeBack) {
    gameEconomyStore.spendMoney(GLOBAL_WALLET_ID, amount, "transfer", `收回 ${props.characterName} 的退款（換掉了那一輪回覆）`);
  }
  if (restored.length > 0) await settleTransfersAfterReply();
  else if (takeBack.length > 0) await gameEconomyStore.saveState(GLOBAL_WALLET_ID);
}

// 處理送禮
function handleSendGift(_giftItemId: string, giftName: string, cardText = "") {
  // 添加用戶送禮訊息（直接設置 isGift 屬性，不需要解析）
  const message: Message = {
    id: `msg_${Date.now()}`,
    role: "user",
    content: formatGiftTag({ name: giftName, card: cardText }),
    timestamp: Date.now(),
    isGift: true,
    giftName: giftName,
    ...(cardText ? { giftCard: cardText } : {}),
  };
  messages.value.push(message);
  scrollToBottom();
  saveChat();
  // 不自動觸發 AI 回覆，讓用戶可以繼續發送其他訊息
}

// 照顧他的道具（咖啡、鬧鐘、早餐、香氛）：扣背包、聊天裡留一行，他接著回一則
async function handleUseCareItem(itemId: string) {
  const item = getShopItemById(itemId);
  if (!item?.careUse) return;
  const status = charAwayCtl.careItemStatusFor(item);
  if (!status.ok) {
    showToast(status.reason);
    return;
  }
  const used = await charAwayCtl.applyCareItem(item, async () => {
    if (!gameEconomyStore.consumeInventoryItem(GLOBAL_WALLET_ID, itemId)) return;
    await gameEconomyStore.saveState(GLOBAL_WALLET_ID);
    messages.value.push({
      id: `msg_care_${Date.now()}`,
      role: "system",
      content: careItemNotice(item, displayCharacterName.value),
      timestamp: Date.now(),
    });
    scrollToBottom();
    saveChat();
  });
  if (!used) showToast("現在不能用這個道具");
}

// 處理 Pixabay 圖片搜尋選擇：建立 image-url 訊息並加入聊天
function handleImageSearchSelect(imageUrl: string, caption: string) {
  const message: Message = {
    id: `msg_${Date.now()}`,
    role: "user",
    content: caption || "[圖片]",
    timestamp: Date.now(),
    messageType: "image-url",
    imageUrl,
    imageCaption: caption,
  };
  messages.value.push(message);
  scrollToBottom();
  saveChat();
  showImageSearchPanel.value = false;
}

// 處理禮物接收（AI 回覆後自動觸發）
async function processGiftReceived() {
  // 找到最近一條未接收的用戶禮物訊息
  const pendingGiftIndex = messages.value.findIndex(
    (m) => m.role === "user" && m.isGift && !m.giftReceived,
  );

  if (pendingGiftIndex === -1) return;

  const giftMessage = messages.value[pendingGiftIndex];

  // 檢查禮物訊息後面是否有 AI 回覆（表示角色已收到禮物）
  const hasAIReplyAfterGift = messages.value
    .slice(pendingGiftIndex + 1)
    .some((m) => m.role === "ai");

  if (!hasAIReplyAfterGift) return;

  // 標記禮物為已接收
  messages.value[pendingGiftIndex].giftReceived = true;

  // 建立回憶卡（收下那一輪角色的第一句話當引言）
  const characterId = props.characterId || currentCharacter.value?.id;
  if (characterId && !isGroupChat.value) {
    const firstReply = messages.value
      .slice(pendingGiftIndex + 1)
      .filter((m) => m.role === "ai")
      .map((m) => giftReactionText(m.content))
      .find((text) => text);
    try {
      const memory = await addGiftMemory(characterId, {
        direction: "to-char",
        itemId: GIFT_ITEMS.find((item) => item.name === giftMessage.giftName)?.id,
        name: giftMessage.giftName || "禮物",
        ...(giftMessage.giftCard ? { cardText: giftMessage.giftCard } : {}),
        ...(firstReply ? { reaction: firstReply } : {}),
        sentAt: giftMessage.timestamp,
        messageId: giftMessage.id,
        ...(giftMessage.giftName === EMPATHY_DOLL_NAME ? { doll: { boundAt: Date.now() } } : {}),
      });
      messages.value[pendingGiftIndex].giftMemoryId = memory.id;
      giftMemoriesForChar.value = [memory, ...giftMemoriesForChar.value];
    } catch (e) {
      console.warn("[ChatScreen] 建立禮物回憶卡失敗:", e);
    }
  }

  // 記錄到重要事件紀錄本
  await recordGiftToImportantEvents(giftMessage.giftName || "禮物");

  // 發送禮物接收通知
  const charName =
    currentCharacter.value?.data?.name || props.characterName || "角色";
  notificationStore.notifyGiftReceived(
    giftMessage.giftName || "禮物",
    charName,
  );

  // 保存聊天
  await saveChatImmediate();

  console.log(`[ChatScreen] 禮物「${giftMessage.giftName}」已被角色接收並記錄`);
}

/** 回憶卡上的引言：拿掉標籤與心聲，取前 40 字 */
function giftReactionText(content: string | undefined): string {
  const text = (content || "")
    .replace(/ˇ[^ˇ]*ˇ/g, "")
    .replace(/<[^>]+>/g, "")
    .replace(/\s+/g, " ")
    .trim();
  return text.length > 40 ? `${text.slice(0, 40)}…` : text;
}

// 角色送的禮物按「收下」：標成已收下、建立回憶卡、記進重要事件
async function handleCollectGift(id: string) {
  const index = messages.value.findIndex((m) => m.id === id);
  if (index === -1) return;
  const message = messages.value[index];
  if (message.role !== "ai" || !message.isGift || message.giftReceived) return;
  message.giftReceived = true;
  const characterId = props.characterId || currentCharacter.value?.id;
  if (characterId && !isGroupChat.value) {
    try {
      const memory = await addGiftMemory(characterId, {
        direction: "to-user",
        name: message.giftName || "禮物",
        ...(message.giftDescription ? { description: message.giftDescription } : {}),
        ...(message.giftCard ? { cardText: message.giftCard } : {}),
        sentAt: message.timestamp,
        messageId: message.id,
      });
      message.giftMemoryId = memory.id;
      giftMemoriesForChar.value = [memory, ...giftMemoriesForChar.value];
    } catch (e) {
      console.warn("[ChatScreen] 建立禮物回憶卡失敗:", e);
    }
    await recordGiftToImportantEvents(message.giftName || "禮物", "to-user");
  }
  await saveChatImmediate();
}

// 打開的寶箱再點一次：看回憶卡；功能上線前的舊禮物找不到卡就補建一張
const openedGiftMemory = ref<GiftMemory | null>(null);
async function handleOpenGiftMemory(id: string) {
  const message = messages.value.find((m) => m.id === id);
  const characterId = props.characterId || currentCharacter.value?.id;
  if (!message?.isGift || !message.giftReceived || !characterId || isGroupChat.value) return;
  const direction = message.role === "user" ? "to-char" : "to-user";
  try {
    const memories = await loadGiftMemories(characterId);
    let memory = findMemoryForMessage(memories, message, direction);
    if (!memory) {
      memory = await addGiftMemory(characterId, {
        direction,
        ...(direction === "to-char"
          ? { itemId: GIFT_ITEMS.find((item) => item.name === message.giftName)?.id }
          : {}),
        name: message.giftName || "禮物",
        ...(message.giftDescription ? { description: message.giftDescription } : {}),
        ...(message.giftCard ? { cardText: message.giftCard } : {}),
        sentAt: message.timestamp,
        messageId: message.id,
      });
    }
    if (message.giftMemoryId !== memory.id) {
      message.giftMemoryId = memory.id;
      saveChat();
    }
    openedGiftMemory.value = memory;
  } catch (e) {
    console.warn("[ChatScreen] 讀取禮物回憶卡失敗:", e);
  }
}

// 這個角色的回憶卡（算回送提示用、找共感娃娃）
const giftMemoriesForChar = ref<GiftMemory[]>([]);

// ===== 共感娃娃 =====
const empathyDollMemory = computed(() => giftMemoriesForChar.value.find((m) => m.doll) ?? null);
const hasEmpathyDoll = computed(
  () => !!empathyDollMemory.value && !isGroupChat.value && !chatFaceToFaceMode.value,
);
const giftDrawerHiddenItems = computed(() => (empathyDollMemory.value ? [EMPATHY_DOLL_ITEM_ID] : []));
const showEmpathyDoll = ref(false);
const dollSending = ref(false);
const pendingDollTouches = ref<DollTouch[]>([]);
watch(
  () => currentChatId.value,
  (chatId) => {
    pendingDollTouches.value = chatId ? loadPendingDollTouches(chatId) : [];
  },
  { immediate: true },
);
function setPendingDollTouches(touches: DollTouch[]) {
  pendingDollTouches.value = touches;
  if (currentChatId.value) savePendingDollTouches(currentChatId.value, touches);
}
/** 換裝：先更新畫面，存檔稍等一下合併連續的修改 */
let dollLookSaveTimer: ReturnType<typeof setTimeout> | undefined;
function setDollLook(look: DollLook) {
  const memory = empathyDollMemory.value;
  if (!memory?.doll) return;
  const updated = { ...memory, doll: { ...memory.doll, look } };
  giftMemoriesForChar.value = giftMemoriesForChar.value.map((m) => (m.id === memory.id ? updated : m));
  clearTimeout(dollLookSaveTimer);
  dollLookSaveTimer = setTimeout(() => {
    void updateGiftMemory(memory.characterId, memory.id, { doll: updated.doll }).catch(() => null);
  }, 400);
}
async function setDollIntimate(intimate: boolean) {
  const memory = empathyDollMemory.value;
  if (!memory?.doll) return;
  const updated = await updateGiftMemory(memory.characterId, memory.id, {
    doll: { ...memory.doll, intimate },
  }).catch(() => null);
  if (updated) {
    giftMemoriesForChar.value = giftMemoriesForChar.value.map((m) => (m.id === updated.id ? updated : m));
  }
}
/** 累積的碰觸變成一則訊息（排在使用者下一則訊息前面）；沒有就什麼都不做 */
function flushPendingDollTouches(): boolean {
  if (!pendingDollTouches.value.length || !hasEmpathyDoll.value) return false;
  const text = describeDollTouches(pendingDollTouches.value);
  const now = Date.now();
  // 換過造型（或第一次）才把「娃娃穿著…」寫進提示詞
  const lookKey = dollLookKey(normalizeDollLook(empathyDollMemory.value?.doll?.look));
  const lastLookKey = [...messages.value].reverse().find((m) => m.isDollTouch)?.dollLookKey;
  messages.value.push({
    id: `msg_${now}_doll`,
    role: "user",
    content: formatDollTag(text),
    timestamp: now,
    isDollTouch: true,
    dollTouchText: text,
    dollTouchRound: dollRoundOf(messages.value, now),
    dollLookKey: lookKey,
    ...(lookKey !== lastLookKey ? { dollLookNote: lookKey } : {}),
    ...(isBlockedByChar.value ? { sentWhileBlocked: true } : {}),
    ...(charAwayCtl.activeAwayId.value ? { sentWhileAway: charAwayCtl.activeAwayId.value } : {}),
  });
  setPendingDollTouches([]);
  return true;
}
/** 「戳完了」：送出碰觸並觸發回覆 */
async function handleDollSend() {
  if (dollSending.value || isGenerating.value) return;
  dollSending.value = true;
  try {
    if (!flushPendingDollTouches()) return;
    showEmpathyDoll.value = false;
    clearSwipesOnLastAIMessage();
    clearRoundSwipes();
    currentTurnId.value = crypto.randomUUID();
    scrollToBottom();
    await saveChatImmediate();
    if (isBlockedByChar.value || charAwayCtl.blocksReply.value) return;
    await triggerAIResponse();
  } finally {
    dollSending.value = false;
  }
}
watch(
  () => props.characterId || currentCharacter.value?.id,
  async (characterId) => {
    giftMemoriesForChar.value = characterId
      ? await loadGiftMemories(characterId).catch(() => [])
      : [];
    // 他偶爾自己寫禮物日記（每天最多擲一次，背景跑）
    if (characterId && !isGroupChat.value) void runAutoGiftDiary(characterId);
  },
  { immediate: true },
);

// 記錄禮物到重要事件紀錄本
async function recordGiftToImportantEvents(
  giftName: string,
  direction: "to-char" | "to-user" = "to-char",
) {
  if (!currentChatId.value) return;

  const characterId = props.characterId || currentCharacter.value?.id;
  if (!characterId) return;

  const charName =
    currentCharacter.value?.data?.name || props.characterName || "角色";
  const userName = userStore.currentPersona?.name || "{{user}}";

  try {
    // 載入或創建重要事件記錄本
    const logId = currentChatId.value;
    let eventsLog = await db.get<ImportantEventsLog>(
      DB_STORES.IMPORTANT_EVENTS,
      logId,
    );

    if (!eventsLog) {
      eventsLog = createDefaultImportantEventsLog(
        characterId,
        currentChatId.value,
      );
    }

    // 檢查是否啟用
    if (!eventsLog.settings.enabled) return;

    // 創建禮物接收事件
    const event = createImportantEvent(
      direction === "to-char"
        ? `${userName} 送了「${giftName}」給 ${charName}`
        : `${charName} 送了「${giftName}」給 ${userName}`,
      {
        category: "relationship",
        // 戒指、求婚這類禮物常駐，每輪都記得；其他禮物聊到才想起
        priority: isPinnedGiftName(giftName) ? 1 : 2,
        source: "system",
        tags: ["禮物", giftName],
      },
    );

    // 添加到事件列表
    eventsLog.events.unshift(event);

    // 限制最大事件數量
    if (eventsLog.events.length > eventsLog.settings.maxEvents) {
      eventsLog.events = eventsLog.events.slice(
        0,
        eventsLog.settings.maxEvents,
      );
    }

    eventsLog.updatedAt = Date.now();

    // 保存
    const plainData = JSON.parse(JSON.stringify(eventsLog));
    await db.put(DB_STORES.IMPORTANT_EVENTS, plainData);

    console.log(`[ChatScreen] 禮物事件已記錄到重要事件紀錄本:`, event.content);

    // 為禮物事件生成向量嵌入（背景執行）
    if (settingsStore.vectorMemoryEnabled && currentChatId.value) {
      import("@/services/memoryRetriever").then(
        ({ MemoryRetrieverService }) => {
          const retriever = new MemoryRetrieverService();
          retriever
            .generateAndStoreEmbedding(
              event.id,
              "event",
              event.content,
              currentChatId.value!,
              characterId,
            )
            .catch((e) => console.warn("[重要事件] 禮物事件嵌入失敗:", e));
        },
      );
    }
  } catch (e) {
    console.error("[ChatScreen] 記錄禮物事件失敗:", e);
  }
}

// 重新生成文生圖（支援失敗後的描述卡，以及已成功生成的圖片）
async function handleRegenerateImage(id: string) {
  const msg = messages.value.find((m) => m.id === id);
  if (!msg) return;
  const isRegenerableImage =
    ["descriptive-image", "image", "image-url"].includes(msg.messageType || "") ||
    !!msg.imageUrl;
  if (!isRegenerableImage) return;
  if (msg.isStreaming) return;

  const prompt = msg.imagePrompt?.trim();
  const caption = msg.imageCaption?.trim();
  if (!prompt && !caption) return;

  await tryGenerateImageForMessage(id, prompt, caption);
}

/**
 * 標記目前正在進行的 AI 生成是否處於小劇場「小手機劇本格式」模式。
 * triggerAIResponse 啟動時設值，結束（finally）清掉；handleStreamingClose
 * 也會讀這個 flag 以便在使用者手動關閉串流窗口時套用左右分邊。
 */
let _theaterPhoneScriptForCurrentGeneration = false;

/**
 * 本輪生成對串流視窗的擁有權 ID，供 handleStreamingClose 判斷視窗內容歸屬。
 * 關閉事件是廣播給所有已註冊的 ChatScreen 監聽者的，若不比對擁有權，
 * 非擁有者的實例會把別人的緩衝區內容寫進自己的訊息。
 */
let _streamingWindowOwnerIdForCurrentGeneration: string | null = null;

/**
 * 小劇場「小手機劇本格式」前綴檢測：
 * 支援的前綴（不分大小寫，半形/全形冒號皆可，前後空格容錯）：
 *   - 字面：user / char / 使用者 / 用戶 / 用户 / 角色
 *   - 實際名字：傳入的 userName（如 persona 名稱）/ charName（如角色名）
 * 若以「user 類」開頭 → 回傳 role: 'user'；以「char 類」開頭 → role: 'ai'。
 * 沒有匹配時回傳 null（呼叫端維持原本的 role）。
 */
function applyTheaterPhoneScriptPrefix(
  content: string | undefined | null,
  userName?: string,
  charName?: string,
): { role: "user" | "ai"; content: string } | null {
  if (!content || typeof content !== "string") return null;

  // 1) 字面 user/char 前綴
  const literalMatch = content.match(
    /^\s*(user|char|使用者|用戶|用户|角色)\s*[：:]\s*/i,
  );
  if (literalMatch) {
    const tag = literalMatch[1].toLowerCase();
    const stripped = content.slice(literalMatch[0].length);
    if (tag === "user" || tag === "使用者" || tag === "用戶" || tag === "用户") {
      return { role: "user", content: stripped };
    }
    return { role: "ai", content: stripped };
  }

  // 2) 實際名字前綴（user persona 名 / char 名）
  const trimmedUser = (userName || "").trim();
  const trimmedChar = (charName || "").trim();
  if (trimmedUser) {
    const re = new RegExp(`^\\s*${_escapeRegex(trimmedUser)}\\s*[：:]\\s*`, "i");
    const m = content.match(re);
    if (m) return { role: "user", content: content.slice(m[0].length) };
  }
  if (trimmedChar) {
    const re = new RegExp(`^\\s*${_escapeRegex(trimmedChar)}\\s*[：:]\\s*`, "i");
    const m = content.match(re);
    if (m) return { role: "ai", content: content.slice(m[0].length) };
  }

  return null;
}

/**
 * 判斷某個 parsedMsg 是否適用「小手機劇本格式」前綴/分邊處理。
 * 純文字訊息才會套，特殊類型（紅包、語音、時空跳轉、撤回、面對面…）一律跳過。
 */
function _isTheaterScriptEligible(parsedMsg: any): boolean {
  if (!parsedMsg) return false;
  return !(
    parsedMsg.isTimetravel ||
    parsedMsg.isRedpacket ||
    parsedMsg.isLocation ||
    parsedMsg.isTransfer ||
    parsedMsg.isGift ||
    parsedMsg.isAvatarChange ||
    parsedMsg.isAiImage ||
    parsedMsg.isHtmlBlock ||
    parsedMsg.isVoice ||
    parsedMsg.isCharRecall ||
    parsedMsg.isFaceToFaceRequest ||
    parsedMsg.isOnlineModeRequest ||
    parsedMsg.isWaimaiPaymentResult ||
    parsedMsg.isWaimaiDelivery
  );
}

/**
 * 為一整批 parsedMessages 預先決定每條訊息的左右分邊與內容清理。
 *
 * 邏輯：
 *   1. 對每條符合資格的訊息嘗試前綴偵測（user:/char: 字面或實際名字）。
 *   2. 若全批一條前綴都沒命中（AI 沒照格式輸出），且符合資格的訊息 ≥ 2
 *      條，回退成「user 起頭交替分邊」（user, ai, user, ai…），避免全部
 *      擠在同一側。
 *   3. 部分命中的情況：尊重命中結果，沒命中的維持 null（由呼叫端用預設 ai）。
 *
 * 回傳的 Map：key = parsed.messages 索引；value = { role, content }（content 已剝前綴）。
 */
function computeTheaterPhoneScriptRoleMap(
  parsedMessages: any[],
  userName?: string,
  charName?: string,
): Map<number, { role: "user" | "ai"; content: string }> {
  const result = new Map<number, { role: "user" | "ai"; content: string }>();
  if (!Array.isArray(parsedMessages) || parsedMessages.length === 0) return result;

  // 比對 senderName 用：除了 {{user}} / {{char}} 字面標記，也容忍 AI 改寫成實際名字。
  const _normName = (s: unknown): string =>
    typeof s === "string" ? s.trim().toLowerCase() : "";
  const _trimmedUser = (userName || "").trim();
  const _trimmedChar = (charName || "").trim();
  const _userAliases = new Set<string>(
    ["{{user}}", "user", "使用者", "用戶", "用户"]
      .concat(_trimmedUser ? [_trimmedUser] : [])
      .map((s) => s.toLowerCase()),
  );
  const _charAliases = new Set<string>(
    ["{{char}}", "char", "角色"]
      .concat(_trimmedChar ? [_trimmedChar] : [])
      .map((s) => s.toLowerCase()),
  );
  const _roleFromSenderName = (
    senderName: unknown,
  ): "user" | "ai" | null => {
    const norm = _normName(senderName);
    if (!norm) return null;
    if (_userAliases.has(norm)) return "user";
    if (_charAliases.has(norm)) return "ai";
    return null;
  };

  // pass 1：先看 <msg name="..."> 屬性，再看舊式內容前綴
  const eligibleIndices: number[] = [];
  let hits = 0;
  for (let i = 0; i < parsedMessages.length; i++) {
    const pm = parsedMessages[i];
    if (!_isTheaterScriptEligible(pm)) continue;
    eligibleIndices.push(i);

    // 1a) 優先：<msg name="{{user}}"> / <msg name="{{char}}"> 屬性
    const roleFromAttr = _roleFromSenderName(pm?.senderName);
    if (roleFromAttr) {
      result.set(i, {
        role: roleFromAttr,
        content: typeof pm?.content === "string" ? pm.content : "",
      });
      hits++;
      continue;
    }

    // 1b) 後備：舊版內容前綴（user:/char:/persona名/角色名）
    const stripped = applyTheaterPhoneScriptPrefix(pm?.content, userName, charName);
    if (stripped) {
      result.set(i, stripped);
      hits++;
    }
  }

  // pass 2：AI 完全沒下前綴 → 交替分邊 fallback
  if (hits === 0 && eligibleIndices.length >= 2) {
    let toggle: "user" | "ai" = "user";
    for (const idx of eligibleIndices) {
      const pm = parsedMessages[idx];
      result.set(idx, {
        role: toggle,
        content: typeof pm?.content === "string" ? pm.content : "",
      });
      toggle = toggle === "user" ? "ai" : "user";
    }
  }

  return result;
}

// 觸發 AI 回覆（不發送用戶訊息，只生成 AI 回覆）
// skipAutoTrigger: 跳過自動觸發總結/日記（用於重新生成場景）
// ===== 圓桌模式：每個成員用自己的 API，一人一次呼叫、輪流發言 =====

interface RoundTableTurn {
  speaker: RoundTableSpeaker;
  /** 這一輪前面成員剛發的訊息 */
  sameRoundIds: ReadonlySet<string>;
  /** 各自作答：這一輪前面成員的發言不給他看 */
  hideSameRound: boolean;
  /** 換個模型重講：原本那段和之後的訊息都不給看（脈絡跟原本那次一樣） */
  hiddenIds?: ReadonlySet<string>;
  /** 使用者私下傳給這位的悄悄話 */
  whisper?: boolean;
  style?: "chat" | "long";
  /** 群裡其他能發言的成員（提示詞裡叫模型別替他們講） */
  otherNames: string[];
  taskConfig: ReturnType<typeof settingsStore.getAPIForTask>;
  modelLabel: string;
}

let roundTableRunning = false;
/** 圓桌整輪（含重說）進行中，給畫面用 */
const roundTableBusy = ref(false);
const roundTableOn = computed(() => isGroupChat.value && isRoundTableActive(groupMetadata.value));
const roundTableTutorialReady = computed(
  () =>
    roundTableOn.value &&
    !roundTableBusy.value &&
    !isGenerating.value &&
    messages.value.some((m) => m.role === "ai" && !!m.roundTableModel),
);
/** 這輪任何一位被中止（停止鍵、串流視窗、全域膠囊）就停掉整輪 */
let roundTableStopRequested = false;

function roundTableSenderFields(turn: RoundTableTurn | undefined): Partial<Message> {
  if (!turn) return {};
  return {
    senderCharacterId: turn.speaker.characterId,
    senderCharacterName: turn.speaker.name,
    senderCharacterAvatar: turn.speaker.avatar,
    roundTableModel: turn.modelLabel,
  };
}

function getRoundTableSpeakers(): RoundTableSpeaker[] {
  const meta = groupMetadata.value;
  if (!meta) return [];
  return sortByRoundTableOrder(meta.members, meta.roundTable?.speakerOrder)
    .filter((m) => !m.isMuted)
    .map((m) => ({
      characterId: m.characterId,
      name: getGroupMemberDisplayName(m, charactersStore.characters),
      avatar: getGroupMemberAvatarUrl(m, charactersStore.characters),
      apiProfileId: m.apiProfileId,
      fallbackApiProfileId: m.fallbackApiProfileId,
      stance: m.stance,
      assignment: m.assignment,
    }))
    .filter((s) => !!s.name);
}

function resolveRoundTableTaskConfig(profileId: string | undefined) {
  return settingsStore.getAPIForProfile(profileId) ?? settingsStore.getAPIForTask("chat");
}

/** 上一則 AI 回覆之後，使用者 @ 了誰 */
function getTurnMentionedNames(speakers: readonly RoundTableSpeaker[]): string[] {
  const turnTexts: string[] = [];
  for (let i = messages.value.length - 1; i >= 0; i--) {
    const m = messages.value[i];
    if (m.role === "ai") break;
    if (m.role === "user") turnTexts.unshift(m.content);
  }
  return findMentionedNames(turnTexts.join("\n"), speakers.map((s) => s.name));
}

/** 上一則 AI 回覆之後，使用者的悄悄話是傳給誰 */
function getTurnWhisperTargetId(): string | undefined {
  for (let i = messages.value.length - 1; i >= 0; i--) {
    const m = messages.value[i];
    if (m.role === "ai") break;
    if (m.role === "user" && m.whisperWith) return m.whisperWith;
  }
  return undefined;
}

function recordRoundTableUsage(characterId: string, usage: ChatGenerationTokenUsage | undefined) {
  const meta = groupMetadata.value;
  if (!meta) return;
  const all = (meta.roundTableUsage ??= {});
  const prev = all[characterId] ?? { calls: 0, promptTokens: 0, completionTokens: 0 };
  all[characterId] = {
    calls: prev.calls + 1,
    promptTokens: prev.promptTokens + (usage?.prompt_tokens ?? 0),
    completionTokens: prev.completionTokens + (usage?.completion_tokens ?? 0),
  };
}

// 換個模型重講：長按訊息選 API，以同一位成員、跟原本一樣的脈絡重講；
// 原本那段留著放在旁邊比較（原本是錯誤泡泡就一開始先拿掉、新回覆放回原位）
const roundTableRetellTargetId = ref<string | null>(null);
const ROUND_TABLE_RETELL_SAME = "__same__";

/** 重說選單：這位成員是誰、他現在綁的模型 */
const roundTableRetellSpeaker = computed(() => {
  const msg = messages.value.find((m) => m.id === roundTableRetellTargetId.value);
  const speaker = getRoundTableSpeakers().find((s) => s.characterId === msg?.senderCharacterId);
  if (!speaker) return null;
  return {
    characterId: speaker.characterId,
    name: speaker.name,
    model: resolveRoundTableTaskConfig(speaker.apiProfileId).api.model,
    assignment: speaker.assignment,
  };
});

/** 重說選單裡改身份與工作：不是 null 就是正在編輯 */
const roundTableAssignmentDraft = ref<string | null>(null);

let roundTableRetellOpenedAt = 0;

function openRoundTableRetell(messageId: string) {
  if (isGenerating.value || roundTableRunning) return;
  roundTableRetellOpenedAt = Date.now();
  roundTableAssignmentDraft.value = null;
  roundTableRetellTargetId.value = messageId;
}

/** 點遮罩關掉；剛打開的那一下（長按放開補發的 click）不算，打字打到一半也不關 */
function closeRoundTableRetellFromOverlay() {
  if (Date.now() - roundTableRetellOpenedAt < 600 || roundTableAssignmentDraft.value !== null) return;
  roundTableRetellTargetId.value = null;
}

async function saveRoundTableAssignmentDraft() {
  const speaker = roundTableRetellSpeaker.value;
  const draft = roundTableAssignmentDraft.value;
  roundTableAssignmentDraft.value = null;
  if (speaker && draft !== null) await handleDetailsUpdateMemberAssignment(speaker.characterId, draft);
}

async function retellRoundTableMessage(profileId: string) {
  const messageId = roundTableRetellTargetId.value;
  roundTableRetellTargetId.value = null;
  if (!messageId || isGenerating.value || roundTableRunning) return;
  const list = messages.value;
  const idx = list.findIndex((m) => m.id === messageId);
  const speakerId = list[idx]?.senderCharacterId;
  const speaker = getRoundTableSpeakers().find((s) => s.characterId === speakerId);
  if (idx === -1 || !speakerId || !speaker) return;

  // 這位成員連續的那段、這一輪開頭（上一則使用者訊息之後）
  let start = idx;
  let end = idx;
  const sameSpeaker = (m: Message | undefined) => m?.role === "ai" && m.senderCharacterId === speakerId;
  while (sameSpeaker(list[start - 1])) start--;
  while (sameSpeaker(list[end + 1])) end++;
  let roundStart = start;
  while (roundStart > 0 && list[roundStart - 1].role !== "user") roundStart--;
  const block = list.slice(start, end + 1);
  const whisper = !!block[0].whisperWith;
  // 原本是錯誤泡泡：一按就先拿掉，新回覆放回原位；什麼都沒生出來（按停止）就把錯誤放回去
  const blockFailed = block.every((m) => isGenerationErrorMessage(m));
  const beforeId = start > 0 ? list[start - 1].id : null;

  const taskConfig = resolveRoundTableTaskConfig(
    profileId === ROUND_TABLE_RETELL_SAME ? speaker.apiProfileId : profileId || undefined,
  );
  const turn: RoundTableTurn = {
    speaker,
    sameRoundIds: new Set(list.slice(roundStart, start).map((m) => m.id)),
    hiddenIds: new Set(list.slice(start).map((m) => m.id)),
    hideSameRound: groupMetadata.value?.roundTable?.order === "parallel",
    whisper,
    style: groupMetadata.value?.roundTable?.discussionStyle,
    otherNames: getRoundTableSpeakers()
      .filter((s) => s.characterId !== speakerId)
      .map((s) => s.name),
    taskConfig,
    modelLabel: taskConfig.api.model,
  };

  const idsBefore = new Set(list.map((m) => m.id));
  /** 新回覆搬到原本那段旁邊（錯誤泡泡則是原位）；沒有新回覆時把拿掉的錯誤放回去 */
  const placeRetell = () => {
    const added = messages.value.filter((m) => !idsBefore.has(m.id));
    for (const m of added) {
      if (m.senderCharacterId === speakerId && !m.roundTableModel) m.roundTableModel = turn.modelLabel;
      if (whisper) m.whisperWith = speakerId;
    }
    const items = added.length > 0 ? added : blockFailed ? block : [];
    if (items.length === 0) return;
    const rest = messages.value.filter((m) => !items.includes(m));
    const anchorId = blockFailed ? beforeId : block[block.length - 1].id;
    const at = anchorId === null ? 0 : rest.findIndex((m) => m.id === anchorId) + 1;
    if (anchorId !== null && at === 0) {
      // 前面那則不見了：新回覆留在最下面，錯誤補回最後
      if (added.length === 0) messages.value = [...rest, ...items];
      return;
    }
    rest.splice(at, 0, ...items);
    messages.value = rest;
  };

  roundTableRunning = true;
  roundTableBusy.value = true;
  if (blockFailed) messages.value = list.filter((m) => !block.includes(m));
  try {
    try {
      await runAIResponseOnce({ skipAutoTrigger: true }, turn);
    } finally {
      placeRetell();
    }
  } finally {
    roundTableRunning = false;
    roundTableBusy.value = false;
    await saveChatImmediate();
  }
}

/** 悄悄話小字：使用者傳的寫給誰看，成員回的寫只有你看得到 */
function getWhisperHint(message: Message): string {
  if (!message.whisperWith) return "";
  if (message.role !== "user") return "悄悄話・只有你看得到";
  const member = groupMetadata.value?.members.find((m) => m.characterId === message.whisperWith);
  const name = member ? getGroupMemberDisplayName(member, charactersStore.characters) : "對方";
  return `悄悄話・只有${name}看得到`;
}

// 圓桌悄悄話：從成員面板開始，輸入框上方顯示提示條，送出的訊息只有他看得到
const roundTableWhisperTarget = ref<{ id: string; name: string } | null>(null);

function startWhisperFromDetails(characterId: string, name: string) {
  closeChatDetails();
  roundTableWhisperTarget.value = { id: characterId, name };
}

/** 圓桌的短呼叫（主持人、整理、投票）：不串流、不進聊天 */
async function callRoundTableApi(
  config: ReturnType<typeof settingsStore.getAPIForTask>,
  apiMessages: { role: string; content: string }[],
  maxResponseLength: number,
  temperature = config.generation.temperature,
) {
  const client = new OpenAICompatibleClient(config.api);
  return client.generate({
    messages: apiMessages as APIMessage[],
    settings: {
      maxContextLength: config.generation.maxContextLength || 128000,
      maxResponseLength,
      temperature,
      topP: config.generation.topP,
      ...pickGenerationToggles(config.generation),
      frequencyPenalty: 0,
      presencePenalty: 0,
      repetitionPenalty: 1,
      stopSequences: [],
      streaming: false,
      useStreamingWindow: false,
    },
    apiSettings: config.api,
  });
}

/** 圓桌短呼叫看的對話：公開的發言（不含悄悄話、錯誤、卡片） */
function getRoundTableTranscriptItems(fromIndex = 0) {
  const userName = effectivePersona.value?.name || "User";
  return messages.value
    .slice(fromIndex)
    .filter(
      (m) =>
        (m.role === "user" || m.role === "ai") &&
        !m.whisperWith &&
        !m.roundTableCard &&
        !isGenerationErrorMessage(m) &&
        !!m.content?.trim(),
    )
    .map((m) => ({
      speaker: m.role === "user" ? userName : m.senderCharacterName || "成員",
      content: m.content,
    }));
}

function pushRoundTableCard(card: NonNullable<Message["roundTableCard"]>) {
  messages.value.push({
    id: `msg_${Date.now()}_rt`,
    role: "system",
    content: "",
    timestamp: Date.now(),
    roundTableCard: card,
  });
  scrollToBottom();
}

// 討論工具：整理討論、裁判結論（用主持人 API）、互評投票（每位成員用自己的 API）
const roundTableToolBusy = ref(false);

async function runRoundTableTool(kind: "summary" | "verdict" | "vote") {
  closeChatDetails();
  if (roundTableToolBusy.value || isGenerating.value || roundTableRunning) {
    showToast?.("圓桌還在講話，等這一輪結束再用");
    return;
  }
  const speakers = getRoundTableSpeakers();
  roundTableToolBusy.value = true;
  try {
    if (kind === "vote") {
      // 只看最新一輪：最後一則使用者訊息之後、每位成員的公開發言
      let start = messages.value.length;
      while (start > 0 && messages.value[start - 1].role !== "user") start--;
      const answers = speakers
        .map((s) => ({
          speaker: s.name,
          content: messages.value
            .slice(start)
            .filter(
              (m) =>
                m.role === "ai" &&
                m.senderCharacterId === s.characterId &&
                !m.whisperWith &&
                !isGenerationErrorMessage(m),
            )
            .map((m) => m.content)
            .join("\n")
            .trim(),
        }))
        .filter((a) => a.content);
      if (answers.length < 2) {
        showToast?.("這一輪至少要有兩位成員發言才能投票");
        return;
      }
      showToast?.("大家投票中…");
      const names = answers.map((a) => a.speaker);
      const voters = speakers.filter((s) => names.includes(s.name));
      const results = await Promise.all(
        voters.map(async (s) => {
          try {
            const result = await callRoundTableApi(
              resolveRoundTableTaskConfig(s.apiProfileId),
              buildVoteMessages(s.name, answers),
              1000,
            );
            recordRoundTableUsage(s.characterId, {
              prompt_tokens: result.tokenCount?.prompt ?? 0,
              completion_tokens: result.tokenCount?.completion ?? 0,
              total_tokens: result.tokenCount?.total ?? 0,
            });
            const vote = parseVote(result.content, names, s.name);
            return vote ? { voter: s.name, ...vote } : null;
          } catch (error) {
            console.warn("[ChatScreen] 圓桌投票失敗", s.name, error);
            return null;
          }
        }),
      );
      const tally = tallyVotes(results.filter((v): v is NonNullable<typeof v> => !!v));
      pushRoundTableCard({ kind, title: "互評投票", body: tally.body, winner: tally.winner });
    } else {
      showToast?.(kind === "verdict" ? "裁判評議中…" : "整理討論中…");
      const config = resolveRoundTableTaskConfig(groupMetadata.value?.roundTable?.hostApiProfileId);
      const transcript = buildHostTranscript(getRoundTableTranscriptItems(), 60, 800);
      const result = await callRoundTableApi(
        config,
        buildSummaryMessages(transcript, speakers, kind === "verdict"),
        4000,
        0.4,
      );
      const body = result.content.replace(/<think(?:ing)?>[\s\S]*?<\/think(?:ing)?>/gi, "").trim();
      if (!body) throw new Error("API 回了空內容");
      pushRoundTableCard({ kind, title: kind === "verdict" ? "裁判結論" : "討論整理", body });
    }
    await saveChatImmediate();
  } catch (error) {
    showToast?.(`圓桌工具失敗：${error instanceof Error ? error.message : String(error)}`);
  } finally {
    roundTableToolBusy.value = false;
  }
}

// 投票卡片：發專屬紅包給最高票（跟禮物面板一樣從錢包扣）
const roundTableRedpacketAmount = ref(66);

async function sendRoundTableRedpacket(messageId: string) {
  const card = messages.value.find((m) => m.id === messageId)?.roundTableCard;
  const amount = Number(roundTableRedpacketAmount.value);
  if (!card?.winner || card.redpacketSent || !(amount > 0)) return;
  const result = gameEconomyStore.transfer(GLOBAL_WALLET_ID, amount);
  if (!result.success) {
    showToast?.("錢包餘額不夠");
    return;
  }
  await gameEconomyStore.saveState(GLOBAL_WALLET_ID);
  card.redpacketSent = true;
  handleSendRedpacket({
    type: "exclusive",
    amount,
    count: 1,
    blessing: "恭喜拿下最佳回答",
    target: card.winner,
  });
}

async function handleDetailsUpdateMemberStance(characterId: string, stance: string) {
  const member = groupMetadata.value?.members.find((m) => m.characterId === characterId);
  if (!member) return;
  member.stance = stance.trim() || undefined;
  await saveChatImmediate();
}

async function handleDetailsUpdateMemberAssignment(characterId: string, assignment: string) {
  const member = groupMetadata.value?.members.find((m) => m.characterId === characterId);
  if (!member) return;
  member.assignment = assignment.trim() || undefined;
  await saveChatImmediate();
}

/** 主持人點下一位；說結束、對不到人或呼叫失敗 → null（這一輪結束） */
async function askRoundTableHost(
  speakers: readonly RoundTableSpeaker[],
  spoken: readonly string[],
): Promise<RoundTableSpeaker | null> {
  const config = resolveRoundTableTaskConfig(groupMetadata.value?.roundTable?.hostApiProfileId);
  const transcript = buildHostTranscript(getRoundTableTranscriptItems());
  const names = speakers.map((s) => s.name);
  const assignments = formatRoundTableAssignments(speakers);
  try {
    const result = await callRoundTableApi(config, buildHostMessages(transcript, names, spoken, assignments), 2000, 0.3);
    const name = parseHostDecision(result.content, names);
    return speakers.find((s) => s.name === name) ?? null;
  } catch (error) {
    console.warn("[ChatScreen] 圓桌主持人呼叫失敗，這一輪結束", error);
    return null;
  }
}

/** 一位成員發言；主要 API 失敗、有備用的就換備用再試一次 */
async function runRoundTableSpeaker(
  speaker: RoundTableSpeaker,
  allSpeakers: readonly RoundTableSpeaker[],
  idsAtRoundStart: ReadonlySet<string>,
  options: ChatTriggerAIResponseOptions | undefined,
  whisper = false,
) {
  const meta = groupMetadata.value;
  const independent = meta?.roundTable?.order === "parallel";
  const profileIds = [speaker.apiProfileId, speaker.fallbackApiProfileId];
  for (let attempt = 0; attempt < profileIds.length; attempt++) {
    if (attempt > 0 && !profileIds[attempt]) break;
    const taskConfig = resolveRoundTableTaskConfig(profileIds[attempt]);
    const turn: RoundTableTurn = {
      speaker,
      sameRoundIds: new Set(
        messages.value.filter((m) => !idsAtRoundStart.has(m.id)).map((m) => m.id),
      ),
      hideSameRound: independent,
      whisper,
      style: meta?.roundTable?.discussionStyle,
      otherNames: allSpeakers.filter((s) => s !== speaker).map((s) => s.name),
      taskConfig,
      modelLabel: taskConfig.api.model,
    };
    const idsBefore = new Set(messages.value.map((m) => m.id));
    await runAIResponseOnce(options, turn);
    const added = messages.value.filter(
      (m) => !idsBefore.has(m.id) && m.senderCharacterId === speaker.characterId,
    );
    for (const m of added) {
      if (!m.roundTableModel) m.roundTableModel = turn.modelLabel;
      if (whisper) m.whisperWith = speaker.characterId;
    }
    const failed = added.filter((m) => isGenerationErrorMessage(m));
    if (failed.length === 0 || roundTableStopRequested || attempt + 1 >= profileIds.length || !profileIds[attempt + 1]) {
      if (added.length) saveChat();
      return;
    }
    // 換備用 API：主要那次的錯誤泡泡拿掉
    messages.value = messages.value.filter((m) => !failed.includes(m));
  }
}

async function triggerAIResponse(options?: ChatTriggerAIResponseOptions) {
  const meta = groupMetadata.value;
  if (!isGroupChat.value || !isRoundTableActive(meta)) {
    return runAIResponseOnce(options);
  }
  // 接力中間使用者又送訊息：後面的人本來就看得到，不另開一輪
  if (roundTableRunning || isGenerating.value) return;

  const order = meta?.roundTable?.order ?? "relay";
  const maxSpeakers = meta?.roundTable?.maxSpeakersPerRound;
  const chatIdAtStart = currentChatId.value;
  const allSpeakers = getRoundTableSpeakers();
  const mentioned = getTurnMentionedNames(allSpeakers);
  const whisperTarget = allSpeakers.find((s) => s.characterId === getTurnWhisperTargetId());
  // 悄悄話：只有那位回；主持人模式：被 @ 的先講，之後每一位都問主持人
  const planned = whisperTarget
    ? [whisperTarget]
    : order === "host"
      ? orderRoundTableSpeakers(allSpeakers, mentioned, undefined, true).filter((s) =>
          mentioned.includes(s.name),
        )
      : orderRoundTableSpeakers(allSpeakers, mentioned, maxSpeakers, order === "mention");
  const hostLimit = maxSpeakers || allSpeakers.length;

  roundTableRunning = true;
  roundTableBusy.value = true;
  roundTableStopRequested = false;
  const idsAtRoundStart = new Set(messages.value.map((m) => m.id));
  const spoken: string[] = [];
  try {
    for (let i = 0; ; i++) {
      if (roundTableStopRequested || currentChatId.value !== chatIdAtStart) break;
      let speaker: RoundTableSpeaker | null = planned[i] ?? null;
      if (!speaker && !whisperTarget && order === "host" && spoken.length < Math.max(hostLimit, planned.length)) {
        speaker = await askRoundTableHost(allSpeakers, spoken);
        // 同一個人不連續講
        if (speaker && speaker.name === spoken[spoken.length - 1]) speaker = null;
      }
      if (!speaker || roundTableStopRequested || currentChatId.value !== chatIdAtStart) break;
      // 總結／日記這類收尾等整輪講完才跑
      await runRoundTableSpeaker(
        speaker,
        allSpeakers,
        idsAtRoundStart,
        { ...options, skipAutoTrigger: true },
        !!whisperTarget,
      );
      spoken.push(speaker.name);
    }
  } finally {
    attachPendingRoundSwipes(currentTurnId.value || undefined);
    saveChat();
    roundTableRunning = false;
    roundTableBusy.value = false;
    roundTableStopRequested = false;
  }
  if (spoken.length > 0 && !options?.skipAutoTrigger) checkAndTriggerSummaryOrDiary();
}

async function runAIResponseOnce(
  options?: ChatTriggerAIResponseOptions,
  roundTableTurn?: RoundTableTurn,
) {
  if (!currentChatId.value) return;
  if (isGenerating.value) return;
  // 被角色封鎖期間，除非明確繞過（如好友申請），否則不觸發 AI 生成
  if (isBlockedByChar.value && !options?.bypassBlockCheck) return;
  await ensureAllMessagesLoaded();
  // 角色暫時離開中不生成；宣告暫離的那則被重新生成或刪掉時，暫離會取消並照常生成
  if (await charAwayCtl.beforeGenerate()) return;
  const generationTurnId = currentTurnId.value || "";
  /** 這一輪的試畫工具（回覆結束時整理工作紀錄） */
  let imageToolSession: ImageToolSession | undefined;

  // 使用全局狀態管理開始生成
  const startResult = startChatGeneration({
    characterName:
      roundTableTurn?.speaker.name || currentCharacter.value?.data?.name || props.characterName,
    characterAvatar: roundTableTurn?.speaker.avatar || props.characterAvatar,
  });

  if (!startResult.success) {
    console.warn("[ChatScreen] 無法開始生成:", startResult.error);
    return;
  }

  const controller = startResult.controller!;
  let latestFinalContent = "";
  // 多人卡面對面這輪回覆裡的 <dice>，回覆處理完才擲
  let pendingDiceRequests: DiceTagRequest[] = [];
  let usedStreamingWindowForCurrentGeneration = false;
  let remoteGenerationStarted = false;
  // 本輪生成對串流視窗的擁有權 ID。串流視窗是模組級單例，但 aiGeneration store
  // 允許最多 3 個聊天並發生成；沒有這個標記時，兩輪生成會交錯寫進同一個緩衝區，
  // 下方的安全網再把混合內容當成自己的結果收下（不同聊天出現一樣的回覆）。
  const streamingWindowOwnerId = `${currentChatId.value}:${generationTurnId || "noturn"}:${Date.now()}:${Math.random().toString(36).slice(2, 8)}`;
  _streamingWindowOwnerIdForCurrentGeneration = streamingWindowOwnerId;
  // 把本輪是否為小劇場小手機劇本格式存到模組變數，handleStreamingClose 可以讀
  _theaterPhoneScriptForCurrentGeneration = !!options?.theaterPhoneScript;

  try {
    const chatTaskConfig = roundTableTurn?.taskConfig ?? settingsStore.getAPIForTask("chat");

    if (
      !chatTaskConfig.api.endpoint ||
      !chatTaskConfig.api.apiKey ||
      !chatTaskConfig.api.model
    ) {
      throw new Error("請先在設定中配置 API");
    }

    const char = groupPromptHostCharacter.value;
    if (!char) {
      console.warn(
        "[ChatScreen] 未找到角色資料! characterId:",
        props.characterId,
        "characterName:",
        props.characterName,
      );
      throw new Error("未找到角色資料");
    }

    // 根據設定決定是否使用串流；只有在串流開啟時才可能使用流式輸出窗口
    const isStreamingEnabled = chatTaskConfig.generation.streamingEnabled;
    const useWindow = isStreamingEnabled && useStreamingWindowEnabled.value;
    usedStreamingWindowForCurrentGeneration = useWindow;
    if (useWindow) {
      // 準備提示詞（向量記憶、天氣、地點…）可能要好幾秒，視窗先開好（縮小中），
      // 頂欄「正在輸入...」一開始就能點開看進度；帶本輪擁有權，隔離並發生成
      streamingWindow.show(
        chatTaskConfig.api.model,
        true,
        streamingWindowOwnerId,
        currentChatId.value || undefined,
      );
    }

    // 收集關聯的世界書
    const linkedLorebooks: Lorebook[] = [];

    // 輔助函數：標準化 position 值
    const normalizePosition = (entry: any): number => {
      // 優先使用 extensions.position（SillyTavern 標準格式）
      if (
        entry.extensions?.position !== undefined &&
        typeof entry.extensions.position === "number"
      ) {
        return entry.extensions.position;
      }
      // 數字格式直接返回
      if (typeof entry.position === "number") {
        return entry.position;
      }
      // 字串格式轉換
      if (typeof entry.position === "string") {
        const positionMap: Record<string, number> = {
          before_char: 0,
          after_char: 1,
          an_top: 2,
          an_bottom: 3,
          at_depth: 4,
          em_top: 5,
          em_bottom: 6,
          outlet: 7,
          "0": 0,
          "1": 1,
          "2": 2,
          "3": 3,
          "4": 4,
          "5": 5,
          "6": 6,
          "7": 7,
        };
        return positionMap[entry.position.toLowerCase()] ?? 0;
      }
      return 0;
    };

    // 普通群聊：每位成員的角色卡世界書都要帶；私聊、多人卡：只有這張卡
    const lorebookSourceCharacters =
      isGroupChat.value && groupMetadata.value && !groupMetadata.value.isMultiCharCard
        ? groupMetadata.value.members
            .filter((m) => !m.isVirtual)
            .map((m) => charactersStore.characters.find((c) => c.id === m.characterId))
            .filter((c): c is NonNullable<typeof c> => !!c)
        : [char];

    for (const sourceChar of lorebookSourceCharacters) {
      // 1. 角色卡內嵌的世界書：導入時已轉成世界書庫裡的一本並綁定，有綁定就不再帶內嵌那份
      //    （舊版導入的卡兩份都在，同樣的條目會送兩次，在世界書裡關掉也照樣觸發）
      if (sourceChar.data.character_book && !sourceChar.lorebookIds?.length) {
        linkedLorebooks.push({
          id: `embedded_${sourceChar.id}`,
          name: `${sourceChar.data.name}_embedded`,
          description: "角色卡內嵌世界書",
          createdAt: Date.now(),
          updatedAt: Date.now(),
          entries: (sourceChar.data.character_book.entries || []).map(
            (e: any, idx: number) => ({
              uid: e.id || idx,
              key: Array.isArray(e.keys) ? e.keys : e.key ? [e.key] : [],
              keysecondary: Array.isArray(e.secondary_keys)
                ? e.secondary_keys
                : [],
              comment: e.comment || e.name || "",
              content: e.content || "",
              constant: e.constant || false,
              disable: e.enabled === false || e.disable === true,
              selective: e.selective || false,
              selectiveLogic:
                e.selectiveLogic ?? e.extensions?.selectiveLogic ?? 0,
              order: e.insertion_order ?? e.order ?? 100,
              position: normalizePosition(e),
              depth: e.extensions?.depth ?? e.depth ?? 4,
              role: e.extensions?.role ?? e.role ?? 0,
              useProbability: e.extensions?.useProbability ?? false,
              probability: e.extensions?.probability ?? 100,
              preventRecursion: e.extensions?.prevent_recursion ?? false,
              excludeRecursion: e.extensions?.exclude_recursion ?? false,
              delayUntilRecursion: 0,
              sticky: 0,
              cooldown: 0,
              delay: 0,
              scanDepth: e.extensions?.scan_depth ?? null,
              caseSensitive: e.extensions?.case_sensitive ?? null,
              matchWholeWords: e.extensions?.match_whole_words ?? null,
              useGroupScoring: e.extensions?.use_group_scoring ?? null,
              automationId: e.extensions?.automation_id ?? null,
              vectorized: e.extensions?.vectorized ?? false,
              groupOverride: e.extensions?.group_override ?? false,
              groupWeight: e.extensions?.group_weight ?? 100,
              group: e.extensions?.group ?? "",
              ignoreBudget: false,
              matchPersonaDescription: false,
              matchCharacterDescription: false,
              matchCharacterPersonality: false,
              matchCharacterDepthPrompt: false,
              matchScenario: false,
              matchCreatorNotes: false,
              triggers: [],
              outletName: e.extensions?.outletName ?? "",
              addMemo: false,
            }),
          ),
          recursiveScanning: false,
          scanDepth: 2,
          caseSensitive: false,
          matchWholeWords: false,
        });
      }

      // 2. 角色關聯的世界書（群裡多位成員綁同一本時只帶一次）
      if (sourceChar.lorebookIds && sourceChar.lorebookIds.length > 0) {
        for (const lorebookId of sourceChar.lorebookIds) {
          const lorebook = lorebooksStore.lorebooks.find(
            (lb) => lb.id === lorebookId,
          );
          if (lorebook && !linkedLorebooks.some((lb) => lb.id === lorebook.id)) {
            linkedLorebooks.push(lorebook);
          }
        }
      }
    }

    // 3. 全局世界書
    const globalLorebooks = lorebooksStore.lorebooks.filter(
      (lb) => lb.isGlobal && !linkedLorebooks.some((linked) => linked.id === lb.id),
    );
    linkedLorebooks.push(...globalLorebooks);

    // 4. 群聊綁定的世界書（僅此群組生效，不重複添加）
    if (isGroupChat.value && groupMetadata.value?.lorebookIds?.length) {
      for (const lorebookId of groupMetadata.value.lorebookIds) {
        if (!linkedLorebooks.some((lb) => lb.id === lorebookId)) {
          const lorebook = lorebooksStore.lorebooks.find(
            (lb) => lb.id === lorebookId,
          );
          if (lorebook) {
            linkedLorebooks.push(lorebook);
          }
        }
      }
    }

    // 將本地消息轉換為 ChatMessage 格式（包含圖片資訊）
    // 根據設定限制讀取的消息數量
    const actualCount = chatSummarySettings.value.actualMessageCount;
    const actualMode = chatSummarySettings.value.actualMessageMode;

    // 先過濾掉尚未到達排程時間的物流進度訊息，避免角色「看到未來」；生成失敗的錯誤氣泡也不送
    const now = Date.now();
    const eligibleMessages = placeWaimaiProgressChronologically(getMessageHistory()).filter(
      (m) =>
        !(m.isWaimaiProgress && m.timestamp > now) &&
        !isGenerationErrorMessage(m) &&
        !m.diaryNoticeId &&
        // 圓桌：這一輪前面成員的發言不進聊天紀錄（接力時接在圓桌指令裡，排在使用者提問後面）
        !roundTableTurn?.sameRoundIds.has(m.id) &&
        !roundTableTurn?.hiddenIds?.has(m.id) &&
        !m.roundTableCard &&
        // 圓桌悄悄話：只有那位成員看得到
        !(roundTableTurn && m.whisperWith && m.whisperWith !== roundTableTurn.speaker.characterId),
    );

    let messagesToUse: Message[];
    if (actualMode === "turn") {
      // 按輪次讀取：每輪 = 用戶發言 + AI 整段回覆。
      // 同一輪 AI 即使被拆成多條氣泡（共享 turnId 或 shadow segment），只計為一輪。
      messagesToUse = sliceMessagesByTurns(eligibleMessages, actualCount);
    } else {
      // 按消息數讀取
      messagesToUse = eligibleMessages.slice(-actualCount);
    }
    // 這一輪 user 傳的圖：只有它會送給模型看，模型回覆時順手寫的 <pic-note> 存回這則訊息
    const turnImageMessages = findTurnImageMessages(messagesToUse);
    // 角色上一輪畫的圖：這一輪送給模型看一次；模型寫的 <pic-note> 存回最後一張
    const ownImageMessages =
      settingsStore.novelAIImage.showOwnImagesToModel !== false
        ? findPrevTurnGeneratedImages(messagesToUse)
        : [];
    // 上一輪調畫風的工作紀錄：這一輪的試畫編號接著往下數，也附上摘要讓角色知道 #幾 是哪張
    const prevDrawSession = !isGroupChat.value ? findPrevTurnDrawSession(messagesToUse) : undefined;
    let ownImageNoteTarget: Message | undefined;

    // 永久診斷：實際發送的輪數 / 消息數。
    // 1) console.log：debug overlay 攔截後存入滾動日誌（含時間戳，可回溯歷史）。
    // 2) setDebugInfoLine：固定在 debug 視窗頂部資訊列，醒目常駐、不被海量日誌淹沒。
    const actualTurnsToSend = countTurns(messagesToUse);
    const turnDiagText =
      `輪數: 模式=${actualMode} | 設定=${actualCount}${actualMode === "turn" ? "輪" : "條"}` +
      ` | 實際發送=${actualTurnsToSend}輪 / ${messagesToUse.length}條`;
    console.log(`[輪數診斷] ${turnDiagText}`);
    setDebugInfoLine("turns", turnDiagText);

    const chatMessages: ChatMessage[] = messagesToUse.map((m, index) => ({
      id: m.id,
      // 「已記錄」飲食通知當系統訊息送，講明已經記好了，角色才不會每輪又記一次
      // 骰子結果也當系統訊息：當成角色說的話，模型會學著自己寫 🎲 結果（畫面變成角色泡泡、點數也是編的）
      sender: (m.isFoodRecord && m.foodRecordData) || m.isDiceRoll || m.dateCard
        ? ("system" as const)
        : m.role === "user"
          ? ("user" as const)
          : m.role === "system"
            ? ("system" as const)
            : ("assistant" as const),
      name:
        (m.isFoodRecord && m.foodRecordData) || m.isDiceRoll || m.dateCard
          ? "system"
          : m.role === "user"
            ? "User"
            : m.role === "system"
              ? "system"
              : m.senderCharacterName || char.data.name,
      // 群管理訊息畫面上有文字，資料裡 content 是空的；寫成一句話 AI 才知道誰被移出、禁言
      // 一般訊息套用「僅提示詞」正則腳本（depth 0 是最新一則）
      content: m.isGroupAction
        ? describeGroupAction(m)
        : m.isFoodRecord && m.foodRecordData
          ? formatFoodRecordForPrompt(m.foodRecordData)
          : m.forwardedFrom
            ? formatForwardedForPrompt(m.content, m.forwardedFrom)
            : m.role === "system"
              ? m.content
              : applyPromptRegex(
                  m.content,
                  m.role === "user" ? "user" : "assistant",
                  messagesToUse.length - 1 - index,
                ),
      is_user: m.role === "user",
      status: "sent" as const,
      createdAt: m.timestamp,
      updatedAt: m.timestamp,
      storyTime: m.storyTime,
      storyClockAfter: m.storyClockAfter,
      // 圖片相關欄位
      messageType: m.messageType,
      imageUrl: m.imageUrl,
      imageData: m.imageData,
      imageMimeType: m.imageMimeType,
      imageCaption: m.imageCaption,
      imageNote: m.imageNote,
      // 時間跳轉 / 小劇場相關
      isTimetravel: m.isTimetravel,
      timetravelContent: m.timetravelContent,
      // 回覆引用
      replyTo: m.replyTo,
      replyToContent: m.replyToContent,
      // 封鎖狀態
      sentWhileBlocked: m.sentWhileBlocked,
      sentWhileAway: m.sentWhileAway,
      // 改字被發現
      editNoticed: m.editNoticed,
      editOriginalContent: m.editOriginalContent,
      // 發送者角色 ID（群聊）
      senderCharacterId: m.senderCharacterId,
      // 卡片類訊息（轉帳、紅包、位置、禮物、邀請、語音、外賣）：PromptBuilder 依這些欄位寫成標籤和狀態
      isUserRecalled: m.isUserRecalled,
      isTransfer: m.isTransfer,
      transferType: m.transferType,
      transferAmount: m.transferAmount,
      transferNote: m.transferNote,
      transferStatus: m.transferStatus,
      isRedpacket: m.isRedpacket,
      redpacketData: m.redpacketData,
      redpacketState: m.redpacketState,
      isLocation: m.isLocation,
      locationContent: m.locationContent,
      plurkShare: m.plurkShare,
      liuyaoShare: m.liuyaoShare,
      houseNews: m.houseNews,
      isGift: m.isGift,
      giftName: m.giftName,
      giftCard: m.giftCard,
      giftDescription: m.giftDescription,
      isDollTouch: m.isDollTouch,
      dollTouchText: m.dollTouchText,
      dollTouchRound: m.dollTouchRound,
      dollLookNote: m.dollLookNote,
      audioTranscript: m.audioTranscript,
      isFaceToFaceRequest: m.isFaceToFaceRequest,
      faceToFaceRequestReason: m.faceToFaceRequestReason,
      faceToFaceRequestStatus: m.faceToFaceRequestStatus,
      isOnlineModeRequest: m.isOnlineModeRequest,
      onlineModeRequestReason: m.onlineModeRequestReason,
      onlineModeRequestStatus: m.onlineModeRequestStatus,
      isWaimaiPaymentResult: m.isWaimaiPaymentResult,
      isWaimaiDelivery: m.isWaimaiDelivery,
      waimaiOrder: m.waimaiOrder,
    }));

    // 使用 PromptBuilder 構建提示詞
    // 確保 promptManagerStore 已載入最新配置
    await promptManagerStore.loadConfig();

    // 準備總結數據（根據設定決定讀取數量）
    // 已合併的不送、釘選的一定送、其餘依時間軸取最新 N 條
    const summaryReadCount = resolveSummaryReadCount(chatSummarySettings.value);
    const summariesToSend = selectSummariesForPrompt(
      chatSummaries.value,
      summaryReadCount,
    ).map((s) => ({
      id: s.id,
      content: s.content,
      createdAt: s.createdAt,
      coveredUntil: s.coveredUntil,
      isImportant: s.isImportant,
    }));
    console.log(
      `[ChatScreen] 📋 總結讀取診斷: summaryReadMode=${chatSummarySettings.value.summaryReadMode}, ` +
      `summaryReadCount設定=${chatSummarySettings.value.summaryReadCount}, ` +
      `實際讀取數=${summaryReadCount}, ` +
      `chatSummaries總數=${chatSummaries.value.length}, ` +
      `summariesToSend=${summariesToSend.length}`,
    );

    // 向量記憶檢索（使用全域開關，排除數量跟隨總結讀取設定）
    let vectorMemories:
      | import("@/services/memoryRetriever").RetrievedMemory[]
      | undefined;
    if (
      settingsStore.vectorMemoryEnabled &&
      chatSummarySettings.value.summaryReadMode !== "all"
    ) {
      try {
        // 取得最後一條用戶訊息作為查詢文本
        const lastUserMsg = [...messagesToUse]
          .reverse()
          .find((m) => m.role === "user");
        if (lastUserMsg?.content) {
          const retriever = new (
            await import("@/services/memoryRetriever")
          ).MemoryRetrieverService();
          // 傳入近期對話訊息和角色名稱，啟用雙路搜尋 + 關鍵詞擴展
      const recentMsgs = getMessageHistory().slice(-15);
          const charNames = [
            char.data.name,
            ...(char.data.alternate_greetings ? [] : []),
          ].filter(Boolean);
          vectorMemories = await retriever.retrieve(
            lastUserMsg.content,
            props.chatId,
            chatSummarySettings.value.vectorTopK ?? 5,
            chatSummarySettings.value.vectorThreshold ?? 0.3,
            recentMsgs,
            charNames,
            chatSummarySettings.value.summaryReadCount,
          );
          console.log(`[向量記憶] 檢索到 ${vectorMemories.length} 條相關記憶`);
        }
      } catch (err) {
        console.error("[向量記憶] 檢索失敗，使用時間排序總結:", err);
      }
    } else if (
      settingsStore.vectorMemoryEnabled &&
      chatSummarySettings.value.summaryReadMode === "all"
    ) {
      console.log("[向量記憶] ℹ️ 總結讀取模式為「全部」，向量檢索不適用，跳過");
    }

    // 準備重要事件：常駐（優先級 1）每輪都送，其他聊到關鍵詞或向量記憶找到才送
    let vectorEventIds: string[] = [];
    if (vectorMemories && vectorMemories.length > 0) {
      // 向量找到的事件交給重要事件區塊送，總結／日記留在向量記憶裡
      vectorEventIds = vectorMemories
        .filter((m) => m.sourceType === "event")
        .map((m) => m.sourceId);
      vectorMemories = vectorMemories.filter((m) => m.sourceType !== "event");
    }
    const eventsToSend = await loadImportantEventsForPrompt({
      scanText: buildEventScanText(messagesToUse),
      vectorHitIds: vectorEventIds,
      excludeNames: [char.data.name, userStore.currentPersona?.name ?? ""],
    });

    // 準備天氣數據（優先使用聊天專屬位置覆蓋，回退至全域天氣）
    let weatherInfoToSend: typeof weatherStore.weatherData extends null
      ? undefined
      :
          | {
              location: string;
              condition: string;
              temperature: number;
              feelsLike: number;
              humidity: number;
              windSpeed?: number;
              windDir?: string;
              uv?: number;
            }
          | undefined = undefined;

    const locOverride = chatLocationOverride.value;
    if (locOverride) {
      // 嘗試取得覆蓋位置的天氣
      try {
        let overrideWeather = null;
        if (locOverride.lat !== undefined && locOverride.lon !== undefined) {
          overrideWeather = await getWeatherByCoords(
            locOverride.lat,
            locOverride.lon,
          );
        } else if (locOverride.city) {
          overrideWeather = await getWeatherByCity(locOverride.city);
        }
        if (overrideWeather) {
          weatherInfoToSend = {
            location: formatFullLocation(overrideWeather.location) || overrideWeather.location.name,
            condition: overrideWeather.current.condition.text,
            temperature: Math.round(overrideWeather.current.temp_c),
            feelsLike: Math.round(overrideWeather.current.feelslike_c),
            humidity: overrideWeather.current.humidity,
            windSpeed: overrideWeather.current.wind_kph,
            windDir: overrideWeather.current.wind_dir,
            uv: overrideWeather.current.uv,
          };
        }
      } catch {
        console.warn("[ChatScreen] 聊天位置覆蓋天氣取得失敗，回退至全域天氣");
      }
    }

    // 若覆蓋失敗或無覆蓋，使用全域天氣
    if (
      !weatherInfoToSend &&
      weatherStore.hasWeatherData &&
      weatherStore.weatherData
    ) {
      weatherInfoToSend = {
        location:
          formatFullLocation(weatherStore.weatherData.location) ||
          weatherStore.locationName,
        condition: weatherStore.weatherCondition,
        temperature: Math.round(weatherStore.currentTemp || 0),
        feelsLike: Math.round(weatherStore.weatherData.current.feelslike_c),
        humidity: weatherStore.weatherData.current.humidity,
        windSpeed: weatherStore.weatherData.current.wind_kph,
        windDir: weatherStore.weatherData.current.wind_dir,
        uv: weatherStore.weatherData.current.uv,
      };
    }

    // 準備附近地點（僅 browser GPS 模式且有座標時查詢）
    let nearbyPlacesToSend:
      | import("@/services/WeatherService").NearbyPlace[]
      | undefined;
    const userLoc = weatherStore.userLocation;
    if (
      userLoc.mode === "browser" &&
      userLoc.lat !== undefined &&
      userLoc.lon !== undefined
    ) {
      nearbyPlacesToSend = await getNearbyPlaces(
        userLoc.lat,
        userLoc.lon,
        settingsStore.nearbyPlacesRadius,
        settingsStore.nearbyPlacesLimit,
      );
    }

    // 準備角色世界設定
    const charWorldSettings = char.worldSettings
      ? { ...char.worldSettings }
      : undefined;

    // 準備角色天氣數據（結構化，與用戶天氣格式統一）
    let charWeatherInfoToSend:
      | {
          location: string;
          condition: string;
          temperature: number;
          feelsLike: number;
          humidity: number;
          windSpeed?: number;
          windDir?: string;
          uv?: number;
        }
      | undefined;
    if (charWorldSettings?.location) {
      try {
        const charWeather = await getWeatherByCity(charWorldSettings.location);
        charWeatherInfoToSend = {
          location: charWeather.location.name,
          condition: charWeather.current.condition.text,
          temperature: Math.round(charWeather.current.temp_c),
          feelsLike: Math.round(charWeather.current.feelslike_c),
          humidity: charWeather.current.humidity,
          windSpeed: charWeather.current.wind_kph,
          windDir: charWeather.current.wind_dir,
          uv: charWeather.current.uv,
        };
      } catch {
        console.warn("[ChatScreen] 角色天氣查詢失敗");
      }
    }

    // 準備表情包列表（自定義表情＋已擁有的聊天裝扮表情包）
    const stickerNames = stickerStore.aiStickerNames;

    const waimaiAuthorsNote = buildWaimaiAuthorsNote(messagesToUse);
    const htmlTemplatePrompt = buildHtmlTemplatePrompt(getActiveRegexScripts(), {
      characterName: char.data.name || props.characterName,
      userName: effectivePersona.value?.name || "User",
      placement: regex_placement.AI_OUTPUT,
    });

    // 多人卡子角色：好感度「即時讀取為主、快照 fallback」
    // 對啟用好感度引入的成員，從來源私聊重新讀取現值，刷新 metricsSnapshot（唯讀，不寫回私聊）
    // 引入自角色卡的子角色，人設以角色卡現況為準
    let resolvedMultiCharMembers = groupMetadata.value?.isMultiCharCard
      ? groupMetadata.value.multiCharMembers?.map((m) =>
          withLiveSubCharSnapshot(m, charactersStore.characters),
        )
      : undefined;
    if (resolvedMultiCharMembers && resolvedMultiCharMembers.length > 0) {
      const refreshed = await Promise.all(
        resolvedMultiCharMembers.map(async (member) => {
          const aff = member.affinity;
          if (!aff?.enabled || !aff.sourceChatId) return member;
          try {
            await affinityStore.loadState(aff.sourceChatId);
            const live = affinityStore.getMetricsSnapshot(aff.sourceChatId);
            if (live && live.length > 0) {
              return {
                ...member,
                affinity: {
                  ...aff,
                  metricsSnapshot: live.map((m) => ({
                    name: m.name,
                    value: m.value as string | number,
                    stage: m.stage ?? undefined,
                  })),
                },
              };
            }
          } catch (err) {
            console.warn(
              "[ChatScreen] 多人卡好感度即時讀取失敗，沿用快照",
              { memberId: member.id, sourceChatId: aff.sourceChatId },
              err,
            );
          }
          // 來源不可用 → 沿用既有快照 fallback
          return member;
        }),
      );
      resolvedMultiCharMembers = refreshed;
    }

    // 普通群聊成員：好感度「即時讀取為主、快照 fallback」（與多人卡同邏輯，唯讀不寫回）
    let resolvedGroupMembers =
      isGroupChat.value &&
      groupMetadata.value &&
      !groupMetadata.value.isMultiCharCard
        ? groupMetadata.value.members
        : undefined;
    if (resolvedGroupMembers && resolvedGroupMembers.length > 0) {
      const refreshedGroup = await Promise.all(
        resolvedGroupMembers.map(async (member) => {
          const aff = member.affinity;
          if (!aff?.enabled || !aff.sourceChatId) return member;
          try {
            await affinityStore.loadState(aff.sourceChatId);
            const live = affinityStore.getMetricsSnapshot(aff.sourceChatId);
            if (live && live.length > 0) {
              return {
                ...member,
                affinity: {
                  ...aff,
                  metricsSnapshot: live.map((m) => ({
                    name: m.name,
                    value: m.value as string | number,
                    stage: m.stage ?? undefined,
                  })),
                },
              };
            }
          } catch (err) {
            console.warn(
              "[ChatScreen] 群聊成員好感度即時讀取失敗，沿用快照",
              { characterId: member.characterId, sourceChatId: aff.sourceChatId },
              err,
            );
          }
          return member;
        }),
      );
      resolvedGroupMembers = refreshedGroup;
    }

    // 社交動態（{{socialPosts}}）：群聊時列出各成員的噗文
    const socialPosts = await getSocialPostsForPrompt(
      resolvedGroupMembers
        ? resolvedGroupMembers.filter((m) => !m.isVirtual).map((m) => m.characterId)
        : [char.id],
    );

    // 記憶互通：連結的私聊／群聊記憶，接在總結條目最後（讀取失敗不擋生成）
    let linkedMemories: string | undefined;
    if (currentChatData.value) {
      try {
        linkedMemories = await loadLinkedMemories({
          chat: currentChatData.value,
          userName: effectivePersona.value?.name || "User",
          charName: char.data.name,
          getCharacterName: getCharacterDisplayName,
          toUiMessage: convertStoredMessageToUiMessage,
        });
        if (linkedMemories) {
          console.log(`[記憶互通] 帶入 ${linkedMemories.length} 字`);
        }
      } catch (err) {
        console.warn("[記憶互通] 讀取失敗，這次不帶互通記憶", err);
      }
    }

    // 便簽留言板：這個角色上一張紙條，與 user 最新送出的心情（群聊不帶）；
    // 記下這輪帶的心情，解析到 <mood-reply> 時對應到它
    const stickyNoteChatId = currentChatId.value;
    const noteBoardContext =
      isGroupChat.value || !stickyNoteChatId
        ? { charStickyNote: "", moodNote: "", moodPostId: null }
        : await getNoteBoardPromptContext(stickyNoteChatId);

    // 使用者小手機行事曆上接下來 7 天的行程（群聊不帶；日期照聊天的有效時間）
    let userCalendarText: string | undefined;
    if (!isGroupChat.value && currentChatId.value) {
      const calendarToday = chatToday();
      const upcoming = await listCalendarEvents(
        { from: calendarToday, to: shiftDate(calendarToday, 6) },
        { characterId: char.id, chatId: currentChatId.value },
      ).catch(() => [] as CalendarEvent[]);
      userCalendarText =
        buildUserCalendarPromptText(upcoming, {
          today: calendarToday,
          charName: char.data?.name || props.characterName || "角色",
          birthday: userStore.currentPersona?.birthday,
          userName: userStore.currentPersona?.name,
        }) || undefined;
    }

    // 噗文分享：可以留言的噗＋（有開設定時）最近的噗；只在單人線上聊天
    const plurkShareGuide =
      !isGroupChat.value && !chatFaceToFaceMode.value && char
        ? await buildPlurkShareGuideForChat({
            characterId: char.id,
            history: messages.value,
            shareCount: chatPlurkShareCount.value,
          })
        : "";

    // 角色帳戶餘額（{{charWallet}}，接在轉帳說明後面）；多人卡的子角色沒有帳戶
    const charWalletNote = await buildCharWalletPromptNote(
      isGroupChat.value
        ? groupMetadata.value?.isMultiCharCard
          ? []
          : (groupMetadata.value?.members ?? [])
              .filter((m) => !m.isVirtual && m.characterId && charactersStore.getCharacterById(m.characterId))
              .map((m) => {
                const c = charactersStore.getCharacterById(m.characterId)!;
                return { characterId: m.characterId, name: m.nickname || c.nickname || c.data?.name || "角色" };
              })
        : char
          ? [{ characterId: char.id, name: char.data?.name || props.characterName || "角色" }]
          : [],
      walletStoryNow(),
    );

    // 回送提示：只在單人線上聊天，節日／提到禮物／很久沒送時那一輪帶
    const giftNudgeNote =
      !isGroupChat.value && !chatFaceToFaceMode.value
        ? buildGiftNudgeNote({
            now: Date.now(),
            lastGiftToUserAt: lastGiftToUserAt(giftMemoriesForChar.value),
            todayHolidayName: specialDayName(
              userStore.currentPersona?.birthday,
              userStore.currentPersona?.name || "{{user}}",
              chatToday(),
              detectTodayHoliday()?.name,
            ),
            // 拿掉標籤，送禮訊息的「送禮物」不算提到禮物
            latestUserText: [...messages.value]
              .reverse()
              .find((m) => m.role === "user")
              ?.content?.replace(/<[^>]+>/g, ""),
          })
        : undefined;

    // 這一輪模型拿得到工具（只有一對一聊天帶工具）
    const toolsUsableThisTurn =
      !isGroupChat.value &&
      chatTaskConfig.api.toolsEnabled !== false &&
      chatTaskConfig.api.toolProtocol !== "disabled";
    const builder = new PromptBuilder({
      character: char,
      lorebooks: applyWorldInfoRegex(linkedLorebooks),
      messages: chatMessages,
      settings: {
        maxContextLength: settingsStore.generation.maxContextLength || 200000,
        maxResponseLength: settingsStore.generation.maxTokens || 200000,
        temperature: settingsStore.generation.temperature,
        topP: settingsStore.generation.topP,
        frequencyPenalty: settingsStore.generation.frequencyPenalty ?? 0,
        presencePenalty: settingsStore.generation.presencePenalty ?? 0,
        repetitionPenalty: 1,
        stopSequences: [],
        streaming: false,
        useStreamingWindow: false,
        ...pickGenerationToggles(settingsStore.generation),
      },
      userName: effectivePersona.value?.name || "User",
      userPersona: effectivePersona.value?.description || undefined,
      userSecrets: effectivePersona.value?.secrets || undefined,
      powerDynamic: effectivePersona.value?.powerDynamic || undefined,
      htmlTemplatePrompt: htmlTemplatePrompt || undefined,
      authorsNote: waimaiAuthorsNote,
      // 傳入提示詞管理器配置，使用用戶自定義的角色和位置設定
      promptManagerConfig: promptManagerStore.config,
      // 傳入這個聊天的專屬預設（強制開關 + 專屬條目）
      ...chatVariablesStore.presetForChat(currentChatId.value ?? "", currentChatData.value),
      // 傳入總結和重要事件
      summaries: summariesToSend,
      importantEvents: eventsToSend,
      // 記憶互通（連結的私聊／群聊）
      linkedMemories,
      // 向量記憶檢索結果（啟用時優先使用語義檢索）
      vectorMemories,
      // 傳入天氣數據（用戶 + 角色）
      weatherInfo: weatherInfoToSend,
      charWeatherInfo: charWeatherInfoToSend,
      // 傳入附近地點（GPS 可用時）
      nearbyPlaces: nearbyPlacesToSend,
      // 傳入角色世界設定
      characterWorldSettings: charWorldSettings,
      // 傳入節日資訊
      holidayInfo: (() => {
        const todayHoliday = detectTodayHoliday();
        const upcomingHolidays = detectUpcomingHolidays();
        const lunarDateString = getLunarDateString(new Date());
        if (!todayHoliday && upcomingHolidays.length === 0 && !lunarDateString)
          return undefined;
        return {
          todayHoliday: todayHoliday
            ? {
                name: todayHoliday.name,
                greeting: todayHoliday.greeting,
                aiPrompt: todayHoliday.aiPrompt,
                suggestionAmount: todayHoliday.suggestionAmount,
              }
            : null,
          upcomingHolidays: upcomingHolidays.map((h) => ({
            name: h.name,
            greeting: h.greeting,
          })),
          lunarDateString,
        };
      })(),
      // 傳入勿擾模式狀態
      doNotDisturb: chatDoNotDisturb.value,
      // 傳入角色目前的狀態（{{charStatus}}）
      charStatus: charStatus.value?.text,
      charStatusUpdatedAt: charStatus.value?.updatedAt,
      // 角色暫時離開：標籤說明（能用時才有）與回來那一輪的說明
      ...charAwayCtl.promptOptions(),
      giftNudgeNote,
      // 噗文分享：可以留言的噗、可以傳的噗（{{plurkShareGuide}}）
      plurkShareGuide,
      charWallet: charWalletNote,
      // 文生圖：這次用哪個服務、prompt 怎麼寫、可以加 negative（{{picGuide}}）
      picGuide: buildPicGuide(settingsStore.novelAIImage, {
        styleRef: currentChatData.value?.metadata?.imageStyleRef,
        // 生圖時自動加上的外觀標籤（跟 useChatMedia 送出時用的同一份）
        appearanceTags: {
          character: getCharacterAppearanceTags(currentCharacter.value),
          user: getUserAppearanceTags(userStore.currentPersona),
          characterName: currentCharacter.value?.data?.name || props.characterName,
          userName: userStore.currentPersona?.name,
        },
        // 這一輪模型拿得到查 Danbooru 標籤、畫圖的工具（只有一對一聊天帶工具）
        tagLookup:
          toolsUsableThisTurn &&
          !!DANBOORU_TAGS_TOOL &&
          isToolAllowed(DANBOORU_TAGS_TOOL, true, char.toolPermissions),
        drawTool:
          toolsUsableThisTurn &&
          !!GENERATE_IMAGE_TOOL &&
          isToolAllowed(GENERATE_IMAGE_TOOL, true, char.toolPermissions),
        // 開了「模型看圖自己調整」：傳圖一律用工具試畫（調整過程顯示在工作紀錄卡片上）
        drawFirst: !!settingsStore.novelAIImage.selfReview,
      }),
      // 約會：邀請等回覆、約會中的地點／付錢／事件（插在聊天紀錄最後面）
      dateNote: await dateCtl.promptNote(),
      // 角色主動約出門的標籤說明：只在單人線上、沒有約會進行中時
      dateGuide:
        !isGroupChat.value && !chatFaceToFaceMode.value && !dateCtl.isActive.value ? DATE_REQUEST_GUIDE : "",
      // 傳入這個角色上一張紙條（{{charStickyNote}}）與 user 的心情（{{userMoodNote}}）
      charStickyNote: noteBoardContext.charStickyNote,
      userMoodNote: noteBoardContext.moodNote,
      userCalendar: userCalendarText,
      // 角色自己的待辦和行程（{{charPlanner}}；群聊不帶）
      charPlanner:
        isGroupChat.value || !currentChatId.value
          ? undefined
          : buildPlannerPromptText(
              charPlanner.value ?? { todos: [], plans: [] },
              chatToday(),
              effectivePersona.value?.name || "User",
            ),
      // 傳入表情包列表
      stickerList: stickerNames,
      // 傳入面對面模式狀態
      faceToFaceMode: chatFaceToFaceMode.value,
      // 傳入人稱模式狀態（thirdPersonMode 保留供舊邏輯相容）
      thirdPersonMode: chatCharNarrativePerson.value === "third",
      charNarrativePerson: chatCharNarrativePerson.value,
      userNarrativePerson: chatUserNarrativePerson.value,
      // 傳入感知現實時間狀態
      enableRealTimeAwareness: chatEnableRealTimeAwareness.value,
      // 傳入假時間覆蓋（非 real 模式時計算假時間）
      fakeTimeOverride:
        fakeTime.fakeTimeMode.value !== "real"
          ? fakeTime.getChatNow()
          : undefined,
      // 傳入假時間模式（用於決定是否注入 time-jump 提示詞）
      fakeTimeMode: fakeTime.fakeTimeMode.value,
      storyClockPaused: fakeTime.isStoryClockPaused.value,
      storyClockOpening: fakeTime.isStoryOpeningPending.value,
      storyClockOnlineNow: (() => {
        const t = fakeTime.getOpeningOnlineNow();
        return t === null ? undefined : new Date(t);
      })(),
      // 傳入 MiniMax TTS 語音合成狀態
      minimaxTTSEnabled: chatMinimaxTTSEnabled.value,
      // 傳入群聊模式狀態（多人卡 + 面對面 = 不使用群聯模式）
      groupChatMode:
        isGroupChat.value &&
        !(groupMetadata.value?.isMultiCharCard && chatFaceToFaceMode.value),
      roundTableSpeaker: roundTableTurn
        ? { characterId: roundTableTurn.speaker.characterId, name: roundTableTurn.speaker.name }
        : undefined,
      // 群聊用過骰子機器人才注入擲骰規則
      diceBotActive: isGroupChat.value && messages.value.some((m) => m.isDiceRoll),
      // 多人卡模式參數
      isMultiCharCard: groupMetadata.value?.isMultiCharCard || false,
      multiCharMembers: resolvedMultiCharMembers,
      // 普通群聊成員（多人卡模式不需要）
      groupMembers: resolvedGroupMembers
        ? resolvedGroupMembers.map((m) =>
            toPromptGroupMember(m, charactersStore.characters),
          )
        : undefined,
      groupName: isGroupChat.value ? groupMetadata.value?.groupName : undefined,
      removedGroupMembers: resolvedGroupMembers
        ? (groupMetadata.value?.removedMembers ?? []).map((m) => ({
            name: getGroupMemberDisplayName(m, charactersStore.characters),
            removedBy: m.removedBy,
          }))
        : undefined,
      socialPosts,
      // 傳入飲食記錄
      foodLogs: fitnessStore.mealLogs.length > 0
        ? formatFoodLogsForPrompt(fitnessStore.mealLogs, 3)
        : undefined,
      // 傳入書影記錄
      mediaLogs: userStore.mediaLogSettings.showInPrompt
        ? formatMediaLogsForPrompt(
            userStore.mediaLogs,
            userStore.mediaLogSettings.maxLogsInPrompt,
          )
        : undefined,
      // 傳入伴讀共讀記錄（從聊天訊息中提取最近的共讀記錄卡片）
      companionReadingLogs: (() => {
        const companionMsgs = messagesToUse.filter(
          (m) =>
            m.isGroupChatHistory &&
            m.groupChatHistoryData?.groupName?.startsWith("📖 共讀："),
        );
        if (companionMsgs.length === 0) return undefined;
        // 取最近 5 條共讀記錄，格式化為極簡格式
        const recent = companionMsgs.slice(-5);
        return recent
          .map((m) => {
            const data = m.groupChatHistoryData!;
            const bookName = data.groupName.replace("📖 共讀：", "");
            const dialog = data.messages
              .slice(-6) // 每輪取最後 6 條對話
              .map((msg) => `${msg.senderName}：${msg.content.slice(0, 80)}`)
              .join("\n");
            return `《${bookName}》\n${dialog}`;
          })
          .join("\n---\n");
      })(),
      // 傳入好感度配置和狀態
      affinityConfig: _affinityConfig.value ?? undefined,
      affinityState: _affinityState.value ?? undefined,
      // 傳入封鎖狀態（讓 AI 知道自己被封鎖）
      blockState: currentChatData.value?.blockState ?? undefined,
      // 傳入最近的音樂分享事件（讓 AI 知道歌曲和歌詞）
      // 搜尋最近 10 條訊息中的音樂分享（用戶可能在分享後又發了其他訊息）
      recentMusicShareEvent: (() => {
        const recent = [...messagesToUse].reverse().slice(0, 10);
        const musicMsg = recent.find((m) => m.isMusicShare && m.musicShareData);
        if (musicMsg?.musicShareData) {
          return {
            name: musicMsg.musicShareData.name,
            artist: musicMsg.musicShareData.artist,
            lyrics: musicMsg.musicShareData.lyrics,
          };
        }
        return undefined;
      })(),
      // 進行中通話狀態：告知 AI 目前是否有通話進行中
      // - 若當前聊天角色就是通話對象 → AI 收到「你正在和 user 通電話中」
      // - 若通話對象是別人 → 當前角色收到「user 目前正在通話中」（不洩漏對方身分）
      // - 群聊：一律以「user 忙線中」呈現，不提及對方是誰
      ongoingCallContext: (() => {
        const call = phoneCallStore.activeCall;
        if (!call || !phoneCallStore.isActive) return undefined;
        const isGroup = isGroupChat.value;
        const withCurrent = !isGroup && call.characterId === (props.characterId || "");
        return {
          withCurrentCharacter: withCurrent,
          durationSeconds: phoneCallStore.callDuration,
          isVideo: phoneCallStore.isVideoCallActive,
        };
      })(),
    });

    const promptResult = await builder.build();
    const chatHistoryBudget = promptResult.chatHistoryBudget;
    const isChatHistoryDroppedByBudget =
      !!chatHistoryBudget?.enabled &&
      chatHistoryBudget.sourceMessageCount > 0 &&
      chatHistoryBudget.includedMessageCount === 0;
    if (isChatHistoryDroppedByBudget && chatHistoryBudget) {
      const budgetMessage = [
        "聊天歷史沒有被送出：上下文預算不足。",
        `上下文長度 ${chatHistoryBudget.maxContextLength} - 固定提示 ${chatHistoryBudget.fixedPromptTokens} - 預留回覆 ${chatHistoryBudget.reservedResponseTokens} = 歷史可用 ${chatHistoryBudget.maxHistoryTokens}`,
        "請提高「上下文長度（符元數）」、降低「最大回覆長度」，或精簡角色卡/世界書/提示詞。",
      ].join("\n");
      console.warn("[ChatScreen] 聊天歷史因上下文預算不足被完全裁掉", {
        chatHistoryBudget,
      });
      notificationStore.notifySystem("聊天歷史未送出", budgetMessage);
    }

    const formatImageMessageAsText = (message: any) => ({
      role: message.role,
      content: describeImageForPrompt(message.content || "", message),
    });

    // 將消息轉換為 API 格式（處理圖片訊息）
    // PromptBuilder 只讓這一輪使用者訊息帶圖片資料（更早的已換成文字），
    // 這一輪傳了好幾張就全部送（最多 MAX_TURN_IMAGES 張、取最新的）；不只一張時先縮小，避免請求 body 過大（nginx 413 錯誤）
    // 「確認最終輸出」會在最後把這一輪的圖再帶一次：同一張只送一次（送後面那則），前面的換成文字
    const sendImageIndices = new Set<number>();
    const seenImageData = new Set<string>();
    for (let i = promptResult.messages.length - 1; i >= 0 && sendImageIndices.size < MAX_TURN_IMAGES; i--) {
      const msg = promptResult.messages[i] as any;
      if (msg.role !== "user" || !msg.imageData || !msg.imageMimeType) continue;
      if (seenImageData.has(msg.imageData)) continue;
      seenImageData.add(msg.imageData);
      sendImageIndices.add(i);
    }
    const shrinkTurnImages = sendImageIndices.size > 1;

    const apiMessages = [] as Array<any>;
    let sentTurnImageCount = 0;
    const promptDebugMessages: PromptDebugMessage[] = [];
    const stringifyDebugContent = (content: unknown): string =>
      typeof content === "string" ? content : JSON.stringify(content);
    const toPromptDebugMessage = (
      source: any,
      apiMessage: any,
    ): PromptDebugMessage => ({
      role: String(apiMessage.role),
      content: stringifyDebugContent(apiMessage.content),
      identifier:
        typeof source.identifier === "string" ? source.identifier : undefined,
      name: typeof source.name === "string" ? source.name : undefined,
    });
    if (isChatHistoryDroppedByBudget && chatHistoryBudget) {
      promptDebugMessages.push({
        role: "system",
        identifier: "chatHistoryBudgetWarning",
        name: "聊天歷史預算警告",
        content: [
          "[聊天歷史預算警告]",
          "聊天歷史模組已啟用，但本次沒有任何聊天歷史被送入 API。",
          `上下文長度：${chatHistoryBudget.maxContextLength}`,
          `固定提示詞/角色卡/世界書：${chatHistoryBudget.fixedPromptTokens}`,
          `最大回覆長度預留：${chatHistoryBudget.reservedResponseTokens}`,
          `聊天歷史可用預算：${chatHistoryBudget.maxHistoryTokens}`,
          `可用歷史訊息數：${chatHistoryBudget.sourceMessageCount}`,
          `實際送入歷史訊息數：${chatHistoryBudget.includedMessageCount}`,
        ].join("\n"),
      });
    }
    for (let index = 0; index < promptResult.messages.length; index++) {
      const m = promptResult.messages[index];
      const msgWithImage = m as any;
      if (msgWithImage.imageData && msgWithImage.imageMimeType) {
        if (sendImageIndices.has(index)) {
          // 這一輪用戶傳的圖：保留 base64 給 Vision API
          const resolvedImageBase64 = await resolveImageBase64(msgWithImage.imageData);
          if (resolvedImageBase64) {
            const image = shrinkTurnImages
              ? (await downscaleToolImages([{ mimeType: msgWithImage.imageMimeType, data: resolvedImageBase64 }]))[0]
              : { mimeType: msgWithImage.imageMimeType, data: resolvedImageBase64 };
            const apiMessage = createImageMessage(
              m.content,
              image.data,
              image.mimeType,
              "auto",
            );
            apiMessages.push(apiMessage);
            promptDebugMessages.push(toPromptDebugMessage(m, apiMessage));
            sentTurnImageCount += 1;
          } else {
            console.warn("[ChatScreen] 圖片訊息無法解析為可送出的 base64，已降級為文字描述", {
              messageId: msgWithImage.id,
              imageData: msgWithImage.imageData,
            });
            const apiMessage = formatImageMessageAsText(msgWithImage);
            apiMessages.push(apiMessage);
            promptDebugMessages.push(toPromptDebugMessage(m, apiMessage));
          }
          continue;
        }
        // 歷史圖片訊息：去掉 base64，用文字描述替代
        const apiMessage = formatImageMessageAsText(msgWithImage);
        apiMessages.push(apiMessage);
        promptDebugMessages.push(toPromptDebugMessage(m, apiMessage));
        continue;
      }
      // 普通文字訊息
      // 保留 identifier，供 Anthropic 原生緩存（方案B）將 system 內容分類為
      // 穩定塊(可緩存)/動態塊(時間/天氣/時區/節日，不緩存)。
      const apiMessage = {
        role: m.role,
        content: m.content,
        identifier: (m as { identifier?: string }).identifier,
      };
      apiMessages.push(apiMessage);
      promptDebugMessages.push(toPromptDebugMessage(m, apiMessage));
    }

    const client = new OpenAICompatibleClient(chatTaskConfig.api);

    // 1. 🎤 如果是語音訊息，替換最後一條用戶訊息為帶音頻的 API 訊息
    // 必須在附加其他 user 提示詞之前執行，以免替換錯訊息
    if (options?.audioApiMessage) {
      // 找到最後一條 user 訊息並替換為帶音頻的版本
      for (let i = apiMessages.length - 1; i >= 0; i--) {
        if (apiMessages[i].role === "user") {
          const apiMessage = options.audioApiMessage as any;
          apiMessages[i] = apiMessage;
          promptDebugMessages[i] = {
            ...promptDebugMessages[i],
            role: String(apiMessage.role),
            content: stringifyDebugContent(apiMessage.content),
          };
          break;
        }
      }
    }

    // 2. 收集所有需要附加的 user 提示詞
    const appendedUserPrompts: string[] = [];
    const activeCharName = char.nickname || char.data.name || props.characterName || "角色";
    const activeCharCardName = char.data.name || activeCharName;
    const activeUserName = effectivePersona.value?.name || "User";
    
    // 🎉 如果是節日觸發，附加節日提示詞（不存入聊天記錄）
    if (options?.holidayTriggerPrompt) {
      appendedUserPrompts.push(options.holidayTriggerPrompt);
    }

    // 📞 如果是來電後反應，附加 postCallPrompt（不存入聊天記錄）
    if (options?.postCallPrompt) {
      appendedUserPrompts.push(options.postCallPrompt);
    }

    // 🖼️ 這一輪送了圖、還沒有備註：請模型順手寫 <pic-note>，之後的回合用它代替重送圖片
    // 好幾張時照順序一張寫一個（全部都有備註就不用寫）
    const askTurnImageNote =
      sentTurnImageCount > 0 &&
      sentTurnImageCount === turnImageMessages.length &&
      turnImageMessages.some((m) => !m.imageNote);
    if (askTurnImageNote) {
      appendedUserPrompts.push(buildPicNoteInstruction(activeUserName, turnImageMessages.length));
    }

    // 🖼️ 角色上一輪畫的圖：歷史裡只有提示詞文字，這裡把成品縮小後附給模型看一次
    const ownImageParts: Array<{ type: "image_url"; image_url: { url: string; detail: "auto" } }> = [];
    const ownImagesShown: Message[] = [];
    for (const m of ownImageMessages) {
      const base64 = await resolveImageBase64(m.imageData);
      if (!base64 || !m.imageMimeType) continue;
      const [image] = await downscaleToolImages([{ mimeType: m.imageMimeType, data: base64 }]);
      ownImageParts.push({
        type: "image_url",
        image_url: { url: `data:${image.mimeType};base64,${image.data}`, detail: "auto" },
      });
      ownImagesShown.push(m);
    }
    if (ownImageParts.length > 0) {
      // 使用者這一輪也傳了圖要寫備註時，<pic-note> 留給那張
      const lastOwn = ownImagesShown[ownImagesShown.length - 1];
      const askOwnNote = !askTurnImageNote && !lastOwn.imageNote;
      if (askOwnNote) ownImageNoteTarget = lastOwn;
      appendedUserPrompts.push(
        buildOwnImagesInstruction(ownImageParts.length, { askNote: askOwnNote, userName: activeUserName }),
      );
    }

    // 🎨 上一輪的試畫紀錄：使用者說「#2 比較接近」時角色才知道是哪張
    if (prevDrawSession) {
      appendedUserPrompts.push(describeDrawSessionForPrompt(prevDrawSession, activeUserName));
    }

    // 👉 群聊點名：這一輪使用者訊息 @ 了誰，就要求被 @ 的角色先回覆（不存入聊天記錄）
    if (isGroupChat.value) {
      const turnTexts: string[] = [];
      for (let i = messagesToUse.length - 1; i >= 0; i--) {
        const m = messagesToUse[i];
        if (m.role === "ai") break;
        if (m.role === "user") turnTexts.unshift(m.content);
      }
      const mentioned = findMentionedNames(
        turnTexts.join("\n"),
        mentionCandidates.value.map((c) => c.name),
      );
      if (mentioned.length > 0 && !roundTableTurn) {
        appendedUserPrompts.push(
          buildMentionInstruction(mentioned, activeUserName, !useGroupChatMode.value),
        );
      }
    }

    // 🪑 圓桌：這一輪只由一位成員發言
    if (roundTableTurn) {
      appendedUserPrompts.push(
        buildRoundTableInstruction(
          roundTableTurn.speaker.name,
          roundTableTurn.otherNames,
          activeUserName,
          {
            style: roundTableTurn.style,
            independent: roundTableTurn.hideSameRound,
            whisper: roundTableTurn.whisper,
            stance: roundTableTurn.speaker.stance,
            assignment: roundTableTurn.speaker.assignment,
            earlierReplies: roundTableTurn.hideSameRound
              ? []
              : messages.value
                  .filter((m) => roundTableTurn.sameRoundIds.has(m.id) && m.role === "ai")
                  .map((m) => ({ speaker: m.senderCharacterName || "成員", content: m.content || "" })),
          },
        ),
      );
    }

    // 🎭 當小劇場指令是最後一條時，補一條隱藏催促消息
    if (options?.theaterNudge) {
      appendedUserPrompts.push(
        [
          "[小劇場角色鎖定]",
          `目前角色是「${activeCharName}」（角色卡名稱：${activeCharCardName}），使用者是「${activeUserName}」。`,
          `請嚴格沿用「${activeCharName}」的角色卡、性格、語氣、權力關係、聊天記憶與目前小劇場上下文。`,
          `不得改用其他角色、示例角色、模板角色或「測試小精靈」；不得把基拉祈/雪拉比當成正在對話的角色。`,
          "請根據上述場景指令，以目前角色身份繼續扮演。",
        ].join("\n"),
      );
      // 📱 小手機劇本格式：要求 AI 把每一句台詞用 <msg name="..."> 包起來，
      // name 屬性用字面字串 {{user}} / {{char}} 作分邊標記（含雙大括號），
      // 前端會根據 name 屬性把氣泡分到左右兩側。只在小劇場路徑使用，不影響日常聊天。
      if (options.theaterPhoneScript) {
        appendedUserPrompts.push(
          [
            "[小手機劇本格式｜強制規則]",
            "1. 整個劇本只能輸出 <msg name=\"...\">…</msg>，<msg> 之外不可有任何文字（不要正文、敘述、狀態欄、旁白、解說、開場白）。",
            "2. name 屬性只能填這兩種固定字串之一（請逐字輸出，包含雙大括號）：",
            "   - 用戶發言用 name=\"{{user}}\"",
            "   - 角色發言用 name=\"{{char}}\"",
            "   注意：不要把 {{user}} / {{char}} 替換成實際名字，要保留雙大括號字面字串輸出。",
            "3. 不允許省略 name 屬性，每一條 <msg> 都必須帶 name=\"{{user}}\" 或 name=\"{{char}}\"。",
            "4. <msg> 內容只放該句台詞本身，不要再寫「user:」「char:」之類的前綴。",
            "5. 一個 <msg> 只放一句短台詞，模仿真實手機聊天節奏；想連發就拆成多個 <msg>。",
            "6. 表情包用 `<sticker name=\"描述\" />`、貼圖、語氣詞都正常使用，但同樣放在 <msg> 內。",
            "範例（請完全照這個格式輸出）：",
            "<msg name=\"{{user}}\">別生氣</msg><msg name=\"{{user}}\">我真的知道錯了</msg><msg name=\"{{char}}\">你只會說這一句嗎？</msg><msg name=\"{{user}}\">那我還能說什麼…</msg><msg name=\"{{char}}\">哄我。</msg>",
            "再次提醒：每一個 <msg> 都必須帶 name=\"{{user}}\" 或 name=\"{{char}}\" 屬性，違反此規則的訊息會被視為格式錯誤。",
          ].join("\n"),
        );
      }
    }

    if (appendedUserPrompts.length > 0) {
      const combinedPrompt = appendedUserPrompts.join("\n\n");
      
      // 尋找結尾的 assistant prefill 訊息（例如 <think>）
      // 我們希望附加的 user 訊息放在最後一個 user 訊息之後，且在 prefill 之前
      let insertIndex = apiMessages.length;
      while (insertIndex > 0 && apiMessages[insertIndex - 1].role === "assistant") {
        insertIndex--;
      }
      
      apiMessages.splice(insertIndex, 0, {
        role: "user",
        content: ownImageParts.length
          ? [{ type: "text", text: combinedPrompt }, ...ownImageParts]
          : combinedPrompt,
      });
      promptDebugMessages.splice(insertIndex, 0, {
        role: "user",
        content: ownImageParts.length
          ? `${combinedPrompt}\n\n[附圖 ${ownImageParts.length} 張：上一輪畫的圖]`
          : combinedPrompt,
        identifier: "appendedUserPrompt",
        name: "附加提示詞",
      });
    }

    // 創建 AI 訊息佔位符（用於流式輸出）
    const aiMessage: Message = {
      id: `msg_${Date.now()}`,
      role: "ai",
      content: "",
      timestamp: Date.now(),
      isStreaming: true,
      turnId: generationTurnId || undefined,
      ...roundTableSenderFields(roundTableTurn),
    };
    messages.value.push(aiMessage);
    scrollToBottom();

    if (useWindow) {
      // 傳入提示詞內容（用於調試面板查看/隱藏）
      streamingWindow.setPromptContent(
        promptDebugMessages,
        streamingWindowOwnerId,
      );
    }

    const chatSettings = {
      maxContextLength: chatTaskConfig.generation.maxContextLength || 200000,
      maxResponseLength: chatTaskConfig.generation.maxTokens || 200000,
      temperature: chatTaskConfig.generation.temperature,
      topP: chatTaskConfig.generation.topP,
      frequencyPenalty: chatTaskConfig.generation.frequencyPenalty ?? 0,
      presencePenalty: chatTaskConfig.generation.presencePenalty ?? 0,
      repetitionPenalty: 1,
      stopSequences: [],
      streaming: isStreamingEnabled,
      useStreamingWindow: useWindow,
      ...pickGenerationToggles(chatTaskConfig.generation),
    };

    const getApiMessageTextLength = (message: any): number => {
      if (typeof message?.content === "string") return message.content.length;
      if (Array.isArray(message?.content)) {
        return message.content
          .filter((part: any) => part?.type === "text")
          .map((part: any) => String(part.text || ""))
          .join("\n")
          .length;
      }
      return 0;
    };
    const promptDebugByIndex = new Map<number, PromptDebugMessage>();
    promptDebugMessages.forEach((message, index) => promptDebugByIndex.set(index, message));
    let generationDiagnostics: GenerationDiagnostics = {
      model: chatTaskConfig.api.model,
      stream: isStreamingEnabled,
      maxTokens: chatSettings.maxResponseLength,
      requestMessageCount: apiMessages.length,
      requestRoles: apiMessages.map((message) => String(message.role)),
      lastMessages: apiMessages.slice(-8).map((message, offset) => ({
        index: apiMessages.length - Math.min(apiMessages.length, 8) + offset,
        role: String(message.role),
        contentLength: getApiMessageTextLength(message),
        contentType: Array.isArray(message.content) ? "multipart" : typeof message.content === "string" ? "text" : "unknown",
      })),
      promptDiagnostics: {
        faceToFaceMode: chatFaceToFaceMode.value,
        groupChatMode: isGroupChat.value,
        promptMessageCount: promptResult.messages.length,
        promptDebugMessageCount: promptDebugMessages.length,
        promptModules: promptDebugMessages
          .filter((message) => message.name || message.identifier)
          .map((message) => ({
            role: message.role,
            identifier: message.identifier,
            name: message.name,
            contentLength: message.content.length,
          })),
        chatHistoryBudget,
      },
      chatDiagnostics: {
        chatId: props.chatId,
        sourceMessageCount: messages.value.length,
        eligibleMessageCount: eligibleMessages.length,
        messagesToUseCount: messagesToUse.length,
        turnsToUseCount: actualTurnsToSend,
        actualMode,
        actualCount,
        summariesCount: summariesToSend.length,
        summariesTotalLength: summariesToSend.reduce((sum, item) => sum + item.content.length, 0),
        eventsCount: eventsToSend.length,
        eventsTotalLength: eventsToSend.reduce((sum, item) => sum + item.content.length, 0),
        vectorMemoriesCount: vectorMemories?.length ?? 0,
        vectorMemoriesTotalLength: vectorMemories?.reduce((sum, item) => sum + item.content.length, 0) ?? 0,
        lastUiMessages: messagesToUse.slice(-10).map((message) => ({
          role: message.role,
          contentLength: message.content?.length ?? 0,
          isSystem: message.role === "system",
          isTimetravel: !!message.isTimetravel,
          sentWhileBlocked: !!message.sentWhileBlocked,
          sentWhileAway: message.sentWhileAway,
          hasReplyTo: !!message.replyTo,
          timestamp: message.timestamp,
        })),
      },
      rawResponseMeta: {
        preApiLastDebugMessages: apiMessages.slice(-8).map((message, offset) => {
          const index = apiMessages.length - Math.min(apiMessages.length, 8) + offset;
          const debug = promptDebugByIndex.get(index);
          return {
            index,
            role: String(message.role),
            identifier: debug?.identifier,
            name: debug?.name,
            contentLength: getApiMessageTextLength(message),
          };
        }),
      },
    };
    if (useWindow) {
      streamingWindow.setDiagnostics(generationDiagnostics, streamingWindowOwnerId);
    }

    const runContaminationDiagnostics = async (triggerReason: string) => {
      const startedAt = Date.now();
      const pairedMessages = apiMessages.map((message, index) => ({
        message,
        index,
        debug: promptDebugByIndex.get(index) ?? promptDebugMessages[index],
      }));
      const moduleMatches = (debug: PromptDebugMessage | undefined, marker: string) =>
        !!debug?.identifier?.includes(marker);
      const isChatHistoryModule = (debug: PromptDebugMessage | undefined) =>
        moduleMatches(debug, "chatMessage") ||
        moduleMatches(debug, "chatHistoryOpenTag") ||
        moduleMatches(debug, "chatHistoryCloseTag");
      const removedModulesFor = (removed: typeof pairedMessages) =>
        removed.slice(0, 30).map(({ message, index, debug }) => ({
          index,
          role: String(message.role),
          identifier: debug?.identifier,
          name: debug?.name,
          contentLength: debug?.content.length ?? getApiMessageTextLength(message),
        }));
      const probeSettings = {
        ...chatSettings,
        maxResponseLength: Math.min(96, Math.max(16, chatSettings.maxResponseLength || 96)),
        streaming: false,
        useStreamingWindow: false,
      };
      const variants: Array<{
        id: string;
        label: string;
        keep: (item: typeof pairedMessages[number]) => boolean;
      }> = [
        {
          id: "remove_chat_history",
          label: "移除聊天歷史",
          keep: (item) => !isChatHistoryModule(item.debug),
        },
        {
          id: "remove_events_context",
          label: "移除重要事件/時間/天氣/世界上下文包",
          keep: (item) => !moduleMatches(item.debug, "f2fImportantEvents"),
        },
        {
          id: "remove_userinfo_summaries",
          label: "移除用戶/角色/總結大包",
          keep: (item) =>
            !moduleMatches(item.debug, "f2fUserInfo") &&
            !moduleMatches(item.debug, "f2fSummaries") &&
            !moduleMatches(item.debug, "f2fCharDescription"),
        },
        {
          id: "remove_custom_modules",
          label: "移除自訂提示詞模組",
          keep: (item) => !moduleMatches(item.debug, "f2f_custom_"),
        },
        {
          id: "remove_tail_format",
          label: "移除尾端思考/格式規則",
          keep: (item) =>
            !moduleMatches(item.debug, "f2fThinkingGuide") &&
            !moduleMatches(item.debug, "f2fFormatRules") &&
            !moduleMatches(item.debug, "f2fExampleScript"),
        },
        {
          id: "minimal_shared_prompt",
          label: "最小共享提示詞（移除動態/歷史/自訂）",
          keep: (item) =>
            !isChatHistoryModule(item.debug) &&
            !moduleMatches(item.debug, "f2fImportantEvents") &&
            !moduleMatches(item.debug, "f2fUserInfo") &&
            !moduleMatches(item.debug, "f2fSummaries") &&
            !moduleMatches(item.debug, "f2fCharDescription") &&
            !moduleMatches(item.debug, "f2f_custom_"),
        },
      ];
      let apiEndpointHost: string | undefined;
      try {
        apiEndpointHost = new URL(chatTaskConfig.api.endpoint).host;
      } catch {
        apiEndpointHost = chatTaskConfig.api.endpoint;
      }
      generationDiagnostics.contaminationDiagnostics = {
        triggered: true,
        triggerReason,
        startedAt,
        baselineFinishReason: generationDiagnostics.rawFinishReason || generationDiagnostics.finishReason,
        results: [],
      };
      generationDiagnostics.rawResponseMeta = {
        ...(typeof generationDiagnostics.rawResponseMeta === "object" && generationDiagnostics.rawResponseMeta !== null
          ? generationDiagnostics.rawResponseMeta
          : {}),
        contaminationProbeEndpointHost: apiEndpointHost,
        contaminationProbeModel: chatTaskConfig.api.model,
      };
      if (useWindow) streamingWindow.setDiagnostics(generationDiagnostics, streamingWindowOwnerId);

      for (const variant of variants) {
        if (controller.signal.aborted) break;
        const kept = pairedMessages.filter(variant.keep);
        const removed = pairedMessages.filter((item) => !variant.keep(item));
        const baseResult: GenerationContaminationProbeResult = {
          id: variant.id,
          label: variant.label,
          status: removed.length === 0 || kept.length === pairedMessages.length ? "skipped" : "empty",
          messageCount: kept.length,
          removedMessageCount: removed.length,
          requestRoles: kept.map((item) => item.message.role),
          removedModules: removedModulesFor(removed),
        };
        if (baseResult.status === "skipped") {
          generationDiagnostics.contaminationDiagnostics.results.push(baseResult);
          if (useWindow) streamingWindow.setDiagnostics(generationDiagnostics, streamingWindowOwnerId);
          continue;
        }
        const probeStartedAt = Date.now();
        try {
          const result = await client.generate({
            messages: kept.map((item) => item.message) as APIMessage[],
            settings: probeSettings,
            apiSettings: chatTaskConfig.api,
            lastPromptRoleOverride: chatTaskConfig.api.lastPromptRoleOverride ?? "none",
            signal: controller.signal,
            adjustLastMessageRole: true,
          });
          const finishReason = result.rawFinishReason || result.finishReason || result.stopReason;
          const contentLength = result.content?.length ?? 0;
          const status =
            finishReason === "content_filter" ||
            finishReason === "safety" ||
            finishReason === "prohibited_content" ||
            finishReason === "blocklist"
              ? "filtered"
              : contentLength > 0
                ? "ok"
                : "empty";
          generationDiagnostics.contaminationDiagnostics.results.push({
            ...baseResult,
            status,
            rawFinishReason: result.rawFinishReason,
            finishReason: result.finishReason || result.stopReason,
            contentLength,
            promptTokens: result.tokenCount?.prompt,
            completionTokens: result.tokenCount?.completion,
            totalTokens: result.tokenCount?.total,
            requestBodyBytes: result.diagnostics?.requestBodyBytes,
            durationMs: Date.now() - probeStartedAt,
          });
        } catch (error) {
          if (controller.signal.aborted) break;
          generationDiagnostics.contaminationDiagnostics.results.push({
            ...baseResult,
            status: "error",
            durationMs: Date.now() - probeStartedAt,
            error: error instanceof Error ? error.message : String(error),
          });
        }
        if (useWindow) streamingWindow.setDiagnostics(generationDiagnostics, streamingWindowOwnerId);
      }

      generationDiagnostics.contaminationDiagnostics.completedAt = Date.now();
      console.warn("[ChatScreen] 污染定位診斷", generationDiagnostics.contaminationDiagnostics);
      if (useWindow) streamingWindow.setDiagnostics(generationDiagnostics, streamingWindowOwnerId);
    };

    let fullContent = "";

    // 圓桌輪次一律本機生成：遠端任務只認一組 API
    if (settingsStore.backgroundGenerationEnabled && !roundTableTurn) {
      const lastMessageHash = hashString(JSON.stringify({ chatId: currentChatId.value, messages: apiMessages }));
      const deviceId = await selfHostedSyncStore.ensureDeviceId();
      // 取得雲端推送 userId（與 Web Push 訂閱同一套 ID），讓 HF 完成時能在關閉瀏覽器後仍推送
      let cloudPushUserId: string | undefined;
      try {
        const { getPushUserId } = await import("@/services/CloudPushService");
        cloudPushUserId = await getPushUserId();
      } catch (error) {
        console.warn("[ChatScreen] 取得雲端推送 userId 失敗，HF 後台生成將不發送離線推送", error);
      }
      const remoteRequest: StartGenerationRequest = {
        deviceId,
        chatId: currentChatId.value,
        taskType: "chat",
        endpoint: normalizeRemoteGenerationEndpoint(chatTaskConfig.api.endpoint),
        model: chatTaskConfig.api.model,
        messages: apiMessages as APIMessage[],
        params: createRemoteGenerationParams(chatSettings),
        apiKey: chatTaskConfig.api.apiKey,
        lastMessageHash,
        cloudPushUserId,
        cloudPushCharacterName:
          currentCharacter.value?.data?.name || props.characterName || "角色",
        cloudPushCharacterId: props.characterId || currentCharacter.value?.id,
      };
      // access token 一小時就過期：過期時先刷新再送，不然 App 開久了會 401
      const remoteResult = await selfHostedSyncStore.runSyncActionWithRetry(() =>
        selfHostedSyncStore.createClient().startRemoteGeneration(remoteRequest),
      );

      remoteGenerationStarted = true;
      markRemoteChatGenerationTask(remoteResult.taskId, lastMessageHash);
      bgGenerationPoller.watchTask({
        taskId: remoteResult.taskId,
        chatId: currentChatId.value,
        lastMessageHash,
      });
      // 不顯示佔位氣泡，只用系統通知告知；移除先前 push 的串流佔位訊息
      const placeholderIdx = messages.value.findIndex((m) => m.id === aiMessage.id);
      if (placeholderIdx !== -1) {
        messages.value.splice(placeholderIdx, 1);
      }
      await saveChatImmediate();
      notificationStore.notifySystem(
        "HF 後台生成已開始",
        "你可以切換頁面、鎖屏或關閉瀏覽器；結果完成後會自動取回並寫入目前聊天。",
      );
      return;
    }

    {
      // ===== 取得完整回覆（流式 / 非流式皆支援，解析邏輯統一在拿到完整內容後執行） =====
      let toolDecisionWaiter: Promise<"approve" | "reject" | null> | null = null;
      let resolveToolDecision: ((decision: "approve" | "reject" | null) => void) | null = null;
      // 這一輪的工具：內建＋角色可用的 MCP；工具狀態列從這一輪重新開始
      liveToolActivity.value = [];
      liveDrawSession.value = null;
      const toolActivityChatId = currentChatId.value;
      const chatTools = !isGroupChat.value ? await buildChatTools(char.toolPermissions) : undefined;
      const updateToolActivity = (entry: LiveToolActivity) => {
        if (currentChatId.value !== toolActivityChatId) return;
        liveToolActivity.value = upsertLiveActivity(liveToolActivity.value, entry);
      };
      // 畫圖、看圖、查繪師這類工具記進調畫風工作紀錄，不放一般的工具膠囊
      const isSameToolChat = () => currentChatId.value === toolActivityChatId;
      imageToolSession = createImageToolService(aiMessage.id, generationTurnId || undefined, prevDrawSession, isSameToolChat);
      const generationResult = await runChatGenerationRequest({
        client,
        messages: apiMessages,
        settings: chatSettings,
        apiSettings: chatTaskConfig.api,
        signal: controller.signal,
        streaming: isStreamingEnabled,
        initialDiagnostics: generationDiagnostics,
        onContentUpdate: updateChatGenerationContent,
        onToken: (token, tokenFullContent) => {
          if (useWindow) {
            streamingWindow.appendToken(token, streamingWindowOwnerId);
            return;
          }
          const msgIndex = messages.value.findIndex(
            (m) => m.id === aiMessage.id,
          );
          if (msgIndex !== -1) {
            messages.value[msgIndex].content = tokenFullContent;
          }
          scrollToBottom();
        },
        tools: chatTools,
        // 用畫圖工具試畫、看圖、改提示詞要好幾輪
        // 用試畫工具看圖、查繪師、試畫、改提示詞、選圖要好幾輪
        maxToolRounds: chatTools?.some((tool) => tool.name === GENERATE_IMAGE_TOOL_NAME)
          ? TOOL_DRAWS_PER_REPLY + 6
          : undefined,
        // 試畫時模型常在呼叫工具那幾輪寫一大段分析；最後沒寫回覆就再請它寫，不拿分析當回覆
        nudgeEmptyReplyAfter: [GENERATE_IMAGE_TOOL_NAME, CHOOSE_IMAGE_TOOL_NAME],
        toolProtocol: chatTaskConfig.api.toolProtocol,
        promptPostProcessing: chatTaskConfig.api.promptPostProcessing,
        characterId: char.id,
        chatId: currentChatId.value || undefined,
        toolPermissions: char.toolPermissions,
        globalToolsEnabled: chatTaskConfig.api.toolsEnabled,
        antiTruncation: settingsStore.antiTruncation ? { onWarning: (message: string) => showToast(message) } : undefined,
        toolContext: {
          locationCity: char.worldSettings?.location,
          userCity: weatherStore.locationName || undefined,
          timezone: char.worldSettings?.timezone,
          characterName: char.nickname || char.data.name || props.characterName,
          characterAvatar: char.avatar,
          // 內建工具用的服務：行事曆、記憶、音樂、桌布、天氣、來電（型別見 toolServices.ts）
          // 試畫、選定試畫、看聊天裡的圖：選定的圖插在這次回覆的文字前面
          image: imageToolSession,
          ...createAppToolServices({
            chatId: toolActivityChatId || props.chatId || "",
            characterId: char.id,
            vectorMemoryEnabled: settingsStore.vectorMemoryEnabled,
            vectorThreshold: chatSummarySettings.value.vectorThreshold ?? 0.3,
            musicStore,
            themeStore,
            onCalendarEventCreated: (data, eventId) =>
              announceCalendarEvent(
                data,
                char.nickname || char.data.name || props.characterName || "角色",
                currentChatId.value === toolActivityChatId,
                { eventId, turnId: generationTurnId },
              ),
            isInCallWithCharacter: () =>
              phoneCallStore.isActive && phoneCallStore.activeCall?.characterId === char.id,
          }),
        },
        onToolCallStart: (call, tool) => {
          const drawStep = isDrawSessionTool(call.name) ? stepFromToolCall(call) : null;
          if (drawStep) {
            if (isSameToolChat()) patchLiveDrawSession(drawStep);
          } else {
            updateToolActivity({ id: call.id, toolName: call.name, label: tool.displayName ?? call.name, status: "running", at: Date.now() });
          }
          scrollToBottom();
        },
        onToolCallEnd: (call, tool, result) => {
          const drawStep = liveDrawSession.value?.steps.find((step) => step.id === call.id);
          if (drawStep) {
            if (!isSameToolChat()) return;
            const failed = !result.ok || result.rejected;
            patchLiveDrawSession({
              id: call.id,
              status: failed ? "error" : "success",
              detail: failed
                ? (result.error || result.content || "失敗").slice(0, 200)
                : summarizeStepResult(drawStep.kind, result.content),
            });
            return;
          }
          updateToolActivity({ id: call.id, toolName: call.name, label: tool?.displayName ?? call.name, at: Date.now(), ...summarizeToolResult(result) });
        },
        onConfirmationRequired: (pending) => {
          updateToolActivity({ id: pending.toolCall.id, toolName: pending.toolCall.name, label: pending.tool.displayName ?? pending.toolCall.name, status: "awaiting_confirmation", at: Date.now() });
          pendingToolConfirmation.value = pending;
          toolDecisionWaiter = new Promise((resolve) => { resolveToolDecision = resolve; });
          activeToolDecision = resolveToolDecision;
        },
      });
      let resolvedGenerationResult = generationResult;
      while (resolvedGenerationResult.confirmationRequired) {
        const decision = toolDecisionWaiter ? await toolDecisionWaiter : null;
        pendingToolConfirmation.value = null;
        activeToolDecision = null;
        if (!decision || controller.signal.aborted) throw new DOMException("Generation aborted", "AbortError");
        resolvedGenerationResult = await resolvedGenerationResult.resolveToolConfirmation!(decision);
        toolDecisionWaiter = null;
        resolveToolDecision = null;
      }
      // 調畫風：沒選圖就貼最後一張試畫，工作紀錄掛到那張圖上
      if (imageToolSession) {
        const session = imageToolSession;
        imageToolSession = undefined;
        await settleDrawSession(session);
      }
      fullContent = resolvedGenerationResult.content;
      generationDiagnostics = resolvedGenerationResult.diagnostics;

      if (useWindow && resolvedGenerationResult.tokenUsage) {
        streamingWindow.setUsage(resolvedGenerationResult.tokenUsage, streamingWindowOwnerId);
      }
      if (roundTableTurn) {
        recordRoundTableUsage(roundTableTurn.speaker.characterId, resolvedGenerationResult.tokenUsage);
      }

      // 串流本身已結束（所有 token 已收到），立刻把窗口標為完成，
      // 讓「停止」按鈕 / spinner 停下來。後續的逐條氣泡渲染延遲（每條依字數 0.8～3 秒）
      // 是純 UX 修飾、與 API 生成無關，不應該繼續顯示 streaming 狀態。
      // setComplete 冪等，後面失敗/正常路徑仍會再呼叫一次（無副作用）。
      if (useWindow) {
        streamingWindow.setComplete(streamingWindowOwnerId);
      }
      console.log("[ChatScreen][render] stream 結束，setComplete 已呼叫，準備進入訊息解析/渲染");

      // 直接處理完整回覆（套用角色 regex_scripts AI_OUTPUT）
      // 只有在視窗緩衝區仍屬於本輪生成時才拿它補內容；否則它可能裝著
      // 另一個並發聊天的 token，會造成兩個聊天出現一樣的回覆。
      const ownedWindowContent = useWindow
        ? streamingWindow.getOwnedContent(streamingWindowOwnerId)
        : "";
      const rawFullContent =
        ownedWindowContent && ownedWindowContent.length > fullContent.length
          ? ownedWindowContent
          : fullContent;
      fullContent = rawFullContent;
      // 圖片備註只存進那則圖片訊息，不進聊天內容
      const { content: picStrippedContent, notes: picNotes } = extractPicNotes(
        processAiOutputTemplate(applyAIOutputRegex(fullContent)),
      );
      // 多人卡面對面是小說式一整段：<dice> 先從正文抽出來（群聊解析器自己會處理）
      const { content: finalContent, requests: diceRequests } =
        isGroupChat.value && !useGroupChatParser.value
          ? extractDiceTags(picStrippedContent)
          : { content: picStrippedContent, requests: [] as DiceTagRequest[] };
      pendingDiceRequests = diceRequests;
      // 備註寫回圖片：角色上一輪畫的那張，或這一輪使用者傳的（照順序一張一個）
      const picNoteTargets = (ownImageNoteTarget ? [ownImageNoteTarget] : turnImageMessages)
        .map((target) => messages.value.find((m) => m.id === target.id))
        .filter((m): m is Message => !!m);
      assignPicNotes(picNoteTargets, ownImageNoteTarget ? picNotes.slice(-1) : picNotes);
      latestFinalContent = finalContent;
      generationDiagnostics.apiContentLength = fullContent.length;
      generationDiagnostics.finalContentLength = finalContent.length;
      generationDiagnostics.parsingDiagnostics = {
        rawLength: fullContent.length,
        afterTemplateLength: finalContent.length,
        isEmpty: !finalContent || !finalContent.trim(),
      };
      if (useWindow) streamingWindow.setDiagnostics(generationDiagnostics, streamingWindowOwnerId);
      if (generationDiagnostics.networkInterruption) {
        console.warn("[ChatScreen] 串流中途斷線，保留已收到的內容", generationDiagnostics.networkInterruption);
        showToast("連線中途斷了，已保留收到的回覆（可能不完整）");
      }
      const msgIndex = messages.value.findIndex((m) => m.id === aiMessage.id);

      // 空回應檢測：若是使用者主動停止，直接移除佔位氣泡
      if (!finalContent || !finalContent.trim()) {
        if (controller.signal.aborted) {
          if (msgIndex !== -1) {
            messages.value.splice(msgIndex, 1);
          }
          if (useWindow) {
            streamingWindow.setComplete(streamingWindowOwnerId);
          }
          await saveChatImmediate();
          return;
        }

        const shouldRunContaminationDiagnostics =
          !generationDiagnostics.contaminationDiagnostics &&
          (generationDiagnostics.finishReason === "content_filter" ||
            generationDiagnostics.rawFinishReason === "content_filter" ||
            generationDiagnostics.finishReason === "safety" ||
            generationDiagnostics.rawFinishReason === "safety" ||
            generationDiagnostics.apiContentLength === 0);
        if (shouldRunContaminationDiagnostics) {
          if (msgIndex !== -1) {
            messages.value[msgIndex].content =
              "[空回應] API 返回了空內容，正在執行污染定位診斷...";
            messages.value[msgIndex].isStreaming = false;
          }
          await runContaminationDiagnostics(
            generationDiagnostics.rawFinishReason || generationDiagnostics.finishReason || "empty_response",
          );
        }

        if (msgIndex !== -1) {
          const _d = generationDiagnostics;
          const _diagParts: string[] = [];
          if (_d.rawFinishReason) _diagParts.push(`結束原因: ${_d.rawFinishReason}`);
          else if (_d.finishReason && _d.finishReason !== "stop") _diagParts.push(`結束原因: ${_d.finishReason}`);
          if (typeof _d.apiContentLength === "number") _diagParts.push(`API 原始長度: ${_d.apiContentLength}`);
          if (_d.requestRoles?.length) _diagParts.push(`最後 roles: ${_d.requestRoles.slice(-6).join(" > ")}`);
          if (_d.roleAdjustments?.length) {
            _diagParts.push(`role 轉換: ${(_d.roleAdjustments as Array<{reason:string;before:string;after:string}>).map((r) => `${r.reason}:${r.before}->${r.after}`).join("; ")}`);
          }
          if (_d.promptFeedback) _diagParts.push(`promptFeedback: ${JSON.stringify(_d.promptFeedback)}`);
          if (_d.safetyRatings) _diagParts.push(`safetyRatings: ${JSON.stringify(_d.safetyRatings)}`);
          if (typeof _d.chunkCount === "number") _diagParts.push(`chunks: ${_d.chunkCount}, bytes: ${_d.totalBytes ?? 0}`);
          const _probeResults = _d.contaminationDiagnostics?.results
            ?.filter((result) => result.status !== "skipped")
            .map((result) => `${result.label}: ${result.status}${result.rawFinishReason ? `(${result.rawFinishReason})` : ""}`);
          if (_probeResults?.length) _diagParts.push(`污染探針: ${_probeResults.join(" / ")}`);
          const _diagStr = _diagParts.length > 0 ? "\n診斷: " + _diagParts.join(" | ") : "";
          console.warn("[ChatScreen] 空回應診斷", generationDiagnostics);
          messages.value[msgIndex].content =
            "[空回應] API 返回了空內容" + _diagStr + "\n要回報的話：設定 → 開發者選項 → 複製診斷報告，貼給開發者。";
          messages.value[msgIndex].isStreaming = false;
        }
      } else {
        let charAwayTags: Parameters<typeof charAwayCtl.afterReply>[0];
        // 群聊/多人卡模式：使用群聊解析器
        if (useGroupChatParser.value) {
          console.log("[ChatScreen][render] 進入群聊解析器路徑");
          const parsed = parseGroupChatResponse(finalContent, { disabledRegexIds: chatDisabledRegexIds.value });
          console.log("[ChatScreen][render] parseGroupChatResponse 完成", { count: parsed.messages.length });
          if (roundTableTurn) {
            const speakerId = roundTableTurn.speaker.characterId;
            parsed.messages = pickRoundTableMessages(
              parsed.messages,
              (name) => resolveGroupMemberByName(name).characterId === speakerId,
              roundTableTurn.speaker.name,
            );
          }

          // 移除原始的佔位訊息
          if (msgIndex !== -1) {
            messages.value.splice(msgIndex, 1);
          }

          // 群聊逐條顯示節奏：有多條訊息時，每條依自己的字數延遲
          const _totalGc = parsed.messages.length;
          let _shownGc = 0;
          const _gcDelayIfNeeded = async (parsedMsg: ParsedGroupMessage) => {
            if (_totalGc > 1 && _shownGc > 0) {
              await _delay(_messageRenderDelay(parsedMsg));
            }
            _shownGc++;
            scrollToBottom();
          };

          for (let i = 0; i < parsed.messages.length; i++) {
            const parsedMsg = parsed.messages[i];
            const senderInfo = resolveGroupMemberByName(parsedMsg.senderName || "");
            const senderName = senderInfo.canonicalName;
            const senderCharId = senderInfo.characterId;
            const senderAvatar = senderInfo.avatar;

            // 處理群管理動作
            if (parsedMsg.isGroupAction && parsedMsg.groupActionType) {
              const actionMsg = buildGroupActionMessage(
                parsedMsg,
                i,
                applyGroupActionToMetadata(parsedMsg),
              );
              if (actionMsg) {
                await _gcDelayIfNeeded(parsedMsg);
                messages.value.push(actionMsg);
              }
              continue;
            }

            // 處理撤回
            if (parsedMsg.isRecall) {
              const recallMsg: Message = {
                id: `msg_${Date.now()}_${i}`,
                role: "system",
                content: "",
                timestamp: Date.now() + i,
                isRecall: true,
                recallContent: parsedMsg.recallContent,
                senderCharacterId: senderCharId,
                senderCharacterName: senderName,
              };
              await _gcDelayIfNeeded(parsedMsg);
              messages.value.push(recallMsg);
              continue;
            }

            // 處理私信（DM）：找到對應角色的 1v1 聊天並插入訊息
            if (parsedMsg.isPrivateMessage) {
              // 在群聊中顯示私信通知
              const dmNotice: Message = {
                id: `msg_${Date.now()}_${i}`,
                role: "ai",
                content: parsedMsg.content,
                timestamp: Date.now() + i,
                turnId: generationTurnId || undefined,
                isPrivateMessage: true,
                senderCharacterId: senderCharId,
                senderCharacterName: senderName,
                senderCharacterAvatar: senderAvatar,
              };
              await _gcDelayIfNeeded(parsedMsg);
              messages.value.push(dmNotice);

              // 嘗試找到對應角色的 1v1 聊天並插入訊息，找不到則自動建立
              const dmCharId = resolveDmCharacterId(senderCharId);
              if (dmCharId) {
                try {
                  const existingChat = await resolvePreferredDirectChat(dmCharId);

                  // 如果沒有 1v1 聊天，自動建立一個
                  const targetChat: Chat =
                    existingChat || createDefaultChat(dmCharId, senderName);

                  // 構建群聊記錄數據（最近 15 輪）
                  const groupChatHistoryData = buildGroupChatHistoryData(
                    messages.value,
                    15,
                  );

                  // 要追加的訊息列表
                  const newDmMessages: ChatMessage[] = [];

                  // 先插入群聊記錄卡片
                  if (groupChatHistoryData) {
                    newDmMessages.push({
                      id: crypto.randomUUID(),
                      sender: "system",
                      name: "系統",
                      content: "",
                      is_user: false,
                      status: "sent",
                      createdAt: Date.now(),
                      updatedAt: Date.now(),
                      isGroupChatHistory: true,
                      groupChatHistoryData,
                    });
                  }

                  // 插入私信內容
                  const dmMessage: ChatMessage = {
                    id: crypto.randomUUID(),
                    sender: "assistant",
                    name: senderName,
                    content: parsedMsg.content,
                    is_user: false,
                    status: "sent",
                    createdAt: Date.now(),
                    updatedAt: Date.now(),
                  };
                  newDmMessages.push(dmMessage);

                  // v24：用 appendChatMessages 追加訊息（無競態風險）
                  await appendMessages(targetChat.id, newDmMessages);
                  if (existingChat) {
                    await refreshChatDerivedMetadata(targetChat.id);
                  } else {
                    targetChat.messages = [];
                    await createChatRecord(targetChat);
                    await refreshChatDerivedMetadata(targetChat.id);
                  }
                } catch (e) {
                  console.warn("[ChatScreen] 無法插入私信到 1v1 聊天:", e);
                }
              }
              continue;
            }

            // 處理群通話請求（角色發起群通話）
            if (parsedMsg.isGroupCallRequest) {
              // 如果群通話尚未開始，顯示來電提示
              if (!showGroupCallModal.value) {
                // 添加系統訊息
                const callRequestMsg: Message = {
                  id: `msg_${Date.now()}_${i}`,
                  role: "system",
                  content: `${senderName} 發起了群通話${parsedMsg.groupCallRequestReason ? `：${parsedMsg.groupCallRequestReason}` : ""}`,
                  timestamp: Date.now() + i,
                };
                messages.value.push(callRequestMsg);

                // 自動開始群通話
                groupCallStartedAt.value = Date.now();
                groupCallMessages.value = [];
                groupCallParticipants.value = [];

                // 發起者先加入
                const initiatorChar = charactersStore.characters.find(
                  (c) => c.id === senderCharId,
                );
                if (senderCharId) {
                  groupCallParticipants.value.push({
                    characterId: senderCharId,
                    name: senderName,
                    avatar: initiatorChar?.avatar || senderAvatar || "",
                    isSpeaking: false,
                  });
                }

                groupCallMessages.value.push({
                  type: "system",
                  content: `${senderName} 發起了群通話`,
                  timestamp: Date.now(),
                });

                // 更新 groupMetadata 的 callState
                if (currentChatData.value?.groupMetadata) {
                  currentChatData.value.groupMetadata.callState = {
                    isActive: true,
                    initiatorCharacterId: senderCharId || null,
                    startedAt: groupCallStartedAt.value,
                    participants: senderCharId
                      ? [{ characterId: senderCharId, joinedAt: Date.now() }]
                      : [],
                  };
                }

                showGroupCallModal.value = true;
              }
              continue;
            }

            // 處理群通話回應（角色回應通話邀請）
            if (parsedMsg.isGroupCallResponse) {
              if (parsedMsg.groupCallResponseAction === "join") {
                // 角色加入通話
                if (senderCharId) {
                  handleGroupCallJoin(senderCharId, senderName);
                }
              } else if (parsedMsg.groupCallResponseAction === "decline") {
                // 角色拒絕加入
                groupCallMessages.value.push({
                  type: "system",
                  content: `${senderName} 拒絕加入通話${parsedMsg.groupCallDeclineReason ? `：${parsedMsg.groupCallDeclineReason}` : ""}`,
                  timestamp: Date.now(),
                });
              }
              continue;
            }

            // 處理加入通話
            if (parsedMsg.isJoinCall) {
              if (senderCharId && showGroupCallModal.value) {
                handleGroupCallJoin(senderCharId, senderName);
              }
              // 如果有附帶的語音內容，也加入通話訊息
              if (parsedMsg.content && showGroupCallModal.value) {
                addGroupCallVoiceMessage(senderName, parsedMsg.content);
              }
              continue;
            }

            // 處理離開通話
            if (parsedMsg.isLeaveCall) {
              if (senderCharId && showGroupCallModal.value) {
                handleGroupCallLeave(
                  senderCharId,
                  senderName,
                  parsedMsg.leaveCallReason,
                );
              }
              // 如果有附帶的語音內容（離開前說的話），也加入通話訊息
              if (parsedMsg.content && showGroupCallModal.value) {
                addGroupCallVoiceMessage(senderName, parsedMsg.content);
              }
              continue;
            }

            // 如果群通話進行中，所有訊息都加入通話訊息列表（作為語音）
            if (showGroupCallModal.value) {
              // 語音訊息
              if (parsedMsg.isVoice && parsedMsg.voiceContent) {
                addGroupCallVoiceMessage(senderName, parsedMsg.voiceContent);
                continue;
              }
              // 普通文字訊息也作為語音加入通話
              if (parsedMsg.content) {
                addGroupCallVoiceMessage(senderName, parsedMsg.content);
                continue;
              }
              // 表情包
              if (parsedMsg.isStickerMsg && parsedMsg.stickerMeaning) {
                addGroupCallVoiceMessage(
                  senderName,
                  `[表情：${parsedMsg.stickerMeaning}]`,
                );
                continue;
              }
              continue;
            }

            // 骰子機器人：角色用 <dice> 擲骰，系統擲出結果（重新生成這一輪時跟著回覆一起刪掉）
            if (parsedMsg.isDiceRoll) {
              const roll = runDiceCommand(
                diceCommandFromTag({
                  expr: parsedMsg.diceExpr,
                  reason: parsedMsg.diceReason,
                  target: parsedMsg.diceTarget,
                }),
                senderName,
              );
              if (roll) {
                await _gcDelayIfNeeded(parsedMsg);
                messages.value.push({
                  id: `msg_${Date.now()}_${i}_dice`,
                  role: "ai",
                  content: formatDiceRoll(roll),
                  timestamp: Date.now() + i,
                  turnId: generationTurnId || undefined,
                  senderCharacterId: senderCharId,
                  senderCharacterName: senderName,
                  senderCharacterAvatar: senderAvatar,
                  isDiceRoll: true,
                  diceRoll: roll,
                });
              }
              continue;
            }

            // 處理 AI 領取群聊紅包（<redpacket-claim name="..." />）
            if (parsedMsg.isRedpacketClaim) {
              const claimerName = parsedMsg.redpacketClaimName || senderName;
              const target = findClaimableRedPacket(
                messages.value,
                claimerName,
                false,
              ) as Message | undefined;
              if (target) {
                const cents = applyRedpacketClaim(
                  target,
                  claimerName,
                  senderCharId,
                  false,
                );
                if (cents > 0) {
                  // 觸發響應式更新
                  target.redpacketState = {
                    ...target.redpacketState!,
                    claims: [...target.redpacketState!.claims],
                  };
                  // 使用者發的紅包被角色領走，入那個角色的帳戶
                  if (target.role === "user" && senderCharId && charactersStore.getCharacterById(senderCharId)) {
                    void creditCharWallet({
                      characterId: senderCharId,
                      amount: cents / 100,
                      kind: "from_user",
                      description: "領到你的紅包",
                      storyNowMs: walletStoryNow(),
                      chatId: currentChatId.value || props.chatId,
                      messageId: target.id,
                    }).catch((e) => console.warn("[角色帳戶] 紅包入帳失敗:", e));
                  }
                  await _gcDelayIfNeeded(parsedMsg);
                  messages.value.push(
                    createTransactionClaimNoticeMessage({
                      claimerName,
                      payerName: getRedpacketPayerName(target),
                      kind: "紅包",
                      amount: cents / 100,
                      timestamp: Date.now() + i,
                      idSuffix: "rpc_char",
                    }),
                  );
                }
              }
              continue;
            }

            // 普通群聊訊息（非通話狀態）
            if (
              !parsedMsg.content &&
              !parsedMsg.isStickerMsg &&
              !parsedMsg.isVoice &&
              !parsedMsg.isAiImage &&
              !parsedMsg.isShowPic &&
              !parsedMsg.isShowVid &&
              !parsedMsg.isRedpacket &&
              !parsedMsg.isLocation &&
              !parsedMsg.isGift &&
              !parsedMsg.isTransfer
            )
              continue;
            if (isSilencedGroupSender(senderCharId, parsedMsg.senderName || "")) {
              console.log(`[ChatScreen] ${senderName} 已被禁言或移出，略過這則訊息`);
              continue;
            }

            // 表情包：將 stickerMeaning 轉為 MessageBubble 可識別的 [sticker:名稱] 格式
            let msgContent = parsedMsg.content;
            if (parsedMsg.isStickerMsg && parsedMsg.stickerMeaning) {
              msgContent = `[sticker:${parsedMsg.stickerMeaning}]`;
            }
            // AI 圖片：將描述轉為 <pic> 標籤以觸發拍立得渲染
            if (parsedMsg.isAiImage && parsedMsg.imageDescription) {
              msgContent = `<pic>${parsedMsg.imageDescription}</pic>`;
            }
            // 面對面展示圖片/影片
            if (parsedMsg.isShowPic && parsedMsg.showMediaDescription) {
              const promptAttr = parsedMsg.showMediaPrompt ? ` prompt="${parsedMsg.showMediaPrompt}"` : "";
              msgContent = `<show-pic${promptAttr}>${parsedMsg.showMediaDescription}</show-pic>`;
            } else if (parsedMsg.isShowVid && parsedMsg.showMediaDescription) {
              msgContent = `<show-vid>${parsedMsg.showMediaDescription}</show-vid>`;
            }
            // 語音：顯示語音條 UI
            if (parsedMsg.isVoice && parsedMsg.voiceContent) {
              msgContent = `[語音訊息] ${parsedMsg.voiceContent}`;
            }

            const newMessage: Message = {
              id: `msg_${Date.now()}_${i}`,
              role: "ai",
              content: msgContent,
              timestamp: Date.now() + i,
              turnId: generationTurnId || undefined,
              thought: parsedMsg.thought,
              messageType: parsedMsg.isAiImage
                ? "descriptive-image"
                : parsedMsg.isVoice
                  ? "audio"
                  : undefined,
              imageCaption: parsedMsg.isAiImage
                ? parsedMsg.imageDescription
                : undefined,
              audioTranscript: parsedMsg.isVoice
                ? parsedMsg.voiceContent
                : undefined,
              senderCharacterId: senderCharId,
              senderCharacterName: senderName,
              senderCharacterAvatar: senderAvatar,
              // 複用現有的解析欄位
              isRedpacket: parsedMsg.isRedpacket,
              redpacketData: parsedMsg.redpacketData,
              isLocation: parsedMsg.isLocation,
              locationContent: parsedMsg.locationContent,
              plurkShare: parsedMsg.plurkShare,
              ...resolveAiReplyQuote(parsedMsg),
              isGift: parsedMsg.isGift,
              giftName: parsedMsg.giftName,
              giftCard: parsedMsg.giftCard,
              giftDescription: parsedMsg.giftDescription,
              isTransfer: parsedMsg.isTransfer,
              transferType: parsedMsg.transferType,
              transferAmount: parsedMsg.transferAmount,
              transferNote: parsedMsg.transferNote,
              transferStatus: parsedMsg.isTransfer
                ? parsedMsg.transferType === "refund"
                  ? "refunded"
                  : "pending"
                : undefined,
              imagePrompt: parsedMsg.imagePrompt,
              imageNegativePrompt: parsedMsg.imageNegativePrompt ?? parsedMsg.showMediaNegativePrompt,
            };

            // 外賣付款結果/送達（群聊）
            applyWaimaiParsedResultToMessage(
              newMessage,
              parsedMsg,
              messages.value,
            );

            // 群聊紅包：初始化領取狀態
            if (newMessage.isRedpacket && newMessage.redpacketData) {
              newMessage.redpacketState = initRedPacketState(
                newMessage.redpacketData,
              );
            }

            await _gcDelayIfNeeded(parsedMsg);
            messages.value.push(newMessage);

            // 如果文生圖已開啟且有英文 prompt 或中文描述，觸發生圖
            if (
              parsedMsg.isAiImage &&
              (parsedMsg.imagePrompt || parsedMsg.imageDescription)
            ) {
              tryGenerateImageForMessage(
                newMessage.id,
                parsedMsg.imagePrompt,
                parsedMsg.imageDescription,
              );
            }
            // 面對面 show-pic：若文生圖已開啟，使用 show-pic 模式生成當前畫面
            if (
              parsedMsg.isShowPic &&
              (parsedMsg.showMediaPrompt || parsedMsg.showMediaDescription)
            ) {
              tryGenerateImageForMessage(
                newMessage.id,
                parsedMsg.showMediaPrompt,
                parsedMsg.showMediaDescription,
                "show-pic",
              );
            }
            // MiniMax TTS 語音合成
            processMessageTTS(
              newMessage.id,
              parsedMsg.isVoice && parsedMsg.voiceContent
                ? parsedMsg.voiceContent
                : newMessage.content,
              parsedMsg.isVoice ? { force: true } : undefined,
            );
          }

          // Fallback
          if (parsed.messages.length === 0 && finalContent) {
            messages.value.push({
              id: `msg_${Date.now()}_fallback`,
              role: "ai",
              content: parsed.rawOutput || finalContent,
              timestamp: Date.now(),
              turnId: generationTurnId || undefined,
            });
          }

          // 群聊也支援行事曆事件標籤
          const gcCalendarEvents = parseCalendarEventTags(finalContent);
          if (gcCalendarEvents.length > 0) {
            for (const calEvent of gcCalendarEvents) {
              await handleCalendarEvent(calEvent, generationTurnId);
            }
          }

          // 群聊也支援飲食記錄標籤
          const gcFoodRecords = parseFoodRecordTags(finalContent);
          for (const r of gcFoodRecords) await handleFoodRecord(r, generationTurnId);
        }
        // 非群聊模式：檢查是否需要解析（包含導演系統標籤）
        else if (needsParsing(finalContent)) {
          console.log("[ChatScreen][render] 進入 1v1 解析路徑，準備呼叫 parseAIResponse");
          let parsed;
          try {
            const _parseStart = Date.now();
            parsed = parseAIResponse(finalContent, { disabledRegexIds: chatDisabledRegexIds.value });
            console.log("[ChatScreen][render] parseAIResponse 完成", {
              elapsedMs: Date.now() - _parseStart,
              messageCount: parsed?.messages?.length ?? 0,
              hasAffinityUpdate: parsed?.hasAffinityUpdate,
              hasScheduleCall: parsed?.hasScheduleCall,
              hasCharLocation: parsed?.hasCharLocation,
              hasCalendarEvent: parsed?.hasCalendarEvent,
              hasFoodRecord: parsed?.hasFoodRecord,
              hasTimeJump: parsed?.hasTimeJump,
              hasPlurkPost: parsed?.hasPlurkPost,
              charActionsCount: parsed?.charActions?.length ?? 0,
            });
          } catch (parseError) {
            console.warn(
              "[ChatScreen] AI 回覆解析失敗，使用原始內容:",
              parseError,
            );
            if (msgIndex !== -1) {
              messages.value[msgIndex].content = finalContent;
              messages.value[msgIndex].isStreaming = false;
            }
            parsed = null;
          }

          if (parsed) {
            // 這一輪已經用工具預約來電／新增行程的，同類標籤不再執行，免得重複
            const toolHandled = getToolHandledActions(resolvedGenerationResult.toolResults);

            // 處理來電預約標籤
            if (parsed.hasScheduleCall && parsed.scheduleCallData) {
              if (toolHandled.scheduleCall) {
                console.log("[ChatScreen] 這一輪已用工具處理過預約來電，略過 <schedule-call> 標籤");
              } else {
                console.log("[ChatScreen][render] await handleScheduleCall");
                await handleScheduleCall(parsed.scheduleCallData);
                console.log("[ChatScreen][render] handleScheduleCall 完成");
              }
            }

            // 處理角色位置推測標籤
            if (parsed.hasCharLocation && parsed.charLocationData) {
              console.log("[ChatScreen][render] await handleCharLocationUpdate");
              await handleCharLocationUpdate(parsed.charLocationData.location);
              console.log("[ChatScreen][render] handleCharLocationUpdate 完成");
            }

            // 處理角色狀態標籤
            if (parsed.hasCharStatus && parsed.charStatusData) {
              await handleCharStatusUpdate(parsed.charStatusData.text);
            }

            // 角色暫時離開：這輪宣告了暫離／睡覺／忙碌，回覆處理完再開始計時
            charAwayTags = {
              away: parsed.hasCharAway ? parsed.charAwayData : undefined,
              sleep: parsed.hasCharSleep ? parsed.charSleepData : undefined,
              busy: parsed.hasCharBusy ? parsed.charBusyData : undefined,
              wake: !!parsed.hasCharWake,
            };

            // 處理角色待辦與行程標籤
            await handleCharPlannerTags(finalContent, generationTurnId);

            // 處理便利貼標籤
            if (parsed.hasStickyNote && parsed.stickyNoteData) {
              await handleStickyNote(parsed.stickyNoteData.text);
            }

            // 約會：邀請、回覆、付錢、結束（結束要寫回顧，不卡住這一輪的其他處理）
            void dateCtl
              .handleAiReply(parseDateTags(finalContent))
              .catch((e) => console.error("[約會] 處理標籤失敗:", e));

            // 處理回覆心情標籤
            if (parsed.hasMoodReply && parsed.moodReplyData) {
              await handleMoodReply(parsed.moodReplyData.text, noteBoardContext.moodPostId);
            }

            // 處理行事曆事件標籤（經期紀錄工具做不到，照常執行）
            if (parsed.hasCalendarEvent && parsed.calendarEvents) {
              for (const calEvent of parsed.calendarEvents) {
                if (toolHandled.calendarEvent && calEvent.type === "user") {
                  console.log("[ChatScreen] 這一輪已用工具處理過新增行程，略過 <calendar-event>：", calEvent.title);
                  continue;
                }
                await handleCalendarEvent(calEvent, generationTurnId);
              }
            }

            // 處理飲食記錄標籤
            if (parsed.hasFoodRecord && parsed.foodRecords) {
              for (const r of parsed.foodRecords) await handleFoodRecord(r, generationTurnId);
            }

            // 時間跳轉／推進標籤統一在回覆結束後由 applyTimeAfterReply 處理

            // 處理噗浪發文
            if (parsed.hasPlurkPost && parsed.plurkContent) {
              console.log("[ChatScreen][render] await handlePlurkPost");
              await handlePlurkPost(parsed.plurkContent);
              console.log("[ChatScreen][render] handlePlurkPost 完成");
            }

            // 角色去分享的噗底下留言
            if (parsed.plurkComment) {
              await handlePlurkComment(parsed.plurkComment, generationTurnId);
            }

            // 處理角色動作標籤（封鎖、解封、道歉外賣等）
            if (
              parsed.charActions &&
              parsed.charActions.length > 0 &&
              currentChatId.value
            ) {
              const blockSvc = BlockService.getInstance();
              for (const action of parsed.charActions) {
                if (action.action === "block-user") {
                  const didBlock = await blockSvc.handleCharacterBlock(
                    currentChatId.value,
                    action.reason || "",
                  );
                  // 先從 DB 讀取封鎖時間，再更新 UI 狀態（避免 v-memo 重渲染時 blockedAt 還是舊值）
                  const updatedChat = await refreshBlockStateFromStorage();
                  if (!didBlock) continue;
                  currentBlockedAt.value = updatedChat?.blockState?.blockedAt ?? Date.now();
                  isBlockedByChar.value = true;
                  // 插入封鎖系統通知訊息（冪等：避免重複插入）
                  const alreadyHasBlockNotif = messages.value.some(
                    (m) => m.isCharBlockedNotification,
                  );
                  if (!alreadyHasBlockNotif) {
                    messages.value.push({
                      id: `msg_blocked_${Date.now()}`,
                      role: "system",
                      content: "對方已將你封鎖",
                      timestamp: Date.now(),
                      isCharBlockedNotification: true,
                      charBlockedReason: action.reason || "",
                    });
                  }
                } else if (action.action === "unblock-user") {
                  await blockSvc.handleCharacterUnblock(currentChatId.value);
                  // 即時更新 UI 封鎖狀態
                  currentBlockedAt.value = 0;
                  isBlockedByChar.value = false;
                  await refreshBlockStateFromStorage();
                } else if (action.action === "apology-food") {
                  // 道歉外賣：角色被封鎖時點外賣給用戶道歉
                  try {
                    const { default: ApologyFoodService } = await import("@/services/ApologyFoodService");
                    const charId = props.characterId || currentCharacter.value?.id || "";
                    await ApologyFoodService.getInstance().handleApologyFood(
                      currentChatId.value,
                      charId,
                      action.item || "",
                      action.message || "",
                    );
                    console.log("[ChatScreen] 道歉外賣已觸發:", { item: action.item, message: action.message });
                  } catch (err) {
                    console.error("[ChatScreen] 道歉外賣處理失敗:", err);
                  }
                }
              }
            }

            // 處理好感度更新（移至訊息建立後，以便綁定快照到第一條新 AI 訊息）
            let _pendingAffinityUpdates = parsed.hasAffinityUpdate
              ? parsed.affinityUpdates
              : null;

            console.log("[ChatScreen][render] 進入 1v1 渲染迴圈", {
              parsedCount: parsed.messages.length,
              theaterPhoneScript: !!options?.theaterPhoneScript,
              finalContentLen: finalContent.length,
            });

            // 移除原始的佔位訊息
            chatPerfMark("generation:placeholderBeforeRemove", {
              chatId: currentChatId.value,
              placeholderId: aiMessage.id,
              placeholderIndex: msgIndex,
              messageCount: messages.value.length,
              messageIds: messages.value.map((message) => message.id),
            });
            if (msgIndex !== -1) {
              messages.value.splice(msgIndex, 1);
            }
            chatPerfMark("generation:placeholderRemoved", {
              chatId: currentChatId.value,
              placeholderId: aiMessage.id,
              messageCount: messages.value.length,
              messageIds: messages.value.map((message) => message.id),
            });

            // 為每個解析後的訊息創建獨立的聊天訊息（逐條顯示：多條訊息時每條依字數間隔 0.8～3 秒）
            let _firstNewAiMsgId: string | undefined;
            const _totalMsgs1 = parsed.messages.filter(
              (pm) =>
                pm.content ||
                pm.isTimetravel ||
                pm.isRedpacket ||
                pm.isLocation ||
                pm.isTransfer ||
                pm.isGift ||
                pm.isAvatarChange ||
                pm.isAiImage ||
                pm.isHtmlBlock ||
                pm.isVoice ||
                pm.isWaimaiPaymentResult ||
                pm.isWaimaiDelivery ||
                pm.isCharRecall ||
                pm.isFaceToFaceRequest ||
                pm.isOnlineModeRequest,
            ).length;
            let _shownMsgs1 = 0;
            // 📱 小手機劇本格式：預先決定每條訊息的左右分邊（含 AI 沒下前綴時的交替 fallback）
            const _theaterRoleMap1 = options?.theaterPhoneScript
              ? computeTheaterPhoneScriptRoleMap(
                  parsed.messages,
                  userStore.currentPersona?.name,
                  currentCharacter.value?.data?.name || props.characterName,
                )
              : null;
            for (let i = 0; i < parsed.messages.length; i++) {
              const parsedMsg = parsed.messages[i];

              // 處理情頭動作（在跳過空內容之前執行，避免產生空白氣泡）
              if (parsedMsg.isCoupleAvatar && parsedMsg.coupleAvatarAction) {
                await handleCoupleAvatarAction(parsedMsg.coupleAvatarAction);
              }

              // 跳過空內容的訊息（例如只有 PLURKPOST 標籤被移除後的空訊息）
              if (
                !parsedMsg.content &&
                !parsedMsg.thought &&
                !parsedMsg.isTimetravel &&
                !parsedMsg.isRedpacket &&
                !parsedMsg.isLocation &&
                !parsedMsg.isTransfer &&
                !parsedMsg.isGift &&
                !parsedMsg.isAvatarChange &&
                !parsedMsg.isAiImage &&
                !parsedMsg.isShowPic &&
                !parsedMsg.isShowVid &&
                !parsedMsg.isHtmlBlock &&
                !parsedMsg.isVoice &&
                !parsedMsg.isWaimaiPaymentResult &&
                !parsedMsg.isWaimaiDelivery &&
                !parsedMsg.isCharRecall &&
                !parsedMsg.isFaceToFaceRequest &&
                !parsedMsg.isOnlineModeRequest &&
                !parsedMsg.plurkShare
              ) {
                continue;
              }

              // 時空跳轉訊息使用 system role，這樣會渲染成特殊的系統訊息樣式
              let messageRole: "user" | "ai" | "system" =
                parsedMsg.isTimetravel ? "system" : "ai";
              // 📱 小劇場小手機劇本格式：套用預先計算的分邊決策（含 fallback 交替）
              if (_theaterRoleMap1) {
                const decision = _theaterRoleMap1.get(i);
                if (decision) {
                  messageRole = decision.role;
                  parsedMsg.content = decision.content;
                }
              }
              const charRecallContext = parsedMsg.isCharRecall
                ? parsedMsg.charRecallType === "seen"
                  ? `(你撤回了訊息「${parsedMsg.charRecallContent || ""}」，但用戶已看見)`
                  : `(你撤回了一條訊息，用戶沒看見，心情提示是${(parsedMsg.charRecallHints || []).join("、")})`
                : undefined;
              const newMessage: Message = {
                id: `msg_${Date.now()}_${i}`,
                role: messageRole,
                content:
                  parsedMsg.isCharRecall
                    ? charRecallContext || ""
                    : parsedMsg.isAiImage && parsedMsg.imageDescription
                      ? `<pic>${parsedMsg.imageDescription}</pic>`
                      : parsedMsg.isShowPic && parsedMsg.showMediaDescription
                        ? `<show-pic${parsedMsg.showMediaPrompt ? ` prompt="${parsedMsg.showMediaPrompt}"` : ""}>${parsedMsg.showMediaDescription}</show-pic>`
                        : parsedMsg.isShowVid && parsedMsg.showMediaDescription
                          ? `<show-vid>${parsedMsg.showMediaDescription}</show-vid>`
                          : parsedMsg.isHtmlBlock
                            ? ""
                            : parsedMsg.isVoice
                              ? `[語音訊息] ${parsedMsg.voiceContent || ""}`
                              : parsedMsg.content,
                timestamp: Date.now() + i,
                turnId: generationTurnId || undefined,
                thought: parsedMsg.thought,
                isTimetravel: parsedMsg.isTimetravel,
                timetravelContent: parsedMsg.timetravelContent,
                isRedpacket: parsedMsg.isRedpacket,
                redpacketData: parsedMsg.redpacketData,
                isLocation: parsedMsg.isLocation,
                locationContent: parsedMsg.locationContent,
                plurkShare: parsedMsg.plurkShare,
                ...resolveAiReplyQuote(parsedMsg),
                isGift: parsedMsg.isGift,
                giftName: parsedMsg.giftName,
                giftCard: parsedMsg.giftCard,
                giftDescription: parsedMsg.giftDescription,
                isTransfer: parsedMsg.isTransfer,
                transferType: parsedMsg.transferType,
                transferAmount: parsedMsg.transferAmount,
                transferNote: parsedMsg.transferNote,
                transferStatus: parsedMsg.isTransfer
                  ? parsedMsg.transferType === "refund"
                    ? "refunded"
                    : "pending"
                  : undefined,
                isAvatarChange: parsedMsg.isAvatarChange,
                avatarChangeAction: parsedMsg.avatarChangeAction,
                avatarChangeMood: parsedMsg.avatarChangeMood,
                avatarChangeDesc: parsedMsg.avatarChangeDesc,
                messageType: parsedMsg.isCharRecall
                  ? undefined
                  : parsedMsg.isAiImage
                    ? "descriptive-image"
                    : parsedMsg.isVoice
                      ? "audio"
                      : undefined,
                imageCaption: parsedMsg.isAiImage
                  ? parsedMsg.imageDescription
                  : undefined,
                imagePrompt: parsedMsg.imagePrompt,
                imageNegativePrompt: parsedMsg.imageNegativePrompt ?? parsedMsg.showMediaNegativePrompt,
                isHtmlBlock: parsedMsg.isHtmlBlock,
                htmlContent: parsedMsg.isHtmlBlock
                  ? parsedMsg.content
                  : undefined,
                audioTranscript: parsedMsg.isCharRecall
                  ? undefined
                  : parsedMsg.isVoice
                    ? parsedMsg.voiceContent
                    : undefined,
                isCharRecall: parsedMsg.isCharRecall,
                charRecallType: parsedMsg.charRecallType,
                charRecallContent: parsedMsg.charRecallContent,
                charRecallHints: parsedMsg.charRecallHints,
                isFaceToFaceRequest: parsedMsg.isFaceToFaceRequest,
                faceToFaceRequestReason: parsedMsg.faceToFaceRequestReason,
                faceToFaceRequestStatus: parsedMsg.isFaceToFaceRequest
                  ? "pending"
                  : undefined,
                isOnlineModeRequest: parsedMsg.isOnlineModeRequest,
                onlineModeRequestReason: parsedMsg.onlineModeRequestReason,
                onlineModeRequestStatus: parsedMsg.isOnlineModeRequest
                  ? "pending"
                  : undefined,
              };

              applyWaimaiParsedResultToMessage(
                newMessage,
                parsedMsg,
                messages.value,
              );

              if (_totalMsgs1 > 1) {
                await _delay(_messageRenderDelay(parsedMsg));
              }
              _shownMsgs1++;
              chatPerfMark("generation:messageReadyToPush", {
                chatId: currentChatId.value,
                messageId: newMessage.id,
                messageIndex: i,
                shownCount: _shownMsgs1,
                parsedCount: _totalMsgs1,
                messageCount: messages.value.length,
              });
              if (parsedMsg.isCharRecall) {
                // 先顯示原始訊息，3秒後原地替換為撤回狀態
                const recallContent = parsedMsg.charRecallContent || "";
                const tempMsg: Message = {
                  ...newMessage,
                  isCharRecall: false,
                  charRecallType: undefined,
                  _isPendingRecall: true,
                  content: parsedMsg.isVoice
                    ? `[語音訊息] ${parsedMsg.voiceContent || ""}`
                    : recallContent,
                  messageType: parsedMsg.isVoice ? "audio" : undefined,
                  audioTranscript: parsedMsg.isVoice ? parsedMsg.voiceContent : undefined,
                };
                messages.value.push(tempMsg);
                scrollToBottom();
                setTimeout(() => {
                  const idx = messages.value.findIndex((m) => m.id === tempMsg.id);
                  if (idx !== -1) {
                    const current = messages.value[idx];
                    messages.value.splice(idx, 1, {
                      ...newMessage,
                      id: `${newMessage.id}_recall`,
                      audioBlobId: current.audioBlobId,
                      audioMimeType: current.audioMimeType,
                      audioDuration: current.audioDuration,
                      audioWaveform: current.audioWaveform,
                      ttsAudioUrl: current.ttsAudioUrl,
                      ttsSegments: current.ttsSegments,
                      ttsRawContent: current.ttsRawContent,
                    });
                  }
                }, 3000);
              } else {
                messages.value.push(newMessage);
                chatPerfMark("generation:messagePushed", {
                  chatId: currentChatId.value,
                  messageId: newMessage.id,
                  messageIndex: i,
                  messageCount: messages.value.length,
                  messageIds: messages.value.map((message) => message.id),
                });
                scrollToBottom();
              }

              if (!_firstNewAiMsgId && newMessage.role === "ai") {
                _firstNewAiMsgId = newMessage.id;
              }

              if (parsedMsg.isAvatarChange && parsedMsg.avatarChangeAction) {
                await handleAvatarChange(
                  parsedMsg.avatarChangeAction,
                  parsedMsg.avatarChangeMood,
                  parsedMsg.avatarChangeDesc,
                );
              }

              if (
                parsedMsg.isAiImage &&
                (parsedMsg.imagePrompt || parsedMsg.imageDescription)
              ) {
                tryGenerateImageForMessage(
                  newMessage.id,
                  parsedMsg.imagePrompt,
                  parsedMsg.imageDescription,
                );
              }
              // 面對面 show-pic：嘗試生成或搜尋當前畫面圖片
              if (
                parsedMsg.isShowPic &&
                (parsedMsg.showMediaPrompt || parsedMsg.showMediaDescription)
              ) {
                tryGenerateImageForMessage(
                  newMessage.id,
                  parsedMsg.showMediaPrompt,
                  parsedMsg.showMediaDescription,
                  "show-pic",
                );
              }
              processMessageTTS(
                newMessage.id,
                parsedMsg.isVoice && parsedMsg.voiceContent
                  ? parsedMsg.voiceContent
                  : newMessage.content,
                parsedMsg.isVoice ? { force: true } : undefined,
              );
            }

            // 將原始 <update>/<UpdateVariable> 區塊附加到本輪第一條 AI 訊息，供重新掃描/回滾使用。
            // 先前一般 1v1 生成路徑只解析出 parsed.rawUpdateBlock，卻沒有保存到訊息上，
            // 導致 rescanAffinityFromMessages() 掃描已清理後的 content 時找不到 MVU 標籤。
            if (parsed.rawUpdateBlock) {
              const targetAiMsg = messages.value.find(
                (m) => m.id === _firstNewAiMsgId,
              );
              if (targetAiMsg) {
                targetAiMsg._rawAffinityBlock = parsed.rawUpdateBlock;
              }
            }

            // 本輪用過的工具記到第一條 AI 訊息上（只存名稱、狀態、摘要）
            if (liveToolActivity.value.length && _firstNewAiMsgId) {
              const toolTarget = messages.value.find((m) => m.id === _firstNewAiMsgId);
              if (toolTarget) {
                toolTarget.toolActivity = finalizeLiveActivity(liveToolActivity.value);
                liveToolActivity.value = [];
                saveChat();
              }
            }

            if (_pendingAffinityUpdates?.length) {
              _handleAffinityUpdates(_pendingAffinityUpdates, _firstNewAiMsgId);
            }
            // 好感度設定成「旁觀者判斷」時，回覆完另外請 AI 判斷這輪的變化（不擋聊天）
            afterAffinityAiReply(_firstNewAiMsgId, !!_pendingAffinityUpdates?.length);

            if (parsed.messages.length === 0 || _shownMsgs1 === 0) {
              if (_shownMsgs1 === 0 && parsed.messages.length > 0) {
                console.warn(
                  "[ChatScreen] 生成完成：所有解析訊息被過濾，觸發 fallback",
                  { parsedCount: parsed.messages.length },
                );
              }
              const fallbackContent = parsed.rawOutput || finalContent;
              const strippedFallback = fallbackContent.replace(/<[^>]*>/g, "").trim();
              if (strippedFallback) {
                messages.value.push({
                  id: `msg_${Date.now()}_fallback`,
                  role: "ai",
                  content: fallbackContent,
                  timestamp: Date.now(),
                  turnId: generationTurnId || undefined,
                });
              }
            }
            // 噗浪留言：這輪角色訊息已在 messages.value，把留言記錄掛到最後一則
            await flushPendingPlurkActivity(generationTurnId);
            streamingWindow.setComplete(streamingWindowOwnerId);
          }
        }
        // 角色暫時離開：回過留言就清掉待回（純文字回覆不會進上面的解析，也要清）；這輪宣告了暫離就開始計時
        if (!useGroupChatParser.value) {
          await charAwayCtl.afterReply(charAwayTags);
        }
      }
    }
  } catch (error) {
    if ((error as Error).name === "AbortError") {
      if (roundTableTurn) roundTableStopRequested = true;
      // 用戶取消生成：保留已有內容，沒有內容就直接移除佔位氣泡
      const lastMsg = getActiveStreamingAIMessage();
      if (lastMsg && lastMsg.isStreaming) {
        lastMsg.isStreaming = false;
        // 只採用仍屬於本輪的緩衝區內容，避免把別的聊天的 token 寫進這條訊息
        const abortedOwnContent = useStreamingWindowEnabled.value
          ? streamingWindow.getOwnedContent(streamingWindowOwnerId)
          : "";
        if (abortedOwnContent) {
          lastMsg.content = abortedOwnContent;
        }

        if (!lastMsg.content || !lastMsg.content.trim()) {
          const msgIndex = messages.value.findIndex((m) => m.id === lastMsg.id);
          if (msgIndex !== -1) {
            messages.value.splice(msgIndex, 1);
          }
          await saveChatImmediate();
        }
      }

      if (useStreamingWindowEnabled.value) {
        streamingWindow.setComplete(streamingWindowOwnerId);
      }
      return;
    }
    const errorMsg = error instanceof Error ? error.message : String(error);
    // 檢查是否已有 AI 訊息佔位符
    const lastMsg = getActiveStreamingAIMessage();
    if (lastMsg && lastMsg.role === "ai" && lastMsg.isStreaming) {
      lastMsg.content = `${GENERATION_ERROR_PREFIX}${errorMsg}`;
      lastMsg.isStreaming = false;
    } else {
      const aiMessage: Message = {
        id: `msg_${Date.now()}`,
        role: "ai",
        content: `${GENERATION_ERROR_PREFIX}${errorMsg}`,
        timestamp: Date.now(),
        turnId: generationTurnId || undefined,
        ...roundTableSenderFields(roundTableTurn),
      };
      messages.value.push(aiMessage);
    }

    // 設置流式窗口錯誤狀態
    if (useStreamingWindowEnabled.value) {
      streamingWindow.setError(errorMsg, streamingWindowOwnerId);
    }

    // 設置全局狀態錯誤
    setChatGenerationError(errorMsg);
  } finally {
    if (roundTableTurn && controller.signal.aborted) roundTableStopRequested = true;
    let persistedGenerationContent = latestFinalContent;
    // 同上：緩衝區必須仍屬於本輪，否則不能當成本輪的生成結果落地
    const finallyOwnContent = usedStreamingWindowForCurrentGeneration
      ? streamingWindow.getOwnedContent(streamingWindowOwnerId)
      : "";
    if (!persistedGenerationContent && finallyOwnContent) {
      try {
        persistedGenerationContent = stripPicNote(
          processAiOutputTemplate(applyAIOutputRegex(finallyOwnContent)),
        );
      } catch {
        persistedGenerationContent = finallyOwnContent;
      }
    }

    // 完成全局生成狀態；HF 後台模式需保持生成鎖，直到輪詢取回並落地結果。
    chatPerfMark("generation:beforeComplete", {
      chatId: currentChatId.value,
      generationTurnId: generationTurnId || null,
      messageCount: messages.value.length,
      messageIds: messages.value.map((message) => message.id),
      remoteGenerationStarted,
      finalContentLength: persistedGenerationContent?.length ?? 0,
    });
    if (!remoteGenerationStarted) {
      completeChatGeneration(persistedGenerationContent || undefined);
    }
    chatPerfMark("generation:afterComplete", {
      chatId: currentChatId.value,
      generationTurnId: generationTurnId || null,
      messageCount: messages.value.length,
      messageIds: messages.value.map((message) => message.id),
      isGenerating: isChatGenerating(),
    });

    // 安全網：無論走哪個分支（含 needsParsing=false 的純文字回覆），
    // 都要將流式窗口標記為完成，避免底部一直顯示「停止」按鈕。
    // setComplete 是冪等的，重複調用無副作用。
    if (useStreamingWindowEnabled.value) {
      streamingWindow.setComplete(streamingWindowOwnerId);
    }

    // 安全網：非主動中止時，如果流式窗口已有內容，確保最後一條 AI 訊息也有內容
    // （同樣只信本輪擁有的緩衝區，否則會把並發聊天的內容補進這裡）
    if (
      useStreamingWindowEnabled.value &&
      finallyOwnContent &&
      !controller.signal.aborted
    ) {
      const lastAI = [...messages.value].reverse().find((m) => m.role === "ai");
      if (lastAI && lastAI.isStreaming && !lastAI.content) {
        const windowContent = stripPicNote(
          processAiOutputTemplate(applyAIOutputRegex(finallyOwnContent)),
        );
        if (windowContent) {
          console.warn(
            "[ChatScreen] 安全網：流式窗口有內容但訊息為空，同步內容",
          );
          lastAI.content = windowContent;
          lastAI.isStreaming = false;
        }
      }
    }

    // 附加暫存的 roundSwipes 到最後一條 AI 訊息
    // 圓桌：整輪講完才收成一個重新生成版本（在 triggerAIResponse 收尾）
    if (!roundTableTurn) attachPendingRoundSwipes(generationTurnId || undefined);

    scrollToBottom();
    chatPerfMark("generation:beforeSave", {
      chatId: currentChatId.value,
      generationTurnId: generationTurnId || null,
      messageCount: messages.value.length,
      lastMessageId: messages.value[messages.value.length - 1]?.id ?? null,
      messageIds: messages.value.map((message) => message.id),
    });
    await saveChatImmediate();
    chatPerfMark("generation:afterSave", {
      chatId: currentChatId.value,
      generationTurnId: generationTurnId || null,
      messageCount: messages.value.length,
      lastMessageId: messages.value[messages.value.length - 1]?.id ?? null,
      messageIds: messages.value.map((message) => message.id),
    });
    // The cache represented the pre-generation history. Rebuild it from IDB
    // on the next generation/search after the newly persisted messages land.
    fullHistoryMessages = null;

    // 處理禮物接收（標記為已接收並記錄重要事件）
    await processGiftReceived();
    if (pendingDiceRequests.length > 0) {
      appendCharDiceRolls(pendingDiceRequests, generationTurnId);
      pendingDiceRequests = [];
      scrollToBottom();
      await saveChatImmediate();
    }
    await settleTransfersAfterReply();

    // 發送聊天訊息通知（如果用戶不在此聊天頁面）
    if (currentChatId.value) {
      const lastAI = [...messages.value].reverse().find((m) => m.role === "ai");
      if (lastAI) {
        const charName =
          currentCharacter.value?.data?.name || props.characterName || "角色";
        const charAvatar =
          currentCharacter.value?.avatar || props.characterAvatar;
        const charId = props.characterId || currentCharacter.value?.id;
        notificationStore.notifyChatMessage(
          charName,
          lastAI.content,
          currentChatId.value,
          charId,
          charAvatar,
        );
        // 回覆完成前就離開聊天頁：這一輪的訊息算未讀，主頁圖示和聊天列表才會有紅點
        const replyChatId = currentChatId.value;
        if (!notificationStore.isInChat(replyChatId)) {
          const newCount = countTurnAiMessages(messages.value, generationTurnId || undefined);
          if (newCount > 0) {
            incrementLocalChatUnreadCount(replyChatId, newCount).catch((err) =>
              console.warn("[ChatScreen] 加未讀數失敗", err),
            );
          }
        }
      }
    }

    // 劇情時間推進（模型輸出的 time-jump / time-advance）
    if (!remoteGenerationStarted && persistedGenerationContent) {
      if (
        applyTimeAfterReply(
          persistedGenerationContent,
          !!options?.skipAutoTrigger,
          generationTurnId || undefined,
        )
      ) {
        saveChat();
      }
    }

    // 檢查是否需要觸發總結或日記生成（重新生成時跳過）
    if (!options?.skipAutoTrigger) {
      checkAndTriggerSummaryOrDiary();
    }

    // 釋放串流視窗擁有權。先前只有 handleStreamingClose 會 reset()，正常完成的
    // 生成把內容留在視窗裡，下一輪的安全網就可能把殘留文字當成新結果收下。
    // 內容本身不清（視窗可能還開著給用戶看），但已無人能認領。
    // 擁有權已被其他並發生成接手時，releaseOwnership 不會動到對方的狀態。
    // 取消或失敗時也把已經畫好的試畫整理好（沒選就貼最後一張）
    if (imageToolSession) {
      const session = imageToolSession;
      imageToolSession = undefined;
      await settleDrawSession(session).catch((error) => console.warn("[調畫風] 整理工作紀錄失敗", error));
    }
    // 本輪沒有產生角色訊息（取消或失敗）時，工具狀態列留到下一次送出；沒做完的標成已取消
    if (liveToolActivity.value.length) {
      liveToolActivity.value = finalizeLiveActivity(liveToolActivity.value);
    }
    if (usedStreamingWindowForCurrentGeneration) {
      streamingWindow.releaseOwnership(streamingWindowOwnerId);
    }
  }
}

// ===== 匯入/匯出 composable 初始化 =====
const {
  jsonlFileInputRef,
  triggerJsonlImport,
  handleJsonlFileSelected,
  showJsonlImportChoice,
  pickJsonlFile,
  cancelJsonlImport,
  exportCurrentChat,
  startNewConversation,
  confirmNewConversation,
  showNewConversationConfirm,
  newConvGreetingIndex,
  newConvAvailableGreetings,
  clearChatHistory,
} = useChatExport({
  currentChatId,
  messages,
  currentCharacter,
  characterId: props.characterId,
  characterName: props.characterName,
  chatSummaries,
  chatDiaries,
  lastSummaryTime,
  lastDiaryTime,
  resetVisibleCount,
  scrollToBottom,
  saveChatImmediate,
  loadOrCreateChat,
  showMoreMenu,
  notifyChatCleared: async () => {
    resetAfterChatCleared();
  },
});

// ===== 開啟新對話：模式選擇（保留當前另開新對話 / 清除當前重開）=====
const newConvMode = ref<"new" | "clear">("new");

/** 群組詳情 / 更多選單觸發「開啟新對話」：重置為預設模式後開啟確認彈窗 */
function onStartNewConversation() {
  newConvMode.value = "new";
  newChatPinToList.value = false;
  newChatInheritPreset.value = true;
  startNewConversation();
}

/** 依所選模式分派：保留當前→新建聊天檔案；清除當前→清空重開 */
async function onConfirmNewConversation(withGreeting: boolean) {
  if (newConvMode.value === "new") {
    // 同步開場白選擇到新建聊天流程
    selectedGreetingIndex.value = newConvGreetingIndex.value;
    showNewConversationConfirm.value = false;
    await createNewChatFile(withGreeting);
  } else {
    await confirmNewConversation(withGreeting);
  }
}

// 停止 AI 生成
function stopAIGeneration() {
  activeToolDecision?.(null);
  activeToolDecision = null;
  pendingToolConfirmation.value = null;
  const task = getChatGenerationTask();
  if (task?.isRemote && task.remoteTaskId) {
    const remoteTaskId = task.remoteTaskId;
    selfHostedSyncStore
      .runSyncActionWithRetry(() => selfHostedSyncStore.createClient().abortGenerationTask(remoteTaskId))
      .catch((error) => console.warn("[ChatScreen] 中止 HF 後台生成失敗", error));
    bgGenerationPoller.unwatchTask(task.remoteTaskId);
  }
  stopChatGeneration();
}

function approvePendingTool(id: string): void {
  if (pendingToolConfirmation.value?.id !== id) return;
  activeToolDecision?.("approve");
}

function rejectPendingTool(id: string): void {
  if (pendingToolConfirmation.value?.id !== id) return;
  activeToolDecision?.("reject");
}

function getActiveStreamingAIMessage() {
  for (let i = messages.value.length - 1; i >= 0; i--) {
    const message = messages.value[i];
    if (message.role === "ai" && message.isStreaming) {
      return message;
    }
  }
  return null;
}

// ===== 流式輸出窗口事件處理 =====

// 處理流式窗口停止
function handleStreamingStop() {
  stopAIGeneration();
}

// 處理流式窗口關閉
async function handleStreamingClose() {
  // 注意：如果流式已經完成（done 事件已處理），訊息已經被解析並添加了
  // 此時只需要隱藏窗口，不需要再次處理訊息

  // 關閉事件是廣播給所有 ChatScreen 監聽者的。視窗緩衝區若不屬於本實例
  // 目前這輪生成，就不能拿它的內容寫訊息（否則會落地別的聊天的回覆）。
  // 本實例從未發起過生成時（ownerId 為 null）一律視為不屬於自己 —— 不能用
  // undefined 去查，那會走「舊呼叫端不受限」的寬鬆分支而撿到別人的內容。
  const ownedCloseContent = _streamingWindowOwnerIdForCurrentGeneration
    ? streamingWindow.getOwnedContent(_streamingWindowOwnerIdForCurrentGeneration)
    : "";

  // 取得目前仍在流式中的 AI 訊息，避免被隱藏的 [繼續] 提示干擾
  const lastMsg = getActiveStreamingAIMessage();
  const closeTurnId = lastMsg?.turnId || currentTurnId.value || "";
  const rawWindowContent = stripPicNote(
    processAiOutputTemplate(applyAIOutputRegex(ownedCloseContent)),
  );
  // 多人卡面對面：<dice> 從正文拿掉，回覆處理完才擲（跟正常完成一樣）
  const { content: windowContent, requests: closeDiceRequests } =
    isGroupChat.value && !useGroupChatParser.value
      ? extractDiceTags(rawWindowContent)
      : { content: rawWindowContent, requests: [] as DiceTagRequest[] };

  // 只有當最後一條訊息還在流式狀態時，才需要處理
  if (
    lastMsg &&
    lastMsg.role === "ai" &&
    lastMsg.isStreaming &&
    (windowContent || closeDiceRequests.length > 0)
  ) {
    const lastMsgIndex = messages.value.findIndex((m) => m.id === lastMsg.id);

    // 關閉窗口時如果還在生成中，先停止生成以避免 done 事件重複處理
    stopAIGeneration();

    // 檢查是否需要解析（包含導演系統標籤）
    if (needsParsing(windowContent)) {
      // 群聊/多人卡模式使用群聊解析器
      if (useGroupChatParser.value) {
        const parsed = parseGroupChatResponse(windowContent, { disabledRegexIds: chatDisabledRegexIds.value });
        if (lastMsgIndex !== -1) {
          messages.value.splice(lastMsgIndex, 1);
        }

        for (let i = 0; i < parsed.messages.length; i++) {
          const parsedMsg = parsed.messages[i];
          const senderInfo = resolveGroupMemberByName(parsedMsg.senderName || "");
          const senderName = senderInfo.canonicalName;
          const senderCharId = senderInfo.characterId;
          const senderAvatar = senderInfo.avatar;

          if (parsedMsg.isGroupAction) {
            const actionMsg = buildGroupActionMessage(
              parsedMsg,
              i,
              applyGroupActionToMetadata(parsedMsg),
            );
            if (actionMsg) messages.value.push(actionMsg);
            continue;
          }
          if (parsedMsg.isRecall) {
            messages.value.push({
              id: `msg_${Date.now()}_${i}`,
              role: "system",
              content: "",
              timestamp: Date.now() + i,
              isRecall: true,
              recallContent: parsedMsg.recallContent,
              senderCharacterId: senderCharId,
              senderCharacterName: senderName,
            });
            continue;
          }
          if (parsedMsg.isPrivateMessage) {
            messages.value.push({
              id: `msg_${Date.now()}_${i}`,
              role: "ai",
              content: parsedMsg.content,
              timestamp: Date.now() + i,
              turnId: closeTurnId || undefined,
              isPrivateMessage: true,
              senderCharacterId: senderCharId,
              senderCharacterName: senderName,
              senderCharacterAvatar: senderAvatar,
            });
            continue;
          }

          // 處理群通話請求（角色發起群通話）
          if (parsedMsg.isGroupCallRequest) {
            if (!showGroupCallModal.value) {
              const callRequestMsg: Message = {
                id: `msg_${Date.now()}_${i}`,
                role: "system",
                content: `${senderName} 發起了群通話${parsedMsg.groupCallRequestReason ? `：${parsedMsg.groupCallRequestReason}` : ""}`,
                timestamp: Date.now() + i,
              };
              messages.value.push(callRequestMsg);

              groupCallStartedAt.value = Date.now();
              groupCallMessages.value = [];
              groupCallParticipants.value = [];

              const initiatorChar = charactersStore.characters.find(
                (c) => c.id === senderCharId,
              );
              if (senderCharId) {
                groupCallParticipants.value.push({
                  characterId: senderCharId,
                  name: senderName,
                  avatar: initiatorChar?.avatar || senderAvatar || "",
                  isSpeaking: false,
                });
              }

              groupCallMessages.value.push({
                type: "system",
                content: `${senderName} 發起了群通話`,
                timestamp: Date.now(),
              });

              if (currentChatData.value?.groupMetadata) {
                currentChatData.value.groupMetadata.callState = {
                  isActive: true,
                  initiatorCharacterId: senderCharId || null,
                  startedAt: groupCallStartedAt.value,
                  participants: senderCharId
                    ? [{ characterId: senderCharId, joinedAt: Date.now() }]
                    : [],
                };
              }

              showGroupCallModal.value = true;
            }
            continue;
          }

          // 處理群通話回應
          if (parsedMsg.isGroupCallResponse) {
            if (parsedMsg.groupCallResponseAction === "join") {
              if (senderCharId) {
                handleGroupCallJoin(senderCharId, senderName);
              }
            } else if (parsedMsg.groupCallResponseAction === "decline") {
              groupCallMessages.value.push({
                type: "system",
                content: `${senderName} 拒絕加入通話${parsedMsg.groupCallDeclineReason ? `：${parsedMsg.groupCallDeclineReason}` : ""}`,
                timestamp: Date.now(),
              });
            }
            continue;
          }

          // 處理加入通話
          if (parsedMsg.isJoinCall) {
            if (senderCharId && showGroupCallModal.value) {
              handleGroupCallJoin(senderCharId, senderName);
            }
            if (parsedMsg.content && showGroupCallModal.value) {
              addGroupCallVoiceMessage(senderName, parsedMsg.content);
            }
            continue;
          }

          // 處理離開通話
          if (parsedMsg.isLeaveCall) {
            if (senderCharId && showGroupCallModal.value) {
              handleGroupCallLeave(
                senderCharId,
                senderName,
                parsedMsg.leaveCallReason,
              );
            }
            if (parsedMsg.content && showGroupCallModal.value) {
              addGroupCallVoiceMessage(senderName, parsedMsg.content);
            }
            continue;
          }

          // 如果群通話進行中，所有訊息都加入通話訊息列表（作為語音）
          if (showGroupCallModal.value) {
            if (parsedMsg.isVoice && parsedMsg.voiceContent) {
              addGroupCallVoiceMessage(senderName, parsedMsg.voiceContent);
              continue;
            }
            if (parsedMsg.content) {
              addGroupCallVoiceMessage(senderName, parsedMsg.content);
              continue;
            }
            if (parsedMsg.isStickerMsg && parsedMsg.stickerMeaning) {
              addGroupCallVoiceMessage(
                senderName,
                `[表情：${parsedMsg.stickerMeaning}]`,
              );
              continue;
            }
            continue;
          }

          // 骰子機器人：生成中途關掉視窗也照樣擲（跟正常完成一樣）
          if (parsedMsg.isDiceRoll) {
            const roll = runDiceCommand(
              diceCommandFromTag({
                expr: parsedMsg.diceExpr,
                reason: parsedMsg.diceReason,
                target: parsedMsg.diceTarget,
              }),
              senderName,
            );
            if (roll) {
              messages.value.push({
                id: `msg_${Date.now()}_${i}_dice`,
                role: "ai",
                content: formatDiceRoll(roll),
                timestamp: Date.now() + i,
                turnId: closeTurnId || undefined,
                senderCharacterId: senderCharId,
                senderCharacterName: senderName,
                senderCharacterAvatar: senderAvatar,
                isDiceRoll: true,
                diceRoll: roll,
              });
            }
            continue;
          }

          if (
            !parsedMsg.content &&
            !parsedMsg.isStickerMsg &&
            !parsedMsg.isVoice &&
            !parsedMsg.isAiImage &&
            !parsedMsg.isShowPic &&
            !parsedMsg.isShowVid &&
            !parsedMsg.isRedpacket &&
            !parsedMsg.isLocation &&
            !parsedMsg.isGift &&
            !parsedMsg.isTransfer
          )
            continue;
          if (isSilencedGroupSender(senderCharId, parsedMsg.senderName || "")) {
            console.log(`[ChatScreen] ${senderName} 已被禁言或移出，略過這則訊息`);
            continue;
          }

          // 表情包：將 stickerMeaning 轉為 MessageBubble 可識別的 [sticker:名稱] 格式
          let windowMsgContent = parsedMsg.content;
          if (parsedMsg.isStickerMsg && parsedMsg.stickerMeaning) {
            windowMsgContent = `[sticker:${parsedMsg.stickerMeaning}]`;
          }
          // AI 圖片：將描述轉為 <pic> 標籤以觸發拍立得渲染
          if (parsedMsg.isAiImage && parsedMsg.imageDescription) {
            windowMsgContent = `<pic>${parsedMsg.imageDescription}</pic>`;
          }
          // 面對面展示圖片/影片
          if (parsedMsg.isShowPic && parsedMsg.showMediaDescription) {
            const promptAttr = parsedMsg.showMediaPrompt ? ` prompt="${parsedMsg.showMediaPrompt}"` : "";
            windowMsgContent = `<show-pic${promptAttr}>${parsedMsg.showMediaDescription}</show-pic>`;
          } else if (parsedMsg.isShowVid && parsedMsg.showMediaDescription) {
            windowMsgContent = `<show-vid>${parsedMsg.showMediaDescription}</show-vid>`;
          }
          // 語音：顯示語音條 UI
          if (parsedMsg.isVoice && parsedMsg.voiceContent) {
            windowMsgContent = `[語音訊息] ${parsedMsg.voiceContent}`;
          }

          const windowGcMsg: Message = {
            id: `msg_${Date.now()}_${i}`,
            role: "ai",
            content: windowMsgContent,
            timestamp: Date.now() + i,
            turnId: closeTurnId || undefined,
            thought: parsedMsg.thought,
            messageType: parsedMsg.isAiImage
              ? "descriptive-image"
              : parsedMsg.isVoice
                ? "audio"
                : undefined,
            imageCaption: parsedMsg.isAiImage
              ? parsedMsg.imageDescription
              : undefined,
            imagePrompt: parsedMsg.imagePrompt,
            imageNegativePrompt: parsedMsg.imageNegativePrompt ?? parsedMsg.showMediaNegativePrompt,
            audioTranscript: parsedMsg.isVoice
              ? parsedMsg.voiceContent
              : undefined,
            senderCharacterId: senderCharId,
            senderCharacterName: senderName,
            senderCharacterAvatar: senderAvatar,
            isRedpacket: parsedMsg.isRedpacket,
            redpacketData: parsedMsg.redpacketData,
            isLocation: parsedMsg.isLocation,
            locationContent: parsedMsg.locationContent,
            plurkShare: parsedMsg.plurkShare,
            ...resolveAiReplyQuote(parsedMsg),
            isGift: parsedMsg.isGift,
            giftName: parsedMsg.giftName,
            giftCard: parsedMsg.giftCard,
            giftDescription: parsedMsg.giftDescription,
            isTransfer: parsedMsg.isTransfer,
            transferType: parsedMsg.transferType,
            transferAmount: parsedMsg.transferAmount,
            transferNote: parsedMsg.transferNote,
            transferStatus: parsedMsg.isTransfer
              ? parsedMsg.transferType === "refund"
                ? "refunded"
                : "pending"
              : undefined,
          };

          // 外賣付款結果/送達（群聊窗口模式）
          applyWaimaiParsedResultToMessage(
            windowGcMsg,
            parsedMsg,
            messages.value,
          );

          messages.value.push(windowGcMsg);

          // 如果文生圖已開啟且有英文 prompt 或中文描述，觸發生圖
          if (
            parsedMsg.isAiImage &&
            (parsedMsg.imagePrompt || parsedMsg.imageDescription)
          ) {
            tryGenerateImageForMessage(
              windowGcMsg.id,
              parsedMsg.imagePrompt,
              parsedMsg.imageDescription,
            );
          }
          // 面對面 show-pic：嘗試生成或搜尋當前畫面圖片
          if (
            parsedMsg.isShowPic &&
            (parsedMsg.showMediaPrompt || parsedMsg.showMediaDescription)
          ) {
            tryGenerateImageForMessage(
              windowGcMsg.id,
              parsedMsg.showMediaPrompt,
              parsedMsg.showMediaDescription,
              "show-pic",
            );
          }
          // MiniMax TTS 語音合成
          processMessageTTS(
            windowGcMsg.id,
            parsedMsg.isVoice && parsedMsg.voiceContent
              ? parsedMsg.voiceContent
              : windowGcMsg.content,
            parsedMsg.isVoice ? { force: true } : undefined,
          );
        }

        if (parsed.messages.length === 0 && windowContent) {
          messages.value.push({
            id: `msg_${Date.now()}_fallback`,
            role: "ai",
            content: parsed.rawOutput || windowContent,
            timestamp: Date.now(),
            turnId: closeTurnId || undefined,
          });
        }
      } else {
        let parsed;
        try {
          parsed = parseAIResponse(windowContent, { disabledRegexIds: chatDisabledRegexIds.value });
        } catch (parseError) {
          console.warn(
            "[ChatScreen] 關閉窗口時 AI 回覆解析失敗，使用原始內容:",
            parseError,
          );
          if (lastMsgIndex !== -1) {
            messages.value.splice(lastMsgIndex, 1);
          }
          messages.value.push({
            id: `msg_${Date.now()}`,
            role: "ai",
            content: windowContent,
            timestamp: Date.now(),
            turnId: closeTurnId || undefined,
          });
          parsed = null;
        }

        if (parsed) {
          console.log("[ChatScreen] 關閉窗口時解析 AI 回覆:", {
            thinking: parsed.thinking ? "有" : "無",
            messageCount: parsed.messages.length,
          });

          // 移除原始的佔位訊息
          if (lastMsgIndex !== -1) {
            messages.value.splice(lastMsgIndex, 1);
          }

          // 為每個解析後的訊息創建獨立的聊天訊息（逐條顯示：多條訊息時每條依字數間隔 0.8～3 秒）
          let _firstNewAiMsgId3: string | undefined;
          const _totalMsgs3 = parsed.messages.length;
          let _shownMsgs3 = 0;
          // 📱 小手機劇本格式：預先決定每條訊息的左右分邊（含 AI 沒下前綴時的交替 fallback）
          const _theaterRoleMap3 = _theaterPhoneScriptForCurrentGeneration
            ? computeTheaterPhoneScriptRoleMap(
                parsed.messages,
                userStore.currentPersona?.name,
                currentCharacter.value?.data?.name || props.characterName,
              )
            : null;
          for (let i = 0; i < parsed.messages.length; i++) {
            const parsedMsg = parsed.messages[i];

            // 處理情頭動作（在建立訊息之前執行，避免產生空白氣泡）
            if (parsedMsg.isCoupleAvatar && parsedMsg.coupleAvatarAction) {
              await handleCoupleAvatarAction(parsedMsg.coupleAvatarAction);
              if (!parsedMsg.content) continue;
            }

            // 📱 小劇場小手機劇本格式：套用預先計算的分邊決策（含 fallback 交替）
            let messageRoleWindowClose: "user" | "ai" | "system" = "ai";
            if (_theaterRoleMap3) {
              const decision = _theaterRoleMap3.get(i);
              if (decision) {
                messageRoleWindowClose = decision.role;
                parsedMsg.content = decision.content;
              }
            }

            const newMessage: Message = {
              id: `msg_${Date.now()}_${i}`,
              role: messageRoleWindowClose,
              content:
                parsedMsg.isAiImage && parsedMsg.imageDescription
                  ? `<pic>${parsedMsg.imageDescription}</pic>`
                  : parsedMsg.isShowPic && parsedMsg.showMediaDescription
                    ? `<show-pic${parsedMsg.showMediaPrompt ? ` prompt="${parsedMsg.showMediaPrompt}"` : ""}>${parsedMsg.showMediaDescription}</show-pic>`
                    : parsedMsg.isShowVid && parsedMsg.showMediaDescription
                      ? `<show-vid>${parsedMsg.showMediaDescription}</show-vid>`
                      : parsedMsg.isHtmlBlock
                        ? ""
                        : parsedMsg.isVoice
                          ? `[語音訊息] ${parsedMsg.voiceContent || ""}`
                          : parsedMsg.content,
              timestamp: Date.now() + i,
              turnId: closeTurnId || undefined,
              thought: parsedMsg.thought,
              isTimetravel: parsedMsg.isTimetravel,
              timetravelContent: parsedMsg.timetravelContent,
              isRedpacket: parsedMsg.isRedpacket,
              redpacketData: parsedMsg.redpacketData,
              isLocation: parsedMsg.isLocation,
              locationContent: parsedMsg.locationContent,
              plurkShare: parsedMsg.plurkShare,
              ...resolveAiReplyQuote(parsedMsg),
              isGift: parsedMsg.isGift,
              giftName: parsedMsg.giftName,
              giftCard: parsedMsg.giftCard,
              giftDescription: parsedMsg.giftDescription,
              // 轉帳相關
              isTransfer: parsedMsg.isTransfer,
              transferType: parsedMsg.transferType,
              transferAmount: parsedMsg.transferAmount,
              transferNote: parsedMsg.transferNote,
              transferStatus: parsedMsg.isTransfer
                ? parsedMsg.transferType === "refund"
                  ? "refunded"
                  : "pending"
                : undefined,
              // 換頭像相關
              isAvatarChange: parsedMsg.isAvatarChange,
              avatarChangeAction: parsedMsg.avatarChangeAction,
              avatarChangeMood: parsedMsg.avatarChangeMood,
              avatarChangeDesc: parsedMsg.avatarChangeDesc,
              // AI 圖片相關
              messageType: parsedMsg.isCharRecall
                ? undefined
                : parsedMsg.isAiImage
                  ? "descriptive-image"
                  : parsedMsg.isVoice
                    ? "audio"
                    : undefined,
              imageCaption: parsedMsg.isAiImage
                ? parsedMsg.imageDescription
                : undefined,
              imagePrompt: parsedMsg.imagePrompt,
              imageNegativePrompt: parsedMsg.imageNegativePrompt ?? parsedMsg.showMediaNegativePrompt,
              // HTML 區塊相關
              isHtmlBlock: parsedMsg.isHtmlBlock,
              htmlContent: parsedMsg.isHtmlBlock
                ? parsedMsg.content
                : undefined,
              // 語音訊息相關
              audioTranscript: parsedMsg.isCharRecall
                ? undefined
                : parsedMsg.isVoice
                  ? parsedMsg.voiceContent
                  : undefined,
              // 角色撤回相關（線上模式）
              isCharRecall: parsedMsg.isCharRecall,
              charRecallType: parsedMsg.charRecallType,
              charRecallContent: parsedMsg.charRecallContent,
              charRecallHints: parsedMsg.charRecallHints,
              // 模式切換請求相關
              isFaceToFaceRequest: parsedMsg.isFaceToFaceRequest,
              faceToFaceRequestReason: parsedMsg.faceToFaceRequestReason,
              faceToFaceRequestStatus: parsedMsg.isFaceToFaceRequest
                ? "pending"
                : undefined,
              isOnlineModeRequest: parsedMsg.isOnlineModeRequest,
              onlineModeRequestReason: parsedMsg.onlineModeRequestReason,
              onlineModeRequestStatus: parsedMsg.isOnlineModeRequest
                ? "pending"
                : undefined,
            };

            // 外賣付款結果/送達（窗口關閉時解析）
            applyWaimaiParsedResultToMessage(
              newMessage,
              parsedMsg,
              messages.value,
            );

            // 逐條顯示延遲：多條訊息時，依這則的字數決定間隔
            if (_totalMsgs3 > 1) {
              await _delay(_messageRenderDelay(parsedMsg));
            }
            _shownMsgs3++;
            if (parsedMsg.isCharRecall) {
              const recallContent = parsedMsg.charRecallContent || "";
              const tempMsg: Message = {
                ...newMessage,
                isCharRecall: false,
                charRecallType: undefined,
                _isPendingRecall: true,
                content: parsedMsg.isVoice
                  ? `[語音訊息] ${parsedMsg.voiceContent || ""}`
                  : recallContent,
                messageType: parsedMsg.isVoice ? "audio" : undefined,
                audioTranscript: parsedMsg.isVoice ? parsedMsg.voiceContent : undefined,
              };
              messages.value.push(tempMsg);
              scrollToBottom();
              setTimeout(() => {
                const idx = messages.value.findIndex((m) => m.id === tempMsg.id);
                if (idx !== -1) {
                  const current = messages.value[idx];
                  messages.value.splice(idx, 1, {
                    ...newMessage,
                    id: `${newMessage.id}_recall`,
                    audioBlobId: current.audioBlobId,
                    audioMimeType: current.audioMimeType,
                    audioDuration: current.audioDuration,
                    audioWaveform: current.audioWaveform,
                    ttsAudioUrl: current.ttsAudioUrl,
                    ttsSegments: current.ttsSegments,
                    ttsRawContent: current.ttsRawContent,
                  });
                }
              }, 3000);
            } else {
              messages.value.push(newMessage);
              scrollToBottom();
            }

            // 記錄第一條新 AI 訊息的 ID，用於好感度快照綁定
            if (!_firstNewAiMsgId3 && newMessage.role === "ai") {
              _firstNewAiMsgId3 = newMessage.id;
            }

            // 處理換頭像動作
            if (parsedMsg.isAvatarChange && parsedMsg.avatarChangeAction) {
              await handleAvatarChange(
                parsedMsg.avatarChangeAction,
                parsedMsg.avatarChangeMood,
                parsedMsg.avatarChangeDesc,
              );
            }


            // 如果文生圖已開啟且有英文 prompt 或中文描述，觸發生圖
            if (
              parsedMsg.isAiImage &&
              (parsedMsg.imagePrompt || parsedMsg.imageDescription)
            ) {
              tryGenerateImageForMessage(
                newMessage.id,
                parsedMsg.imagePrompt,
                parsedMsg.imageDescription,
              );
            }
            // 面對面 show-pic：嘗試生成或搜尋當前畫面圖片
            if (
              parsedMsg.isShowPic &&
              (parsedMsg.showMediaPrompt || parsedMsg.showMediaDescription)
            ) {
              tryGenerateImageForMessage(
                newMessage.id,
                parsedMsg.showMediaPrompt,
                parsedMsg.showMediaDescription,
                "show-pic",
              );
            }
            // MiniMax TTS 語音合成
            processMessageTTS(
              newMessage.id,
              parsedMsg.isVoice && parsedMsg.voiceContent
                ? parsedMsg.voiceContent
                : newMessage.content,
              parsedMsg.isVoice ? { force: true } : undefined,
            );
          }

          // 將原始 <update> 區塊附加到最後一條 AI 訊息，供重新掃描使用
          if (parsed.rawUpdateBlock) {
            const lastAiMsg = [...messages.value]
              .reverse()
              .find((m) => m.role === "ai" && m.turnId === currentTurnId.value);
            if (lastAiMsg) {
              lastAiMsg._rawAffinityBlock = parsed.rawUpdateBlock;
            }
          }

          // 處理好感度更新（窗口關閉時解析）
          if (parsed.hasAffinityUpdate && parsed.affinityUpdates) {
            _handleAffinityUpdates(parsed.affinityUpdates, _firstNewAiMsgId3);
          }
          afterAffinityAiReply(_firstNewAiMsgId3, !!parsed.affinityUpdates?.length);

          // 處理角色動作標籤（封鎖、解封、道歉外賣等）— 窗口關閉時解析
          if (
            parsed.charActions &&
            parsed.charActions.length > 0 &&
            currentChatId.value
          ) {
            const blockSvc = BlockService.getInstance();
            for (const action of parsed.charActions) {
              if (action.action === "block-user") {
                const didBlock = await blockSvc.handleCharacterBlock(
                  currentChatId.value,
                  action.reason || "",
                );
                const updatedChat = await refreshBlockStateFromStorage();
                if (!didBlock) continue;
                currentBlockedAt.value = updatedChat?.blockState?.blockedAt ?? Date.now();
                isBlockedByChar.value = true;
                const alreadyHasBlockNotif3 = messages.value.some(
                  (m) => m.isCharBlockedNotification,
                );
                if (!alreadyHasBlockNotif3) {
                  messages.value.push({
                    id: `msg_blocked_${Date.now()}`,
                    role: "system",
                    content: "對方已將你封鎖",
                    timestamp: Date.now(),
                    isCharBlockedNotification: true,
                    charBlockedReason: action.reason || "",
                  });
                }
              } else if (action.action === "unblock-user") {
                await blockSvc.handleCharacterUnblock(currentChatId.value);
                currentBlockedAt.value = 0;
                isBlockedByChar.value = false;
                await refreshBlockStateFromStorage();
              } else if (action.action === "apology-food") {
                try {
                  const { default: ApologyFoodService } = await import("@/services/ApologyFoodService");
                  const charId = props.characterId || currentCharacter.value?.id || "";
                  await ApologyFoodService.getInstance().handleApologyFood(
                    currentChatId.value,
                    charId,
                    action.item || "",
                    action.message || "",
                  );
                  console.log("[ChatScreen] 窗口關閉時道歉外賣已觸發:", { item: action.item, message: action.message });
                } catch (err) {
                  console.error("[ChatScreen] 窗口關閉時道歉外賣處理失敗:", err);
                }
              }
            }
          }

          // 如果沒有解析出任何訊息 **或** 解析出的訊息全被過濾，保留原始內容
          if (parsed.messages.length === 0 || _shownMsgs3 === 0) {
            if (_shownMsgs3 === 0 && parsed.messages.length > 0) {
              console.warn(
                "[ChatScreen] 窗口關閉：所有解析訊息被過濾，觸發 fallback",
                { parsedCount: parsed.messages.length },
              );
            }
            const fallbackContent = parsed.rawOutput || windowContent;
            const strippedFallback = fallbackContent.replace(/<[^>]*>/g, "").trim();
            if (strippedFallback) {
              const fallbackMessage: Message = {
                id: `msg_${Date.now()}`,
                role: "ai",
                content: fallbackContent,
                timestamp: Date.now(),
                turnId: currentTurnId.value || undefined,
              };
              messages.value.push(fallbackMessage);
            }
          }
        }
      } // end else (non-group-chat)
    } else if (!windowContent.trim()) {
      // 只寫了 <dice>（拿掉後沒有正文）：不留空白氣泡，骰子在下面照樣擲
      if (lastMsgIndex !== -1) messages.value.splice(lastMsgIndex, 1);
    } else {
      // 不需要解析，直接使用原始內容
      // 但仍需抽取心聲標記（ˇ想法ˇ 或 ~(想法)~），否則心聲氣泡無法點擊 / 編輯
      let _wClean = windowContent;
      let _wThought: string | undefined;
      const _wtnNew = windowContent.match(/ˇ([^ˇ]+)ˇ/g);
      if (_wtnNew && _wtnNew.length > 0) {
        const _im = _wtnNew[_wtnNew.length - 1].match(/ˇ([^ˇ]+)ˇ/);
        if (_im) _wThought = _im[1];
        _wClean = windowContent.replace(/\s*ˇ[^ˇ]+ˇ/g, "").trim();
      } else {
        const _wtnOld = windowContent.match(/~\(([^)]+)\)~/g);
        if (_wtnOld && _wtnOld.length > 0) {
          const _im = _wtnOld[_wtnOld.length - 1].match(/~\(([^)]+)\)~/);
          if (_im) _wThought = _im[1];
          _wClean = windowContent.replace(/\s*~\([^)]+\)~/g, "").trim();
        }
      }
      lastMsg.content = _wClean;
      lastMsg.thought = _wThought;
      lastMsg.isStreaming = false;
    }

    if (closeDiceRequests.length > 0) {
      appendCharDiceRolls(closeDiceRequests, closeTurnId);
    }
    await settleTransfersAfterReply();
    // 保存聊天
    saveChat();
  }

  // 隱藏窗口並重置狀態
  streamingWindow.hide();
  streamingWindow.reset();
}

// 處理流式窗口最小化（由全局事件觸發）
function handleStreamingMinimize() {
  isMinimizing.value = true;
  // 延遲一幀後執行最小化，讓動畫有時間開始
  nextTick(() => {
    streamingWindow.minimize();
    // 動畫結束後重置標記
    setTimeout(() => {
      isMinimizing.value = false;
    }, 350);
  });
}

// 處理從最小化恢復（由全局事件觸發）
function handleStreamingRestore() {
  streamingWindow.restore();
}

// 頂欄「正在輸入...」：這次回覆用串流視窗時可以點開
const canOpenStreamingWindow = computed(
  () => useStreamingWindowEnabled.value && streamingWindow.windowState.value !== "hidden",
);

// 聊天設定選單「查看上次輸出」：打開這個聊天上一則回覆的視窗（含調試資訊）
const lastOutputState = computed(() => {
  if (!useStreamingWindowEnabled.value || !currentChatId.value) return "off" as const;
  return streamingWindow.getLastOutputState(currentChatId.value);
});

function openLastOutput() {
  showChatSettingsMenu.value = false;
  if (currentChatId.value) streamingWindow.openLastChatOutput(currentChatId.value);
}

// ===== 流式窗口事件註冊 composable =====
const { registerStreamingHandlers, unregisterStreamingHandlers } =
  useChatStreamingHandlers({
    streamingWindow,
    onClose: handleStreamingClose,
    onStop: handleStreamingStop,
    onMinimize: handleStreamingMinimize,
    onRestore: handleStreamingRestore,
  });

// 處理返回
async function handleBack() {
  // 如果正在流式輸出，不中斷生成，讓它在後台繼續
  // 只需要隱藏流式窗口（如果可見）
  if (isGenerating.value && streamingWindow.isVisible.value) {
    // 最小化流式窗口而不是關閉，讓用戶可以在其他地方看到進度
    streamingWindow.minimize();
    console.log("[ChatScreen] 離開聊天介面，生成將在後台繼續");
  }

  // 暫存輸入框草稿
  if (currentChatId.value) {
    chatStore.saveDraft(currentChatId.value, inputText.value);
  }

  // 只有完整 hydration 後才可保存。否則快速返回會用 appearance: undefined
  // 覆蓋 IDB 中已存在的聊天桌布與氣泡色；快速連點也只能發起一次離場保存。
  if (isChatHydrated.value && !hasStartedExitSave.value) {
    hasStartedExitSave.value = true;
    // 不等待，避免阻塞返回 UI；卸載清理會透過 hasStartedExitSave 避免重複保存。
    saveChatImmediate().catch((err) => {
      console.error("[ChatScreen] handleBack saveChatImmediate failed:", err);
    });
  } else if (!isChatHydrated.value) {
    console.info("[ChatScreen] 聊天尚未完成載入，跳過返回保存以保護既有 metadata");
  }

  emit("back");
}

// 處理設定
function handleSettings() {
  showRail.value = false;
  emit("settings");
}

// 切換更多選單
function toggleMoreMenu() {
  showMoreMenu.value = !showMoreMenu.value;
  // 關閉其他選單
  showChatSettingsMenu.value = false;
  showGameMenu.value = false;
}

function openChatDetails() {
  closeMenus();
  isClosingChatDetails = false;
  showChatDetails.value = true;
  // 推入一筆瀏覽器歷史，讓「返回上一頁」先關閉詳情頁而非離開聊天
  if (typeof window !== "undefined") {
    window.history.pushState(
      { ...(window.history.state || {}), __chatDetails: true },
      "",
    );
  }
}

// 關閉詳情頁：若是透過 openChatDetails 推入的歷史條目，改用 history.back()
// 觸發 popstate 來關閉，保持瀏覽器歷史一致；否則直接隱藏。
function closeChatDetails() {
  if (isClosingChatDetails) return;

  if (
    typeof window !== "undefined" &&
    window.history.state?.__chatDetails
  ) {
    isClosingChatDetails = true;
    window.history.back();
  } else {
    showChatDetails.value = false;
    isClosingChatDetails = false;
  }
}

// 監聽返回鍵：詳情頁開啟時，返回鍵先關閉詳情頁
function handleChatDetailsPopState() {
  isClosingChatDetails = false;
  if (showChatDetails.value) {
    showChatDetails.value = false;
  }
}

// 切換小遊戲選單
function toggleGameMenu() {
  showGameMenu.value = !showGameMenu.value;
  // 關閉其他選單
  showMoreMenu.value = false;
  showChatSettingsMenu.value = false;
  showPersonaSelector.value = false;
}

type ChatGameModalType = "dishwashing" | "fishing" | "gambling" | "merit";

// 打開小遊戲
function openGame(game: ChatGameModalType) {
  showGameMenu.value = false;
  showRail.value = false;
  switch (game) {
    case "dishwashing":
      showDishWashingGame.value = true;
      break;
    case "fishing":
      showFishingGame.value = true;
      break;
    case "gambling":
      showGamblingGame.value = true;
      break;
    case "merit":
      showMeritHub.value = true;
      break;
  }
  enterGameScreen(game);
}

function closeGameModal(game: ChatGameModalType) {
  switch (game) {
    case "dishwashing":
      showDishWashingGame.value = false;
      break;
    case "fishing":
      showFishingGame.value = false;
      break;
    case "gambling":
      showGamblingGame.value = false;
      break;
    case "merit":
      showMeritHub.value = false;
      break;
  }
  leaveGameScreen(game);
}

// 切換聊天設定選單
function toggleChatSettingsMenu() {
  showChatSettingsMenu.value = !showChatSettingsMenu.value;
  // 關閉其他選單
  showMoreMenu.value = false;
  showPersonaSelector.value = false;
}

// 切換面對面模式（聊天專屬）
async function toggleFaceToFaceMode() {
  chatFaceToFaceMode.value = !chatFaceToFaceMode.value;
  await saveChat();
  if (!chatFaceToFaceMode.value) promptStoryClockReturn();
}

// 面對面設定面板（全域面對面提示詞開關）
const showF2FPanel = ref(false);
function openF2FPanel() {
  showChatSettingsMenu.value = false;
  showF2FPanel.value = true;
}

// 切換夜晚模式
async function toggleNightMode() {
  settingsStore.toggleNightMode();
  await settingsStore.saveSettings();
  // watch 會自動同步到 theme store
}

// 切換防截斷（全域設定）
async function toggleAntiTruncation() {
  settingsStore.toggleAntiTruncation();
  await settingsStore.saveSettings();
}

// 切換聊天勿擾模式（從選單）
async function toggleChatDoNotDisturb() {
  chatDoNotDisturb.value = !chatDoNotDisturb.value;
  await saveChatImmediate();
}

// 切換感知現實時間
async function toggleRealTimeAwareness() {
  chatEnableRealTimeAwareness.value = !chatEnableRealTimeAwareness.value;
  await saveChatImmediate();
}

// 改字被發現的機率（滑桿拖動中會連續觸發，用延遲儲存）
function setEditNoticeChance(value: number) {
  chatEditNoticeChance.value = clampEditNoticeChance(value);
  saveChat();
}

// 允許角色暫時離開（聊天設定開關）
function setCharAwayEnabled(value: boolean) {
  charAwayEnabled.value = value;
  saveChat();
}

// 允許角色睡覺（聊天設定開關）
function setCharSleepEnabled(value: boolean) {
  charSleepEnabled.value = value;
  saveChat();
}

// 允許角色排忙碌行程（聊天設定開關）；關掉時預約也一併取消
function setCharBusyEnabled(value: boolean) {
  charBusyEnabled.value = value;
  saveChat();
  if (!value && currentChatId.value) {
    void import("@/services/charAwayRuntime").then((m) =>
      m.cancelCharAwayPlan(currentChatId.value!),
    );
  }
}

// 讓他傳噗給你：提示詞列幾則最近的噗（0＝關閉）
function setPlurkShareCount(value: number) {
  chatPlurkShareCount.value = value;
  saveChat();
}

// 跳轉時間（假時間功能）
async function handleTimeJump() {
  const input = timeJumpInput.value.trim();
  if (!input) return;
  // datetime-local 的值已經是 ISO 格式，直接傳給 jumpToTime
  const result = fakeTime.jumpToTime(input);
  if (result === true) {
    timeJumpInput.value = "";
    showToast("已跳轉時間");
    await saveChat();
  } else {
    showToast(result);
  }
}

// 切換電話決定設定（從選單）
async function togglePhoneDecisionFromMenu() {
  enablePhoneDecision.value = !enablePhoneDecision.value;
  await saveChatImmediate();
}

// ===== NovelAI 文生圖設定 =====
const showNovelAISettingsModal = ref(false);

function toggleNovelAIImage() {
  settingsStore.novelAIImage.enabled = !settingsStore.novelAIImage.enabled;
  settingsStore.saveSettings();
}

function toggleNovelAIUseUserTag() {
  settingsStore.novelAIImage.useUserTag =
    !settingsStore.novelAIImage.useUserTag;
  settingsStore.saveSettings();
}

async function toggleChatImageSearch() {
  chatImageSearchEnabled.value = !chatImageSearchEnabled.value;
  if (!chatImageSearchEnabled.value) {
    showImageSearchPanel.value = false;
  }
  await saveChatImmediate();
}

function openNovelAISettings() {
  showChatSettingsMenu.value = false;
  showNovelAISettingsModal.value = true;
}

async function closeNovelAISettings() {
  showNovelAISettingsModal.value = false;
  // 關閉時也保存，避免用戶點擊 overlay / X / 取消後設定丟失
  await settingsStore.saveSettings();
}

async function saveNovelAISettings() {
  await settingsStore.saveSettings();
  showNovelAISettingsModal.value = false;
}

// NAI 配置導出
function exportNovelAIConfig() {
  const config = {
    _type: "aguaphone-nai-config",
    _version: 1,
    _exportedAt: new Date().toISOString(),
    enabled: settingsStore.novelAIImage.enabled,
    apiKey: settingsStore.novelAIImage.apiKey,
    model: settingsStore.novelAIImage.model,
    width: settingsStore.novelAIImage.width,
    height: settingsStore.novelAIImage.height,
    steps: settingsStore.novelAIImage.steps,
    scale: settingsStore.novelAIImage.scale,
    sampler: settingsStore.novelAIImage.sampler,
    seed: settingsStore.novelAIImage.seed,
    negativePrompt: settingsStore.novelAIImage.negativePrompt,
    positivePromptPrefix: settingsStore.novelAIImage.positivePromptPrefix,
    positivePromptSuffix: settingsStore.novelAIImage.positivePromptSuffix,
    useUserTag: settingsStore.novelAIImage.useUserTag,
    cfgRescale: settingsStore.novelAIImage.cfgRescale,
    noiseSchedule: settingsStore.novelAIImage.noiseSchedule,
    dynamicThresholding: settingsStore.novelAIImage.dynamicThresholding,
    varietyBoost: settingsStore.novelAIImage.varietyBoost,
    qualityPreset: settingsStore.novelAIImage.qualityPreset,
    ucPresetId: settingsStore.novelAIImage.ucPresetId,
    useProxy: settingsStore.novelAIImage.useProxy,
    proxyBaseUrl: settingsStore.novelAIImage.proxyBaseUrl,
    apiSource: settingsStore.novelAIImage.apiSource,
    customBaseUrl: settingsStore.novelAIImage.customBaseUrl,
    openaiModel: settingsStore.novelAIImage.openaiModel,
    provider: settingsStore.novelAIImage.provider,
    gpt: settingsStore.novelAIImage.gpt,
    banana: settingsStore.novelAIImage.banana,
    midjourney: settingsStore.novelAIImage.midjourney,
    modelControlsPrompt: settingsStore.novelAIImage.modelControlsPrompt,
    selfReview: settingsStore.novelAIImage.selfReview,
    selfReviewMaxRounds: settingsStore.novelAIImage.selfReviewMaxRounds,
    showOwnImagesToModel: settingsStore.novelAIImage.showOwnImagesToModel,
  };

  const json = JSON.stringify(config, null, 2);
  const blob = new Blob([json], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `nai-config-${new Date().toISOString().slice(0, 10)}.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

// 文生圖設定畫面：目前選的生圖服務（NovelAI / GPT / Banana / MJ / Niji）
const imgProvider = computed(
  () => settingsStore.novelAIImage.provider ?? "novelai",
);
const imgIsNovelAI = computed(() => imgProvider.value === "novelai");
const imgIsMidjourney = computed(
  () => imgProvider.value === "midjourney" || imgProvider.value === "niji",
);
// 舊資料或匯入檔可能沒有各服務的子設定，畫面綁定前先補上
watch(
  imgProvider,
  () => {
    const nai = settingsStore.novelAIImage;
    if (!nai.gpt || !nai.banana || !nai.midjourney) {
      applySavedNovelAIImageSettings(nai, { ...nai });
    }
  },
  { immediate: true },
);
const gptImg = computed(() => settingsStore.novelAIImage.gpt!);
const bananaImg = computed(() => settingsStore.novelAIImage.banana!);
const mjImg = computed(() => settingsStore.novelAIImage.midjourney!);
// MJ 的 stylize 用文字框，空字串存成 null（不指定）
const mjStylizeInput = computed({
  get: () => mjImg.value.stylize ?? "",
  set: (v: string | number) => {
    const n = Number(v);
    mjImg.value.stylize = v === "" || v == null || Number.isNaN(n) ? null : n;
  },
});
const imgModelSuggestions = computed(() =>
  imgProvider.value === "gpt"
    ? GPT_IMAGE_MODEL_SUGGESTIONS
    : BANANA_MODEL_SUGGESTIONS,
);
const imgProviderModels = ref<string[]>([]);
const imgProviderModelsLoading = ref(false);
const imgProviderModelsMessage = ref("");
watch(imgProvider, () => {
  imgProviderModels.value = [];
  imgProviderModelsMessage.value = "";
});
async function loadImageProviderModels() {
  imgProviderModelsLoading.value = true;
  imgProviderModelsMessage.value = "";
  try {
    const models = await fetchImageProviderModels(settingsStore.novelAIImage);
    imgProviderModels.value = models;
    imgProviderModelsMessage.value = models.length
      ? `連線成功，共 ${models.length} 個生圖模型`
      : "連線成功，但沒有列出生圖模型，請手動填寫";
  } catch (e) {
    imgProviderModels.value = [];
    imgProviderModelsMessage.value =
      e instanceof Error ? e.message : "取得模型失敗";
  } finally {
    imgProviderModelsLoading.value = false;
  }
}

// NAI 設定畫面：依模型決定能選哪些預設、哪些進階選項
const naiIsOpenAIFormat = computed(
  () => settingsStore.novelAIImage.apiSource === "openai",
);
// 步數、CFG、採樣器等 NovelAI 參數：只有 NovelAI 原生格式才有
const naiShowNaiParams = computed(
  () => imgIsNovelAI.value && !naiIsOpenAIFormat.value,
);
// 套用官方預設要看的模型：OpenAI 格式看填的模型名稱（不是 NAI 模型就不套）；其他服務不套
const naiPresetModel = computed(() =>
  !imgIsNovelAI.value
    ? ""
    : naiIsOpenAIFormat.value
      ? settingsStore.novelAIImage.openaiModel?.trim() || ""
      : settingsStore.novelAIImage.model,
);
const naiUcPresetOptions = computed(() =>
  getUcPresetOptions(naiPresetModel.value),
);
const naiQualityPresetOptions = computed(() =>
  getQualityPresetOptions(naiPresetModel.value),
);
const naiIsMediumModel = computed(
  () => settingsStore.novelAIImage.model === "nai-diffusion-5-full-medium",
);

// 換模型時，把這個模型沒有的選項換成可用的，選單才不會變空白
watch(naiPresetModel, (model) => {
  const nai = settingsStore.novelAIImage;
  const known = novelAIModels.find((m) => m.value === model)?.value;
  if (known) {
    // 快速版送出時固定 Heavy，不要蓋掉使用者原本的選擇
    if (known !== "nai-diffusion-5-full-medium") {
      nai.ucPresetId = resolveUcPresetId(known, nai.ucPresetId);
    }
    nai.qualityPreset = resolveQualityPreset(known, nai.qualityPreset);
  }
  if (!naiIsOpenAIFormat.value && !isV3Model(model) && nai.noiseSchedule === "native") {
    nai.noiseSchedule = "karras";
  }
});

// NAI 第三方（OpenAI 格式）模型清單
const naiThirdPartyModels = ref<string[]>([]);
const naiModelsLoading = ref(false);
const naiModelsMessage = ref("");

async function loadNAIThirdPartyModels() {
  naiModelsLoading.value = true;
  naiModelsMessage.value = "";
  try {
    const models = await fetchThirdPartyModels(
      settingsStore.novelAIImage.customBaseUrl || "",
      settingsStore.novelAIImage.apiKey,
    );
    naiThirdPartyModels.value = models;
    naiModelsMessage.value = models.length
      ? `連線成功，共 ${models.length} 個模型`
      : "連線成功，但沒有列出模型，請手動填寫";
    if (!settingsStore.novelAIImage.openaiModel?.trim() && models.length) {
      settingsStore.novelAIImage.openaiModel = models[0];
    }
  } catch (e) {
    naiThirdPartyModels.value = [];
    naiModelsMessage.value = e instanceof Error ? e.message : "取得模型失敗";
  } finally {
    naiModelsLoading.value = false;
  }
}

// NAI 配置導入
const naiConfigFileInput = ref<HTMLInputElement | null>(null);

function triggerNAIConfigImport() {
  naiConfigFileInput.value?.click();
}

async function handleNAIConfigImport(event: Event) {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  if (!file) return;

  try {
    const text = await file.text();
    const config = JSON.parse(text);

    // 驗證格式
    if (config._type !== "aguaphone-nai-config") {
      alert("無效的 NAI 配置檔案：格式不正確");
      return;
    }

    // 寫入設定（跳過元資料欄位）；舊版匯出的 ucPreset／qualityToggle 會轉成新欄位
    const savedConfig = { ...config };
    delete savedConfig._type;
    delete savedConfig._version;
    delete savedConfig._exportedAt;
    applySavedNovelAIImageSettings(settingsStore.novelAIImage, savedConfig);

    await settingsStore.saveSettings();
    alert("NAI 配置已成功導入！");
  } catch (e) {
    console.error("[NAI Config Import] 失敗:", e);
    alert("導入失敗：檔案格式錯誤或已損壞");
  } finally {
    // 清空 input，允許再次選擇同一個檔案
    input.value = "";
  }
}

// 打開聊天資訊面板；統計從完整 IDB 聊天資料計算，不使用目前分頁窗口。
async function openChatInfo() {
  console.log("[ChatScreen] 打開聊天資訊面板");
  showMoreMenu.value = false;

  chatInfoStats.value = null;
  const chatId = currentChatId.value;
  if (chatId) {
    try {
      await saveChatImmediate();
      chatInfoStats.value = await loadMessageStats(chatId);
    } catch (error) {
      console.warn("[ChatScreen] 載入聊天統計失敗，使用目前視窗資料:", error);
    }
  }

  showChatInfoModal.value = true;
}

// 更新電話決定設定
async function updatePhoneDecision(value: boolean) {
  enablePhoneDecision.value = value;
  await saveChat();
}

// 更新勿擾模式設定
async function updateDoNotDisturb(value: boolean) {
  chatDoNotDisturb.value = value;
  await saveChat();
}

// 關閉選單（不關閉表情包面板）
function closeMenus() {
  showMoreMenu.value = false;
  showMoreFeatures.value = false;
  showPersonaSelector.value = false;
  showChatSettingsMenu.value = false;
  showGameMenu.value = false;
  showChatFilesPanel.value = false;
  showStickerPanel.value = false;
  // 走 closeChatDetails 才會一併退掉詳情的歷史條目
  if (showChatDetails.value) closeChatDetails();
}

// ===== AI 記憶管理 =====
// 函數定義在 saveChat 之後

function convertStoredMessageToUiMessage(m: ChatMessage, chat: Chat): Message {
  return mapStoredMessageToUiMessage(m, chat, {
    characters: charactersStore.characters,
    syncModeRequestFieldsFromContent,
  });
}

// 載入或創建聊天
async function loadOrCreateChat(overrideChatId?: string) {
  chatPerfMark("loadOrCreate:start", {
    overrideChatId: overrideChatId ?? null,
    propChatId: props.chatId,
  });
  if (pendingToolConfirmation.value && overrideChatId && overrideChatId !== currentChatId.value) {
    activeToolDecision?.(null);
    activeToolDecision = null;
    pendingToolConfirmation.value = null;
  }
  if (overrideChatId && overrideChatId !== currentChatId.value) {
    liveToolActivity.value = [];
    liveDrawSession.value = null;
  }
  // 此函式結尾會用 IDB 讀回的內容整份取代 messages。若還有 debounce 中的儲存
  // 尚未寫入（addUserMessage 走的是 400ms debounce），必須先落地，否則剛送出的
  // 訊息會在重新載入時從畫面與記憶體一起消失。
  if (!overrideChatId) {
    await flushPendingSave();
  }
  isChatHydrated.value = false;
  pagingGeneration += 1;
  isLoadingMore.value = false;
  cleanupLoadMoreObserver();
  await db.init();
  resetVisibleCount();
  messagePageBefore = null;
  hasMoreChatMessages.value = false;
  allMessagesLoaded = false;
  fullHistoryMessages = null;
  fullHistoryLoadPromise = null;

  // 確保設定已載入
  if (settingsStore.isLoading) {
    await settingsStore.loadSettings();
  }

  const targetChatId = overrideChatId || props.chatId;

  if (targetChatId) {
    // 載入現有聊天
    try {
      const chat = await loadChatById(targetChatId);
      if (chat) {
        chatPerfMark("loadOrCreate:chatLoaded", {
          chatId: chat.id,
          metadataMessageCount: chat.messageCount ?? null,
        });
        currentChatId.value = chat.id;
        currentChatData.value = chat;

        // 載入封鎖狀態
        await loadBlockState();

        // 初始化聊天變量（{{getvar}} / {{setvar}} 宏系統）
        chatVariablesStore.initForChatFromRecord(chat);
        getMacroEngine().registerVarMacros(chatVariablesStore, () =>
          isGroupChat.value ? "gc" : chatFaceToFaceMode.value ? "f2f" : "online",
        );

        // 清除未讀計數（只更新 metadata，不寫入訊息）
        if (chat.unreadCount) {
          chat.unreadCount = 0;
          await setLocalChatUnreadCount(chat.id, 0);
        }

        let initialPage;
        try {
          initialPage = await loadMessagePage(chat.id, MESSAGE_PAGE_SIZE);
        } catch (error) {
          chatPerfMark("loadOrCreate:pageFailed", {
            name: error instanceof Error ? error.name : typeof error,
            message: error instanceof Error ? error.message : String(error),
          });
          console.warn("[ChatScreen] 首屏分頁載入失敗，回退完整訊息載入:", error);
          const rawMessages = await loadAndRepairChatMessages(chat);
          initialPage = {
            messages: rawMessages,
            before: null,
            hasMore: false,
          };
          allMessagesLoaded = true;
        }
        const rawMessages = initialPage.messages;
        markMessagesLoaded();
        messagePageBefore = initialPage.before;
        hasMoreChatMessages.value = hasMoreHistoryFromMetadata({
          pageHasMore: initialPage.hasMore,
          metadataCount: chat.messageCount,
          loadedCount: rawMessages.length,
        });
        chatPerfMark("loadOrCreate:messagesReady", {
          count: rawMessages.length,
          paged: !allMessagesLoaded,
          hasMore: hasMoreChatMessages.value,
        });

        // 圖片：不再一次性還原所有 base64 到記憶體，改為 MessageBubble 按需從 IndexedDB 讀取
        // 保持引用 ID（chatimg_xxx）在訊息中，大幅降低記憶體佔用（P1 修復）

        // 音頻：不再一次性載入所有 Blob，改為按需載入（P1 修復：減少記憶體佔用）
        // audioBlobId 保留在訊息中，播放時再從 IndexedDB 讀取

        const mappingStart = chatPerfEnabled() ? performance.now() : 0;
        const uiMessages = rawMessages.map((m) =>
          convertStoredMessageToUiMessage(m, chat),
        );
        chatPerfMark("loadOrCreate:mapComplete", {
          count: uiMessages.length,
          mapMs: chatPerfEnabled()
            ? Math.round((performance.now() - mappingStart) * 10) / 10
            : undefined,
        });
        messages.value = uiMessages;
        chatPerfMark("loadOrCreate:messagesAssigned", {
          count: messages.value.length,
        });
        if (chatPerfEnabled()) {
          await nextTick();
          chatPerfMark("loadOrCreate:domUpdated", {
            visibleMessages: visibleMessages.value.length,
            messageWrappers: document.querySelectorAll(".message-memo-wrapper").length,
          });
          requestAnimationFrame(() => {
            chatPerfMark("loadOrCreate:firstPaintFrame", {
              visibleMessages: visibleMessages.value.length,
              messageWrappers: document.querySelectorAll(".message-memo-wrapper").length,
            });
          });
        }
        // 載入聊天專屬的 Persona 覆蓋數據
        const personaOverride = (chat.metadata as any)?.personaOverride;
        if (personaOverride) {
          chatPersonaOverride.value = {
            secrets: personaOverride.secrets ?? "",
            powerDynamic: personaOverride.powerDynamic ?? "",
          };
          // 只要 personaOverride 存在就標記為已設定
          hasPersonaOverride.value = true;
          console.log(
            "[ChatScreen] 載入 personaOverride:",
            JSON.stringify(chatPersonaOverride.value),
          );
          // 如果聊天有關聯的 persona，切換到該 persona
          if (
            personaOverride.personaId &&
            userStore.personas.some((p) => p.id === personaOverride.personaId)
          ) {
            userStore.switchPersona(personaOverride.personaId);
            chatBoundPersonaId.value = personaOverride.personaId;
          } else {
            // personaId 為空或對應的 persona 已被刪除
            // 從 IDB 重新讀取全局設定，避免繼承上一個聊天的 persona
            if (personaOverride.personaId) {
              console.warn(
                "[ChatScreen] 聊天關聯的 Persona 已不存在:",
                personaOverride.personaId,
              );
            }
            // 嘗試透過角色綁定或預設 persona 自動切換
            const charId = chat.characterId || props.characterId;
            if (!userStore.autoSwitchPersonaForChat(charId, null)) {
              await _restoreGlobalPersona();
            }
            chatBoundPersonaId.value = userStore.currentPersonaId;
          }
        } else {
          // 舊聊天沒有 personaOverride
          chatPersonaOverride.value = { secrets: "", powerDynamic: "" };
          hasPersonaOverride.value = false;
          // 嘗試透過角色綁定或預設 persona 自動切換
          const charId = chat.characterId || props.characterId;
          if (!userStore.autoSwitchPersonaForChat(charId, null)) {
            await _restoreGlobalPersona();
          }
          chatBoundPersonaId.value = userStore.currentPersonaId;
        }
        enablePhoneDecision.value = chat.enablePhoneDecision !== false;
        // 載入勿擾模式設定（默認為 false）
        chatDoNotDisturb.value = chat.doNotDisturb === true;
        // 載入面對面模式設定（默認為 false）
        chatFaceToFaceMode.value = chat.faceToFaceMode === true;
        chatSkinsStore.primeChatOverrides(chat.id, chat.skins);
        // 載入人稱模式設定；舊聊天用 thirdPersonMode 遷移 {{char}} 人稱
        chatCharNarrativePerson.value =
          chat.charNarrativePerson === "third" || chat.charNarrativePerson === "first"
            ? chat.charNarrativePerson
            : chat.thirdPersonMode === true
              ? "third"
              : "first";
        chatUserNarrativePerson.value =
          chat.userNarrativePerson === "third" ||
          chat.userNarrativePerson === "second" ||
          chat.userNarrativePerson === "first"
            ? chat.userNarrativePerson
            : "second";
        if (chatCharNarrativePerson.value === "first" && chatUserNarrativePerson.value === "first") {
          chatUserNarrativePerson.value = "second";
        }
        // 載入感知現實時間設定（默認為 true）
        chatEnableRealTimeAwareness.value =
          chat.enableRealTimeAwareness !== false;
        chatEditNoticeChance.value = clampEditNoticeChance(chat.editNoticeChance);
        chatPlurkShareCount.value = (PLURK_SHARE_COUNTS as readonly number[]).includes(chat.plurkShareCount ?? 0) ? chat.plurkShareCount ?? 0 : 0;
        // 載入假時間設定
        fakeTime.loadFromChat(chat);
        // 載入 MiniMax TTS 設定（默認為 false）
        chatMinimaxTTSEnabled.value = chat.minimaxTTSEnabled === true;
        chatImageSearchEnabled.value = chat.imageSearchEnabled !== false;
        chatSpeakerMode.value =
          chat.speakerMode === "char" || chat.speakerMode === "system"
            ? chat.speakerMode
            : "user";
        // 載入 MiniMax TTS 音色覆蓋
        chatMinimaxTTSOverride.value = chat.minimaxTTSOverride
          ? { ...chat.minimaxTTSOverride }
          : {};

        // 載入聊天專屬位置覆蓋
        chatLocationOverride.value = chat.locationOverride ?? null;

        // 載入聊天專屬頭像覆蓋
        charAvatarOverride.value = chat.charAvatarOverride ?? undefined;
        userAvatarOverride.value = chat.userAvatarOverride ?? undefined;

        // 載入情頭系統
        coupleAvatarLibrary.value = chat.coupleAvatarLibrary ?? [];
        activeCoupleAvatarId.value = chat.activeCoupleAvatarId ?? null;

        // 載入角色狀態
        charStatus.value = chat.charStatus ?? null;
        charAwayCtl.loadFromChat(chat);
        // 超過 24 小時沒領完的紅包：標成過期，使用者發的退回錢包
        void expireOldRedpackets();
        // 載入角色待辦與行程（另外存，不在聊天記錄上）
        void loadPlannerForChat(chat.id);

        // 載入總結設定
        if (chat.summarySettings) {
          chatSummarySettings.value = { ...chat.summarySettings };
          console.log("[ChatScreen] 載入總結設定:", chat.summarySettings);
        } else {
          chatSummarySettings.value = createDefaultSummarySettings();
        }

        // 載入好感度配置和狀態（必須 await，否則開場白中的 <update> 解析會因 config 尚未載入而失敗）
        await _loadAffinityForChat(
          chat.id,
          chat.characterId || props.characterId,
        );

        // 載入並套用外觀設定
        console.log(
          "[ChatScreen] 從 IDB 載入外觀:",
          chat.appearance
            ? {
                useCustom: chat.appearance.useCustom,
                wallpaperType: chat.appearance.wallpaper?.type,
                wallpaperValueLength: chat.appearance.wallpaper?.value?.length,
              }
            : "undefined",
        );
        chatAppearance.value = chat.appearance;
        // 同步到 chatStore 緩存（讓 App.vue 可以讀取）
        chatStore.setAppearanceCache(chat.appearance);
        // 外觀與其餘 metadata 都已從同一筆聊天記錄還原，現在才允許保存。
        isChatHydrated.value = true;
        // 使用 nextTick 確保 DOM 已更新
        nextTick(() => {
          applyChatAppearance(chat.appearance);
        });
      }
    } catch (e) {
      console.error("載入聊天失敗:", e);
    }
  } else {
    // 新聊天沒有既有 metadata 可被覆蓋，可直接開放保存。
    isChatHydrated.value = true;
    // 還沒有記錄的新聊天：清掉上一個聊天留下的變量與專屬預設
    if (currentChatId.value) {
      chatVariablesStore.initForChat(currentChatId.value);
    } else {
      chatVariablesStore.resetForNewChat();
    }
    // 新聊天（沒有 chatId）：嘗試透過角色綁定或預設 persona 自動切換
    const charId = props.characterId;
    if (charId) {
      userStore.autoSwitchPersonaForChat(charId, null);
    }
    chatBoundPersonaId.value = userStore.currentPersonaId;
    chatImageSearchEnabled.value = true;
    chatSpeakerMode.value = "user";
  }

  // 如果沒有訊息，添加開場白（群聯模式不添加角色開場白）
  // 檢查 metadata.skipGreeting 標記，如果用戶明確選擇不帶開場白則跳過
  const skipGreeting =
    (currentChatData.value?.metadata as any)?.skipGreeting === true;
  if (
    messages.value.length === 0 &&
    !currentChatData.value?.isGroupChat &&
    !skipGreeting
  ) {
    // ★ 診斷日誌：為什麼 messages 是空的？
    const targetChatId2 = overrideChatId || props.chatId;
    console.warn(
      "[ChatScreen] ⚠️ loadOrCreateChat 結束時 messages 為空，即將添加開場白",
      {
        targetChatId: targetChatId2,
        propsCharacterId: props.characterId,
        currentChatId: currentChatId.value,
        hasChatData: !!currentChatData.value,
        chatDataMsgCount: currentChatData.value?.messages?.length,
      },
    );
    // 尋找角色的 first_mes
    const character = charactersStore.characters.find(
      (c) =>
        c.nickname === props.characterName ||
        c.data.name === props.characterName,
    );
    const firstMessage = character?.data.first_mes;

    if (firstMessage) {
      messages.value.push(...createGreetingMessages(firstMessage));

      // 解析開場白中的好感度更新（支援 <update> _.set() 和 <affinity-update> 兩種格式）
      const greetingAffinityUpdates = parseAffinityUpdateTags(firstMessage);
      if (greetingAffinityUpdates.length > 0) {
        // 找到最後一條 AI 訊息的 ID 作為快照 key
        const lastAiMsg = [...messages.value]
          .reverse()
          .find((m) => m.role === "ai");
        _handleAffinityUpdates(greetingAffinityUpdates, lastAiMsg?.id);
      }
    }
  }

  // 載入總結和日記（群聊模式不載入，群聊有自己的記憶管理）
  await loadSummariesAndDiaries();

  // 恢復輸入框草稿
  if (currentChatId.value) {
    const draft = chatStore.getDraft(currentChatId.value);
    inputText.value = draft || "";
  } else {
    inputText.value = "";
  }

  scrollToBottom();

  // 重新設置載入更多觀察器（哨兵元素可能已重建）
  nextTick(() => {
    setupLoadMoreObserver();
  });

  // 初始化增量寫入追蹤狀態（讓後續 saveChat 能正確判斷是否為純追加）
  resetSaveTrackingFromMessages();
}

// 載入總結和日記
async function loadSummariesAndDiaries() {
  const chatId = currentChatId.value || props.chatId;
  const charId = props.characterId || currentCharacter.value?.id;
  const isGroupChat = currentChatData.value?.isGroupChat === true;

  if (!chatId && !charId) return;

  // 切換角色時先清空舊數據和時間戳，避免殘留上一個角色的資料
  chatSummaries.value = [];
  chatDiaries.value = [];
  lastSummaryTime.value = 0;
  lastDiaryTime.value = 0;
  diaryBook.value = null;

  try {
    // 載入總結 — 同時按 chatId 和 characterId 過濾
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
      isImported?: boolean;
      mergedInto?: string;
      keywords?: string[];
      coveredFrom?: number;
      coveredUntil?: number;
      sourceCount?: number;
    }>(DB_STORES.SUMMARIES);

    chatSummaries.value = allSummaries
      .filter(
        (s) =>
          s.chatId === chatId &&
          (isGroupChat ||
            !charId ||
            !s.characterId ||
            s.characterId === charId),
      )
      .map((s) => ({
        id: s.id,
        content: s.content,
        createdAt: s.createdAt,
        messageCount: s.messageCount,
        isImportant: s.isImportant,
        isManual: s.isManual,
        isMeta: s.isMeta,
        isImported: s.isImported,
        mergedInto: s.mergedInto,
        keywords: s.keywords,
        coveredFrom: s.coveredFrom,
        coveredUntil: s.coveredUntil,
        sourceCount: s.sourceCount,
      }));

    // 載入日記 — 同時按 chatId 和 characterId 過濾
    const allDiaries = await db.getAll<{
      id: string;
      chatId: string;
      characterId: string;
      content: string;
      summary: string;
      createdAt: number;
      messageCount: number;
      isFavorite?: boolean;
      status: "writing" | "ready";
      page?: DiaryPage;
    }>(DB_STORES.DIARIES);

    chatDiaries.value = allDiaries
      .filter(
        (d) =>
          d.chatId === chatId &&
          (isGroupChat ||
            !charId ||
            !d.characterId ||
            d.characterId === charId),
      )
      .map((d) => ({
        id: d.id,
        content: d.content,
        summary: d.summary || "",
        createdAt: d.createdAt,
        messageCount: d.messageCount,
        isFavorite: d.isFavorite,
        status: d.status,
        page: d.page,
      }));
    diaryBook.value = charId ? await loadDiaryBook(charId).catch(() => null) : null;

    // 初始化上次總結/日記時間（用於觸發檢查）
    lastSummaryTime.value = resolveLastSummaryTime(chatSummaries.value);

    if (chatDiaries.value.length > 0) {
      const latestDiary = chatDiaries.value.reduce((a, b) =>
        a.createdAt > b.createdAt ? a : b,
      );
      lastDiaryTime.value = latestDiary.createdAt;
    }

    console.log(
      `[ChatScreen] 載入 ${chatSummaries.value.length} 條總結, ${chatDiaries.value.length} 篇日記 (chatId=${chatId}, charId=${charId})`,
      `lastSummaryTime=${lastSummaryTime.value ? new Date(lastSummaryTime.value).toLocaleString() : "無"}`,
      `lastDiaryTime=${lastDiaryTime.value ? new Date(lastDiaryTime.value).toLocaleString() : "無"}`,
    );
  } catch (e) {
    console.error("載入總結/日記失敗:", e);
  }
}

// 載入重要事件用於 prompt：依記錄本設定挑常駐＋聊到的（或全部）
async function loadImportantEventsForPrompt(
  selectOptions: Omit<ImportantEventSelectOptions, "mode" | "limit"> = {},
): Promise<
  Array<{
    id: string;
    content: string;
    category?: string;
    priority?: number;
  }>
> {
  const chatId = currentChatId.value || props.chatId;
  const charId = props.characterId || currentCharacter.value?.id;

  if (!chatId && !charId) return [];

  try {
    const id = chatId || charId;
    const eventsLog = await db.get<ImportantEventsLog>(
      DB_STORES.IMPORTANT_EVENTS,
      id!,
    );

    if (
      eventsLog &&
      eventsLog.settings?.enabled &&
      eventsLog.events?.length > 0
    ) {
      const picked = selectImportantEventsForPrompt(eventsLog.events, {
        ...selectOptions,
        mode: eventsLog.settings.injectMode,
        limit: eventsLog.settings.maxEvents ?? 50,
      });
      console.log(
        `[重要事件] 送出 ${picked.length}/${eventsLog.events.length} 條（模式：${eventsLog.settings.injectMode ?? "triggered"}）`,
      );
      return picked;
    }
  } catch (e) {
    console.error("載入重要事件失敗:", e);
  }
  return [];
}

// 將內部訊息格式轉換為 ChatMessage 格式（供儲存用）
function convertToStorableMessage(m: any, charName: string): ChatMessage {
  return mapToStorableMessage(m, charName);
}

// ===== 聊天儲存系統（debounce + 增量寫入） =====

function buildChatMetadata(
  storableMessages: ChatMessage[],
  charName: string,
): Chat {
  return buildChatMetadataFromState({
    chatId: currentChatId.value!,
    storableMessages,
    charName,
    currentChatData: currentChatData.value,
    characterId: props.characterId || currentCharacter.value?.id || "",
    existingMetadata: toRaw(currentChatData.value?.metadata ?? {}),
    personaId: chatBoundPersonaId.value || userStore.currentPersonaId || "",
    chatPersonaOverride: chatPersonaOverride.value,
    enablePhoneDecision: enablePhoneDecision.value,
    doNotDisturb: chatDoNotDisturb.value,
    faceToFaceMode: chatFaceToFaceMode.value,
    thirdPersonMode: chatCharNarrativePerson.value === "third",
    charNarrativePerson: chatCharNarrativePerson.value,
    userNarrativePerson: chatUserNarrativePerson.value,
    enableRealTimeAwareness: chatEnableRealTimeAwareness.value,
    editNoticeChance: chatEditNoticeChance.value,
    charAwayEnabled: charAwayEnabled.value,
    charSleepEnabled: charSleepEnabled.value,
    charBusyEnabled: charBusyEnabled.value,
    plurkShareCount: chatPlurkShareCount.value,
    fakeTimeFields: fakeTime.toChatFields(),
    minimaxTTSEnabled: chatMinimaxTTSEnabled.value,
    imageSearchEnabled: chatImageSearchEnabled.value,
    speakerMode: chatSpeakerMode.value,
    minimaxTTSOverride:
      Object.keys(chatMinimaxTTSOverride.value).length > 0
        ? { ...chatMinimaxTTSOverride.value }
        : undefined,
    appearance: chatAppearance.value,
    summarySettings: toRaw(chatSummarySettings.value),
    // 變量與專屬預設以 store 為準；store 綁的不是這個聊天時沿用記錄裡的，避免寫進別的聊天的內容
    chatVariables:
      currentChatId.value && chatVariablesStore.isBoundTo(currentChatId.value)
        ? chatVariablesStore.snapshotChatVariables(
            currentChatData.value?.chatVariables?.updatedAt,
          )
        : currentChatData.value?.chatVariables,
    locationOverride: chatLocationOverride.value,
    charAvatarOverride: charAvatarOverride.value,
    userAvatarOverride: userAvatarOverride.value,
    coupleAvatarLibrary:
      coupleAvatarLibrary.value.length > 0 ? coupleAvatarLibrary.value : undefined,
    activeCoupleAvatarId: activeCoupleAvatarId.value,
    charStatus: charStatus.value ?? undefined,
  });
}

const chatPersistence = useChatPersistence({
  messages,
  currentChatId,
  currentChatData,
  getCharName: () => currentCharacter.value?.data?.name || props.characterName,
  getDirectCharacterId: () => props.characterId || currentCharacter.value?.id || "",
  convertToStorableMessage,
  buildChatMetadata,
  initChatVariables: (chatId: string) => {
    chatVariablesStore.adoptNewChat(chatId);
    getMacroEngine().registerVarMacros(chatVariablesStore, () =>
      isGroupChat.value ? "gc" : chatFaceToFaceMode.value ? "f2f" : "online",
    );
  },
  refreshBlockStateFromStorage,
  isMessagesComplete: () => allMessagesLoaded,
});

function markMessagesLoaded() {
  chatPersistence.markMessagesLoaded();
}

function resetSaveTrackingFromMessages() {
  chatPersistence.resetSaveTrackingFromMessages();
}

function resetAfterChatCleared() {
  chatPersistence.resetAfterChatCleared();
  messages.value = [];
  pagingGeneration += 1;
  fullHistoryMessages = null;
  fullHistoryLoadPromise = null;
  messagePageBefore = null;
  hasMoreChatMessages.value = false;
  allMessagesLoaded = true;
  isLoadingMore.value = false;
  cleanupLoadMoreObserver();
  if (currentChatData.value) {
    currentChatData.value.messageCount = 0;
    currentChatData.value.lastMessagePreview = "";
  }
}

function cancelPendingSaveTimer() {
  chatPersistence.cancelPendingSaveTimer();
}

function hasPendingSave() {
  return chatPersistence.hasPendingSave();
}

/** 落地尚未觸發的 debounce 儲存（重新載入前必須呼叫，避免遺失新訊息）。 */
async function flushPendingSave() {
  await chatPersistence.flushPendingSave();
}

async function _saveChatImpl() {
  await chatPersistence.runSaveNow();
}

function saveChat() {
  chatPersistence.saveChat();
}

async function saveChatImmediate() {
  await chatPersistence.saveChatImmediate();
}

// ===== 電話通話結束處理 =====
interface PhoneCallMessage {
  id: string;
  role: "user" | "ai" | "system";
  content: string;
  timestamp: number;
}

async function handlePhoneCallEnded(
  callMessages: PhoneCallMessage[],
  duration: number,
) {
  if (callMessages.length === 0) return;

  // 通話紀錄由 phoneCallStore.persistCallRecord() 統一寫入 DB（phoneCall.ts endCall 內）。
  // 這裡不再另建 callRecordMessage，避免造成「📞 通話結束」卡片雙寫 / 渲染兩次。
  // 只負責從儲存重新載入訊息，讓目前打開的聊天 UI 立即看到那張通話卡片。
  const chatId = currentChatId.value;
  if (!chatId) return;

  try {
    // persistCallRecord 是非同步 append，短暫等待確保寫入完成後再讀取
    await new Promise((r) => setTimeout(r, 50));
    const chat = (await loadChatById(chatId)) || currentChatData.value;
    let latest = await loadMessages(chatId);
    if (chat) {
      latest = await repairSystemSenderRegressionIfNeeded(chat, latest);
    }
    if (chat && latest && Array.isArray(latest)) {
      messages.value = latest.map((m) => convertStoredMessageToUiMessage(m, chat));
      allMessagesLoaded = true;
      hasMoreChatMessages.value = false;
      messagePageBefore = null;
      markMessagesLoaded();
    }
    scrollToBottom();
  } catch (err) {
    console.error("[ChatScreen] 重新載入通話結束後的訊息失敗:", err);
  }

  console.log("[ChatScreen] 電話通話結束，已從儲存刷新 UI", {
    duration,
    messageCount: callMessages.length,
  });
}

// ===== 來電功能處理 =====

async function handleScheduleCall(data: ScheduleCallData) {
  const char = currentCharacter.value;
  if (!char) {
    console.warn("[ChatScreen] 無法排程來電：未找到角色");
    return;
  }

  // 🔴 核心修復：檢查該角色是否正在與用戶通話中
  const phoneCallStore = usePhoneCallStore();
  if (phoneCallStore.isActive && phoneCallStore.activeCall?.characterId === char.id) {
    console.log(
      "[ChatScreen] 該角色正在與用戶通話中，忽略 <schedule-call> 標籤",
      {
        characterId: char.id,
        characterName: char.nickname || char.data.name,
      }
    );
    return;
  }

  const characterInfo: CharacterInfo = {
    id: char.id,
    name: char.nickname || char.data.name || props.characterName,
    avatar: char.avatar || props.characterAvatar,
  };

  const chatId = currentChatId.value || props.chatId || "";

  const pendingCall = await getIncomingCallScheduler().schedulePendingCall(
    data,
    characterInfo,
    chatId,
  );

  if (pendingCall) {
    console.log("[ChatScreen] 來電已排程:", {
      delay: data.delay,
      reason: data.reason,
      triggerTime: new Date(pendingCall.triggerTime).toLocaleString(),
    });
  }
}

// ===== 角色狀態處理 =====

async function handleCharStatusUpdate(text: string) {
  const chatId = currentChatId.value;
  if (!chatId || isGroupChat.value) return;
  if (charStatus.value?.text === text) return;

  const status: CharStatus = { text, updatedAt: Date.now() };
  charStatus.value = status;
  try {
    await saveCharStatus(chatId, status);
  } catch (error) {
    console.error("[ChatScreen] 角色狀態儲存失敗:", error);
  }
}

// ===== 便簽留言板處理 =====

/** char 主動寫的紙條（<sticky-note>） */
async function handleStickyNote(text: string, replyTo?: string) {
  const chatId = currentChatId.value;
  const char = currentCharacter.value;
  if (!chatId || !char || isGroupChat.value) return;

  try {
    await addCharNote({
      chatId,
      characterId: char.id,
      characterName: char.nickname || char.data.name,
      text,
      replyTo,
    });
  } catch (error) {
    console.error("[ChatScreen] 紙條儲存失敗:", error);
  }
}

/**
 * char 回覆 user 的心情（<mood-reply>）：有字就釘在那則心情底下，沒字只記下回過了
 * @param postId 這輪帶進提示詞的心情；沒帶的話，有字就當主動紙條
 */
async function handleMoodReply(text: string, postId: string | null) {
  const chatId = currentChatId.value;
  if (!chatId || isGroupChat.value) return;

  if (text) {
    await handleStickyNote(text, postId ?? undefined);
    return;
  }
  if (!postId) return;
  try {
    await markMoodReplied(postId, chatId);
  } catch (error) {
    console.error("[ChatScreen] 回覆心情記號儲存失敗:", error);
  }
}

// ===== 角色位置推測處理 =====

async function handleCharLocationUpdate(location: string) {
  const char = currentCharacter.value;
  if (!char) {
    console.warn("[ChatScreen] 無法更新角色位置：未找到角色");
    return;
  }

  const oldLocation = char.worldSettings?.location;

  // 若位置相同則跳過
  if (oldLocation && oldLocation.trim() === location.trim()) {
    console.log("[ChatScreen] 角色位置未變化，跳過更新:", location);
    return;
  }

  try {
    await charactersStore.updateCharacter(char.id, {
      worldSettings: {
        ...char.worldSettings,
        location,
      },
    });

    // 同步本地 ref
    if (char.worldSettings) {
      char.worldSettings.location = location;
    } else {
      char.worldSettings = { location };
    }

    console.log(
      "[ChatScreen] 角色位置已更新:",
      oldLocation || "(無)",
      "→",
      location,
    );
  } catch (error) {
    console.error("[ChatScreen] 更新角色位置失敗:", error);
  }
}

// ===== 行事曆事件處理 =====

/**
 * 行事曆事件寫入後：在聊天裡插一則系統訊息（AI 下一輪看得到）並通知使用者。
 * inChat=false 時只通知（例如角色工具執行途中使用者已經切到別的聊天）。
 * 卡片帶這一輪的 turnId 和事件 id：重新生成時跟著那一輪一起拿掉，加的行程也收回
 */
function announceCalendarEvent(
  data: CalendarEventData,
  charName: string,
  inChat = true,
  link: { eventId?: string; turnId?: string } = {},
): void {
  if (inChat) {
    const calendarMessage: Message = {
      id: `msg_cal_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      turnId: link.turnId || undefined,
      role: "system",
      content: `[行事曆] 已建立事件：${data.title}（${data.date}${data.startTime ? ` ${formatEventTime(data)}` : ""}）${data.description ? " - " + data.description : ""}`,
      timestamp: Date.now(),
      isCalendarEvent: true,
      calendarEventData: {
        type: data.type,
        title: data.title,
        date: data.date,
        description: data.description,
        startTime: data.startTime,
        endTime: data.endTime,
        endDate: data.endDate,
        eventId: link.eventId,
      },
    };
    messages.value.push(calendarMessage);
  }

  notificationStore.notifySystem(
    "行事曆已更新",
    `${charName} 幫你記錄了「${data.title}」（${data.date}）`,
  );
}

/**
 * 重新生成、換候選回覆：被換下的那一輪加的行程收回（使用者改過的留著），
 * 換回來的那一輪照原本的 id 加回去
 */
async function syncRoundCalendarEvents(removed: Message[], restored: Message[]): Promise<void> {
  const restoredIds = new Set(restored.map((m) => m.id));
  try {
    for (const m of removed) {
      const eventId = m.isCalendarEvent ? m.calendarEventData?.eventId : undefined;
      if (eventId && !restoredIds.has(m.id)) await withdrawCalendarEvent(eventId);
    }
    for (const m of restored) {
      if (!m.isCalendarEvent || !m.calendarEventData?.eventId) continue;
      const { eventId, ...data } = m.calendarEventData;
      await saveCalendarEventOnce(
        data,
        {
          characterId: currentCharacter.value?.id,
          chatId: currentChatId.value || props.chatId || undefined,
        },
        eventId,
      );
    }
  } catch (e) {
    console.error("[ChatScreen] 收回／加回行事曆事件失敗:", e);
  }
}

async function handleCalendarEvent(data: CalendarEventData, turnId?: string): Promise<void> {
  try {
    const char = currentCharacter.value;
    const { event, created } = await saveCalendarEventOnce(data, {
      characterId: char?.id,
      chatId: currentChatId.value || props.chatId || undefined,
    });
    // 行事曆裡本來就有（例如重新生成又寫了一次）：不再插卡片、不再通知
    if (!created) {
      console.log("[ChatScreen] 行事曆裡已經有這個行程，不重複新增:", data.title);
      return;
    }
    announceCalendarEvent(
      data,
      char?.nickname || char?.data?.name || props.characterName || "角色",
      true,
      { eventId: event.id, turnId },
    );
    console.log("[ChatScreen] 行事曆事件已建立:", data);
  } catch (e) {
    console.error("[ChatScreen] 行事曆事件建立失敗:", e);
  }
}

// ===== 飲食記錄處理 =====

async function handleFoodRecord(data: FoodRecordData, turnId?: string): Promise<void> {
  try {
    const now = new Date();
    const date = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
    const time = data.time || `${String(now.getHours()).padStart(2,'0')}:${String(now.getMinutes()).padStart(2,'0')}`

    // 根據時間推斷餐別（若 AI 未提供）
    const hour = parseInt(time.split(':')[0])
    const guessedMeal =
      data.meal ??
      (hour < 10 ? 'breakfast' : hour < 14 ? 'lunch' : hour < 17 ? 'snack' : 'dinner') as FoodRecordData['meal']

    const record: FoodRecordRef = {
      date,
      meal: guessedMeal!,
      name: data.name,
      time,
      portion: data.portion,
      calories: data.calories,
    }
    // 這一餐已經有同一筆（重新生成、下一輪又寫一次）：不再加，也不再插通知
    const created = await fitnessStore.addFoodToMealOnce(date, record.meal, {
      name: data.name,
      portion: data.portion,
      calories: data.calories,
      time,
    })
    if (!created) {
      console.log('[ChatScreen] 這一餐已經記過，不重複新增:', data.name)
      return
    }

    // 格式化 M/D（去掉前導零）
    const [, mm, dd] = date.split('-')
    const mdStr = `${parseInt(mm)}/${parseInt(dd)}`
    const recordContent = `已記錄:${mdStr},${data.name}`

    messages.value.push({
      id: `msg_food_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      turnId: turnId || undefined,
      role: 'ai',
      content: recordContent,
      timestamp: Date.now(),
      isSystemNotification: true,
      isFoodRecord: true,
      foodRecordData: record,
    })

    console.log('[ChatScreen] 飲食記錄已建立:', data)
  } catch (e) {
    console.error('[ChatScreen] 飲食記錄建立失敗:', e)
  }
}

/** 一輪回覆被換下：收回那一輪記的飲食；換回來的那一輪再記回去 */
async function syncRoundFoodRecords(removed: Message[], restored: Message[]): Promise<void> {
  const restoredIds = new Set(restored.map((m) => m.id));
  try {
    for (const m of removed) {
      const record = m.isFoodRecord ? m.foodRecordData : undefined;
      if (record && !restoredIds.has(m.id)) {
        await fitnessStore.withdrawFood(record.date, record.meal, { name: record.name, time: record.time });
      }
    }
    for (const m of restored) {
      const record = m.isFoodRecord ? m.foodRecordData : undefined;
      if (!record) continue;
      await fitnessStore.addFoodToMealOnce(record.date, record.meal, {
        name: record.name,
        portion: record.portion,
        calories: record.calories,
        time: record.time,
      });
    }
  } catch (e) {
    console.error('[ChatScreen] 收回／加回飲食記錄失敗:', e);
  }
}

/** 一輪回覆被換下：那一輪在噗浪留的言刪掉；換回來的那一輪用存的內容補回去 */
async function syncRoundPlurkComments(removed: Message[], restored: Message[]): Promise<void> {
  const restoredIds = new Set(restored.map((m) => m.id));
  try {
    for (const m of removed) {
      if (m.plurkActivity && !restoredIds.has(m.id)) await removePlurkActivity(m.plurkActivity);
    }
    const char = currentCharacter.value;
    if (!char) return;
    const charRef = { id: char.id, name: props.characterName || char.nickname || char.data?.name || "角色", avatar: props.characterAvatar || char.avatar };
    let changed = false;
    for (const m of restored) {
      if (!m.plurkActivity) continue;
      const next = await restorePlurkActivity(m.plurkActivity, charRef);
      if (next && next.commentId !== m.plurkActivity.commentId) {
        m.plurkActivity = next;
        changed = true;
      }
    }
    if (changed) await saveChatImmediate();
  } catch (e) {
    console.error("[ChatScreen] 收回／補回噗浪留言失敗:", e);
  }
}

// ===== 噗浪發文處理 =====

async function handlePlurkPost(rawContent: string) {
  console.log("[ChatScreen] handlePlurkPost 被調用，內容長度:", rawContent.length);

  const char = currentCharacter.value;
  if (!char) {
    console.warn("[ChatScreen] 無法發噗浪：未找到角色");
    return;
  }

  try {
    const newPost = await publishCharacterPlurk(char, rawContent, {
      name: props.characterName,
      avatar: props.characterAvatar,
    });
    if (newPost) {
      console.log("[ChatScreen] 噗浪發文成功:", {
        postId: newPost.id,
        author: newPost.username,
        emoticons: newPost.emoticons,
      });
    }
  } catch (error) {
    console.error("[ChatScreen] 噗浪發文失敗:", error);
  }
}

/** 噗浪留言：標籤比這輪訊息更早處理，留言結果先擺著，訊息推進 messages.value 後再掛上去 */
const _pendingPlurkActivities = new Map<string, PlurkActivity>();

/** 角色去聊天裡分享的噗底下留言，成功就記在這輪最後一則角色訊息上（灰色小字、換輪次時用） */
async function handlePlurkComment(comment: ParsedPlurkComment, turnId?: string) {
  if (isGroupChat.value || chatFaceToFaceMode.value) return;
  const char = currentCharacter.value;
  if (!char) return;
  const activity = await applyCharPlurkComment({
    character: { id: char.id, name: props.characterName || char.nickname || char.data?.name || "角色", avatar: props.characterAvatar || char.avatar },
    history: messages.value,
    comment,
  });
  if (!activity) return;
  const target = [...messages.value].reverse().find((m) => m.role === "ai" && (!turnId || m.turnId === turnId));
  if (!target) {
    _pendingPlurkActivities.set(turnId || "", activity);
    return;
  }
  target.plurkActivity = activity;
  await saveChatImmediate();
}

/** 這輪訊息推進 messages.value 之後，把留言結果補到最後一則角色訊息上 */
async function flushPendingPlurkActivity(turnId?: string): Promise<void> {
  const key = turnId || "";
  const activity = _pendingPlurkActivities.get(key);
  if (!activity) return;
  _pendingPlurkActivities.delete(key);
  const target = [...messages.value].reverse().find((m) => m.role === "ai" && (!turnId || m.turnId === turnId));
  if (!target) return;
  target.plurkActivity = activity;
  await saveChatImmediate();
}

/**
 * @param replyHistory 找引用原訊息用的歷史；回覆要寫進別的聊天時傳空陣列，只在這一批裡找
 */
function buildRemoteParsedMessages(
  finalContent: string,
  baseTimestamp: number,
  baseId: string,
  turnId?: string,
  replyHistory: Message[] = [],
): Message[] {
  if (!needsParsing(finalContent)) {
    return [
      {
        id: `${baseId}_0`,
        role: "ai",
        content: finalContent,
        timestamp: baseTimestamp,
        turnId,
        isStreaming: false,
      },
    ];
  }

  try {
    const parsed = parseAIResponse(finalContent, { disabledRegexIds: chatDisabledRegexIds.value });
    const parsedMessages: Message[] = [];

    for (let i = 0; i < parsed.messages.length; i++) {
      const parsedMsg = parsed.messages[i];
      if (
        !parsedMsg.content &&
        !parsedMsg.thought &&
        !parsedMsg.isTimetravel &&
        !parsedMsg.isRedpacket &&
        !parsedMsg.isLocation &&
        !parsedMsg.isTransfer &&
        !parsedMsg.isGift &&
        !parsedMsg.isAvatarChange &&
        !parsedMsg.isAiImage &&
        !parsedMsg.isShowPic &&
        !parsedMsg.isShowVid &&
        !parsedMsg.isHtmlBlock &&
        !parsedMsg.isVoice &&
        !parsedMsg.isWaimaiPaymentResult &&
        !parsedMsg.isWaimaiDelivery &&
        !parsedMsg.isCharRecall &&
        !parsedMsg.isFaceToFaceRequest &&
        !parsedMsg.isOnlineModeRequest
      ) {
        continue;
      }

      const charRecallContext = parsedMsg.isCharRecall
        ? parsedMsg.charRecallType === "seen"
          ? `(你撤回了訊息「${parsedMsg.charRecallContent || ""}」，但用戶已看見)`
          : `(你撤回了一條訊息，用戶沒看見，心情提示是${(parsedMsg.charRecallHints || []).join("、")})`
        : undefined;

      const message: Message = {
        id: `${baseId}_${i}`,
        role: parsedMsg.isTimetravel ? "system" : "ai",
        content: parsedMsg.isCharRecall
          ? charRecallContext || ""
          : parsedMsg.isAiImage && parsedMsg.imageDescription
            ? `<pic>${parsedMsg.imageDescription}</pic>`
            : parsedMsg.isShowPic && parsedMsg.showMediaDescription
              ? `<show-pic${parsedMsg.showMediaPrompt ? ` prompt="${parsedMsg.showMediaPrompt}"` : ""}>${parsedMsg.showMediaDescription}</show-pic>`
              : parsedMsg.isShowVid && parsedMsg.showMediaDescription
                ? `<show-vid>${parsedMsg.showMediaDescription}</show-vid>`
                : parsedMsg.isHtmlBlock
                  ? ""
                  : parsedMsg.isVoice
                    ? `[語音訊息] ${parsedMsg.voiceContent || ""}`
                    : parsedMsg.content,
        timestamp: baseTimestamp + i,
        turnId,
        isStreaming: false,
        thought: parsedMsg.thought,
        isTimetravel: parsedMsg.isTimetravel,
        timetravelContent: parsedMsg.timetravelContent,
        isRedpacket: parsedMsg.isRedpacket,
        redpacketData: parsedMsg.redpacketData,
        isLocation: parsedMsg.isLocation,
        locationContent: parsedMsg.locationContent,
        plurkShare: parsedMsg.plurkShare,
        ...resolveAiReplyQuote(parsedMsg, [...replyHistory, ...parsedMessages]),
        isGift: parsedMsg.isGift,
        giftName: parsedMsg.giftName,
        giftCard: parsedMsg.giftCard,
        giftDescription: parsedMsg.giftDescription,
        isTransfer: parsedMsg.isTransfer,
        transferType: parsedMsg.transferType,
        transferAmount: parsedMsg.transferAmount,
        transferNote: parsedMsg.transferNote,
        transferStatus: parsedMsg.isTransfer
          ? parsedMsg.transferType === "refund"
            ? "refunded"
            : "pending"
          : undefined,
        isAvatarChange: parsedMsg.isAvatarChange,
        avatarChangeAction: parsedMsg.avatarChangeAction,
        avatarChangeMood: parsedMsg.avatarChangeMood,
        avatarChangeDesc: parsedMsg.avatarChangeDesc,
        messageType: parsedMsg.isCharRecall
          ? undefined
          : parsedMsg.isAiImage
            ? "descriptive-image"
            : parsedMsg.isVoice
              ? "audio"
              : undefined,
        imageCaption: parsedMsg.isAiImage ? parsedMsg.imageDescription : undefined,
        imagePrompt: parsedMsg.imagePrompt,
        imageNegativePrompt: parsedMsg.imageNegativePrompt ?? parsedMsg.showMediaNegativePrompt,
        isHtmlBlock: parsedMsg.isHtmlBlock,
        htmlContent: parsedMsg.isHtmlBlock ? parsedMsg.content : undefined,
        audioTranscript: parsedMsg.isCharRecall
          ? undefined
          : parsedMsg.isVoice
            ? parsedMsg.voiceContent
            : undefined,
        isCharRecall: parsedMsg.isCharRecall,
        charRecallType: parsedMsg.charRecallType,
        charRecallContent: parsedMsg.charRecallContent,
        charRecallHints: parsedMsg.charRecallHints,
        isFaceToFaceRequest: parsedMsg.isFaceToFaceRequest,
        faceToFaceRequestReason: parsedMsg.faceToFaceRequestReason,
        faceToFaceRequestStatus: parsedMsg.isFaceToFaceRequest ? "pending" : undefined,
        isOnlineModeRequest: parsedMsg.isOnlineModeRequest,
        onlineModeRequestReason: parsedMsg.onlineModeRequestReason,
        onlineModeRequestStatus: parsedMsg.isOnlineModeRequest ? "pending" : undefined,
      };

      applyWaimaiParsedResultToMessage(message, parsedMsg, messages.value);
      if (message.isRedpacket && message.redpacketData) {
        message.redpacketState = initRedPacketState(message.redpacketData);
      }
      parsedMessages.push(message);
    }

    if (parsedMessages.length > 0) {
      if (parsed.rawUpdateBlock) {
        const firstAiMessage = parsedMessages.find((message) => message.role === "ai");
        if (firstAiMessage) {
          firstAiMessage._rawAffinityBlock = parsed.rawUpdateBlock;
        }
      }
      return parsedMessages;
    }

    const fallbackContent = parsed.rawOutput || finalContent;
    if (fallbackContent.replace(/<[^>]*>/g, "").trim()) {
      return [
        {
          id: `${baseId}_fallback`,
          role: "ai",
          content: fallbackContent,
          timestamp: baseTimestamp,
          turnId,
          isStreaming: false,
        },
      ];
    }
  } catch (error) {
    console.warn("[ChatScreen] HF 後台回覆解析失敗，使用原始內容:", error);
  }

  return [
    {
      id: `${baseId}_raw`,
      role: "ai",
      content: finalContent,
      timestamp: baseTimestamp,
      turnId,
      isStreaming: false,
    },
  ];
}

async function applyRemoteParsedMessageSideEffects(remoteMessages: Message[]): Promise<void> {
  for (const message of remoteMessages) {
    if (message.isAvatarChange && message.avatarChangeAction) {
      await handleAvatarChange(
        message.avatarChangeAction,
        message.avatarChangeMood,
        message.avatarChangeDesc,
      );
    }


    if (
      message.messageType === "descriptive-image" &&
      (message.imagePrompt || message.imageCaption)
    ) {
      tryGenerateImageForMessage(message.id, message.imagePrompt, message.imageCaption);
    }

    // 面對面 show-pic：HF 後台路徑下解析訊息內容，觸發圖片生成
    const showPicMatch = typeof message.content === "string"
      ? message.content.match(/<show-pic(?:\s+prompt="([^"]*)")?\s*>([\s\S]*?)<\/show-pic>/)
      : null;
    if (showPicMatch) {
      const showPicPrompt = showPicMatch[1]?.trim() || message.imagePrompt;
      const showPicDescription = showPicMatch[2]?.trim() || message.imageCaption;
      if (showPicPrompt || showPicDescription) {
        // 將 imageCaption 預先寫入訊息，方便 fallback 顯示
        if (!message.imageCaption && showPicDescription) {
          message.imageCaption = showPicDescription;
        }
        tryGenerateImageForMessage(
          message.id,
          showPicPrompt,
          showPicDescription,
          "show-pic",
        );
      }
    }

    processMessageTTS(
      message.id,
      message.messageType === "audio" && message.audioTranscript
        ? message.audioTranscript
        : message.content,
      message.messageType === "audio" ? { force: true } : undefined,
    );
  }
}

function toStoredRemoteMessage(message: Message, fallbackName: string): ChatMessage {
  return {
    id: message.id,
    sender: message.role === "user" ? "user" : message.role === "system" ? "system" : "assistant",
    name: fallbackName,
    content: message.content,
    is_user: message.role === "user",
    status: "sent",
    createdAt: message.timestamp,
    updatedAt: message.timestamp,
    storyTime: message.storyTime,
    storyClockAfter: message.storyClockAfter,
    thought: message.thought,
    isTimetravel: message.isTimetravel,
    timetravelContent: message.timetravelContent,
    isRedpacket: message.isRedpacket,
    redpacketData: message.redpacketData,
    redpacketState: message.redpacketState,
    isLocation: message.isLocation,
    locationContent: message.locationContent,
    plurkShare: message.plurkShare,
    liuyaoShare: message.liuyaoShare,
    houseNews: message.houseNews,
    plurkActivity: message.plurkActivity,
    replyToContent: message.replyToContent,
    replyTo: message.replyTo,
    isGift: message.isGift,
    giftName: message.giftName,
    isTransfer: message.isTransfer,
    transferAmount: message.transferAmount,
    transferType: message.transferType,
    transferNote: message.transferNote,
    transferStatus: message.transferStatus,
    isAvatarChange: message.isAvatarChange,
    avatarChangeAction: message.avatarChangeAction,
    avatarChangeMood: message.avatarChangeMood,
    messageType: message.messageType,
    imageCaption: message.imageCaption,
    imagePrompt: message.imagePrompt,
    isHtmlBlock: message.isHtmlBlock,
    htmlContent: message.htmlContent,
    audioTranscript: message.audioTranscript,
    isCharRecall: message.isCharRecall,
    charRecallType: message.charRecallType,
    charRecallContent: message.charRecallContent,
    charRecallHints: message.charRecallHints,
    isFaceToFaceRequest: message.isFaceToFaceRequest,
    faceToFaceRequestReason: message.faceToFaceRequestReason,
    faceToFaceRequestStatus: message.faceToFaceRequestStatus,
    isOnlineModeRequest: message.isOnlineModeRequest,
    onlineModeRequestReason: message.onlineModeRequestReason,
    onlineModeRequestStatus: message.onlineModeRequestStatus,
    isWaimaiPaymentResult: message.isWaimaiPaymentResult,
    isWaimaiDelivery: message.isWaimaiDelivery,
    waimaiOrder: message.waimaiOrder,
  };
}

async function landRemoteGenerationTask(task: BgGenerationTaskView): Promise<void> {
  const { content: picStrippedContent, notes: picNotes } = extractPicNotes(
    processAiOutputTemplate(applyAIOutputRegex(task.content || "")),
  );
  // 後台生成一律走單人解析器：<dice> 先從正文抽出來，落地到目前聊天時再擲
  const { content: finalContent, requests: diceRequests } = extractDiceTags(picStrippedContent);
  const landedAt = Date.now();
  const baseId = `msg_${landedAt}_${task.taskId}`;
  const characterName = currentCharacter.value?.data?.name || props.characterName || "角色";
  const turnId = currentTurnId.value || undefined;
  const remoteMessages = buildRemoteParsedMessages(
    finalContent,
    landedAt,
    baseId,
    turnId,
    task.chatId === currentChatId.value ? messages.value : [],
  );

  if (!finalContent.trim()) {
    await handleRemoteGenerationError(task, "HF 後台生成返回空內容");
    return;
  }

  if (task.chatId !== currentChatId.value) {
    await appendMessages(
      task.chatId,
      remoteMessages.map((message) => toStoredRemoteMessage(message, characterName)),
    );
    await refreshChatDerivedMetadata(task.chatId);
    notificationStore.notifySystem("HF 後台生成完成", "有一則後台生成回覆已寫入對應聊天。");
    return;
  }

  if (!isChatGenerating()) {
    startChatGeneration({
      characterName: currentCharacter.value?.data?.name || props.characterName,
      characterAvatar: props.characterAvatar,
      isRemote: true,
      remoteTaskId: task.taskId,
      lastMessageHash: task.lastMessageHash,
      recoveryLocked: true,
    });
  } else {
    markRemoteChatGenerationTask(task.taskId, task.lastMessageHash);
    setChatGenerationRecoveryLocked(true);
  }

  try {
    const placeholderIndexes = messages.value
      .map((message, index) => ({ message, index }))
      .filter(
        ({ message }) =>
          message.role === "ai" &&
          (message.content.includes("HF 後台生成中") ||
            (message.isStreaming &&
              (message.content.includes("HF 後台生成") || !message.content.trim()))),
      )
      .map(({ index }) => index);

    if (placeholderIndexes.length > 0) {
      const firstPlaceholderIndex = placeholderIndexes[0];
      for (let i = placeholderIndexes.length - 1; i >= 0; i--) {
        messages.value.splice(placeholderIndexes[i], 1);
      }
      messages.value.splice(firstPlaceholderIndex, 0, ...remoteMessages);
    } else {
      messages.value.push(...remoteMessages);
    }
    // 圖片備註存回這批回覆之前、這一輪 user 傳的圖
    if (picNotes.length) {
      const beforeReply = messages.value.slice(0, Math.max(0, messages.value.indexOf(remoteMessages[0])));
      assignPicNotes(findTurnImageMessages(beforeReply), picNotes);
    }

    await applyRemoteParsedMessageSideEffects(remoteMessages);
    if (isGroupChat.value) appendCharDiceRolls(diceRequests, turnId);
    completeChatGeneration(finalContent);
    scrollToBottom();
    applyTimeAfterReply(finalContent, false, turnId);
    await settleTransfersAfterReply();
    await saveChatImmediate();
    await processGiftReceived();
    checkAndTriggerSummaryOrDiary();
    notificationStore.notifySystem("HF 後台生成完成", "後台生成結果已取回並寫入聊天。多段 <msg> 已拆成多個氣泡。");
  } finally {
    setChatGenerationRecoveryLocked(false);
  }
}

async function handleRemoteGenerationError(
  task: BgGenerationTaskView,
  fallbackMessage?: string,
): Promise<void> {
  const errorText = fallbackMessage || task.error || "HF 後台生成失敗";

  if (task.chatId !== currentChatId.value) {
    notificationStore.notifySystem("HF 後台生成失敗", errorText);
    return;
  }

  const placeholder = messages.value.find(
    (message) =>
      message.role === "ai" &&
      (message.content.includes("HF 後台生成中") ||
        (message.isStreaming &&
          (message.content.includes("HF 後台生成") || !message.content.trim()))),
  );
  if (placeholder) {
    placeholder.content = `${GENERATION_ERROR_PREFIX}${errorText}`;
    placeholder.isStreaming = false;
  } else {
    messages.value.push({
      id: `msg_${Date.now()}_${task.taskId}`,
      role: "ai",
      content: `${GENERATION_ERROR_PREFIX}${errorText}`,
      timestamp: Date.now(),
    });
  }

  setChatGenerationError(errorText);
  setChatGenerationRecoveryLocked(false);
  completeChatGeneration();
  await saveChatImmediate();
  notificationStore.notifySystem("HF 後台生成失敗", errorText);
}

// ===== 聊天初始化 composable =====
const { initializeChatScreen } = useChatInit({
  characterId: props.characterId,
  regexScriptsStore,
  registerStreamingHandlers,
  userStore,
  stickerStore,
  weatherStore,
  messages,
  currentChatId,
  isChatGenerating,
  getChatGenerationTask,
  loadOrCreateChat,
  markInitialChatLoadDone,
  startPendingCallChecker,
  notificationStore,
});

const cleanupBgGenerationPollerHandlers: Array<() => void> = [];

// 檢查待處理來電
onMounted(async () => {
  bgGenerationPoller.configure(
    () => selfHostedSyncStore.createClient(),
    (action) => selfHostedSyncStore.runSyncActionWithRetry(action),
  );
  cleanupBgGenerationPollerHandlers.push(
    bgGenerationPoller.onCompleted((task) => landRemoteGenerationTask(task)),
    bgGenerationPoller.onError((task) => handleRemoteGenerationError(task)),
  );

  // 監聽返回鍵，讓詳情頁開啟時返回鍵先關閉詳情頁。
  // 要在 await 之前掛：聊天載入期間就開關詳情的話，popstate 沒人接，詳情會關不掉
  if (typeof window !== "undefined") {
    window.addEventListener("popstate", handleChatDetailsPopState);
  }

  await initializeChatScreen();

  // 沒登入同步帳號就不用問伺服器；只接這台裝置開的任務
  if (selfHostedSyncStore.isAuthenticated) {
    selfHostedSyncStore
      .ensureDeviceId()
      .then((deviceId) => bgGenerationPoller.recoverActiveTasks(deviceId))
      .catch((error) => console.warn("[ChatScreen] 恢復 HF 後台生成任務失敗", error));
  }
});

onUnmounted(() => {
  activeToolDecision?.(null);
  activeToolDecision = null;
  pendingToolConfirmation.value = null;
  for (const cleanup of cleanupBgGenerationPollerHandlers.splice(0)) {
    cleanup();
  }
  if (typeof window !== "undefined") {
    window.removeEventListener("popstate", handleChatDetailsPopState);
  }
});

// 監聽後台生成完成：如果重新進入聊天時有舊的生成任務還在跑，
// 等它完成後重新從 IDB 載入訊息（避免切頁面後訊息丟失）
watch(
  () => isChatGenerating(),
  async (isGenerating, wasGenerating) => {
    // 生成剛完成（從 true 變 false），重新載入聊天記錄
    // 圓桌每位成員講完都會停一次，下一位馬上接著生成：這時重載會把下一位的串流佔位
    // （已被 debounce 存進 IDB）當成空白訊息讀回來，所以整輪講完前都不重載
    if (wasGenerating && !isGenerating && currentChatId.value && !roundTableRunning) {
      chatPerfMark("generationWatcher:triggered", {
        chatId: currentChatId.value,
        messageCount: messages.value.length,
        lastMessageId: messages.value[messages.value.length - 1]?.id ?? null,
        messageIds: messages.value.map((message) => message.id),
      });
      // 等一小段時間確保 saveChat 已寫入 IDB
      await new Promise((r) => setTimeout(r, 300));
      if (roundTableRunning) return;
      try {
        // v24：從 chatMessages 表讀取最新訊息
        const dbMessages = await loadMessages(currentChatId.value);
        const dbMessageCount = dbMessages.length;
        const localMessageCount = messages.value.length;

        // 檢查是否有正在流式的空佔位符（離開時被保留的）
        const hasStreamingPlaceholder = messages.value.some(
          (m) => m.isStreaming && m.role === "ai",
        );

        // 條件以訊息 ID 比對，不比長度：分頁後 IDB 是全量歷史、messages 只是最新一頁，
        // 長度天生不相等。只要本地有尚未落地 IDB 的訊息（串流佔位符除外）就不重載，
        // 否則會把還在 debounce 儲存佇列中的新訊息覆蓋掉。
        chatPerfMark("generationWatcher:dbSnapshot", {
          chatId: currentChatId.value,
          dbMessageCount,
          dbLastMessageId: dbMessages[dbMessages.length - 1]?.id ?? null,
          localMessageCount,
          localLastMessageId: messages.value[messages.value.length - 1]?.id ?? null,
          hasStreamingPlaceholder,
        });
        const shouldReload = shouldReloadAfterGeneration({
          dbMessages,
          localMessages: messages.value,
          hasStreamingPlaceholder,
        });

        chatPerfMark("generationWatcher:reloadDecision", {
          chatId: currentChatId.value,
          shouldReload,
          dbMessageCount,
          localMessageCount,
          dbLastMessageId: dbMessages[dbMessages.length - 1]?.id ?? null,
          localLastMessageId: messages.value[messages.value.length - 1]?.id ?? null,
        });
        if (shouldReload) {
          const prevRealTimeAwareness = chatEnableRealTimeAwareness.value;
          const prevDoNotDisturb = chatDoNotDisturb.value;
          const prevPhoneDecision = enablePhoneDecision.value;
          const prevFaceToFaceMode = chatFaceToFaceMode.value;
          const prevCharNarrativePerson = chatCharNarrativePerson.value;
          const prevUserNarrativePerson = chatUserNarrativePerson.value;
          const prevImageSearchEnabled = chatImageSearchEnabled.value;
          const prevSpeakerMode = chatSpeakerMode.value;

          await loadOrCreateChat();

          chatEnableRealTimeAwareness.value = prevRealTimeAwareness;
          chatDoNotDisturb.value = prevDoNotDisturb;
          enablePhoneDecision.value = prevPhoneDecision;
          chatFaceToFaceMode.value = prevFaceToFaceMode;
          chatCharNarrativePerson.value = prevCharNarrativePerson;
          chatUserNarrativePerson.value = prevUserNarrativePerson;
          chatImageSearchEnabled.value = prevImageSearchEnabled;
          chatSpeakerMode.value = prevSpeakerMode;

          scrollToBottom();
          chatPerfMark("generationWatcher:afterReload", {
            chatId: currentChatId.value,
            messageCount: messages.value.length,
            lastMessageId: messages.value[messages.value.length - 1]?.id ?? null,
            messageIds: messages.value.map((message) => message.id),
          });
          console.log(
            "[ChatScreen] 已重新載入，訊息數:",
            messages.value.length,
          );
        }
      } catch (e) {
        console.warn("[ChatScreen] 重新載入聊天失敗:", e);
      }

      // AI 輸出完畢後自動重新掃描好感度數值（安全網）
      if (_affinityConfig.value?.enabled) {
        nextTick(() => rescanAffinityFromMessages());
      }
    }
  },
);

useChatCleanup({
  characterId: props.characterId,
  showDishWashingGame,
  showFishingGame,
  showGamblingGame,
  showMeritHub,
  unregisterStreamingHandlers,
  isRecording,
  cancelPendingSaveTimer,
  shouldSaveOnUnmount: () => isChatHydrated.value && !hasStartedExitSave.value,
  isChatGenerating,
  messages,
  getChatGenerationTask,
  saveChatNow: _saveChatImpl,
  hasPendingSave,
  currentChatId,
  inputText,
  chatStore,
  stopPendingCallChecker,
  cleanupLoadMoreObserver,
  applyChatAppearance,
  notificationStore,
  fakeTime,
});
</script>

<template>
  <div
    ref="chatScreenRef"
    class="screen-container chat-screen"
    v-bind="chatSkinAttrs"
    @click="closeMenus"
  >
    <!-- 標題欄 -->
    <ChatScreenHeader
      :docked="headerBarStyle.docked"
      :name-opens-memory="chatSkinHidesHeaderAvatar"
      :display-avatar="displayAvatar"
      :character-name="props.characterName"
      :is-group-chat="isGroupChat"
      :group-display-name="groupDisplayName"
      :display-character-name="displayCharacterName"
      :current-character="currentCharacter"
      :show-nickname-edit="showNicknameEdit"
      :nickname-edit-value="nicknameEditValue"
      :is-generating="isGenerating"
      :can-open-streaming-window="canOpenStreamingWindow"
      :last-output-state="lastOutputState"
      :group-member-count="groupMemberCount"
      :character-status="charAwayHeaderText || charStatus?.text"
      :show-rail="showRail"
      :current-user-avatar="userStore.currentAvatar"
      :current-user-name="userStore.currentName"
      :personas="userStore.personas"
      :current-persona-id="userStore.currentPersonaId"
      :show-persona-selector="showPersonaSelector"
      :show-game-menu="showGameMenu"
      :show-chat-settings-menu="showChatSettingsMenu"
      :chat-face-to-face-mode="chatFaceToFaceMode"
      :night-mode="settingsStore.nightMode"
      :anti-truncation="settingsStore.antiTruncation"
      :chat-enable-real-time-awareness="chatEnableRealTimeAwareness"
      :edit-notice-chance="chatEditNoticeChance"
      :char-away-enabled="charAwayEnabled"
      :char-sleep-enabled="charSleepEnabled"
      :char-busy-enabled="charBusyEnabled"
      :plurk-share-count="chatPlurkShareCount"
      :show-fake-time-panel="showFakeTimePanel"
      :fake-time-mode="fakeTime.fakeTimeMode.value"
      :fake-time-loop-start="fakeTime.fakeTimeLoop.value.startDateTime"
      :fake-time-loop-end="fakeTime.fakeTimeLoop.value.endDateTime"
      :offset-start-date-time="fakeTime.offsetStartDateTime.value"
      :formatted-fake-time="fakeTime.formattedFakeTime.value"
      :story-clock-paused="fakeTime.isStoryClockPaused.value"
      :story-opening-pending="fakeTime.isStoryOpeningPending.value"
      :story-gap-ms="fakeTime.storyGapMs.value"
      :time-jump-input="timeJumpInput"
      :chat-do-not-disturb="chatDoNotDisturb"
      :enable-phone-decision="enablePhoneDecision"
      :novel-a-i-enabled="settingsStore.novelAIImage.enabled"
      :novel-a-i-use-user-tag="settingsStore.novelAIImage.useUserTag ?? false"
      :chat-image-search-enabled="chatImageSearchEnabled"
      :chat-minimax-t-t-s-enabled="chatMinimaxTTSEnabled"
      :show-more-menu="showMoreMenu"
      :is-char-blocked="isCharBlocked"
      :has-memory-badge="chatSummaries.length > 0 || chatDiaries.length > 0"
      @back="handleBack"
      @open-ai-summary="showAISummaryPanel = true"
      @start-nickname-edit="startNicknameEdit"
      @update:nicknameEditValue="nicknameEditValue = $event"
      @save-nickname="saveNickname"
      @close-nickname-edit="closeNicknameEdit"
      @toggle-rail="toggleRail"
      @toggle-persona-selector="togglePersonaSelector"
      @select-persona="onHeaderSelectPersona"
      @open-persona-edit="openPersonaEditPanel"
      @toggle-game-menu="toggleGameMenu"
      @open-game="onHeaderOpenGame"
      @open-settings="handleSettings"
      @open-proactive-message-settings="showProactiveMessageSettings = true"
      @toggle-chat-settings-menu="toggleChatSettingsMenu"
      @toggle-face-to-face-mode="toggleFaceToFaceMode"
      @open-f2f-panel="openF2FPanel"
      @toggle-night-mode="toggleNightMode"
      @toggle-anti-truncation="toggleAntiTruncation"
      @open-streaming-window="handleStreamingRestore"
      @open-last-output="openLastOutput"
      @toggle-real-time-awareness="toggleRealTimeAwareness"
      @set-edit-notice-chance="onHeaderSetEditNoticeChance"
      @set-char-away-enabled="onHeaderSetCharAwayEnabled"
      @set-char-sleep-enabled="onHeaderSetCharSleepEnabled"
      @set-char-busy-enabled="onHeaderSetCharBusyEnabled"
      @set-plurk-share-count="onHeaderSetPlurkShareCount"
      @toggle-fake-time-panel="toggleFakeTimePanel"
      @set-fake-time-mode="onHeaderSetFakeTimeMode"
      @update-fake-time-loop-start="onHeaderUpdateFakeTimeLoopStart"
      @update-fake-time-loop-end="onHeaderUpdateFakeTimeLoopEnd"
      @update-offset-start-datetime="onHeaderUpdateOffsetStartDateTime"
      @update-time-jump-input="timeJumpInput = $event"
      @handle-time-jump="handleTimeJump"
      @advance-story-time="onHeaderAdvanceStoryTime"
      @story-next-morning="jumpStoryToNextMorning"
      @resume-story-from-last="resumeStoryFromLastMessage"
      @realign-story-time="realignStoryToReality"
      @toggle-chat-do-not-disturb="toggleChatDoNotDisturb"
      @toggle-phone-decision="togglePhoneDecisionFromMenu"
      @toggle-novel-ai-image="toggleNovelAIImage"
      @toggle-novel-ai-use-user-tag="toggleNovelAIUseUserTag"
      @toggle-chat-image-search="toggleChatImageSearch"
      @open-novel-ai-settings="openNovelAISettings"
      @toggle-minimax-tts="toggleMinimaxTTS"
      @open-minimax-tts-settings="openMinimaxTTSSettings"
      @toggle-more-menu="toggleMoreMenu"
      @open-chat-details="openChatDetails"
      :planner-available="!isGroupChat"
      :planner-has-news="plannerHasNews"
      @open-planner="openPlannerSheet"
      @navigate="onHeaderNavigate"
      @open-search-bar="openSearchBar"
      @open-chat-info="openChatInfo"
      @open-chat-files-panel="openChatFilesPanel"
      @export-current-chat="exportCurrentChat"
      @trigger-jsonl-import="triggerJsonlImport"
      @start-new-conversation="onStartNewConversation"
      @toggle-block-character="toggleBlockCharacter"
      @clear-chat-history="clearChatHistory"
    />
    <ChatSkinTryOnBanner
      v-if="chatSkinTryOnPiece"
      :piece-name="chatSkinTryOnPiece.name"
      :price="chatSkinTryOnPiece.price"
      @buy="buyTryOnChatSkin"
      @end="chatSkinsStore.endTryOn()"
    />
    <Teleport to="body">
      <Transition name="f2f-sheet">
        <FaceToFacePanel v-if="showF2FPanel" @close="showF2FPanel = false" />
      </Transition>
    </Teleport>

    <!-- 聊天詳情頁 -->
    <Teleport to="body">
      <Transition name="slide-up">
        <ChatDetailsScreen
          v-if="showChatDetails"
          :display-avatar="displayAvatar"
          :character-name="props.characterName"
          :is-group-chat="isGroupChat"
          :group-display-name="groupDisplayName"
          :display-character-name="displayCharacterName"
          :group-member-count="groupMemberCount"
          :is-char-blocked="isCharBlocked"
          :group-members="groupMembersForInfo"
          :current-user-name="userStore.currentName"
          :current-user-avatar="displayUserAvatar"
          :is-multi-char-card="!!groupMetadata?.isMultiCharCard"
          :group-avatar="detailsGroupAvatar"
          :group-lorebook-ids="detailsGroupLorebookIds"
          :available-lorebooks="detailsAvailableLorebooks"
          :character-sources="subcharCharacterSources"
          :multi-char-sources="subcharMultiCharSources"
          :persona-sources="subcharPersonaSources"
          :bindable-personas="subcharBindablePersonas"
          @close="closeChatDetails"
          @navigate="onHeaderNavigate"
          @open-search-bar="openSearchBar"
          @open-chat-info="openChatInfo"
          @open-chat-files-panel="openChatFilesPanel"
          @export-current-chat="exportCurrentChat"
          @trigger-jsonl-import="triggerJsonlImport"
          @start-new-conversation="onStartNewConversation"
          @toggle-block-character="toggleBlockCharacter"
          @clear-chat-history="clearChatHistory"
          @open-proactive-message-settings="showProactiveMessageSettings = true"
          :preset-count="chatVariablesStore.presetCount"
          @open-chat-preset="showChatPresetPanel = true"
          @open-favorite-audio="showFavoriteAudioModal = true"
          @update-group-name="handleDetailsUpdateGroupName"
          @change-group-avatar="handleDetailsChangeGroupAvatar"
          @remove-group-avatar="handleDetailsRemoveGroupAvatar"
          @update-member="handleDetailsUpdateMember"
          @remove-group-member="handleDetailsRemoveMember"
          @toggle-member-admin="handleDetailsToggleAdmin"
          @toggle-member-mute="handleDetailsToggleMute"
          @toggle-lorebook="handleDetailsToggleLorebook"
          @add-multichar-member="handleDetailsAddSubchar"
          @remove-multichar-member="handleDetailsRemoveSubchar"
          @add-group-member-rich="handleDetailsAddGroupMemberRich"
          :memory-sharing="detailsMemorySharing"
          :member-link-options="detailsMemberLinkOptions"
          :linked-group-names="detailsLinkedGroupNames"
          @update-memory-sharing="handleDetailsUpdateMemorySharing"
          @update-member-memory-link="handleDetailsUpdateMemberMemoryLink"
          :round-table="detailsRoundTable"
          :api-profile-options="detailsApiProfileOptions"
          @update-round-table="handleDetailsUpdateRoundTable"
          :regex-scripts="detailsRegexItems"
          :disabled-regex-ids="chatDisabledRegexIds"
          @update-disabled-regex="handleDetailsUpdateDisabledRegex"
          @update-member-api="handleDetailsUpdateMemberApi"
          @add-model-self-member="handleDetailsAddModelSelfMember"
          :removed-members="detailsRemovedMembers"
          @restore-member="restoreRemovedMemberByUser"
          @forget-removed-member="handleForgetRemovedMember"
          @mention-member="handleMentionFromDetails"
          @whisper-member="startWhisperFromDetails"
          @round-table-tool="runRoundTableTool"
          @update-member-stance="handleDetailsUpdateMemberStance"
          @update-member-assignment="handleDetailsUpdateMemberAssignment"
        />
      </Transition>
    </Teleport>

    <!-- 專屬預設面板 -->
    <Teleport to="body">
      <Transition name="preset-sheet">
        <ChatPresetPanel
          v-if="showChatPresetPanel"
          :chat-id="activeChatId"
          :chat-name="isGroupChat ? groupDisplayName : displayCharacterName"
          :character-id="props.characterId || currentCharacter?.id || ''"
          :is-group-chat="isGroupChat"
          :face-to-face-mode="chatFaceToFaceMode"
          @close="showChatPresetPanel = false"
        />
      </Transition>
    </Teleport>

    <!-- 收藏語音管理面板 -->
    <Teleport to="body">
      <Transition name="slide-up">
        <FavoriteAudioModal
          v-if="showFavoriteAudioModal"
          :show="showFavoriteAudioModal"
          :character-id="props.characterId"
          @close="showFavoriteAudioModal = false"
        />
      </Transition>
    </Teleport>

    <!-- 隱藏的 JSONL 檔案輸入 -->
    <input
      ref="jsonlFileInputRef"
      type="file"
      accept=".jsonl"
      style="display: none"
      @change="handleJsonlFileSelected"
    />

    <!-- 搜索欄 -->
    <Transition name="slide-down">
      <div v-if="showSearchBar" class="search-bar" @click.stop>
        <div class="search-bar-content">
          <svg class="search-icon" viewBox="0 0 24 24" fill="currentColor">
            <path
              d="M15.5 14h-.79l-.28-.27C15.41 12.59 16 11.11 16 9.5 16 5.91 13.09 3 9.5 3S3 5.91 3 9.5 5.91 16 9.5 16c1.61 0 3.09-.59 4.23-1.57l.27.28v.79l5 4.99L20.49 19l-4.99-5zm-6 0C7.01 14 5 11.99 5 9.5S7.01 5 9.5 5 14 7.01 14 9.5 11.99 14 9.5 14z"
            />
          </svg>
          <input
            v-model="searchQuery"
            type="text"
            class="search-bar-input"
            placeholder="搜索聊天記錄..."
            @input="performSearch"
            @keydown.enter="onSearchEnter"
            @keydown.escape="closeSearchBar"
          />
          <div v-if="searchResults.length > 0" class="search-results-count">
            {{ currentSearchIndex + 1 }} / {{ searchResultTotal }} 筆
          </div>
          <div v-if="searchResults.length > 0" class="search-nav-buttons">
            <button class="search-nav-btn" title="上一筆" @click="goToPrevSearchResult">
              <ChevronUp :size="18" />
            </button>
            <button class="search-nav-btn" title="下一筆" @click="goToNextSearchResult">
              <ChevronDown :size="18" />
            </button>
          </div>
          <button class="search-close-btn" @click="closeSearchBar">
            <svg viewBox="0 0 24 24" fill="currentColor">
              <path
                d="M19 6.41L17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z"
              />
            </svg>
          </button>
        </div>

        <div v-if="searchJumpStatus === 'loading'" class="search-status-hint">
          正在定位訊息上下文…
        </div>
        <div v-else-if="searchJumpStatus === 'error'" class="search-status-hint error">
          無法定位該訊息，請稍後再試
        </div>
        <div v-if="isSearchContextMode" class="search-context-hint">
          已切到搜尋上下文，只顯示目標訊息前後各 {{ SEARCH_CONTEXT_BEFORE_COUNT }} 則
          <button @click="scrollToBottom">返回最新訊息</button>
        </div>

        <!-- 搜尋結果清單：點擊才跳轉，避免打字過程中擴張 DOM 造成崩潰 -->
        <div
          v-if="searchQuery.trim() && searchResults.length > 0"
          class="search-results-panel"
        >
          <div
            v-for="(item, idx) in searchResultItems"
            :key="item.id"
            class="search-result-item"
            :class="{ active: idx === currentSearchIndex }"
            @click="onSearchResultClick(idx)"
          >
            <div class="search-result-meta">
              <span
                class="search-result-role"
                :class="`role-${item.role}`"
              >{{ item.roleLabel }}</span>
              <span class="search-result-time">{{ item.timeLabel }}</span>
            </div>
            <div class="search-result-snippet">
              <span v-if="item.before">{{ item.before }}</span>
              <mark>{{ item.match }}</mark>
              <span v-if="item.after">{{ item.after }}</span>
            </div>
          </div>
          <div v-if="searchResultOverflowCount > 0" class="search-result-overflow">
            還有 {{ searchResultOverflowCount }} 筆結果未顯示，請輸入更精確的關鍵字
          </div>
        </div>
        <div
          v-else-if="searchQuery.trim() && searchResults.length === 0"
          class="search-results-panel search-results-empty"
        >
          沒有符合的訊息
        </div>
      </div>
    </Transition>

    <!-- 好友申請輸入框 -->
    <Teleport to="body">
      <div
        v-if="showFriendRequestInput"
        class="block-modal-overlay"
        @click.self="showFriendRequestInput = false"
      >
        <div class="friend-request-dialog">
          <h3 style="margin: 0 0 12px; font-size: 16px">發送好友申請</h3>
          <textarea
            v-model="friendRequestMessage"
            placeholder="寫點什麼讓對方知道你的心意..."
            rows="3"
            style="
              width: 100%;
              border: 1px solid var(--color-border);
              border-radius: 8px;
              padding: 8px;
              font-size: 14px;
              resize: none;
              box-sizing: border-box;
            "
          />
          <div
            style="
              display: flex;
              gap: 8px;
              margin-top: 12px;
              justify-content: flex-end;
            "
          >
            <button
              class="block-cancel-btn"
              @click="showFriendRequestInput = false"
            >
              取消
            </button>
            <button
              class="block-submit-btn"
              @click="submitFriendRequest"
              :disabled="!friendRequestMessage.trim()"
            >
              提交
            </button>
          </div>
        </div>
      </div>
    </Teleport>

    <!-- 回到線上：劇情時鐘跟現實差很多時問要怎麼接 -->
    <StoryClockReturnDialog
      :open="!!storyReturnPrompt"
      :gap-ms="storyReturnPrompt?.gapMs ?? 0"
      :story-now="storyReturnPrompt?.storyNow ?? 0"
      :realign-target="storyReturnPrompt?.realignTarget ?? 0"
      @keep="keepStoryClock"
      @realign="confirmStoryClockRealign"
    />

    <!-- 訊息列表 -->
    <main
      ref="messagesContainer"
      class="messages-container"
      @scroll="handleMessagesScroll"
      @click="showRail && closeRail()"
    >
      <!-- 多選時左上角的「選擇到這裡」：把畫面最上方那條到已選訊息之間全部選起來 -->
      <div v-if="isSelectingMessages" class="select-to-here-anchor">
        <button class="select-to-here-btn" @click.stop="selectToVisibleTop">
          <ArrowUpToLine :size="14" :stroke-width="2" />
          選擇到這裡
        </button>
      </div>
      <div class="messages-list">
        <!-- 載入更多哨兵 -->
        <div
          v-if="hasMoreMessages"
          ref="loadMoreSentinelRef"
          class="load-more-sentinel"
        >
          <div v-if="isLoadingMore" class="load-more-indicator">
            <div class="load-more-dots">
              <span></span><span></span><span></span>
            </div>
          </div>
          <button
            v-else
            type="button"
            class="load-more-button"
            @click.stop="loadMoreMessages"
          >
            載入更多對話
          </button>
        </div>
        <div
          v-for="(message, index) in visibleMessages"
          :key="message.id"
          v-memo="[
            message.content,
            getTtsAudioRenderKey(message.ttsSegments, message.ttsAudioUrl),
            message.swipeId,
            message.roundSwipeId,
            message.isStreaming,
            message.giftReceived,
            message.transferStatus,
            message.redpacketState,
            message.faceToFaceRequestStatus,
            message.onlineModeRequestStatus,
            message.toolActivity?.length,
            // 調畫風卡片在圖片貼出來之後才掛上；按「用這張」會換掉圖
            message.drawSession,
            message.imageUrl,
            isSelectingMessages && selectedMessageIds.includes(message.id),
            searchResults.includes(message.id),
            searchResults[currentSearchIndex] === message.id,
            searchContextTargetId === message.id,
            isCharBlocked,
            isBlockedByChar,
            currentBlockedAt,
            message.sentWhileBlocked,
            charAwayCtl.awayHintKey(message.id),
            message.isUserRecalled,
            message.isCharRecall,
            message.isTransactionClaimNotice,
            message.imageNote,
            message.roundTableModel,
            message.whisperWith,
            message.roundTableCard?.redpacketSent,
            message.dateCard,
            dateCtl.session.value?.inviteMessageId === message.id,
            roundTableOn,
            readingImageNoteId === message.id,
            groupMemberAvatarVersion,
            removedMembersVersion,
            getGroupPosition(index),
            shouldShowTimeSeparator(index) && getTimeSeparatorText(index),
            isClassicMessageLayout,
          ]"
          class="message-memo-wrapper"
        >
          <!-- 時間分隔：成組排版 = 換日或相隔 30 分鐘以上；經典排版 = 只在換日時，兩側有橫線 -->
          <div
            v-if="shouldShowTimeSeparator(index)"
            class="date-separator"
            :class="{ classic: isClassicMessageLayout }"
          >
            <div v-if="isClassicMessageLayout" class="separator-line"></div>
            <span class="separator-text">{{ getTimeSeparatorText(index) }}</span>
            <div v-if="isClassicMessageLayout" class="separator-line"></div>
          </div>

          <!-- 逐條轉發的來源標示 -->
          <div
            v-if="message.forwardedFrom && !message.isUserRecalled"
            class="forwarded-from-label"
            :class="message.role"
          >
            {{ getForwardedLabel(message.forwardedFrom) }}
          </div>

          <!-- 本輪角色用過的工具 -->
          <ToolActivityRow
            v-if="message.role === 'ai' && message.toolActivity?.length"
            :entries="message.toolActivity"
          />

          <!-- 本輪角色調畫風的工作紀錄（掛在選定那張圖上） -->
          <DrawSessionCard
            v-if="message.role === 'ai' && message.drawSession?.steps.length"
            :session="message.drawSession"
            :actor-name="characterName"
            @pick="(attempt: number) => handlePickDraft(message.id, attempt)"
            @steer="handleSteerDraft"
          />

          <!-- 角色寫了日記：點了直接打開那篇 -->
          <div
            v-if="message.diaryNoticeId"
            class="system-notification diary-notice"
            :class="{
              'is-selected':
                isSelectingMessages && selectedMessageIds.includes(message.id),
            }"
            @click="
              isSelectingMessages
                ? toggleMessageSelection(message.id)
                : openDiaryFromNotice(message.diaryNoticeId)
            "
            @contextmenu.prevent="handleMessageDelete(message.id)"
          >
            <DiarySticker
              v-if="getDiaryNoticeSticker(message.diaryNoticeId)"
              :id="getDiaryNoticeSticker(message.diaryNoticeId)!"
              :size="20"
              class="diary-notice-sticker"
            />
            <svg v-else viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" class="diary-notice-icon">
              <path d="M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H20v20H6.5a2.5 2.5 0 0 1 0-5H20" />
            </svg>
            <span class="system-notification-text">{{ message.content }}</span>
            <span class="diary-notice-action">偷偷看看</span>
          </div>

          <!-- 共感娃娃的碰觸：一行小字 -->
          <div
            v-else-if="message.isDollTouch"
            class="system-notification doll-touch-row"
            :class="{
              'is-selected':
                isSelectingMessages && selectedMessageIds.includes(message.id),
            }"
            @click="
              isSelectingMessages ? toggleMessageSelection(message.id) : undefined
            "
            @contextmenu.prevent="handleMessageDelete(message.id)"
          >
            <span class="system-notification-text">♡ 你對娃娃：{{ message.dollTouchText }}</span>
          </div>

          <!-- 偷看手機被發現／他起疑：一行小字，點了原地展開看到了什麼 -->
          <div
            v-else-if="message.isSystemNotification && parsePeekNote(message.content)"
            class="system-notification"
            :class="{
              'is-selected':
                isSelectingMessages && selectedMessageIds.includes(message.id),
            }"
            @click.capture="handlePeekNoteClick($event, message.id)"
            @contextmenu.prevent="handleMessageDelete(message.id)"
          >
            <PeekNoteNotice :note="parsePeekNote(message.content)!" />
          </div>

          <!-- 骰子機器人擲骰結果 -->
          <div
            v-else-if="message.isDiceRoll"
            class="dice-roll-notice"
            :class="[
              message.diceRoll?.outcome ? `dice-${message.diceRoll.outcome}` : '',
              { 'is-selected': isSelectingMessages && selectedMessageIds.includes(message.id) },
            ]"
            @click="isSelectingMessages ? toggleMessageSelection(message.id) : undefined"
            @contextmenu.prevent="handleMessageDelete(message.id)"
          >
            <div class="dice-roll-card">
              <span class="dice-roll-icon">🎲</span>
              <span class="dice-roll-text">{{ message.content.replace(/^🎲\s*/, "") }}</span>
            </div>
          </div>

          <!-- 系統通知（封鎖/解封等）；交易領取通知資料上仍算 user role，但畫面使用系統通知樣式 -->
          <div
            v-else-if="message.isSystemNotification || message.isTransactionClaimNotice"
            class="system-notification"
            :class="{
              'is-selected':
                isSelectingMessages && selectedMessageIds.includes(message.id),
            }"
            @click="
              isSelectingMessages ? toggleMessageSelection(message.id) : undefined
            "
            @contextmenu.prevent="handleMessageDelete(message.id)"
          >
            <span class="system-notification-text">{{ message.content }}</span>
          </div>

          <!-- 用戶撤回的訊息（顯示為系統訊息樣式） -->
          <div
            v-else-if="message.isUserRecalled"
            class="system-notification user-recalled-notification"
            :class="{
              'is-selected':
                isSelectingMessages && selectedMessageIds.includes(message.id),
            }"
            @click="
              isSelectingMessages ? toggleMessageSelection(message.id) : undefined
            "
            @contextmenu.prevent="handleMessageDelete(message.id)"
          >
            <svg viewBox="0 0 24 24" fill="currentColor" class="recall-notification-icon">
              <path d="M12.5 8c-2.65 0-5.05.99-6.9 2.6L2 7v9h9l-3.62-3.62c1.39-1.16 3.16-1.88 5.12-1.88 3.54 0 6.55 2.31 7.6 5.5l2.37-.78C21.08 11.03 17.15 8 12.5 8z" />
            </svg>
            <span class="system-notification-text">你撤回了一條訊息</span>
            <button class="recall-undo-btn" @click.stop="handleUndoRecall(message.id)">取消</button>
          </div>

          <!-- 約會卡片：邀請、請求、出發、回憶 -->
          <div
            v-else-if="message.dateCard"
            class="date-card-row"
            @click="isSelectingMessages ? toggleMessageSelection(message.id) : undefined"
            @contextmenu.prevent="handleMessageDelete(message.id)"
          >
            <DateCard
              :card="message.dateCard"
              :user-name="getUserDisplayName()"
              :char-name="currentCharacter?.data?.name || props.characterName || '角色'"
              :actionable="dateCtl.session.value?.inviteMessageId === message.id"
              @accept="dateCtl.acceptRequest(message.id)"
              @decline="dateCtl.declineRequest(message.id)"
              @cancel="dateCtl.cancelInvite(message.id)"
            />
          </div>

          <div
            v-else-if="message.roundTableCard"
            class="rt-card"
            :class="`rt-card--${message.roundTableCard.kind}`"
            @contextmenu.prevent="handleMessageDelete(message.id)"
          >
            <div class="rt-card-title">{{ message.roundTableCard.title }}</div>
            <div class="rt-card-body">{{ message.roundTableCard.body }}</div>
            <div
              v-if="message.roundTableCard.winner && !message.roundTableCard.redpacketSent"
              class="rt-card-actions"
            >
              <input
                v-model.number="roundTableRedpacketAmount"
                type="number"
                min="1"
                class="rt-card-amount"
                aria-label="紅包金額"
              />
              <button type="button" class="rt-card-btn" @click="sendRoundTableRedpacket(message.id)">
                發紅包給 {{ message.roundTableCard.winner }}
              </button>
            </div>
          </div>

          <MessageBubble
            v-else
            :id="message.id"
            :role="message.role"
            :content="message.content"
            :avatar="
              message.role === 'ai'
                ? isGroupChat
                  ? getGroupSenderAvatar(message)
                  : displayAvatar
                : ''
            "
            :user-avatar="
              message.role === 'user' ? displayUserAvatar : ''
            "
            :sender-name="
              message.role === 'ai'
                ? isGroupChat
                  ? message.senderCharacterName || characterName
                  : characterName
                : ''
            "
            :timestamp="getMessageDisplayTime(message)"
            :show-time="
              isClassicMessageLayout ||
              ['single', 'last'].includes(getGroupPosition(index))
            "
            :group-position="getGroupPosition(index)"
            :layout="chatSkinMessageLayout ?? themeStore.chatMessageLayout"
            :char-frame-id="chatAppearance?.avatarFrames?.charFrameId ?? null"
            :user-frame-id="chatAppearance?.avatarFrames?.userFrameId ?? null"
            :avatar-shape="(chatAppearance?.useCustom && chatAppearance.avatar?.shape) || themeStore.avatarStyle.shape"
            :is-streaming="message.isStreaming"
            :swipes="message.swipes"
            :swipe-id="message.swipeId"
            :round-swipes="message.roundSwipes"
            :round-swipe-id="message.roundSwipeId"
            :thought="message.thought"
            :is-timetravel="message.isTimetravel"
            :timetravel-content="message.timetravelContent"
            :is-redpacket="message.isRedpacket"
            :redpacket-data="message.redpacketData"
            :redpacket-state="message.redpacketState"
            :current-user-name="
              effectivePersona?.name || userStore.currentPersona?.name || 'User'
            "
            :is-location="message.isLocation"
            :location-content="message.locationContent"
            :reply-to-content="
              message.replyTo
                ? getReplyToContent(message.replyTo) || message.replyToContent
                : message.replyToContent
            "
            :reply-to="message.replyTo"
            :reply-to-name="
              message.replyTo ? getReplyToName(message.replyTo) : ''
            "
            :message-type="message.messageType"
            :image-url="message.imageUrl"
            :image-caption="message.imageCaption"
            :image-note="message.imageNote"
            :can-read-image="message.role === 'user' && !!message.imageData && !!message.imageMimeType"
            :image-note-reading="readingImageNoteId === message.id"
            :can-set-style-ref="imageGenReadyForStyleRef && !!message.imageData && !!message.imageMimeType"
            :is-style-ref="currentImageStyleRef?.messageId === message.id"
            :style-ref-busy="settingStyleRefId === message.id"
            :style-note="currentImageStyleRef?.messageId === message.id ? currentImageStyleRef?.styleNote : undefined"
            :image-prompt="message.imagePrompt"
            :is-gift="message.isGift"
            :gift-name="message.giftName"
            :gift-received="message.giftReceived"
            :gift-card="message.giftCard"
            :gift-description="message.giftDescription"
            @collect-gift="(...args: any[]) => handleCollectGift(args[0] as string)"
            @open-gift-memory="(...args: any[]) => handleOpenGiftMemory(args[0] as string)"
            :is-transfer="message.isTransfer"
            :transfer-amount="message.transferAmount"
            :transfer-received="message.transferReceived"
            :transfer-type="message.transferType"
            :transfer-note="message.transferNote"
            :transfer-status="message.transferStatus"
            :is-waimai-share="message.isWaimaiShare"
            :is-waimai-payment-request="message.isWaimaiPaymentRequest"
            :is-waimai-payment-confirm="message.isWaimaiPaymentConfirm"
            :is-waimai-payment-result="message.isWaimaiPaymentResult"
            :is-waimai-progress="message.isWaimaiProgress"
            :is-waimai-delivery="message.isWaimaiDelivery"
            :waimai-order="message.waimaiOrder"
            :is-music-share="message.isMusicShare"
            :music-share-data="message.musicShareData"
            :plurk-share="message.plurkShare"
            :liuyao-share="message.liuyaoShare"
            :house-news="message.houseNews"
            :plurk-activity="message.plurkActivity"
            @open-plurk="(...args: any[]) => emit('openPlurkThread', args[0])"
            @open-liuyao="(...args: any[]) => emit('openLiuyaoReading', args[0])"
            :is-avatar-change="message.isAvatarChange"
            :avatar-change-action="message.avatarChangeAction"
            :avatar-change-mood="message.avatarChangeMood"
            :is-group-chat="isGroupChat"
            :sender-character-avatar="
              isGroupChat
                ? getGroupSenderAvatar(message)
                : message.senderCharacterAvatar || ''
            "
            :sender-character-name="message.senderCharacterName || ''"
            :round-table-model="message.roundTableModel"
            :whisper-hint="getWhisperHint(message)"
            :is-recall="message.isRecall"
            :recall-content="message.recallContent"
            :edit-noticed="message.editNoticed && !chatFaceToFaceMode"
            :is-private-message="message.isPrivateMessage"
            :is-group-action="message.isGroupAction"
            :group-action-type="message.groupActionType"
            :group-action-actor="message.groupActionActor"
            :group-action-target="message.groupActionTarget"
            :group-action-value="message.groupActionValue"
            :group-action-restorable="
              message.groupActionType === 'kick' &&
              isRemovedMemberName(message.groupActionTarget)
            "
            @restore-group-member="onRestoreGroupMemberFromMessage"
            :is-group-chat-history="message.isGroupChatHistory"
            :group-chat-history-data="message.groupChatHistoryData"
            :is-group-call-history="message.isGroupCallHistory"
            :group-call-history-data="message.groupCallHistoryData"
            :is-phone-call-history="message.isPhoneCallHistory"
            :phone-call-history-data="message.phoneCallHistoryData"
            :is-call-notification="message.isCallNotification"
            :call-notification-type="message.callNotificationType"
            :is-calendar-event="message.isCalendarEvent"
            :calendar-event-data="message.calendarEventData"
            :call-reason="message.callReason"
            :is-html-block="message.isHtmlBlock"
            :html-content="message.htmlContent"
            :user-name="
              effectivePersona?.name || userStore.currentPersona?.name || 'User'
            "
            :character-name="characterName"
            :character-regex-scripts="
              currentCharacter?.data?.extensions?.regex_scripts ?? []
            "
            :disabled-regex-ids="chatDisabledRegexIds"
            :tts-audio-url="message.ttsAudioUrl"
            :tts-segments="message.ttsSegments"
            :request-tts-segment="requestTtsSegment"
            :audio-blob="message._audioBlob || null"
            :audio-blob-id="message.audioBlobId"
            :audio-duration="message.audioDuration"
            :audio-waveform="message.audioWaveform"
            :audio-transcript="message.audioTranscript"
            :is-char-blocked-notification="message.isCharBlockedNotification"
            :char-blocked-reason="message.charBlockedReason"
            :is-char-recall="message.isCharRecall"
            :char-recall-type="message.charRecallType"
            :char-recall-content="message.charRecallContent"
            :char-recall-hints="message.charRecallHints"
            :char-recall-revealed="message.charRecallRevealed"
            :is-face-to-face-request="message.isFaceToFaceRequest"
            :face-to-face-request-reason="message.faceToFaceRequestReason"
            :face-to-face-request-status="message.faceToFaceRequestStatus"
            :is-online-mode-request="message.isOnlineModeRequest"
            :online-mode-request-reason="message.onlineModeRequestReason"
            :online-mode-request-status="message.onlineModeRequestStatus"
            :away-hint="charAwayCtl.awayHintFor(message)"
            :is-friend-request="message.isFriendRequest"
            :friend-request-data="message.friendRequestData"
            :friend-request-result="message.friendRequestResult"
            :is-selected="
              isSelectingMessages && selectedMessageIds.includes(message.id)
            "
            :is-search-highlight="searchResults.includes(message.id)"
            :is-current-search="
              searchResults[currentSearchIndex] === message.id ||
              searchContextTargetId === message.id
            "
            @click="
              isSelectingMessages
                ? toggleMessageSelection(message.id)
                : handleMessageClick(message.id)
            "
            @edit="onMessageEdit"
            @quick-back="charAwayCtl.openQuickBack()"
            @delete="onMessageDelete"
            @copy="onMessageCopy"
            @regenerate="onMessageRegenerate"
            @round-table-retell="onRoundTableRetell"
            @avatar-long-press="onRoundTableRetell"
            :hide-regenerate="roundTableOn"
            :avatar-long-press="roundTableOn && message.role === 'ai' && !!message.senderCharacterId"
            @regenerate-voice="onMessageRegenerateVoice"
            @regenerate-image="onMessageRegenerateImage"
            @read-image-note="onMessageReadImageNote"
            @toggle-style-ref="onMessageToggleStyleRef"
            @swipe="onMessageSwipe"
            @round-swipe="onMessageRoundSwipe"
            @reply="onMessageReply"
            @scroll-to-reply="onMessageScrollToReply"
            @multi-delete="onMessageMultiDelete"
            @branch="onMessageBranch"
            @accept-transfer="onMessageAcceptTransfer"
            @refund-transfer="onMessageRefundTransfer"
            @update-transcript="onMessageUpdateTranscript"
            @screenshot="onMessageScreenshot"
            @batch-screenshot="onMessageBatchScreenshot"
            @forward="onMessageForward"
            @avatar-click="onMessageAvatarClick"
            @split-regex-segments="onMessageSplitRegexSegments"
            @recall="onMessageRecall"
            @char-recall-reveal="onMessageCharRecallReveal"
            @accept-face-to-face-request="onMessageAcceptFaceToFaceRequest"
            @reject-face-to-face-request="onMessageRejectFaceToFaceRequest"
            @accept-online-mode-request="onMessageAcceptOnlineModeRequest"
            @reject-online-mode-request="onMessageRejectOnlineModeRequest"
            @claim-redpacket="onMessageClaimRedpacket"
            @favorite-audio="onMessageFavoriteAudio"
          />
          <!-- 好感度：這一輪的數值變化（點了打開數值面板） -->
          <AffinityChangeChip
            v-if="
              message.role === 'ai' &&
              (affinityChips.has(message.id) ||
                judgingMessageIds.has(message.id) ||
                judgeHintMessageId === message.id)
            "
            :chip="affinityChips.get(message.id)"
            :judging="judgingMessageIds.has(message.id)"
            :show-judge-hint="judgeHintMessageId === message.id"
            @open="showAffinityPanel = true"
            @use-judge="switchToJudgeMode(message.id)"
            @dismiss-hint="dismissJudgeHint"
          />
          <!-- 封鎖期間訊息的驚嘆號指示器（獨立行，在訊息下方顯示） -->
          <div
            v-if="shouldShowBlockedIndicator(message)"
            class="blocked-msg-badge"
          >
            <span class="blocked-badge-icon">⚠</span>
            <span class="blocked-badge-text">{{
              message.role === "ai" ? "訊息未送達" : "對方已讀不到此訊息"
            }}</span>
          </div>
        </div>

        <!-- 工具即時狀態（生成中；沒有產生角色訊息時保留到下一次送出） -->
        <ToolActivityRow
          v-if="liveToolActivity.length"
          live
          :entries="liveToolActivity"
          :actor-name="characterName"
        />

        <!-- 調畫風即時工作紀錄（生成中） -->
        <DrawSessionCard
          v-if="liveDrawSession?.steps.length"
          live
          :session="liveDrawSession"
          :actor-name="characterName"
        />

        <!-- 正在生成提示（僅在非流式時顯示）：直接用串流中的訊息泡泡，兩種狀態長得一樣 -->
        <MessageBubble
          v-if="isGenerating && !messages[messages.length - 1]?.isStreaming"
          id="__typing-indicator__"
          role="ai"
          content=""
          :avatar="displayAvatar"
          :sender-name="characterName"
          :show-time="false"
          :layout="chatSkinMessageLayout ?? themeStore.chatMessageLayout"
          :char-frame-id="chatAppearance?.avatarFrames?.charFrameId ?? null"
          :avatar-shape="(chatAppearance?.useCustom && chatAppearance.avatar?.shape) || themeStore.avatarStyle.shape"
          :character-name="characterName"
          is-streaming
        />

        <!-- 歸檔狀態：像時間戳記的小字 -->
        <div v-if="archiveNotice" class="archive-notice">{{ archiveNotice }}</div>
      </div>
    </main>

    <!-- 多選模式頂欄 -->
    <Transition name="slide-down">
      <div v-if="isSelectingMessages" class="delete-toolbar">
        <button class="cancel-select-btn" @click="cancelSelection">取消</button>
        <span class="select-count"
          >已選擇 {{ selectedMessageIds.length }} 條消息</span
        >
        <span class="select-count-spacer"></span>
      </div>
    </Transition>

    <!-- 多選模式動作列（取代輸入框） -->
    <div v-if="isSelectingMessages" class="selection-action-bar">
      <button
        class="selection-action"
        :disabled="selectedMessageIds.length === 0"
        @click="openForward('single')"
      >
        <span class="selection-action-icon"><Forward :size="20" :stroke-width="1.8" /></span>
        <span>逐條轉發</span>
      </button>
      <button
        class="selection-action"
        :disabled="selectedMessageIds.length === 0"
        @click="openForward('merge')"
      >
        <span class="selection-action-icon"><MessagesSquare :size="20" :stroke-width="1.8" /></span>
        <span>合併轉發</span>
      </button>
      <button
        class="selection-action"
        :disabled="selectedMessageIds.length === 0"
        @click="executeBatchScreenshot"
      >
        <span class="selection-action-icon"><Camera :size="20" :stroke-width="1.8" /></span>
        <span>截圖</span>
      </button>
      <button
        class="selection-action danger"
        :disabled="selectedMessageIds.length === 0"
        @click="deleteSelectedMessages"
      >
        <span class="selection-action-icon"><Trash2 :size="20" :stroke-width="1.8" /></span>
        <span>刪除</span>
      </button>
    </div>

    <ForwardTargetPickerModal
      v-if="showForwardPicker"
      :current-chat-id="currentChatId"
      :mode="forwardMode"
      :message-count="forwardMessageIds.length"
      :record-title="forwardRecordTitle"
      :is-forwarding="isForwarding"
      @close="closeForwardPicker"
      @confirm="confirmForward"
    />

    <!-- 圓桌：換個模型重講 -->
    <Teleport to="body">
      <div
        v-if="roundTableRetellTargetId"
        class="rt-retell-overlay"
        :class="{ 'rt-retell-overlay--top': roundTableAssignmentDraft !== null }"
        @click.self="closeRoundTableRetellFromOverlay"
      >
        <!-- 改身份與工作：貼上方，手機鍵盤彈出來才不會蓋住 -->
        <div
          v-if="roundTableAssignmentDraft !== null"
          class="rt-retell-sheet"
          role="dialog"
          aria-label="身份與工作"
        >
          <div class="rt-retell-title">{{ roundTableRetellSpeaker?.name || "他" }}的身份與工作</div>
          <p class="rt-retell-hint">只有他自己看得到，主持人和整理討論也會參考。</p>
          <textarea
            v-model="roundTableAssignmentDraft"
            class="rt-assignment-input"
            rows="4"
            placeholder="例如：測試員，負責做壓力測試、找出漏洞，不重寫內容"
          ></textarea>
          <div class="rt-assignment-actions">
            <button type="button" class="rt-retell-cancel" @click="roundTableAssignmentDraft = null">取消</button>
            <button type="button" class="rt-assignment-save" @click="saveRoundTableAssignmentDraft">儲存</button>
          </div>
        </div>
        <div v-else class="rt-retell-sheet" role="dialog" aria-label="換個模型重講">
          <div class="rt-retell-title">讓{{ roundTableRetellSpeaker?.name || "他" }}重說</div>
          <p class="rt-retell-hint">同樣的前文再講一次，原本那段留著比較。</p>
          <button
            v-if="roundTableRetellSpeaker"
            type="button"
            class="rt-retell-item"
            @click="roundTableAssignmentDraft = roundTableRetellSpeaker?.assignment || ''"
          >
            <span class="rt-retell-label">身份與工作</span>
            <span class="rt-retell-model rt-retell-assignment">{{ roundTableRetellSpeaker.assignment || "未設定" }}</span>
          </button>
          <button type="button" class="rt-retell-item" @click="retellRoundTableMessage(ROUND_TABLE_RETELL_SAME)">
            用原本的模型重說<span class="rt-retell-model">{{ roundTableRetellSpeaker?.model }}</span>
          </button>
          <div class="rt-retell-divider">或換一個模型</div>
          <button type="button" class="rt-retell-item" @click="retellRoundTableMessage('')">
            主 API<span class="rt-retell-model">{{ settingsStore.api.model }}</span>
          </button>
          <button
            v-for="p in settingsStore.profiles"
            :key="p.id"
            type="button"
            class="rt-retell-item"
            @click="retellRoundTableMessage(p.id)"
          >
            {{ p.name }}<span class="rt-retell-model">{{ p.api?.model }}</span>
          </button>
          <button type="button" class="rt-retell-cancel" @click="roundTableRetellTargetId = null">取消</button>
        </div>
      </div>
    </Teleport>

    <!-- 約會中：地點、過了多久、結束約會 -->
    <div v-if="dateCtl.isOngoing.value && dateCtl.session.value" class="date-banner" role="status">
      <span class="date-banner-text">
        {{ dateCtl.session.value.emoji }} {{ dateCtl.session.value.place }}約會中<template v-if="dateBannerElapsed">・{{ dateBannerElapsed }}</template>
      </span>
      <button type="button" class="date-banner-end" :disabled="dateCtl.ending.value" @click="endDateFromBanner">
        {{ dateCtl.ending.value ? "整理回憶中…" : "結束約會" }}
      </button>
    </div>
    <DateSpotPicker
      :visible="dateCtl.showPicker.value"
      :char-name="currentCharacter?.data?.name || props.characterName || '角色'"
      @close="dateCtl.showPicker.value = false"
      @pick="(pick) => dateCtl.inviteFromUser(pick)"
    />

    <HouseNewsSheet
      v-if="houseNewsOpen && props.characterId"
      :character-id="props.characterId"
      :name="props.characterName || '他'"
      @close="houseNewsOpen = false"
      @send="sendHouseNews"
    />
    <ChatScreenInputArea
      ref="inputAreaRef"
      :house-news="isHouseResident"
      :hidden="isSelectingMessages"
      :docked="inputBarStyle.docked"
      :is-blocked-by-char="isBlockedByChar"
      :replying-to="replyingTo"
      :whisper-target-name="isRoundTableActive(groupMetadata) ? roundTableWhisperTarget?.name : null"
      :hide-regenerate="roundTableOn"
      :character-name="characterName"
      :chat-face-to-face-mode="chatFaceToFaceMode"
      :is-group-chat="isGroupChat"
      :has-empathy-doll="hasEmpathyDoll"
      @open-empathy-doll="showEmpathyDoll = true"
      :mention-candidates="mentionCandidates"
      :is-input-focused="isInputFocused"
      :quick-actions="quickActions"
      :input-text="inputText"
      :show-more-features="showMoreFeatures"
      :show-sticker-panel="showStickerPanel"
      :is-generating="isChatInputStrongLocked"
      :has-a-i-messages="hasAIMessages"
      :can-record="canRecord"
      :is-recording="isRecording"
      :recording-duration="recordingDuration"
      :recording-volume-level="recordingVolumeLevel"
      :is-cancel-mode="isCancelMode"
      :show-text-voice-modal="showTextVoiceModal"
      :text-voice-input="textVoiceInput"
      :is-input-expanded="isInputExpanded"
      :speaker-mode="chatSpeakerMode"
      :show-speaker-mode-popover="showSpeakerModePopover"
      @update:show-speaker-mode-popover="showSpeakerModePopover = $event"
      @set-speaker-mode="setSpeakerMode($event)"
      @show-friend-request-input="showFriendRequestInput = true"
      @cancel-reply="cancelReply"
      @cancel-whisper="roundTableWhisperTarget = null"
      @handle-quick-input-wheel="onInputQuickWheel"
      @insert-quick-action="onInputInsertQuickAction"
      @open-quick-action-editor="openQuickActionEditor"
      @toggle-more-features="toggleMoreFeatures"
      @open-media-drawer="showMediaDrawer = true"
      @update:input-text="inputText = $event"
      @handle-keydown="onInputKeydown"
      @auto-resize-input="autoResizeInput"
      @handle-input-focus-with-scroll="handleInputFocusWithScroll"
      @on-input-blur="onInputBlur"
      @toggle-sticker-panel="toggleStickerPanel"
      @toggle-input-expand="toggleInputExpand"
      @regenerate-last-a-i-response="regenerateLastAIResponse"
      @stop-a-i-generation="stopAIGeneration"
      @on-mic-down="onInputMicDown"
      @on-mic-up="onMicUp"
      @start-recording="onInputStartRecording"
      @finish-recording="finishRecording"
      @send-and-trigger-a-i="sendAndTriggerAI"
      @update:show-text-voice-modal="showTextVoiceModal = $event"
      @update:text-voice-input="textVoiceInput = $event"
      @send-text-as-voice="sendTextAsVoice"
      @handle-sticker-select="onInputStickerSelect"
      @close-sticker-panel="showStickerPanel = false"
      @open-gift-drawer="showGiftDrawer = true"
      @handle-feature-click="onInputFeatureClick"
      @close-expanded-input="closeExpandedInput"
      @send-from-expanded="sendFromExpanded"
      @update:show-more-features="showMoreFeatures = $event"
    />

    <ToolConfirmationModal
      :pending="pendingToolConfirmation"
      @approve="approvePendingTool"
      @reject="rejectPendingTool"
    />

    <!-- 編輯訊息模態框 -->
    <Teleport to="body">
      <Transition name="fade">
        <div
          v-if="editingMessageId"
          class="edit-modal-overlay"
          @click="cancelEdit"
        >
          <div class="edit-modal" @click.stop>
            <div class="edit-modal-header">
              <h3>編輯訊息</h3>
              <button class="close-btn" @click="cancelEdit">
                <svg viewBox="0 0 24 24" fill="currentColor">
                  <path
                    d="M19 6.41L17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z"
                  />
                </svg>
              </button>
            </div>
            <label class="edit-label">訊息內容</label>
            <textarea
              ref="editContentTextareaRef"
              :value="editingContent"
              class="edit-textarea"
              rows="6"
            ></textarea>
            <template
              v-if="
                messages.find((m) => m.id === editingMessageId)?.role === 'ai'
              "
            >
              <label class="edit-label edit-label-thought"
                >💭 心聲（想法）</label
              >
              <textarea
                ref="editThoughtTextareaRef"
                :value="editingThought"
                class="edit-textarea edit-textarea-thought"
                rows="3"
                placeholder="留空則移除心聲"
              ></textarea>
            </template>
            <div class="edit-modal-actions">
              <button class="cancel-btn" @click="cancelEdit">取消</button>
              <button class="save-btn" @click="saveEdit">保存</button>
            </div>
          </div>
        </div>
      </Transition>

      <!-- 流式輸出窗口已移至 App.vue 全局顯示 -->

      <!-- AI 記憶管理面板 -->
      <AISummaryPanel
        v-if="showAISummaryPanel"
        :chat-id="currentChatId || ''"
        :character-id="characterId"
        :character-name="characterName"
        :summaries="chatSummaries"
        :diaries="chatDiaries"
        :is-generating-summary="isGeneratingSummary"
        :is-extracting-events="isExtractingEvents"
        :initial-settings="chatSummarySettings"
        @close="showAISummaryPanel = false"
        @save="handleSummarySettingsSave"
        @toggle-important="handleToggleSummaryImportant"
        @delete-summary="handleDeleteSummary"
        @edit-summary="handleEditSummary"
        @update-keywords="handleUpdateSummaryKeywords"
        @trigger-manual-summary="handleTriggerManualSummary"
        @generate-meta-summary="handleGenerateMetaSummary"
        @import-summaries="handleImportSummaries"
        @toggle-diary-favorite="handleToggleDiaryFavorite"
        @delete-diary="handleDeleteDiary"
        @view-diary="handleViewDiary"
        @trigger-manual-diary="handleTriggerManualDiary($event)"
        @trigger-manual-events="handleTriggerManualEvents"
        @delete-selected="handleDeleteSelected"
        @refresh-summaries="loadSummariesAndDiaries"
        :summarize-batch-fn="summarizeSingleBatch"
        :preview-manual-summary-fn="previewManualSummary"
      />

      <!-- 角色的待辦和行程 -->
      <CharPlannerSheet
        v-if="showPlannerSheet"
        :planner="charPlanner"
        :char-name="displayCharacterName || characterName"
        :today="chatToday()"
        :helped-events="plannerHelpedEvents"
        @close="showPlannerSheet = false"
        @delete-todo="(id: string) => deletePlannerItem('todo', id)"
        @delete-plan="(id: string) => deletePlannerItem('plan', id)"
      />

      <!-- 日記查看模態框 -->
      <DiaryViewModal
        v-if="viewingDiary"
        :diary-data="viewingDiary"
        :char-name="characterName"
        :user-name="effectivePersona?.name || 'User'"
        :book="isGroupChat ? null : diaryBook"
        :page-index="viewingDiaryIndex >= 0 ? viewingDiaryIndex + 1 : undefined"
        :page-total="viewingDiaryIndex >= 0 ? readyDiaries.length : undefined"
        @prev="turnDiaryPage(-1)"
        @next="turnDiaryPage(1)"
        @close="viewingDiary = null"
        @toggle-favorite="
          () => {
            if (viewingDiary) handleToggleDiaryFavorite(viewingDiary.id);
          }
        "
      />

      <!-- 視訊通話模態框（全局 store 管理，v-if 由 store 控制） -->
      <VideoCallModal v-if="showVideoCallModal" />

      <!-- 電話通話模態框（全局 store 管理，v-if 由 store 控制） -->
      <PhoneCallModal v-if="showPhoneCallModal" @close="handlePhoneCallClose" />

      <!-- 語音紅包輸入彈窗 -->
      <RedPacketVoiceClaimModal
        v-if="voiceClaimModalState.visible"
        :phrase="voiceClaimModalState.phrase"
        :blessing="voiceClaimModalState.blessing"
        @close="voiceClaimModalState.visible = false"
        @submit="handleVoiceRedpacketSubmit"
      />

      <!-- 群通話模態框 -->
      <GroupCallModal
        :visible="showGroupCallModal"
        :group-name="groupMetadata?.groupName || '群通話'"
        :participants="groupCallParticipants"
        :call-messages="groupCallMessages"
        :started-at="groupCallStartedAt"
        :is-generating="isGenerating"
        @hang-up="handleGroupCallHangUp"
        @send-message="handleGroupCallSendMessage"
        @auto-talk="handleGroupCallAutoTalk"
        @retry="retryGroupCallTurn"
      />

      <!-- 來電模態框 -->
      <IncomingCallModal
        v-if="showIncomingCallModal && currentPendingCall"
        :pending-call="currentPendingCall"
        @accept="handleIncomingCallAccept"
        @decline="handleIncomingCallDecline"
        @missed="handleIncomingCallMissed"
      />

      <!-- 媒體發送抽屜 -->
      <MediaSendDrawer
        :visible="showMediaDrawer"
        :novel-a-i-enabled="settingsStore.novelAIImage.enabled"
        @close="showMediaDrawer = false"
        @select="handleMediaSelect"
        @image-upload="handleImageUpload"
        @ai-generate="handleAIGenerateImage"
      />

      <!-- 群聊玩法教學（骰子機器人、發紅包；第一次打開群聊時出現一次） -->
      <GroupPlayTutorialOverlay v-if="isGroupChat" :chat-id="currentChatId" />
      <!-- 圓桌教學（長按頭像讓成員重說；第一次有成員講完話時出現一次） -->
      <RoundTableTutorialOverlay v-if="isGroupChat" :ready="roundTableTutorialReady" />
      <CharBusyTutorialOverlay v-if="!isGroupChat" :ready="charAwayCtl.busyTutorialReady.value" />
      <CharBusyTutorialOverlay v-if="!isGroupChat" kind="sleep" :ready="charAwayCtl.sleepTutorialReady.value" />

      <!-- 禮物面板 -->
      <GiftDrawer
        :visible="showGiftDrawer"
        :chat-id="currentChatId || ''"
        :hidden-item-ids="giftDrawerHiddenItems"
        :character-name="characterName"
        :character-avatar="characterAvatar"
        :is-group="isGroupChat"
        :group-member-names="giftDrawerMemberNames"
        :care-status="charAwayCtl.careItemStatusFor"
        @close="showGiftDrawer = false"
        @open-shop="handleOpenShop"
        @transfer="handleTransfer"
        @send-gift="handleSendGift"
        @use-care="handleUseCareItem"
        @redpacket="handleSendRedpacket"
      />

      <!-- 共感娃娃 -->
      <EmpathyDollPanel
        v-if="showEmpathyDoll && hasEmpathyDoll"
        :character-name="characterName"
        :character-avatar="characterAvatar"
        :touches="pendingDollTouches"
        :intimate="empathyDollMemory?.doll?.intimate !== false"
        :look="normalizeDollLook(empathyDollMemory?.doll?.look)"
        @update:look="setDollLook"
        :sending="dollSending"
        @update:touches="setPendingDollTouches"
        @update:intimate="setDollIntimate"
        @send="handleDollSend"
        @close="showEmpathyDoll = false"
      />

      <!-- 禮物回憶卡 -->
      <GiftMemoryCard
        v-if="openedGiftMemory"
        :memory="openedGiftMemory"
        :character-name="characterName"
        :character-avatar="characterAvatar"
        @close="openedGiftMemory = null"
      />

      <!-- 小遊戲模態框 -->
      <ChatGameModals
        :show-dish-washing-game="showDishWashingGame"
        :show-fishing-game="showFishingGame"
        :show-gambling-game="showGamblingGame"
        :show-merit-hub="showMeritHub"
        :chat-id="currentChatId || ''"
        @close-dish-washing="closeGameModal('dishwashing')"
        @close-fishing="closeGameModal('fishing')"
        @close-gambling="closeGameModal('gambling')"
        @close-merit="closeGameModal('merit')"
      />

      <!-- 聊天資訊面板 -->
      <!-- 好感度面板 -->
      <AffinityPanel
        :visible="showAffinityPanel"
        :chat-id="currentChatId || ''"
        :character-id="props.characterId || currentCharacter?.id || ''"
        :greetings="availableGreetings"
        @close="showAffinityPanel = false"
        @rescan="rescanAffinityFromMessages({ force: true })"
      />

      <ChatInfoModal
        :visible="showChatInfoModal"
        :character-name="characterName"
        :character-avatar="displayAvatar"
        :is-group-chat="isGroupChat"
        :group-name="groupMetadata?.groupName"
        :group-avatar="groupMetadata?.groupAvatar"
        :group-members="groupMembersForInfo"
        :messages="messagesForInfo"
        :stats="chatInfoStats"
        :created-at="currentChatData?.createdAt || messages[0]?.timestamp"
        @close="showChatInfoModal = false"
        @open-settings="openGroupDetailsFromInfo"
      />

      <!-- Persona 編輯面板 -->
      <PersonaEditPanel
        :visible="showPersonaEditPanel"
        :persona-name="userStore.currentName"
        :persona-avatar="userStore.currentAvatar"
        :description="userStore.currentDescription"
        :secrets="
          hasPersonaOverride
            ? chatPersonaOverride.secrets
            : (userStore.currentPersona?.secrets ?? '')
        "
        :power-dynamic="
          hasPersonaOverride
            ? chatPersonaOverride.powerDynamic
            : (userStore.currentPersona?.powerDynamic ?? '')
        "
        :character-name="characterName"
        :chat-user-avatar="userAvatarOverride"
        @close="showPersonaEditPanel = false"
        @save="savePersonaEdit"
        @change-chat-avatar="handleChangeChatUserAvatar"
      />

      <!-- 遊戲成績選擇器 -->
      <GameScorePickerModal
        :visible="showGameScorePicker"
        @close="showGameScorePicker = false"
        @select="handleGameScoreSelect"
      />

      <!-- 快捷導航：角色卡選擇彈窗 -->
      <Transition name="fade">
        <div
          v-if="showCharacterNavModal"
          class="feature-modal-overlay"
          @click="showCharacterNavModal = false"
        >
          <div class="feature-modal" @click.stop>
            <h3 class="feature-modal-title">選擇前往頁面</h3>
            <div class="feature-modal-actions" style="display: flex; flex-direction: column; gap: 12px; margin-top: 16px;">
              <button class="modal-btn confirm" style="width: 100%;" @click="handleCharacterNavChoice('edit')">
                編輯當前角色卡
              </button>
              <button class="modal-btn cancel" style="width: 100%;" @click="handleCharacterNavChoice('list')">
                前往角色卡列表
              </button>
            </div>
          </div>
        </div>
      </Transition>

      <!-- 快捷導航：世界書選擇彈窗 -->
      <Transition name="fade">
        <div
          v-if="showWorldbookNavModal"
          class="feature-modal-overlay"
          @click="showWorldbookNavModal = false"
        >
          <div class="feature-modal" @click.stop>
            <h3 class="feature-modal-title">選擇前往頁面</h3>
            <div class="feature-modal-actions" style="display: flex; flex-direction: column; gap: 12px; margin-top: 16px;">
              <button class="modal-btn confirm" style="width: 100%;" @click="handleWorldbookNavChoice('edit')">
                編輯綁定的世界書
              </button>
              <button class="modal-btn cancel" style="width: 100%;" @click="handleWorldbookNavChoice('list')">
                前往世界書列表
              </button>
            </div>
          </div>
        </div>
      </Transition>

      <!-- 跳轉魔法模態框 -->
      <Transition name="fade">
        <div
          v-if="showTimeTravelModal"
          class="feature-modal-overlay"
          @click="cancelTimeTravel"
        >
          <div class="feature-modal" @click.stop>
            <h3 class="feature-modal-title">你想要前往的時間或地點</h3>
            <input
              v-model="timeTravelInput"
              type="text"
              class="feature-modal-input"
              placeholder="例如：三天後的早晨、圖書館、咖啡廳..."
              @keydown.enter="confirmTimeTravel"
            />
            <div class="feature-modal-actions">
              <button class="modal-btn cancel" @click="cancelTimeTravel">
                取消
              </button>
              <button class="modal-btn confirm" @click="confirmTimeTravel">
                確定
              </button>
            </div>
          </div>
        </div>
      </Transition>

      <!-- 強制換頭像確認框 -->
      <Transition name="fade">
        <div
          v-if="showForceAvatarConfirm"
          class="feature-modal-overlay"
          @click="showForceAvatarConfirm = false"
        >
          <div class="feature-modal" @click.stop>
            <h3 class="feature-modal-title">
              <svg viewBox="0 0 24 24" fill="currentColor" class="title-icon">
                <path
                  d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm0 3c1.66 0 3 1.34 3 3s-1.34 3-3 3-3-1.34-3-3 1.34-3 3-3zm0 14.2c-2.5 0-4.71-1.28-6-3.22.03-1.99 4-3.08 6-3.08 1.99 0 5.97 1.09 6 3.08-1.29 1.94-3.5 3.22-6 3.22z"
                />
              </svg>
              強制換頭像
            </h3>
            <p class="feature-modal-tip">
              {{ characterName }} 不想換，但你可以強制幫 TA 換頭像
            </p>
            <div class="force-avatar-preview" v-if="findLastUserImage()">
              <img :src="findLastUserImage()!.url" alt="新頭像預覽" />
            </div>
            <div class="feature-modal-actions">
              <button
                class="modal-btn cancel"
                @click="showForceAvatarConfirm = false"
              >
                算了
              </button>
              <button class="modal-btn confirm" @click="confirmForceAvatar">
                就是要換！
              </button>
            </div>
          </div>
        </div>
      </Transition>

      <!-- 小劇場模態框 -->
      <Transition name="fade">
        <div
          v-if="showSmallTheaterModal"
          class="feature-modal-overlay"
          @click="cancelSmallTheater"
        >
          <div class="feature-modal theater-modal" @click.stop>
            <!-- 步驟1：是否開啟分支 -->
            <template v-if="theaterStep === 'branch-confirm'">
              <h3 class="feature-modal-title">
                <svg viewBox="0 0 24 24" fill="currentColor" class="title-icon">
                  <path
                    d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zM8.5 8c.83 0 1.5.67 1.5 1.5S9.33 11 8.5 11 7 10.33 7 9.5 7.67 8 8.5 8zm3.5 9c-2.33 0-4.31-1.46-5.11-3.5h10.22c-.8 2.04-2.78 3.5-5.11 3.5zm3.5-6c-.83 0-1.5-.67-1.5-1.5S14.67 8 15.5 8s1.5.67 1.5 1.5-.67 1.5-1.5 1.5z"
                  />
                </svg>
                平行世界・小劇場
              </h3>
              <p class="feature-modal-tip theater-notice">
                <svg
                  viewBox="0 0 24 24"
                  fill="currentColor"
                  class="notice-icon"
                >
                  <path
                    d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm1 15h-2v-2h2v2zm0-4h-2V7h2v6z"
                  />
                </svg>
                開啟小劇場將會建立一個獨立分支，讓你在不影響主線的情況下遊玩劇情。
              </p>
              <div class="theater-choice-btns">
                <button
                  class="theater-choice-btn branch"
                  @click="theaterChooseBranch(true)"
                >
                  <svg viewBox="0 0 24 24" fill="currentColor">
                    <path
                      d="M17 12h-5v5h5v-5zM16 1v2H8V1H6v2H5c-1.11 0-1.99.9-1.99 2L3 19c0 1.1.89 2 2 2h14c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2h-1V1h-2zm3 18H5V8h14v11z"
                    />
                  </svg>
                  <span class="choice-title">開啟分支</span>
                  <span class="choice-desc">建立獨立分支，不影響主線</span>
                </button>
                <button
                  class="theater-choice-btn no-branch"
                  @click="theaterChooseBranch(false)"
                >
                  <svg viewBox="0 0 24 24" fill="currentColor">
                    <path
                      d="M20 2H4c-1.1 0-2 .9-2 2v18l4-4h14c1.1 0 2-.9 2-2V4c0-1.1-.9-2-2-2zm0 14H6l-2 2V4h16v12z"
                    />
                  </svg>
                  <span class="choice-title">在當前聊天繼續</span>
                  <span class="choice-desc">直接插入，總結可能受影響</span>
                </button>
              </div>
              <button
                class="modal-btn cancel"
                style="margin-top: 8px"
                @click="cancelSmallTheater"
              >
                取消
              </button>
            </template>

            <!-- 步驟2：選項（繼承記錄/總結、新聊天檔案） -->
            <template v-else-if="theaterStep === 'options'">
              <h3 class="feature-modal-title">
                <svg viewBox="0 0 24 24" fill="currentColor" class="title-icon">
                  <path
                    d="M19.14 12.94c.04-.31.06-.63.06-.94 0-.31-.02-.63-.06-.94l2.03-1.58c.18-.14.23-.41.12-.61l-1.92-3.32c-.12-.22-.37-.29-.59-.22l-2.39.96c-.5-.38-1.03-.7-1.62-.94l-.36-2.54c-.04-.24-.24-.41-.48-.41h-3.84c-.24 0-.43.17-.47.41l-.36 2.54c-.59.24-1.13.57-1.62.94l-2.39-.96c-.22-.08-.47 0-.59.22L2.74 8.87c-.12.21-.08.47.12.61l2.03 1.58c-.04.31-.06.63-.06.94s.02.63.06.94l-2.03 1.58c-.18.14-.23.41-.12.61l1.92 3.32c.12.22.37.29.59.22l2.39-.96c.5.38 1.03.7 1.62.94l.36 2.54c.05.24.24.41.48.41h3.84c.24 0 .44-.17.47-.41l.36-2.54c.59-.24 1.13-.56 1.62-.94l2.39.96c.22.08.47 0 .59-.22l1.92-3.32c.12-.22.07-.47-.12-.61l-2.01-1.58zM12 15.6c-1.98 0-3.6-1.62-3.6-3.6s1.62-3.6 3.6-3.6 3.6 1.62 3.6 3.6-1.62 3.6-3.6 3.6z"
                  />
                </svg>
                分支設定
              </h3>
              <div class="theater-options">
                <label class="theater-option-row">
                  <div class="option-info">
                    <span class="option-label">繼承聊天記錄</span>
                    <span class="option-hint"
                      >以轉發記錄形式帶入最近
                      {{
                        chatSummarySettings.intervalMode === "turn"
                          ? chatSummarySettings.summaryIntervalTurn + " 輪"
                          : chatSummarySettings.summaryIntervalMessage + " 條"
                      }}
                      對話</span
                    >
                  </div>
                  <div
                    class="toggle-switch"
                    :class="{ active: theaterInheritHistory }"
                    @click="theaterInheritHistory = !theaterInheritHistory"
                  >
                    <div class="toggle-thumb"></div>
                  </div>
                </label>
                <label class="theater-option-row">
                  <div class="option-info">
                    <span class="option-label">繼承總結與記憶</span>
                    <span class="option-hint"
                      >複製現有的 AI 總結、日記和重要事件</span
                    >
                  </div>
                  <div
                    class="toggle-switch"
                    :class="{ active: theaterInheritSummary }"
                    @click="theaterInheritSummary = !theaterInheritSummary"
                  >
                    <div class="toggle-thumb"></div>
                  </div>
                </label>
                <!-- 分支模式下不顯示此選項，因為分支本身就會建立新聊天檔案 -->
                <label v-if="!theaterUseBranch" class="theater-option-row">
                  <div class="option-info">
                    <span class="option-label">開啟新聊天檔案</span>
                    <span class="option-hint"
                      >建立獨立的聊天檔案（關閉則在當前聊天插入）</span
                    >
                  </div>
                  <div
                    class="toggle-switch"
                    :class="{ active: theaterNewChatFile }"
                    @click="theaterNewChatFile = !theaterNewChatFile"
                  >
                    <div class="toggle-thumb"></div>
                  </div>
                </label>
              </div>
              <div class="feature-modal-actions">
                <button
                  class="modal-btn cancel"
                  @click="theaterStep = 'branch-confirm'"
                >
                  返回
                </button>
                <button
                  class="modal-btn confirm"
                  @click="theaterConfirmOptions"
                >
                  下一步
                </button>
              </div>
            </template>

            <!-- 步驟3：預覽轉發記錄 -->
            <template v-else-if="theaterStep === 'forwarded-history'">
              <h3 class="feature-modal-title">
                <svg viewBox="0 0 24 24" fill="currentColor" class="title-icon">
                  <path
                    d="M20 2H4c-1.1 0-2 .9-2 2v18l4-4h14c1.1 0 2-.9 2-2V4c0-1.1-.9-2-2-2zm0 14H6l-2 2V4h16v12z"
                  />
                </svg>
                轉發的聊天記錄
              </h3>
              <p class="feature-modal-tip">
                以下記錄將以「轉發」形式帶入分支開頭
              </p>
              <div class="theater-forwarded-preview">
                <div
                  v-for="(msg, idx) in theaterForwardedMessages.slice(0, 6)"
                  :key="idx"
                  class="forwarded-msg-row"
                  :class="{ 'is-user': msg.isUser }"
                >
                  <span class="forwarded-sender">{{ msg.senderName }}：</span>
                  <span class="forwarded-content"
                    >{{ msg.content.slice(0, 60)
                    }}{{ msg.content.length > 60 ? "..." : "" }}</span
                  >
                </div>
                <div
                  v-if="theaterForwardedMessages.length > 6"
                  class="forwarded-more"
                >
                  還有 {{ theaterForwardedMessages.length - 6 }} 條...
                </div>
                <div class="forwarded-total">
                  共 {{ theaterForwardedMessages.length }} 條
                </div>
              </div>
              <div class="feature-modal-actions">
                <button
                  class="modal-btn cancel"
                  @click="theaterStep = 'options'"
                >
                  返回
                </button>
                <button
                  class="modal-btn confirm"
                  @click="theaterConfirmForwarded"
                >
                  確認
                </button>
              </div>
            </template>

            <!-- 步驟4：輸入小劇場內容 -->
            <template v-else-if="theaterStep === 'input'">
              <h3 class="feature-modal-title">
                <svg viewBox="0 0 24 24" fill="currentColor" class="title-icon">
                  <path
                    d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zM8.5 8c.83 0 1.5.67 1.5 1.5S9.33 11 8.5 11 7 10.33 7 9.5 7.67 8 8.5 8zm3.5 9c-2.33 0-4.31-1.46-5.11-3.5h10.22c-.8 2.04-2.78 3.5-5.11 3.5zm3.5-6c-.83 0-1.5-.67-1.5-1.5S14.67 8 15.5 8s1.5.67 1.5 1.5-.67 1.5-1.5 1.5z"
                  />
                </svg>
                平行世界・小劇場
              </h3>
              <p
                v-if="!theaterUseBranch"
                class="feature-modal-tip theater-warn"
              >
                <svg
                  viewBox="0 0 24 24"
                  fill="currentColor"
                  class="notice-icon warn"
                >
                  <path
                    d="M1 21h22L12 2 1 21zm12-3h-2v-2h2v2zm0-4h-2v-4h2v4z"
                  />
                </svg>
                注意：未開啟分支，小劇場劇情可能影響 AI 總結記憶
              </p>
              <p v-else class="feature-modal-tip">
                描述這一段平行世界的小劇場內容
              </p>
              <textarea
                v-model="smallTheaterInput"
                class="feature-modal-textarea"
                rows="4"
                placeholder="例如：在平行世界裡，他們一起去海邊散步..."
              ></textarea>
              <div class="theater-options" style="margin-top: 8px;">
                <label class="theater-option-row">
                  <div class="option-info">
                    <span class="option-label">開啟面對面</span>
                    <span class="option-hint"
                      >開始小劇場前自動切到面對面模式，避免輸出混用線上聊天格式</span
                    >
                  </div>
                  <div
                    class="toggle-switch"
                    :class="{ active: theaterFaceToFaceMode }"
                    @click="theaterFaceToFaceMode = !theaterFaceToFaceMode"
                  >
                    <div class="toggle-thumb"></div>
                  </div>
                </label>
                <label class="theater-option-row">
                  <div class="option-info">
                    <span class="option-label">小手機劇本格式</span>
                    <span class="option-hint"
                      >每句獨立氣泡，自動依 user:/char: 前綴左右分邊</span
                    >
                  </div>
                  <div
                    class="toggle-switch"
                    :class="{ active: theaterPhoneScript }"
                    @click="theaterPhoneScript = !theaterPhoneScript"
                  >
                    <div class="toggle-thumb"></div>
                  </div>
                </label>
              </div>
              <div class="feature-modal-actions">
                <button
                  class="modal-btn cancel"
                  @click="
                    theaterUseBranch
                      ? (theaterStep = theaterInheritHistory
                          ? 'forwarded-history'
                          : 'options')
                      : (theaterStep = 'branch-confirm')
                  "
                >
                  返回
                </button>
                <button class="modal-btn confirm" @click="confirmSmallTheater">
                  開始小劇場
                </button>
              </div>
            </template>
          </div>
        </div>
      </Transition>

      <!-- 話題引導模態框 -->
      <Transition name="fade">
        <div
          v-if="showTopicPromptModal"
          class="feature-modal-overlay"
          @click="cancelTopicPrompt"
        >
          <div class="feature-modal" @click.stop>
            <h3 class="feature-modal-title">
              <svg viewBox="0 0 24 24" fill="currentColor" class="title-icon">
                <path
                  d="M9 21c0 .55.45 1 1 1h4c.55 0 1-.45 1-1v-1H9v1zm3-19C8.14 2 5 5.14 5 9c0 2.38 1.19 4.47 3 5.74V17c0 .55.45 1 1 1h6c.55 0 1-.45 1-1v-2.26c1.81-1.27 3-3.36 3-5.74 0-3.86-3.14-7-7-7zm2.85 11.1l-.85.6V16h-4v-2.3l-.85-.6C7.8 12.16 7 10.63 7 9c0-2.76 2.24-5 5-5s5 2.24 5 5c0 1.63-.8 3.16-2.15 4.1z"
                />
              </svg>
              話題引導
            </h3>
            <p class="feature-modal-tip">
              輸入一個話題，Ta 會主動向你提起這個話題
            </p>
            <textarea
              v-model="topicPromptInput"
              class="feature-modal-textarea"
              rows="3"
              placeholder="例如：今天的天氣、週末的計劃、最近看的電影..."
              @keydown.ctrl.enter="confirmTopicPrompt"
            ></textarea>
            <div class="feature-modal-actions">
              <button class="modal-btn cancel" @click="cancelTopicPrompt">
                取消
              </button>
              <button class="modal-btn confirm" @click="confirmTopicPrompt">
                確定
              </button>
            </div>
          </div>
        </div>
      </Transition>

      <!-- 話題引導選擇模態框 -->
      <Transition name="fade">
        <div
          v-if="showTopicPromptChoiceModal"
          class="feature-modal-overlay"
          @click="cancelTopicPrompt"
        >
          <div class="feature-modal choice-modal" @click.stop>
            <h3 class="feature-modal-title">
              <svg viewBox="0 0 24 24" fill="currentColor" class="title-icon">
                <path
                  d="M9 21c0 .55.45 1 1 1h4c.55 0 1-.45 1-1v-1H9v1zm3-19C8.14 2 5 5.14 5 9c0 2.38 1.19 4.47 3 5.74V17c0 .55.45 1 1 1h6c.55 0 1-.45 1-1v-2.26c1.81-1.27 3-3.36 3-5.74 0-3.86-3.14-7-7-7zm2.85 11.1l-.85.6V16h-4v-2.3l-.85-.6C7.8 12.16 7 10.63 7 9c0-2.76 2.24-5 5-5s5 2.24 5 5c0 1.63-.8 3.16-2.15 4.1z"
                />
              </svg>
              選擇話題生成方式
            </h3>
            <p class="feature-modal-tip">讓 Ta 主動發起對話</p>
            <div class="choice-buttons">
              <button class="choice-btn" @click="useHistoryBasedTopic">
                <div class="choice-icon">
                  <svg viewBox="0 0 24 24" fill="currentColor">
                    <path
                      d="M13 3c-4.97 0-9 4.03-9 9H1l3.89 3.89.07.14L9 12H6c0-3.87 3.13-7 7-7s7 3.13 7 7-3.13 7-7 7c-1.93 0-3.68-.79-4.94-2.06l-1.42 1.42C8.27 19.99 10.51 21 13 21c4.97 0 9-4.03 9-9s-4.03-9-9-9zm-1 5v5l4.28 2.54.72-1.21-3.5-2.08V8H12z"
                    />
                  </svg>
                </div>
                <div class="choice-text">
                  <span class="choice-label">依照歷史對話</span>
                  <span class="choice-desc">根據最近的對話內容生成</span>
                </div>
              </button>
              <button class="choice-btn" @click="useRandomTopic">
                <div class="choice-icon">
                  <svg viewBox="0 0 24 24" fill="currentColor">
                    <path
                      d="M10.59 9.17L5.41 4 4 5.41l5.17 5.17 1.42-1.41zM14.5 4l2.04 2.04L4 18.59 5.41 20 17.96 7.46 20 9.5V4h-5.5zm.33 9.41l-1.41 1.41 3.13 3.13L14.5 20H20v-5.5l-2.04 2.04-3.13-3.13z"
                    />
                  </svg>
                </div>
                <div class="choice-text">
                  <span class="choice-label">使用隨機話題</span>
                  <span class="choice-desc">從預設話題中隨機選擇</span>
                </div>
              </button>
            </div>
            <button
              class="modal-btn cancel full-width"
              @click="cancelTopicPrompt"
            >
              取消
            </button>
          </div>
        </div>
      </Transition>

      <!-- 位置分享模態框 -->
      <Transition name="fade">
        <div
          v-if="showLocationModal"
          class="feature-modal-overlay"
          @click="cancelLocation"
        >
          <div class="location-modal-content" @click.stop>
            <div class="location-polaroid">
              <div class="location-map-container">
                <!-- 街區 -->
                <div class="location-block block1"></div>
                <div class="location-block block2"></div>
                <div class="location-block block3"></div>
                <div class="location-block block4"></div>
                <div class="location-block block5"></div>
                <!-- 道路 - 水平 -->
                <div class="location-road road-h1"></div>
                <div class="location-road road-h2"></div>
                <div class="location-road road-h3"></div>
                <!-- 道路 - 垂直 -->
                <div class="location-road road-v1"></div>
                <div class="location-road road-v2"></div>
                <div class="location-road road-v3"></div>
                <!-- 公園 -->
                <div class="location-park"></div>
                <!-- 位置標記 -->
                <div class="location-marker">
                  <div class="marker-pin"></div>
                  <div class="marker-stick"></div>
                </div>
              </div>
              <div class="location-caption">
                <input
                  v-model="locationInput"
                  type="text"
                  placeholder="輸入位置名稱"
                  @keydown.enter="confirmLocation"
                />
              </div>
            </div>
            <div class="location-actions">
              <button class="modal-btn cancel" @click="cancelLocation">
                取消
              </button>
              <button class="modal-btn confirm" @click="confirmLocation">
                發送位置
              </button>
            </div>
          </div>
        </div>
      </Transition>

      <!-- 天氣分享模態框（重新設計：堆疊 row + 對象選擇 + 預覽 + keep toggle） -->
      <Transition name="fade">
        <div
          v-if="showWeatherModal"
          class="feature-modal-overlay"
          @click="cancelWeather"
        >
          <div class="wm-panel" @click.stop>
            <!-- 標題列 -->
            <div class="wm-header">
              <span class="wm-title">
                <CloudSun :size="22" class="wm-title__icon" />
                天氣與位置
              </span>
              <div class="wm-header__actions">
                <button
                  class="wm-icon-btn"
                  :class="{ 'is-spinning': weatherStore.isLoading || charWeatherLoading }"
                  :disabled="weatherStore.isLoading || charWeatherLoading"
                  @click="refreshWeatherInModal"
                  title="重新整理天氣"
                >
                  <RefreshCcw :size="16" />
                </button>
                <button class="wm-icon-btn" @click="cancelWeather" title="關閉">
                  <X :size="18" />
                </button>
              </div>
            </div>

            <div class="wm-body">
              <!-- 堆疊式雙卡片：我 / 角色 -->
              <div class="wm-stack">
                <!-- 我 -->
                <button
                  type="button"
                  class="wm-row wm-row--user"
                  @click="openWeatherCitySheet('user')"
                >
                  <span class="wm-row__icon"><User :size="18" /></span>
                  <div class="wm-row__main">
                    <template
                      v-if="
                        weatherStore.isLoading &&
                        !weatherStore.hasWeatherData &&
                        !customWeatherData
                      "
                    >
                      <div class="wm-row__title">我</div>
                      <div class="wm-row__sub">載入中…</div>
                    </template>
                    <template v-else-if="customWeatherData">
                      <div class="wm-row__title">
                        <MapPin :size="13" />
                        <span class="wm-row__loc">{{ formatFullLocation(customWeatherData.location) || customWeatherData.location.name }}</span>
                        <span class="wm-row__time" v-if="getVirtualLocalTime(customWeatherData)">
                          · {{ (getVirtualLocalTime(customWeatherData) || "").split(" ")[1] || getVirtualLocalTime(customWeatherData) }}
                        </span>
                      </div>
                      <div class="wm-row__sub">
                        <b>{{ Math.round(customWeatherData.current.temp_c) }}°</b>
                        {{ customWeatherData.current.condition.text }} ·
                        體感 {{ Math.round(customWeatherData.current.feelslike_c) }}° ·
                        濕度 {{ customWeatherData.current.humidity }}%
                      </div>
                    </template>
                    <template v-else-if="weatherStore.hasWeatherData">
                      <div class="wm-row__title">
                        <MapPin :size="13" />
                        <span class="wm-row__loc">{{ (weatherStore.weatherData && formatFullLocation(weatherStore.weatherData.location)) || weatherStore.locationName }}</span>
                        <span
                          class="wm-row__time"
                          v-if="getVirtualLocalTime(weatherStore.weatherData)"
                        >
                          · {{ (getVirtualLocalTime(weatherStore.weatherData) || "").split(" ")[1] || getVirtualLocalTime(weatherStore.weatherData) }}
                        </span>
                        <span
                          v-if="weatherStore.userLocation.mode === 'ip'"
                          class="wm-row__ip-badge"
                          title="IP 定位可能不準確"
                        >
                          <Wifi :size="11" /> IP
                        </span>
                      </div>
                      <div class="wm-row__sub">
                        <b>{{ Math.round(weatherStore.currentTemp || 0) }}°</b>
                        {{ weatherStore.weatherCondition }} ·
                        體感 {{ Math.round(weatherStore.weatherData?.current.feelslike_c || 0) }}° ·
                        濕度 {{ weatherStore.weatherData?.current.humidity }}%
                      </div>
                    </template>
                    <template v-else>
                      <div class="wm-row__title wm-row__title--empty">
                        <User :size="13" /> 我
                      </div>
                      <div class="wm-row__sub wm-row__sub--cta">點此設定我的地點</div>
                    </template>
                  </div>
                  <ChevronRight :size="18" class="wm-row__chevron" />
                </button>

                <!-- 角色 -->
                <button
                  type="button"
                  class="wm-row wm-row--char"
                  @click="openWeatherCitySheet('char')"
                >
                  <span class="wm-row__icon" v-if="!currentCharacter?.avatar">
                    <Bot :size="18" />
                  </span>
                  <img
                    v-else
                    :src="currentCharacter.avatar"
                    class="wm-row__avatar"
                    alt=""
                  />
                  <div class="wm-row__main">
                    <template v-if="charWeatherLoading">
                      <div class="wm-row__title">{{ currentCharacter?.data?.name || "角色" }}</div>
                      <div class="wm-row__sub">載入中…</div>
                    </template>
                    <template v-else-if="charWeatherData">
                      <div class="wm-row__title">
                        <MapPin :size="13" />
                        <span class="wm-row__loc">{{ formatFullLocation(charWeatherData.location) || charWeatherData.location.name }}</span>
                        <span class="wm-row__time" v-if="getVirtualLocalTime(charWeatherData)">
                          · {{ (getVirtualLocalTime(charWeatherData) || "").split(" ")[1] || getVirtualLocalTime(charWeatherData) }}
                        </span>
                      </div>
                      <div class="wm-row__sub">
                        <b>{{ Math.round(charWeatherData.current.temp_c) }}°</b>
                        {{ charWeatherData.current.condition.text }} ·
                        體感 {{ Math.round(charWeatherData.current.feelslike_c) }}° ·
                        濕度 {{ charWeatherData.current.humidity }}%
                      </div>
                    </template>
                    <template v-else>
                      <div class="wm-row__title wm-row__title--empty">
                        {{ currentCharacter?.data?.name || "角色" }}
                      </div>
                      <div class="wm-row__sub wm-row__sub--cta">點此設定角色地點（會儲存到角色世界設定）</div>
                    </template>
                  </div>
                  <ChevronRight :size="18" class="wm-row__chevron" />
                </button>
              </div>

              <!-- 時差摘要 -->
              <div v-if="weatherTimeDiffSummary" class="wm-timediff">
                <Clock :size="14" />
                <span>{{ weatherTimeDiffSummary }}</span>
              </div>

              <!-- 對象選擇 chip -->
              <div class="wm-section">
                <div class="wm-section__label">要分享哪一邊？</div>
                <div class="wm-target-chips">
                  <button
                    v-for="opt in weatherSendTargetOptions"
                    :key="opt.value"
                    type="button"
                    class="wm-chip"
                    :class="{ 'is-active': weatherSendTarget === opt.value, 'is-disabled': opt.disabled }"
                    :disabled="opt.disabled"
                    @click="weatherSendTarget = opt.value"
                  >
                    {{ opt.label }}
                  </button>
                </div>
              </div>

              <!-- 預覽展開 -->
              <div class="wm-section wm-preview-wrap">
                <button
                  type="button"
                  class="wm-preview-toggle"
                  :disabled="!weatherPreview"
                  @click="weatherPreviewExpanded = !weatherPreviewExpanded"
                >
                  <component :is="weatherPreviewExpanded ? ChevronUp : ChevronDown" :size="14" />
                  <span>預覽要送給 AI 的訊息</span>
                </button>
                <Transition name="fade">
                  <pre v-if="weatherPreviewExpanded && weatherPreview" class="wm-preview">{{ weatherPreview.content }}</pre>
                </Transition>
              </div>

              <!-- keep-in-this-chat toggle -->
              <label class="wm-keep-toggle">
                <input
                  type="checkbox"
                  :checked="wmKeepInThisChat"
                  @change="onWmKeepInThisChatChange(($event.target as HTMLInputElement).checked)"
                />
                <span class="wm-keep-toggle__main">
                  <span class="wm-keep-toggle__title">只用在這個聊天，不影響其他聊天</span>
                  <span class="wm-keep-toggle__hint">
                    {{
                      wmKeepInThisChat
                        ? "之後選的「我」的城市，只會改這個對話的天氣。"
                        : "之後選的「我」的城市，會更新全域天氣設定。"
                    }}
                  </span>
                </span>
              </label>
            </div>

            <!-- 底部操作 -->
            <div class="wm-footer">
              <PvButton
                label="取消"
                severity="secondary"
                outlined
                class="wm-footer__btn"
                @click="cancelWeather"
              />
              <PvButton
                label="發送天氣"
                class="wm-footer__btn"
                :disabled="!weatherCanSend"
                @click="sendWeatherMessage"
              />
            </div>

            <!-- 城市選擇 bottom sheet（從卡片點擊觸發） -->
            <Transition name="wm-sheet">
              <div
                v-if="weatherCitySheetTarget"
                class="wm-city-sheet"
                @click.stop
              >
                <div class="wm-city-sheet__header">
                  <button class="wm-icon-btn" @click="closeWeatherCitySheet" title="返回">
                    <ArrowLeft :size="18" />
                  </button>
                  <span class="wm-city-sheet__title">
                    {{ weatherCitySheetTarget === "user" ? "變更我的地點" : `變更 ${currentCharacter?.data?.name || "角色"} 的地點` }}
                  </span>
                  <button
                    v-if="weatherCitySheetTarget === 'user' && customWeatherData"
                    class="wm-city-sheet__clear"
                    @click="clearCustomWeather(); closeWeatherCitySheet()"
                  >
                    清除自訂
                  </button>
                </div>

                <div class="wm-city-sheet__body">
                  <!-- 步驟 1：國家/地區（必選） -->
                  <div class="wm-city-sheet__section">
                    <div class="wm-city-sheet__section-title">
                      國家/地區（必選）
                      <PvTag value="步驟 1" severity="info" class="wm-city-sheet__tag" />
                    </div>
                    <PvSelect
                      v-model="wmCountry"
                      :options="wmCountryOptions"
                      placeholder="選擇或搜尋國家/地區..."
                      class="wm-city-sheet__select"
                      filter
                      show-clear
                    />
                  </div>

                  <!-- 步驟 2：地點 -->
                  <div class="wm-city-sheet__section">
                    <div class="wm-city-sheet__section-title">
                      地點（必選）
                      <PvTag value="步驟 2" severity="info" class="wm-city-sheet__tag" />
                    </div>

                    <!-- 搜尋 -->
                    <div
                      class="wm-city-sheet__search"
                      :class="{ 'is-disabled': !wmCountry }"
                    >
                      <Search :size="14" />
                      <input
                        v-model="weatherSearchQuery"
                        type="text"
                        :placeholder="wmCountry ? '搜尋城市名稱（中英文皆可）' : '請先選擇國家/地區再搜尋'"
                        :disabled="!wmCountry"
                        class="wm-city-sheet__search-input"
                      />
                    </div>

                    <!-- 搜尋結果 -->
                    <div
                      v-if="wmCountry && weatherSearchQuery && weatherSearchResults.length > 0"
                      class="wm-city-sheet__list"
                    >
                      <button
                        v-for="r in weatherSearchResults"
                        :key="r.id"
                        type="button"
                        class="wm-city-sheet__item"
                        @click="selectWmSearchResult(r)"
                      >
                        <MapPin :size="13" />
                        <span class="wm-city-sheet__item-name">
                          {{ r.name }}<span v-if="r.region" class="wm-city-sheet__item-region">, {{ r.region }}</span>
                        </span>
                        <span class="wm-city-sheet__item-country">{{ r.country || wmCountry }}</span>
                      </button>
                    </div>
                    <div
                      v-else-if="wmCountry && weatherSearchQuery && !weatherSearchLoading"
                      class="wm-city-sheet__empty"
                    >
                      {{ weatherSearchQuery.length < 2 ? "至少輸入 2 個字元" : "找不到符合的城市" }}
                    </div>

                    <!-- 依國家城市清單（精確座標） -->
                    <div
                      v-if="wmCountry && !weatherSearchQuery && WORLD_CITIES[wmCountry]"
                      class="wm-city-sheet__grid"
                    >
                      <PvButton
                        v-for="city in WORLD_CITIES[wmCountry]"
                        :key="city.name"
                        size="small"
                        severity="secondary"
                        text
                        class="wm-city-sheet__city"
                        @click="selectWmWorldCity(city, wmCountry)"
                      >
                        {{ city.name }}<span class="wm-city-sheet__city-country">, {{ wmCountry }}</span>
                      </PvButton>
                    </div>

                    <div v-if="!wmCountry" class="wm-city-sheet__empty">
                      請先在上方選擇國家/地區
                    </div>
                  </div>

                  <!-- 我的城市（已儲存的常用地點） -->
                  <div
                    v-if="wmSavedCities.length > 0"
                    class="wm-city-sheet__section"
                  >
                    <div class="wm-city-sheet__section-title">我的城市</div>
                    <div class="wm-city-sheet__chips">
                      <PvButton
                        v-for="c in wmSavedCities"
                        :key="c.name"
                        size="small"
                        severity="secondary"
                        :disabled="c.lat === undefined || c.lon === undefined"
                        class="wm-city-sheet__chip"
                        @click="selectWmSavedCity(c)"
                      >
                        <MapPin :size="12" style="margin-right: 4px" />
                        {{ wmFormatCityLabel(c.name, c.region, c.country) || c.name }}
                        <span v-if="!c.country" class="wm-city-sheet__chip-missing">（缺國家）</span>
                      </PvButton>
                    </div>
                  </div>
                </div>
              </div>
            </Transition>
          </div>
        </div>
      </Transition>

      <!-- 快捷輸入編輯模態框 -->
      <Transition name="fade">
        <div
          v-if="showQuickActionEditor"
          class="quick-action-editor-overlay"
          @click="cancelQuickActionEdit"
        >
          <div class="quick-action-editor" @click.stop>
            <div class="editor-header">
              <h3>自定義快捷輸入</h3>
              <button class="close-btn" @click="cancelQuickActionEdit">
                <svg viewBox="0 0 24 24" fill="currentColor">
                  <path
                    d="M19 6.41L17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z"
                  />
                </svg>
              </button>
            </div>

            <div class="editor-content">
              <!-- 現有自定義快捷列表 -->
              <div class="custom-actions-list">
                <div
                  v-for="(action, index) in editingQuickActions"
                  :key="index"
                  class="custom-action-item"
                >
                  <span class="action-label">{{ action.label }}</span>
                  <span class="action-text">{{ action.text }}</span>
                  <button
                    class="remove-btn"
                    @click="removeEditingQuickAction(index)"
                  >
                    <svg viewBox="0 0 24 24" fill="currentColor">
                      <path
                        d="M19 6.41L17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z"
                      />
                    </svg>
                  </button>
                </div>
                <div v-if="editingQuickActions.length === 0" class="empty-hint">
                  尚無自定義快捷，請在下方添加
                </div>
              </div>

              <!-- 添加新快捷 -->
              <div class="add-action-form">
                <div class="form-row">
                  <input
                    v-model="newActionLabel"
                    type="text"
                    placeholder="顯示文字（如：~）"
                    class="form-input"
                  />
                  <input
                    v-model="newActionText"
                    type="text"
                    placeholder="插入內容（如：~~）"
                    class="form-input"
                  />
                </div>
                <div class="form-row">
                  <input
                    v-model="newActionHint"
                    type="text"
                    placeholder="提示說明（可選）"
                    class="form-input hint-input"
                  />
                  <button
                    class="add-btn"
                    :disabled="!newActionLabel.trim() || !newActionText.trim()"
                    @click="addNewQuickAction"
                  >
                    添加
                  </button>
                </div>
              </div>
            </div>

            <div class="editor-footer">
              <button class="cancel-btn" @click="cancelQuickActionEdit">
                取消
              </button>
              <button class="save-btn" @click="saveQuickActions">保存</button>
            </div>
          </div>
        </div>
      </Transition>

      <!-- 文生圖設定 Modal（NovelAI / GPT / Banana / Midjourney / Niji） -->
      <Transition name="fade">
        <div
          v-if="showNovelAISettingsModal"
          class="feature-modal-overlay"
          @click="closeNovelAISettings"
        >
          <div class="novelai-settings-modal" @click.stop>
            <header class="modal-header">
              <h3>
                <svg viewBox="0 0 24 24" fill="currentColor" class="title-icon">
                  <path
                    d="M21 19V5c0-1.1-.9-2-2-2H5c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2zM8.5 13.5l2.5 3.01L14.5 12l4.5 6H5l3.5-4.5z"
                  />
                </svg>
                AI 文生圖設定
              </h3>
              <button class="close-btn" @click="closeNovelAISettings">
                <svg viewBox="0 0 24 24" fill="currentColor">
                  <path
                    d="M19 6.41L17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z"
                  />
                </svg>
              </button>
            </header>

            <div class="modal-body">
              <!-- 啟用開關 -->
              <div class="setting-row">
                <div class="setting-label">
                  <span>啟用文生圖</span>
                  <span class="setting-hint">在聊天中使用 AI 生成圖片</span>
                </div>
                <label class="toggle-switch">
                  <input
                    type="checkbox"
                    v-model="settingsStore.novelAIImage.enabled"
                  />
                  <span class="toggle-slider"></span>
                </label>
              </div>

              <div class="setting-group">
                <label class="setting-label">生圖服務</label>
                <select
                  class="setting-select"
                  v-model="settingsStore.novelAIImage.provider"
                >
                  <option
                    v-for="p in IMAGE_PROVIDERS"
                    :key="p.value"
                    :value="p.value"
                  >
                    {{ p.label }}
                  </option>
                </select>
                <span class="setting-hint">
                  各服務的 Key 和地址分開存，切換不會弄丟
                </span>
              </div>

              <!-- ── 非 NovelAI 服務的連線設定 ── -->
              <template v-if="!imgIsNovelAI">
                <div class="setting-divider">連線</div>

                <!-- GPT Image -->
                <template v-if="imgProvider === 'gpt'">
                  <div class="setting-group">
                    <label class="setting-label">請求格式</label>
                    <select class="setting-select" v-model="gptImg.requestFormat">
                      <option value="images">圖片 API（/images/generations）</option>
                      <option value="chat">聊天 API（/chat/completions）</option>
                    </select>
                    <span class="setting-hint">
                      官方和大部分中轉站選圖片 API；只給聊天格式的（例如 gpt-4o-image）才選聊天 API
                    </span>
                  </div>
                  <div class="setting-group">
                    <label class="setting-label">API 地址</label>
                    <input
                      type="text"
                      class="setting-input"
                      v-model="gptImg.baseUrl"
                      placeholder="https://api.openai.com/v1"
                      autocomplete="off"
                      autocorrect="off"
                      autocapitalize="off"
                      spellcheck="false"
                    />
                    <span class="setting-hint">官方填 https://api.openai.com/v1；中轉站填到 /v1</span>
                  </div>
                  <div class="setting-group">
                    <label class="setting-label">API Key</label>
                    <input
                      type="text"
                      class="setting-input api-key-field masked"
                      v-model="gptImg.apiKey"
                      placeholder="sk-xxxx..."
                      autocomplete="off"
                      autocorrect="off"
                      autocapitalize="off"
                      spellcheck="false"
                    />
                  </div>
                </template>

                <!-- Nano Banana -->
                <template v-else-if="imgProvider === 'banana'">
                  <div class="setting-group">
                    <label class="setting-label">API 格式</label>
                    <select class="setting-select" v-model="bananaImg.apiFormat">
                      <option value="gemini">Gemini 原生（Google 官方）</option>
                      <option value="openai">OpenAI 格式（中轉站 /chat/completions）</option>
                    </select>
                  </div>
                  <div class="setting-group">
                    <label class="setting-label">API 地址</label>
                    <input
                      type="text"
                      class="setting-input"
                      v-model="bananaImg.baseUrl"
                      :placeholder="
                        bananaImg.apiFormat === 'gemini'
                          ? 'https://generativelanguage.googleapis.com'
                          : 'https://example.com/v1'
                      "
                      autocomplete="off"
                      autocorrect="off"
                      autocapitalize="off"
                      spellcheck="false"
                    />
                    <span class="setting-hint">{{
                      bananaImg.apiFormat === "gemini"
                        ? "官方填 https://generativelanguage.googleapis.com；支援 Gemini 格式的中轉站填它的網域"
                        : "中轉站（New API、OpenRouter 等）填到 /v1"
                    }}</span>
                  </div>
                  <div class="setting-group">
                    <label class="setting-label">API Key</label>
                    <input
                      type="text"
                      class="setting-input api-key-field masked"
                      v-model="bananaImg.apiKey"
                      :placeholder="bananaImg.apiFormat === 'gemini' ? 'AIza...' : 'sk-xxxx...'"
                      autocomplete="off"
                      autocorrect="off"
                      autocapitalize="off"
                      spellcheck="false"
                    />
                    <span class="setting-hint" v-if="bananaImg.apiFormat === 'gemini'">
                      從 Google AI Studio 取得
                    </span>
                  </div>
                </template>

                <!-- Midjourney / Niji -->
                <template v-else-if="imgIsMidjourney">
                  <div class="setting-group">
                    <label class="setting-label">API 地址</label>
                    <input
                      type="text"
                      class="setting-input"
                      v-model="mjImg.baseUrl"
                      placeholder="https://example.com"
                      autocomplete="off"
                      autocorrect="off"
                      autocapitalize="off"
                      spellcheck="false"
                    />
                    <span class="setting-hint">
                      Midjourney 沒有官方 API，要用支援 midjourney-proxy 格式的中轉站或自架服務；會送到「地址/mj/submit/imagine」。Midjourney 和 Niji 共用這組設定
                    </span>
                  </div>
                  <div class="setting-group">
                    <label class="setting-label">API Key</label>
                    <input
                      type="text"
                      class="setting-input api-key-field masked"
                      v-model="mjImg.apiKey"
                      placeholder="sk-xxxx... 或 mj-api-secret"
                      autocomplete="off"
                      autocorrect="off"
                      autocapitalize="off"
                      spellcheck="false"
                    />
                  </div>
                </template>

                <div class="setting-divider">生成</div>

                <!-- GPT / Banana 模型 -->
                <div
                  class="setting-group"
                  v-if="imgProvider === 'gpt' || imgProvider === 'banana'"
                >
                  <label class="setting-label">模型</label>
                  <div class="nai-model-row" v-if="imgProvider === 'gpt'">
                    <input
                      type="text"
                      class="setting-input"
                      v-model="gptImg.model"
                      list="img-provider-models"
                      placeholder="gpt-image-2"
                      autocomplete="off"
                      autocorrect="off"
                      autocapitalize="off"
                      spellcheck="false"
                    />
                    <button
                      class="nai-fetch-models-btn"
                      :disabled="imgProviderModelsLoading"
                      @click="loadImageProviderModels"
                    >
                      {{ imgProviderModelsLoading ? "讀取中…" : "取得模型" }}
                    </button>
                  </div>
                  <div class="nai-model-row" v-else>
                    <input
                      type="text"
                      class="setting-input"
                      v-model="bananaImg.model"
                      list="img-provider-models"
                      placeholder="gemini-2.5-flash-image"
                      autocomplete="off"
                      autocorrect="off"
                      autocapitalize="off"
                      spellcheck="false"
                    />
                    <button
                      class="nai-fetch-models-btn"
                      :disabled="imgProviderModelsLoading"
                      @click="loadImageProviderModels"
                    >
                      {{ imgProviderModelsLoading ? "讀取中…" : "取得模型" }}
                    </button>
                  </div>
                  <datalist id="img-provider-models">
                    <option
                      v-for="m in imgProviderModels.length
                        ? imgProviderModels
                        : imgModelSuggestions"
                      :key="m"
                      :value="m"
                    />
                  </datalist>
                  <span class="setting-hint">
                    {{
                      imgProviderModelsMessage ||
                      (imgProvider === "gpt"
                        ? "gpt-image-2 最新；gpt-image-1-mini 最便宜。中轉站的名稱可能不同，按「取得模型」看清單"
                        : "gemini-2.5-flash-image＝Nano Banana；gemini-3-pro-image-preview＝Nano Banana Pro")
                    }}
                  </span>
                </div>

                <div class="setting-group" v-if="imgProvider === 'gpt' && gptImg.requestFormat === 'images'">
                  <label class="setting-label">畫質</label>
                  <select class="setting-select" v-model="gptImg.quality">
                    <option value="low">低（最便宜、最快）</option>
                    <option value="medium">中</option>
                    <option value="high">高（最貴、最慢）</option>
                    <option value="auto">自動</option>
                  </select>
                </div>

                <div
                  class="setting-group"
                  v-if="imgProvider === 'banana' && bananaImg.apiFormat === 'gemini' && !bananaImg.model.includes('2.5')"
                >
                  <label class="setting-label">解析度</label>
                  <select class="setting-select" v-model="bananaImg.imageSize">
                    <option value="1K">1K</option>
                    <option value="2K">2K</option>
                    <option value="4K">4K（較貴）</option>
                  </select>
                </div>

                <!-- Midjourney / Niji 參數 -->
                <template v-if="imgIsMidjourney">
                  <div class="setting-group" v-if="imgProvider === 'niji'">
                    <label class="setting-label">Niji 版本</label>
                    <select class="setting-select" v-model="mjImg.nijiVersion">
                      <option
                        v-for="v in NIJI_VERSION_OPTIONS"
                        :key="v.value"
                        :value="v.value"
                      >
                        {{ v.label }}
                      </option>
                    </select>
                  </div>
                  <div class="setting-group" v-else>
                    <label class="setting-label">Midjourney 版本</label>
                    <select class="setting-select" v-model="mjImg.mjVersion">
                      <option
                        v-for="v in MJ_VERSION_OPTIONS"
                        :key="v.value"
                        :value="v.value"
                      >
                        {{ v.label }}
                      </option>
                    </select>
                  </div>
                  <div class="setting-group">
                    <label class="setting-label">出圖方式</label>
                    <select class="setting-select" v-model="mjImg.resultMode">
                      <option value="single">切出第一張（推薦，不另外花錢）</option>
                      <option value="upscale">自動放大 U1（多一次任務）</option>
                      <option value="grid">保留四宮格</option>
                    </select>
                  </div>
                  <div class="setting-group">
                    <label class="setting-label">速度</label>
                    <select class="setting-select" v-model="mjImg.speed">
                      <option value="default">不指定</option>
                      <option value="fast">Fast</option>
                      <option value="relax">Relax（可能要排隊很久）</option>
                      <option value="turbo">Turbo</option>
                    </select>
                  </div>
                  <div class="setting-group">
                    <label class="setting-label">Stylize（--s，留空不指定）</label>
                    <input
                      type="number"
                      class="setting-input"
                      v-model="mjStylizeInput"
                      min="0"
                      max="1000"
                      placeholder="例如 100"
                    />
                    <span class="setting-hint">
                      比例會照下面的圖片尺寸自動加 --ar；其他參數（--sref 等）可以寫在提示詞後綴
                    </span>
                  </div>
                </template>
              </template>

              <!-- ── NovelAI 的連線設定 ── -->
              <template v-else>
              <!-- 代理設定 -->
              <div class="setting-divider">連線/代理</div>

              <div class="setting-group">
                <label class="setting-label">API 來源</label>
                <select
                  class="setting-select"
                  v-model="settingsStore.novelAIImage.apiSource"
                >
                  <option value="official">NovelAI 官方</option>
                  <option value="openai">第三方（OpenAI 格式）</option>
                  <option value="nai-compatible">第三方（NovelAI 格式）</option>
                </select>
                <span class="setting-hint">
                  網址結尾是 /v1 的中轉站（New API、One API）選 OpenAI 格式
                </span>
              </div>

              <div
                class="setting-group"
                v-if="
                  settingsStore.novelAIImage.apiSource === 'openai' ||
                  settingsStore.novelAIImage.apiSource === 'nai-compatible'
                "
              >
                <label class="setting-label">API 地址</label>
                <input
                  type="text"
                  class="setting-input"
                  v-model="settingsStore.novelAIImage.customBaseUrl"
                  :placeholder="
                    settingsStore.novelAIImage.apiSource === 'openai'
                      ? 'https://example.com/v1'
                      : 'https://example.com'
                  "
                  autocomplete="off"
                  autocorrect="off"
                  autocapitalize="off"
                  spellcheck="false"
                />
                <span class="setting-hint">
                  {{
                    settingsStore.novelAIImage.apiSource === "openai"
                      ? "會送到「地址/images/generations」，通常要填到 /v1"
                      : "會送到「地址/ai/generate-image」，填到 /ai 前面為止"
                  }}
                </span>
              </div>

              <div
                class="setting-row"
                v-if="
                  (settingsStore.novelAIImage.apiSource ?? 'official') ===
                  'official'
                "
              >
                <div class="setting-label">
                  <span>使用代理（預設代理可不填地址）</span>
                  <span class="setting-hint">
                    透過 Cloudflare Worker 轉發（部分 iOS WebView
                    容器可能不穩定）
                  </span>
                </div>
                <label class="toggle-switch">
                  <input
                    type="checkbox"
                    v-model="settingsStore.novelAIImage.useProxy"
                  />
                  <span class="toggle-slider"></span>
                </label>
              </div>

              <div
                class="setting-group"
                v-if="
                  settingsStore.novelAIImage.useProxy &&
                  (settingsStore.novelAIImage.apiSource ?? 'official') ===
                    'official'
                "
              >
                <label class="setting-label">代理地址（可選）</label>
                <input
                  type="text"
                  class="setting-input"
                  v-model="settingsStore.novelAIImage.proxyBaseUrl"
                  placeholder="留空＝使用預設 https://nai-proxy.aguacloud.uk"
                  autocomplete="off"
                  autocorrect="off"
                  autocapitalize="off"
                  spellcheck="false"
                />
                <span class="setting-hint">
                  不需要填也能使用預設代理；只有你自架/更換代理時才需要填
                </span>
              </div>

              <!-- API Key -->
              <div class="setting-group">
                <label class="setting-label">{{
                  (settingsStore.novelAIImage.apiSource ?? "official") ===
                  "official"
                    ? "NovelAI API Key"
                    : "API Key"
                }}</label>
                <input
                  type="text"
                  class="setting-input api-key-field masked"
                  v-model="settingsStore.novelAIImage.apiKey"
                  :placeholder="
                    (settingsStore.novelAIImage.apiSource ?? 'official') ===
                    'official'
                      ? 'pst-xxxx...'
                      : 'sk-xxxx...'
                  "
                  autocomplete="off"
                  autocorrect="off"
                  autocapitalize="off"
                  spellcheck="false"
                />
                <span class="setting-hint">{{
                  (settingsStore.novelAIImage.apiSource ?? "official") ===
                  "official"
                    ? "從 NovelAI 帳戶設定取得"
                    : "填第三方站給你的 Key"
                }}</span>
              </div>

              <!-- 模型選擇：OpenAI 格式由第三方決定模型名稱 -->
              <div
                class="setting-group"
                v-if="settingsStore.novelAIImage.apiSource === 'openai'"
              >
                <label class="setting-label">模型</label>
                <div class="nai-model-row">
                  <input
                    type="text"
                    class="setting-input"
                    v-model="settingsStore.novelAIImage.openaiModel"
                    list="nai-third-party-models"
                    placeholder="例如 nai-diffusion-4-5-full"
                    autocomplete="off"
                    autocorrect="off"
                    autocapitalize="off"
                    spellcheck="false"
                  />
                  <datalist id="nai-third-party-models">
                    <option
                      v-for="m in naiThirdPartyModels"
                      :key="m"
                      :value="m"
                    />
                  </datalist>
                  <button
                    class="nai-fetch-models-btn"
                    :disabled="naiModelsLoading"
                    @click="loadNAIThirdPartyModels"
                  >
                    {{ naiModelsLoading ? "讀取中…" : "取得模型" }}
                  </button>
                </div>
                <span class="setting-hint">
                  {{
                    naiModelsMessage ||
                    "按「取得模型」可順便確認地址和 Key 對不對，再從清單選"
                  }}
                </span>
              </div>

              <div class="setting-group" v-else>
                <label class="setting-label">模型</label>
                <select
                  class="setting-select"
                  v-model="settingsStore.novelAIImage.model"
                >
                  <option
                    v-for="m in novelAIModels"
                    :key="m.value"
                    :value="m.value"
                  >
                    {{ m.label }}
                  </option>
                </select>
                <span
                  class="setting-hint"
                  v-if="isV5Model(settingsStore.novelAIImage.model)"
                >
                  {{
                    naiIsMediumModel
                      ? "快速版：步數、採樣器、負面預設由官方固定"
                      : "V5 最新模型；Opus 的免費生成有次數上限"
                  }}
                </span>
              </div>

              </template>

              <!-- 尺寸選擇 -->
              <div class="setting-group">
                <label class="setting-label">圖片尺寸</label>
                <div class="size-presets">
                  <button
                    v-for="size in novelAISizePresets"
                    :key="size.label"
                    class="size-preset-btn"
                    :class="{
                      active:
                        settingsStore.novelAIImage.width === size.width &&
                        settingsStore.novelAIImage.height === size.height,
                    }"
                    @click="
                      settingsStore.novelAIImage.width = size.width;
                      settingsStore.novelAIImage.height = size.height;
                    "
                  >
                    {{ size.label }}
                  </button>
                </div>
                <span class="setting-hint" v-if="imgProvider === 'gpt'">
                  GPT 只看直式／橫式／正方形，會換成 1024×1536、1536×1024 或 1024×1024
                </span>
                <span class="setting-hint" v-else-if="!imgIsNovelAI">
                  只看比例，解析度由服務決定
                </span>
              </div>

              <!-- 生成步數 -->
              <div class="setting-group" v-if="naiShowNaiParams">
                <label class="setting-label"
                  >生成步數:
                  {{
                    naiIsMediumModel
                      ? "14（快速版固定）"
                      : settingsStore.novelAIImage.steps
                  }}</label
                >
                <input
                  v-if="!naiIsMediumModel"
                  type="range"
                  class="setting-range"
                  v-model.number="settingsStore.novelAIImage.steps"
                  min="10"
                  max="50"
                  step="1"
                />
                <span class="setting-hint"
                  >Opus 免費生成只到 28 步，超過會扣 Anlas</span
                >
              </div>

              <!-- CFG Scale -->
              <div class="setting-group" v-if="naiShowNaiParams">
                <label class="setting-label"
                  >CFG Scale: {{ settingsStore.novelAIImage.scale }}</label
                >
                <input
                  type="range"
                  class="setting-range"
                  v-model.number="settingsStore.novelAIImage.scale"
                  min="1"
                  max="10"
                  step="0.5"
                />
              </div>

              <!-- 採樣器 -->
              <div
                class="setting-group"
                v-if="naiShowNaiParams && !naiIsMediumModel"
              >
                <label class="setting-label">採樣器</label>
                <select
                  class="setting-select"
                  v-model="settingsStore.novelAIImage.sampler"
                >
                  <option
                    v-for="sampler in novelAISamplers"
                    :key="sampler.value"
                    :value="sampler.value"
                  >
                    {{ sampler.label }}
                  </option>
                </select>
              </div>

              <!-- 負面提示詞 -->
              <div class="setting-group">
                <label class="setting-label">負面提示詞</label>
                <textarea
                  class="setting-textarea"
                  v-model="settingsStore.novelAIImage.negativePrompt"
                  rows="3"
                  placeholder="不想出現的元素..."
                ></textarea>
                <span class="setting-hint" v-if="naiUcPresetOptions.length"
                  >會接在下面「負面提示詞預設」的後面</span
                >
                <span class="setting-hint" v-else-if="imgIsMidjourney"
                  >會變成 --no 參數</span
                >
                <span class="setting-hint" v-else-if="!imgIsNovelAI"
                  >這個服務沒有負面提示詞欄位，會以「Avoid: …」接在提示詞最後</span
                >
              </div>

              <!-- 負面提示詞預設與品質標籤：照官方網頁版在送出前加上 -->
              <template v-if="naiUcPresetOptions.length">
                <div class="setting-group">
                  <label class="setting-label">負面提示詞預設</label>
                  <span class="setting-hint" v-if="naiIsMediumModel"
                    >快速版固定用 Heavy</span
                  >
                  <select
                    v-else
                    class="setting-select"
                    v-model="settingsStore.novelAIImage.ucPresetId"
                  >
                    <option
                      v-for="opt in naiUcPresetOptions"
                      :key="opt.value"
                      :value="opt.value"
                    >
                      {{ opt.label }}
                    </option>
                  </select>
                  <span class="setting-hint" v-if="!naiIsMediumModel"
                    >官方預設是 Heavy，會自動加在負面提示詞最前面</span
                  >
                </div>

                <div class="setting-group">
                  <label class="setting-label">品質標籤</label>
                  <select
                    class="setting-select"
                    v-model="settingsStore.novelAIImage.qualityPreset"
                  >
                    <option
                      v-for="opt in naiQualityPresetOptions"
                      :key="opt.value"
                      :value="opt.value"
                    >
                      {{ opt.label }}
                    </option>
                  </select>
                  <span class="setting-hint"
                    >自動在提示詞最後加上官方的品質標籤（如 masterpiece）</span
                  >
                </div>
              </template>

              <!-- 正面提示詞前綴 -->
              <div class="setting-group">
                <label class="setting-label">正面提示詞前綴</label>
                <textarea
                  class="setting-textarea"
                  v-model="settingsStore.novelAIImage.positivePromptPrefix"
                  rows="2"
                  placeholder="固定加在提示詞前面，例如: masterpiece, best quality"
                ></textarea>
                <span class="setting-hint"
                  >會自動加在每次生成的提示詞最前面</span
                >
              </div>

              <!-- 正面提示詞後綴 -->
              <div class="setting-group">
                <label class="setting-label">正面提示詞後綴</label>
                <textarea
                  class="setting-textarea"
                  v-model="settingsStore.novelAIImage.positivePromptSuffix"
                  rows="2"
                  placeholder="固定加在提示詞後面，例如: anime style, detailed"
                ></textarea>
                <span class="setting-hint"
                  >會自動加在每次生成的提示詞最後面</span
                >
              </div>

              <!-- 模型指揮生圖 -->
              <div class="setting-divider">模型指揮生圖</div>

              <div class="setting-row">
                <div class="setting-label">
                  <span>提示詞交給模型</span>
                  <span class="setting-hint"
                    >聊天裡角色傳的圖只用模型自己寫的正負提示詞，不加上面的負面提示詞、前後綴、品質標籤和負面預設（角色外觀標籤照加）</span
                  >
                </div>
                <label class="toggle-switch">
                  <input
                    type="checkbox"
                    v-model="settingsStore.novelAIImage.modelControlsPrompt"
                  />
                  <span class="toggle-slider"></span>
                </label>
              </div>

              <div class="setting-row">
                <div class="setting-label">
                  <span>角色看得到自己畫的圖</span>
                  <span class="setting-hint"
                    >下一輪把角色上一輪畫好的圖一起送給聊天模型看（最多 2 張，縮小後送），角色才知道實際畫成怎樣。聊天模型要能看圖；不能看圖的模型請關掉</span
                  >
                </div>
                <label class="toggle-switch">
                  <input
                    type="checkbox"
                    :checked="settingsStore.novelAIImage.showOwnImagesToModel !== false"
                    @change="settingsStore.novelAIImage.showOwnImagesToModel = ($event.target as HTMLInputElement).checked"
                  />
                  <span class="toggle-slider"></span>
                </label>
              </div>

              <div class="setting-row">
                <div class="setting-label">
                  <span>模型看圖自己調整</span>
                  <span class="setting-hint"
                    >角色傳圖時先試畫、自己看圖、改提示詞再畫，滿意了才貼進聊天。每一步（看參考圖、查繪師、每張試畫和它寫的說明）都列在聊天裡的「調畫風」卡片上，你可以並排比較、換成別張，或按「往這張調」接著說。要開工具呼叫、聊天模型要能看圖；每試畫一張多一次聊天 API 呼叫。沒開工具時退回舊方式：生完圖在背後看一眼、不對就重畫</span
                  >
                </div>
                <label class="toggle-switch">
                  <input
                    type="checkbox"
                    v-model="settingsStore.novelAIImage.selfReview"
                  />
                  <span class="toggle-slider"></span>
                </label>
              </div>

              <div
                class="setting-group"
                v-if="settingsStore.novelAIImage.selfReview"
              >
                <label class="setting-label">最多重畫幾次（沒開工具時的舊方式）</label>
                <select
                  class="setting-select"
                  v-model.number="settingsStore.novelAIImage.selfReviewMaxRounds"
                >
                  <option :value="1">1 次</option>
                  <option :value="2">2 次</option>
                  <option :value="3">3 次</option>
                  <option :value="4">4 次</option>
                  <option :value="5">5 次</option>
                </select>
              </div>

              <template v-if="naiShowNaiParams">
              <!-- 進階設定分隔線 -->
              <div class="setting-divider">進階設定</div>

              <!-- Noise Schedule -->
              <div class="setting-group">
                <label class="setting-label">Noise Schedule</label>
                <select
                  class="setting-select"
                  v-model="settingsStore.novelAIImage.noiseSchedule"
                >
                  <option value="karras">Karras</option>
                  <option value="exponential">Exponential</option>
                  <option value="polyexponential">Polyexponential</option>
                  <option
                    value="native"
                    v-if="isV3Model(settingsStore.novelAIImage.model)"
                  >
                    Native
                  </option>
                </select>
              </div>

              <!-- CFG Rescale -->
              <div class="setting-group">
                <label class="setting-label"
                  >CFG Rescale:
                  {{ settingsStore.novelAIImage.cfgRescale ?? 0 }}</label
                >
                <input
                  type="range"
                  class="setting-range"
                  v-model.number="settingsStore.novelAIImage.cfgRescale"
                  min="0"
                  max="1"
                  step="0.02"
                />
              </div>

              <!-- 開關選項 -->
              <div
                class="setting-row"
                v-if="supportsVarietyBoost(settingsStore.novelAIImage.model)"
              >
                <div class="setting-label">
                  <span>Variety Boost</span>
                  <span class="setting-hint">增加生成多樣性</span>
                </div>
                <label class="toggle-switch">
                  <input
                    type="checkbox"
                    v-model="settingsStore.novelAIImage.varietyBoost"
                  />
                  <span class="toggle-slider"></span>
                </label>
              </div>

              <div
                class="setting-row"
                v-if="isV3Model(settingsStore.novelAIImage.model)"
              >
                <div class="setting-label">
                  <span>Decrisper</span>
                  <span class="setting-hint">動態閾值，減少過飽和</span>
                </div>
                <label class="toggle-switch">
                  <input
                    type="checkbox"
                    v-model="settingsStore.novelAIImage.dynamicThresholding"
                  />
                  <span class="toggle-slider"></span>
                </label>
              </div>

              <!-- 種子 -->
              <div class="setting-group">
                <label class="setting-label">種子 (0 = 隨機)</label>
                <input
                  type="number"
                  class="setting-input"
                  v-model.number="settingsStore.novelAIImage.seed"
                  min="0"
                  max="4294967288"
                  placeholder="0"
                />
              </div>
              </template>
            </div>

            <footer class="modal-footer nai-footer">
              <div class="footer-left">
                <button
                  class="btn-icon-text"
                  @click="exportNovelAIConfig"
                  title="導出配置"
                >
                  <svg
                    viewBox="0 0 24 24"
                    fill="currentColor"
                    width="16"
                    height="16"
                  >
                    <path d="M19 9h-4V3H9v6H5l7 7 7-7zM5 18v2h14v-2H5z" />
                  </svg>
                  <span>導出</span>
                </button>
                <button
                  class="btn-icon-text"
                  @click="triggerNAIConfigImport"
                  title="導入配置"
                >
                  <svg
                    viewBox="0 0 24 24"
                    fill="currentColor"
                    width="16"
                    height="16"
                  >
                    <path d="M9 16h6v-6h4l-7-7-7 7h4v6zm-4 2h14v2H5v-2z" />
                  </svg>
                  <span>導入</span>
                </button>
                <input
                  ref="naiConfigFileInput"
                  type="file"
                  accept=".json"
                  style="display: none"
                  @change="handleNAIConfigImport"
                />
              </div>
              <div class="footer-right">
                <button class="btn-cancel" @click="closeNovelAISettings">
                  取消
                </button>
                <button class="btn-confirm" @click="saveNovelAISettings">
                  儲存
                </button>
              </div>
            </footer>
          </div>
        </div>
      </Transition>

      <!-- MiniMax TTS 語音設定 Modal -->
      <Transition name="fade">
        <div
          v-if="showTTSRegenerationChoiceModal"
          class="feature-modal-overlay"
          @click="cancelTTSRegenerationChoice"
        >
          <div class="feature-modal choice-modal" @click.stop>
            <h3 class="feature-modal-title">選擇重新生成語音方式</h3>
            <p class="feature-modal-tip">只影響這次語音，不會修改聊天氣泡文字。</p>
            <div class="choice-buttons">
              <button class="choice-btn" @click="confirmTTSRegeneration('auto')">
                <div class="choice-text">
                  <span class="choice-label">自動判斷</span>
                  <span class="choice-desc">自動略過 HTML 標籤與對應的中文翻譯</span>
                </div>
              </button>
              <button class="choice-btn" @click="confirmTTSRegeneration('all')">
                <div class="choice-text">
                  <span class="choice-label">朗讀全部內容</span>
                  <span class="choice-desc">保留中文、外文與其他文字</span>
                </div>
              </button>
              <button class="choice-btn" @click="confirmTTSRegeneration('foreign')">
                <div class="choice-text">
                  <span class="choice-label">只朗讀外文</span>
                  <span class="choice-desc">排除中文翻譯</span>
                </div>
              </button>
              <button class="choice-btn" @click="confirmTTSRegeneration('chinese')">
                <div class="choice-text">
                  <span class="choice-label">只朗讀中文</span>
                  <span class="choice-desc">排除外文內容</span>
                </div>
              </button>
            </div>
            <button class="modal-btn cancel full-width" @click="cancelTTSRegenerationChoice">取消</button>
          </div>
        </div>
      </Transition>

      <!-- MiniMax TTS 語音設定 Modal -->
      <Transition name="fade">
        <div
          v-if="showMinimaxTTSSettingsModal"
          class="feature-modal-overlay"
          @click="closeMinimaxTTSSettings"
        >
          <div class="novelai-settings-modal" @click.stop>
            <header class="modal-header">
              <h3>
                <svg viewBox="0 0 24 24" fill="currentColor" class="title-icon">
                  <path
                    d="M12 14c1.66 0 3-1.34 3-3V5c0-1.66-1.34-3-3-3S9 3.34 9 5v6c0 1.66 1.34 3 3 3zm5.91-3c-.49 0-.9.36-.98.85C16.52 14.2 14.47 16 12 16s-4.52-1.8-4.93-4.15c-.08-.49-.49-.85-.98-.85-.61 0-1.09.54-1 1.14.49 3 2.89 5.35 5.91 5.78V20c0 .55.45 1 1 1s1-.45 1-1v-2.08c3.02-.43 5.42-2.78 5.91-5.78.1-.6-.39-1.14-1-1.14z"
                  />
                </svg>
                {{ ttsProviderName }} 語音設定（此聊天）
              </h3>
              <button class="close-btn" @click="closeMinimaxTTSSettings">
                ✕
              </button>
            </header>

            <div class="modal-body">
              <p style="font-size: 12px; color: #888; margin-bottom: 12px">
                覆蓋此聊天的語音參數。留空則使用設定 App 中的全域預設值。
              </p>

              <!-- 音色 voice_id（Fish Audio 是 reference_id，兩家分開存） -->
              <div class="setting-group">
                <label class="setting-label">{{
                  isGroupChat ? `群組預設音色 (${ttsVoiceIdLabel})` : `音色 (${ttsVoiceIdLabel})`
                }}</label>
                <input
                  type="text"
                  class="setting-input"
                  :value="chatMinimaxTTSOverride[ttsVoiceKeys.voice] ?? ''"
                  :placeholder="
                    globalTimbreMixCount
                      ? '使用全域音色混合'
                      : globalTTSVoice || '使用全域預設'
                  "
                  @input="
                    chatMinimaxTTSOverride[ttsVoiceKeys.voice] =
                      ($event.target as HTMLInputElement).value.trim() || undefined
                  "
                />
                <span v-if="globalTimbreMixCount" class="setting-hint"
                  >留空使用全域的音色混合（{{ globalTimbreMixCount }} 種）；填了就只用這個音色</span
                >
                <span v-else class="setting-hint"
                  >留空使用全域：{{ globalTTSVoice || "未設定" }}<template v-if="ttsProvider === 'fishaudio'">。Fish Audio 和 MiniMax 的音色分開存，切換服務商不會互相蓋掉</template></span
                >
              </div>

              <!-- 群聊：每個成員各自的音色 -->
              <template v-if="isGroupChat && ttsVoiceMembers.length">
                <GroupMemberVoices
                  :key="ttsProvider"
                  v-model="chatMinimaxTTSOverride[ttsVoiceKeys.members]"
                  :members="ttsVoiceMembers"
                  :fallback-label="memberVoiceFallbackLabel"
                  :tts-settings="settingsStore.minimaxTTS"
                />
                <span v-if="!useGroupChatParser" class="setting-hint"
                  >面對面模式一則訊息裡有好幾個人說話，AI 會在每句台詞標出是誰說的；沒標到或名字對不上的台詞用群組預設音色。</span
                >
              </template>

              <div v-if="ttsProvider === 'minimax'" class="setting-group">
                <label class="setting-label" for="chat-tts-language">語言增強</label>
                <select
                  id="chat-tts-language"
                  class="setting-select"
                  :value="chatMinimaxTTSOverride.languageBoost ?? '__inherit__'"
                  @change="
                    ($event.target as HTMLSelectElement).value === '__inherit__'
                      ? delete chatMinimaxTTSOverride.languageBoost
                      : (chatMinimaxTTSOverride.languageBoost = ($event.target as HTMLSelectElement).value)
                  "
                >
                  <option value="__inherit__">跟隨全域（預設）</option>
                  <option
                    v-for="language in MINIMAX_LANGUAGES"
                    :key="language.value"
                    :value="language.value"
                  >
                    {{ language.value === 'auto' ? '自動判斷' : language.label }}
                  </option>
                </select>
              </div>

              <!-- 通話雙語字幕 -->
              <div class="setting-row">
                <div class="setting-label">
                  <span>通話雙語字幕</span>
                  <span class="setting-hint"
                    >角色說外語時，語音念原文，畫面以中文字幕為主、原文放在下面。語音與視訊通話都適用，下一通電話生效。</span
                  >
                </div>
                <label class="toggle-switch">
                  <input
                    type="checkbox"
                    aria-label="通話雙語字幕"
                    :checked="!!chatMinimaxTTSOverride.callBilingual"
                    @change="
                      ($event.target as HTMLInputElement).checked
                        ? (chatMinimaxTTSOverride.callBilingual = true)
                        : delete chatMinimaxTTSOverride.callBilingual
                    "
                  />
                  <span class="toggle-slider"></span>
                </label>
              </div>

              <!-- 語速 -->
              <div class="setting-group">
                <label class="setting-label"
                  >語速:
                  {{
                    chatMinimaxTTSOverride.speed ??
                    settingsStore.minimaxTTS.speed
                  }}</label
                >
                <input
                  type="range"
                  class="setting-range"
                  :value="
                    chatMinimaxTTSOverride.speed ??
                    settingsStore.minimaxTTS.speed
                  "
                  min="0.5"
                  max="2.0"
                  step="0.1"
                  @input="
                    chatMinimaxTTSOverride.speed = parseFloat(
                      ($event.target as HTMLInputElement).value,
                    )
                  "
                />
              </div>

              <!-- 音調（Fish Audio 沒有音調參數） -->
              <div v-if="ttsProvider === 'minimax'" class="setting-group">
                <label class="setting-label"
                  >音調:
                  {{
                    chatMinimaxTTSOverride.pitch ??
                    settingsStore.minimaxTTS.pitch
                  }}</label
                >
                <input
                  type="range"
                  class="setting-range"
                  :value="
                    chatMinimaxTTSOverride.pitch ??
                    settingsStore.minimaxTTS.pitch
                  "
                  min="-12"
                  max="12"
                  step="1"
                  @input="
                    chatMinimaxTTSOverride.pitch = parseInt(
                      ($event.target as HTMLInputElement).value,
                    )
                  "
                />
              </div>

              <!-- 情緒 -->
              <div class="setting-group">
                <label class="setting-label">預設情緒</label>
                <select
                  class="setting-select"
                  :value="chatMinimaxTTSOverride.emotion ?? ''"
                  @change="
                    chatMinimaxTTSOverride.emotion =
                      ($event.target as HTMLSelectElement).value || undefined
                  "
                >
                  <option value="">不設置（由 AI 標記決定）</option>
                  <option value="happy">😊 開心</option>
                  <option value="sad">😢 難過</option>
                  <option value="angry">😡 生氣</option>
                  <option value="fearful">😨 害怕</option>
                  <option value="disgusted">🤢 厭惡</option>
                  <option value="surprised">😲 驚訝</option>
                  <option value="calm">😌 平靜</option>
                </select>
              </div>

              <!-- 重置按鈕 -->
              <button
                class="btn-cancel"
                style="margin-top: 8px; font-size: 12px"
                @click="
                  chatMinimaxTTSOverride = {
                    ...(chatMinimaxTTSOverride.callBilingual && { callBilingual: true }),
                    ...(chatMinimaxTTSOverride.memberVoices && {
                      memberVoices: chatMinimaxTTSOverride.memberVoices,
                    }),
                    ...(chatMinimaxTTSOverride.fishMemberVoices && {
                      fishMemberVoices: chatMinimaxTTSOverride.fishMemberVoices,
                    }),
                  }
                "
              >
                重置為全域預設
              </button>
            </div>

            <footer class="modal-footer">
              <button class="btn-cancel" @click="closeMinimaxTTSSettings">
                取消
              </button>
              <button class="btn-confirm" @click="saveMinimaxTTSSettings">
                儲存
              </button>
            </footer>
          </div>
        </div>
      </Transition>
    </Teleport>

    <!-- 聊天檔案面板 -->
    <Transition name="slide-up">
      <div
        v-if="showChatFilesPanel"
        class="chat-files-overlay"
        @click.self="showChatFilesPanel = false"
      >
        <div class="chat-files-panel">
          <div class="chat-files-header">
            <span class="chat-files-title">聊天檔案</span>
            <div class="chat-files-header-actions">
              <!-- 多選模式：顯示刪除 + 取消 -->
              <template v-if="isSelectingChats">
                <button
                  class="chat-files-action-btn danger"
                  :disabled="selectedChatIds.size === 0"
                  @click="deleteSelectedChats"
                >
                  刪除 {{ selectedChatIds.size > 0 ? `(${selectedChatIds.size})` : '' }}
                </button>
                <button class="chat-files-action-btn" @click="exitSelectMode">取消</button>
              </template>
              <!-- 一般模式：顯示多選 + 新建 -->
              <template v-else>
                <button class="chat-files-action-btn" @click="enterSelectMode">多選</button>
                <button
                  class="chat-files-new-btn"
                  @click="selectedGreetingIndex = 0; newChatInheritPreset = true; showNewChatConfirm = true;"
                >
                  <svg viewBox="0 0 24 24" fill="currentColor" width="18" height="18">
                    <path d="M19 13h-6v6h-2v-6H5v-2h6V5h2v6h6v2z" />
                  </svg>
                  新建
                </button>
              </template>
            </div>
          </div>
          <div class="chat-files-list">

            <!-- ── 普通聊天分類 ── -->
            <div class="chat-category-header" @click.stop="normalCategoryExpanded = !normalCategoryExpanded">
              <svg
                class="chat-category-arrow"
                :class="{ collapsed: !normalCategoryExpanded }"
                viewBox="0 0 24 24" fill="currentColor" width="14" height="14"
              >
                <path d="M7 10l5 5 5-5z"/>
              </svg>
              <span class="chat-category-label">普通聊天</span>
              <span class="chat-category-count">{{ normalChats.length }}</span>
              <!-- 分類全選 checkbox（多選模式才顯示） -->
              <label v-if="isSelectingChats && normalChats.length > 0" class="chat-category-select-all" @click.stop>
                <input
                  type="checkbox"
                  :checked="isCategoryAllSelected('normal')"
                  @change="selectAllInCategory('normal')"
                />
                全選
              </label>
            </div>
            <template v-if="normalCategoryExpanded">
              <div
                v-for="chat in normalChats"
                :key="chat.id"
                class="chat-file-item"
                :class="{
                  active: chat.id === currentChatId,
                  'select-mode': isSelectingChats,
                  selected: selectedChatIds.has(chat.id),
                }"
                @click="isSelectingChats ? toggleChatSelection(chat.id) : switchChatFile(chat.id)"
              >
                <!-- 多選 checkbox -->
                <label v-if="isSelectingChats" class="chat-file-checkbox" @click.stop>
                  <input
                    type="checkbox"
                    :checked="selectedChatIds.has(chat.id)"
                    @change="toggleChatSelection(chat.id)"
                  />
                </label>
                <div class="chat-file-info">
                  <template v-if="renamingChatId === chat.id">
                    <input
                      v-model="renamingChatName"
                      class="chat-file-rename-input"
                      @click.stop
                      @keydown.enter="confirmRenameChat(chat.id)"
                      @keydown.escape="renamingChatId = null"
                      @blur="confirmRenameChat(chat.id)"
                      autofocus
                    />
                  </template>
                  <template v-else>
                    <span class="chat-file-name">{{ chat.name || "未命名對話" }}</span>
                    <span class="chat-file-meta">
                      {{ chat.messageCount ?? chat.messages?.length ?? 0 }} 則訊息
                      · {{ formatChatFileTime(chat.updatedAt) }}
                    </span>
                  </template>
                </div>
                <div v-if="!isSelectingChats" class="chat-file-actions" @click.stop>
                  <button
                    class="chat-file-btn"
                    :class="{ pinned: chat.pinnedToList }"
                    :title="chat.pinnedToList ? '取消聊天置頂' : '聊天置頂'"
                    @click="togglePinChatToList(chat.id, $event)"
                  >
                    <svg v-if="chat.pinnedToList" viewBox="0 0 24 24" fill="currentColor" width="15" height="15">
                      <path d="M3 13h2v-2H3v2zm0 4h2v-2H3v2zm0-8h2V7H3v2zm4 4h14v-2H7v2zm0 4h14v-2H7v2zM7 7v2h14V7H7z"/>
                    </svg>
                    <svg v-else viewBox="0 0 24 24" fill="currentColor" width="15" height="15">
                      <path d="M3 13h2v-2H3v2zm0 4h2v-2H3v2zm0-8h2V7H3v2zm4 4h8v-2H7v2zm0 4h8v-2H7v2zM7 7v2h8V7H7zm9 8v-3h-2v3h-3v2h3v3h2v-3h3v-2h-3z"/>
                    </svg>
                  </button>
                  <button class="chat-file-btn" title="重命名" @click="startRenameChat(chat, $event)">
                    <svg viewBox="0 0 24 24" fill="currentColor" width="15" height="15">
                      <path d="M3 17.25V21h3.75L17.81 9.94l-3.75-3.75L3 17.25zM20.71 7.04c.39-.39.39-1.02 0-1.41l-2.34-2.34c-.39-.39-1.02-.39-1.41 0l-1.83 1.83 3.75 3.75 1.83-1.83z"/>
                    </svg>
                  </button>
                  <button class="chat-file-btn danger" title="刪除" @click="deleteChatFile(chat.id, $event)">
                    <svg viewBox="0 0 24 24" fill="currentColor" width="15" height="15">
                      <path d="M6 19c0 1.1.9 2 2 2h8c1.1 0 2-.9 2-2V7H6v12zM19 4h-3.5l-1-1h-5l-1 1H5v2h14V4z"/>
                    </svg>
                  </button>
                </div>
              </div>
            </template>

            <!-- ── 小劇場分類（有才顯示） ── -->
            <template v-if="theaterChats.length > 0">
              <div class="chat-category-header" @click.stop="theaterCategoryExpanded = !theaterCategoryExpanded">
                <svg
                  class="chat-category-arrow"
                  :class="{ collapsed: !theaterCategoryExpanded }"
                  viewBox="0 0 24 24" fill="currentColor" width="14" height="14"
                >
                  <path d="M7 10l5 5 5-5z"/>
                </svg>
                <span class="chat-category-label">小劇場</span>
                <span class="chat-category-count">{{ theaterChats.length }}</span>
                <label v-if="isSelectingChats" class="chat-category-select-all" @click.stop>
                  <input
                    type="checkbox"
                    :checked="isCategoryAllSelected('theater')"
                    @change="selectAllInCategory('theater')"
                  />
                  全選
                </label>
              </div>
              <template v-if="theaterCategoryExpanded">
                <div
                  v-for="chat in theaterChats"
                  :key="chat.id"
                  class="chat-file-item"
                  :class="{
                    active: chat.id === currentChatId,
                    'select-mode': isSelectingChats,
                    selected: selectedChatIds.has(chat.id),
                  }"
                  @click="isSelectingChats ? toggleChatSelection(chat.id) : switchChatFile(chat.id)"
                >
                  <label v-if="isSelectingChats" class="chat-file-checkbox" @click.stop>
                    <input
                      type="checkbox"
                      :checked="selectedChatIds.has(chat.id)"
                      @change="toggleChatSelection(chat.id)"
                    />
                  </label>
                  <div class="chat-file-info">
                    <template v-if="renamingChatId === chat.id">
                      <input
                        v-model="renamingChatName"
                        class="chat-file-rename-input"
                        @click.stop
                        @keydown.enter="confirmRenameChat(chat.id)"
                        @keydown.escape="renamingChatId = null"
                        @blur="confirmRenameChat(chat.id)"
                        autofocus
                      />
                    </template>
                    <template v-else>
                      <span class="chat-file-name">{{ chat.name || "未命名對話" }}</span>
                      <span class="chat-file-meta">
                        {{ chat.messageCount ?? chat.messages?.length ?? 0 }} 則訊息
                        · {{ formatChatFileTime(chat.updatedAt) }}
                      </span>
                    </template>
                  </div>
                  <div v-if="!isSelectingChats" class="chat-file-actions" @click.stop>
                    <button
                      class="chat-file-btn"
                      :class="{ pinned: chat.pinnedToList }"
                      :title="chat.pinnedToList ? '取消聊天置頂' : '聊天置頂'"
                      @click="togglePinChatToList(chat.id, $event)"
                    >
                      <svg v-if="chat.pinnedToList" viewBox="0 0 24 24" fill="currentColor" width="15" height="15">
                        <path d="M3 13h2v-2H3v2zm0 4h2v-2H3v2zm0-8h2V7H3v2zm4 4h14v-2H7v2zm0 4h14v-2H7v2zM7 7v2h14V7H7z"/>
                      </svg>
                      <svg v-else viewBox="0 0 24 24" fill="currentColor" width="15" height="15">
                        <path d="M3 13h2v-2H3v2zm0 4h2v-2H3v2zm0-8h2V7H3v2zm4 4h8v-2H7v2zm0 4h8v-2H7v2zM7 7v2h8V7H7zm9 8v-3h-2v3h-3v2h3v3h2v-3h3v-2h-3z"/>
                      </svg>
                    </button>
                    <button class="chat-file-btn" title="重命名" @click="startRenameChat(chat, $event)">
                      <svg viewBox="0 0 24 24" fill="currentColor" width="15" height="15">
                        <path d="M3 17.25V21h3.75L17.81 9.94l-3.75-3.75L3 17.25zM20.71 7.04c.39-.39.39-1.02 0-1.41l-2.34-2.34c-.39-.39-1.02-.39-1.41 0l-1.83 1.83 3.75 3.75 1.83-1.83z"/>
                      </svg>
                    </button>
                    <button class="chat-file-btn danger" title="刪除" @click="deleteChatFile(chat.id, $event)">
                      <svg viewBox="0 0 24 24" fill="currentColor" width="15" height="15">
                        <path d="M6 19c0 1.1.9 2 2 2h8c1.1 0 2-.9 2-2V7H6v12zM19 4h-3.5l-1-1h-5l-1 1H5v2h14V4z"/>
                      </svg>
                    </button>
                  </div>
                </div>
              </template>
            </template>

          </div>
        </div>
      </div>
    </Transition>

    <!-- 新建聊天確認彈窗（z-index 高於聊天檔案面板） -->
    <Teleport to="body">
      <Transition name="fade">
        <div
          v-if="showNewChatConfirm"
          class="new-chat-confirm-overlay"
          @click.self="showNewChatConfirm = false"
        >
          <div class="new-chat-confirm-modal">
            <h3>新建聊天</h3>
            <p>是否帶入角色開場白？</p>

            <!-- 開場白選擇列表 -->
            <div
              v-if="availableGreetings.length > 1"
              class="greeting-select-list"
            >
              <label class="greeting-select-label">選擇開場白：</label>
              <div
                v-for="(g, idx) in availableGreetings"
                :key="idx"
                class="greeting-option"
                :class="{ selected: selectedGreetingIndex === idx }"
                @click="selectedGreetingIndex = idx"
              >
                <div class="greeting-radio">
                  <div
                    v-if="selectedGreetingIndex === idx"
                    class="greeting-radio-dot"
                  ></div>
                </div>
                <div class="greeting-option-content">
                  <span class="greeting-option-label">{{ g.label }}</span>
                  <span class="greeting-option-preview"
                    >{{
                      g.content
                        .replace(/<[^>]*>/g, "")
                        .replace(/```[\s\S]*?```/g, "")
                        .substring(0, 80)
                    }}{{ g.content.length > 80 ? "..." : "" }}</span
                  >
                </div>
              </div>
            </div>

            <label class="branch-memory-option">
              <input v-model="newChatPinToList" type="checkbox" />
              <span>聊天置頂（可同時與同一角色開多個聊天）</span>
            </label>
            <label v-if="chatVariablesStore.presetCount > 0" class="branch-memory-option">
              <input v-model="newChatInheritPreset" type="checkbox" />
              <span>沿用目前的專屬預設（已調整 {{ chatVariablesStore.presetCount }} 項，之後各自獨立）</span>
            </label>
            <div class="new-chat-confirm-actions">
              <button class="btn-cancel" @click="showNewChatConfirm = false">
                取消
              </button>
              <button class="btn-secondary" @click="createNewChatFile(false)">
                不帶開場白
              </button>
              <button class="btn-confirm" @click="createNewChatFile(true)">
                帶開場白
              </button>
            </div>
          </div>
        </div>
      </Transition>
    </Teleport>

    <!-- 匯入 JSONL：選檔前先決定覆蓋還是另建（不用原生 confirm，iOS 會被選檔畫面吃掉） -->
    <Teleport to="body">
      <Transition name="fade">
        <div
          v-if="showJsonlImportChoice"
          class="new-chat-confirm-overlay"
          @click.self="cancelJsonlImport"
        >
          <div class="new-chat-confirm-modal">
            <h3>匯入聊天記錄（JSONL）</h3>
            <div class="new-conv-mode-list">
              <div class="new-conv-mode-option selected" @click="pickJsonlFile('new')">
                <div class="greeting-option-content">
                  <span class="greeting-option-label">建立新聊天</span>
                  <span class="greeting-option-preview"
                    >匯入成一個新的聊天，目前這個聊天不會被動到。</span
                  >
                </div>
              </div>
              <div class="new-conv-mode-option" @click="pickJsonlFile('replace')">
                <div class="greeting-option-content">
                  <span class="greeting-option-label">覆蓋目前這個聊天</span>
                  <span
                    class="greeting-option-preview"
                    style="color: var(--color-danger, #e53e3e);"
                    >用檔案內容取代「{{ currentChatData?.name || "目前聊天" }}」的訊息。原本的內容會另存成「（覆蓋前備份）」聊天。</span
                  >
                </div>
              </div>
            </div>
            <div class="new-chat-confirm-actions">
              <button class="btn-cancel" @click="cancelJsonlImport">取消</button>
            </div>
          </div>
        </div>
      </Transition>
    </Teleport>

    <!-- 開啟新對話確認彈窗（清除全部重開 + 選擇開場白） -->
    <Teleport to="body">
      <Transition name="fade">
        <div
          v-if="showNewConversationConfirm"
          class="new-chat-confirm-overlay"
          @click.self="showNewConversationConfirm = false"
        >
          <div class="new-chat-confirm-modal">
            <h3>開啟新對話</h3>

            <!-- 模式選擇 -->
            <div class="new-conv-mode-list">
              <div
                class="new-conv-mode-option"
                :class="{ selected: newConvMode === 'new' }"
                @click="newConvMode = 'new'"
              >
                <div class="greeting-radio">
                  <div
                    v-if="newConvMode === 'new'"
                    class="greeting-radio-dot"
                  ></div>
                </div>
                <div class="greeting-option-content">
                  <span class="greeting-option-label">另開新對話（保留當前）</span>
                  <span class="greeting-option-preview"
                    >建立一個全新的聊天，當前對話會完整保留，可從「聊天檔案」切換回去。</span
                  >
                </div>
              </div>
              <div
                class="new-conv-mode-option"
                :class="{ selected: newConvMode === 'clear' }"
                @click="newConvMode = 'clear'"
              >
                <div class="greeting-radio">
                  <div
                    v-if="newConvMode === 'clear'"
                    class="greeting-radio-dot"
                  ></div>
                </div>
                <div class="greeting-option-content">
                  <span class="greeting-option-label">清除當前重開</span>
                  <span
                    class="greeting-option-preview"
                    style="color: var(--color-danger, #e53e3e);"
                    >將清除當前聊天內容、總結記憶、日記和重要事件，不可恢復！</span
                  >
                </div>
              </div>
            </div>

            <!-- 開場白選擇列表 -->
            <div
              v-if="newConvAvailableGreetings.length > 1"
              class="greeting-select-list"
            >
              <label class="greeting-select-label">選擇開場白：</label>
              <div
                v-for="(g, idx) in newConvAvailableGreetings"
                :key="idx"
                class="greeting-option"
                :class="{ selected: newConvGreetingIndex === idx }"
                @click="newConvGreetingIndex = idx"
              >
                <div class="greeting-radio">
                  <div
                    v-if="newConvGreetingIndex === idx"
                    class="greeting-radio-dot"
                  ></div>
                </div>
                <div class="greeting-option-content">
                  <span class="greeting-option-label">{{ g.label }}</span>
                  <span class="greeting-option-preview"
                    >{{
                      g.content
                        .replace(/<[^>]*>/g, "")
                        .replace(/```[\s\S]*?```/g, "")
                        .substring(0, 80)
                    }}{{ g.content.length > 80 ? "..." : "" }}</span
                  >
                </div>
              </div>
            </div>

            <label
              v-if="newConvMode === 'new'"
              class="branch-memory-option"
            >
              <input v-model="newChatPinToList" type="checkbox" />
              <span>聊天置頂（可同時與同一角色開多個聊天）</span>
            </label>
            <label
              v-if="newConvMode === 'new' && chatVariablesStore.presetCount > 0"
              class="branch-memory-option"
            >
              <input v-model="newChatInheritPreset" type="checkbox" />
              <span>沿用目前的專屬預設（已調整 {{ chatVariablesStore.presetCount }} 項，之後各自獨立）</span>
            </label>

            <div class="new-chat-confirm-actions">
              <button class="btn-cancel" @click="showNewConversationConfirm = false">
                取消
              </button>
              <button class="btn-secondary" @click="onConfirmNewConversation(false)">
                不帶開場白
              </button>
              <button class="btn-confirm" @click="onConfirmNewConversation(true)">
                帶開場白
              </button>
            </div>
          </div>
        </div>
      </Transition>
    </Teleport>

    <!-- 分支確認彈窗 -->
    <Transition name="fade">
      <div
        v-if="showBranchConfirm"
        class="modal-overlay"
        @click.self="showBranchConfirm = false"
      >
        <div class="new-chat-confirm-modal">
          <h3>建立分支</h3>
          <p>將從此訊息建立一個新的分支聊天。</p>
          <label class="branch-memory-option">
            <input v-model="branchCopyMemory" type="checkbox" />
            <span>同時複製總結、日記與重要事件</span>
          </label>

          <div
            v-if="_affinityConfig?.enabled"
            class="branch-affinity-section"
          >
            <div class="branch-affinity-title">好感度起點</div>
            <label class="branch-affinity-option">
              <input
                v-model="branchAffinityMode"
                type="radio"
                value="inherit"
              />
              <div class="branch-affinity-info">
                <span class="branch-affinity-label">繼承當下數值</span>
                <span class="branch-affinity-desc">
                  以目前聊天的好感度作為新分支起點（推薦）
                </span>
              </div>
            </label>
            <label class="branch-affinity-option">
              <input
                v-model="branchAffinityMode"
                type="radio"
                value="reset"
              />
              <div class="branch-affinity-info">
                <span class="branch-affinity-label">重設為角色預設值</span>
                <span class="branch-affinity-desc">
                  使用角色卡的初始值（metric.initial / mvuInitialData）
                </span>
              </div>
            </label>
            <label
              v-if="branchAvailableGreetings.length > 0"
              class="branch-affinity-option"
            >
              <input
                v-model="branchAffinityMode"
                type="radio"
                value="greeting"
              />
              <div class="branch-affinity-info">
                <span class="branch-affinity-label">使用開場白初始值</span>
                <span class="branch-affinity-desc">
                  套用所選開場白內嵌的 &lt;UpdateVariable&gt; 起始狀態
                </span>
              </div>
            </label>
            <select
              v-if="branchAffinityMode === 'greeting'"
              v-model="branchAffinityGreetingIndex"
              class="branch-affinity-greeting-select"
            >
              <option
                v-for="(g, idx) in branchAvailableGreetings"
                :key="idx"
                :value="idx"
              >
                {{ g.label }}
              </option>
            </select>
          </div>

          <div class="new-chat-confirm-actions">
            <button class="btn-cancel" @click="showBranchConfirm = false">
              取消
            </button>
            <button class="btn-confirm" @click="confirmBranch">建立分支</button>
          </div>
        </div>
      </div>
    </Transition>

    <!-- 截圖預覽 Modal -->
    <ScreenshotPreviewModal
      v-if="screenshotPreviewUrl"
      :image-data-url="screenshotPreviewUrl"
      @close="screenshotPreviewUrl = null"
      @retake="handleScreenshotRetake"
    />

    <!-- 主動發訊息設置 Modal -->
    <ProactiveMessageSettingsModal
      v-if="showProactiveMessageSettings && currentCharacter"
      :character-id="currentCharacter.id"
      @close="showProactiveMessageSettings = false"
    />

    <!-- Pixabay 圖片搜尋面板 -->
    <ImageSearchPanel
      :visible="showImageSearchPanel"
      @close="showImageSearchPanel = false"
      @select="handleImageSearchSelect"
    />

    <!-- 角色暫時離開：快回來小遊戲 -->
    <Teleport to="body">
      <QuickBackGame
        v-if="charAwayGame"
        :kind="charAwayGame.kind"
        :mode="charAwayGame.mode"
        :tap-target="charAwayGame.tapTarget"
        :wake-up="charAwayGame.wakeUp"
        :character-name="characterName"
        :character-avatar="displayAvatar || undefined"
        @finish="charAwayCtl.onQuickBackFinish"
        @close="charAwayCtl.closeQuickBack()"
      />
    </Teleport>
  </div>
</template>

<style lang="scss" scoped>
.rt-card {
  margin: 8px 16px;
  padding: 12px 14px;
  border-radius: 14px;
  border: 1px solid var(--color-border);
  background: var(--color-surface);
  color: var(--color-text);
}

.rt-card-title {
  margin-bottom: 6px;
  font-size: 13px;
  font-weight: 600;
  color: var(--color-primary);
}

.rt-card-body {
  font-size: 14px;
  line-height: 1.6;
  white-space: pre-wrap;
  word-break: break-word;
}

.rt-card-actions {
  display: flex;
  gap: 8px;
  margin-top: 10px;
}

.rt-card-amount {
  width: 80px;
  padding: 6px 8px;
  border: 1px solid var(--color-border);
  border-radius: 8px;
  background: var(--color-background);
  color: inherit;
  font-size: 14px;
}

.rt-card-btn {
  flex: 1;
  padding: 6px 12px;
  border: none;
  border-radius: 8px;
  background: var(--color-primary);
  color: var(--color-on-primary-contrast, #fff);
  font-size: 13px;
  cursor: pointer;
}

.rt-retell-overlay {
  position: fixed;
  inset: 0;
  z-index: 3000;
  display: flex;
  align-items: flex-end;
  justify-content: center;
  background: rgba(0, 0, 0, 0.35);
}

.rt-retell-sheet {
  width: 100%;
  max-width: 480px;
  max-height: 70vh;
  overflow-y: auto;
  padding: 16px 16px calc(16px + var(--safe-area-inset-bottom, env(safe-area-inset-bottom)));
  border-radius: 16px 16px 0 0;
  background: var(--color-surface);
  color: var(--color-text);
}

.rt-retell-title {
  font-size: 16px;
  font-weight: 600;
}

.rt-retell-hint {
  margin: 4px 0 12px;
  font-size: 12px;
  color: var(--color-text-muted);
}

.rt-retell-item,
.rt-retell-cancel {
  display: flex;
  width: 100%;
  align-items: baseline;
  justify-content: space-between;
  gap: 12px;
  padding: 12px;
  border: none;
  border-radius: 10px;
  background: transparent;
  color: inherit;
  font-size: 15px;
  text-align: left;
  cursor: pointer;
}

.rt-retell-item:hover {
  background: var(--color-surface-hover);
}

.rt-retell-divider {
  margin: 8px 12px 4px;
  font-size: 12px;
  color: var(--color-text-muted);
}

.rt-retell-model {
  font-size: 12px;
  color: var(--color-text-muted);
}

.rt-retell-cancel {
  justify-content: center;
  margin-top: 4px;
  color: var(--color-text-secondary);
}

.rt-retell-label {
  flex: none;
}

.rt-retell-assignment {
  flex: 0 1 auto;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.rt-retell-overlay--top {
  align-items: flex-start;
  padding: calc(48px + var(--safe-area-inset-top, env(safe-area-inset-top))) 12px 0;

  .rt-retell-sheet {
    padding-bottom: 16px;
    border-radius: 16px;
  }
}

.rt-assignment-input {
  display: block;
  width: 100%;
  box-sizing: border-box;
  padding: 10px 12px;
  border: 1px solid var(--color-border);
  border-radius: 10px;
  outline: none;
  background: transparent;
  color: inherit;
  font: inherit;
  font-size: 14px;
  line-height: 1.5;
  resize: vertical;

  &:focus {
    border-color: var(--color-primary);
  }
}

.rt-assignment-actions {
  display: flex;
  gap: 8px;
  margin-top: 8px;

  .rt-retell-cancel {
    flex: 1;
    margin-top: 0;
  }
}

.rt-assignment-save {
  flex: 1;
  padding: 12px;
  border: none;
  border-radius: 10px;
  background: var(--color-primary);
  color: var(--color-on-primary-contrast, #fff);
  font-size: 15px;
  cursor: pointer;
}

.chat-screen {
  // 底色跟 .app-container 一樣，平常看起來跟透明沒差；
  // 但切頁時離場的聊天列表還疊在下面，透明的話桌布圖還沒解碼、或桌布透明度不到 100% 時會透出列表
  background: var(--bg-color, var(--color-background)) !important;
  position: relative;
  overflow: hidden;

  // 聊天專屬桌布（或全局桌布，或默認背景色）
  &::before {
    content: "";
    position: absolute;
    inset: 0;
    // 優先使用聊天專屬桌布，其次全局桌布，最後才 fallback 到背景色
    background: var(
      --chat-wallpaper,
      var(--wallpaper-value, var(--color-background))
    );
    background-size: var(--chat-wallpaper-fit, var(--wallpaper-fit, cover));
    background-position: center;
    background-repeat: var(
      --chat-wallpaper-repeat,
      var(--wallpaper-repeat, no-repeat)
    );
    filter: blur(var(--chat-wallpaper-blur, var(--wallpaper-blur, 0px)));
    opacity: var(--chat-wallpaper-opacity, var(--wallpaper-opacity, 1));
    z-index: 0;
    pointer-events: none;
  }

  // 確保內容在桌布之上
  > * {
    position: relative;
    z-index: 1;
  }

  // 讓 header（含其下拉選單）疊在訊息列表之上，避免訊息氣泡/貼圖遮擋 dropdown
  > :deep(.chat-header) {
    z-index: 30;
  }

  // 聊天專屬外觀：覆蓋 MessageBubble 的樣式
  :deep(.bubble) {
    // 字體樣式
    font-size: var(--chat-font-size, 15px);
    font-family: var(--chat-font-family, inherit);
    line-height: var(--chat-line-height, 1.6);
    letter-spacing: var(--chat-letter-spacing, 0px);

    &.user {
      background: var(
        --chat-bubble-user-bg,
        var(--bubble-user-bg, linear-gradient(135deg, #ff85a2, #ffb6c8))
      );
      color: var(--chat-bubble-user-text, var(--bubble-user-text, white));

      .message-time {
        color: var(--chat-bubble-user-text, var(--bubble-user-text, white));
      }
    }

    &.ai {
      background: var(--chat-bubble-ai-bg, var(--bubble-ai-bg, white));
      color: var(--chat-bubble-ai-content, var(--bubble-ai-content, #4a4a6a));

      .message-time {
        color: var(--chat-bubble-ai-text, var(--bubble-ai-text, #4a4a6a));
      }
    }

    // Markdown 樣式
    em,
    i {
      color: var(--chat-md-italic, inherit);
    }

    strong,
    b {
      color: var(--chat-md-bold, inherit);
    }

    u {
      color: var(--chat-md-underline, inherit);
    }

    del,
    s {
      color: var(--chat-md-strikethrough, #999);
    }

    mark {
      background-color: var(--chat-md-highlight, #fff3cd);
      padding: 1px 4px;
      border-radius: 2px;
    }

    blockquote {
      color: var(--chat-md-quote, #8b5a2b);
      border-left: 3px solid var(--chat-md-quote, #8b5a2b);
      padding-left: 10px;
      margin: 8px 0;
      font-style: italic;
    }

    code {
      color: var(--chat-md-code, #e83e8c);
      background: rgba(0, 0, 0, 0.05);
      padding: 2px 6px;
      border-radius: 4px;
      font-family: monospace;
    }

    // 代碼框內的 code 不要套行內代碼的底色／內距，否則每行都會一塊一塊的
    pre code {
      color: inherit;
      background: none;
      padding: 0;
      border-radius: 0;
    }

    h1,
    h2,
    h3,
    h4,
    h5,
    h6 {
      color: var(--chat-md-heading, inherit);
    }

    // 中文引號「」樣式
    .chinese-quote {
      color: var(--chat-md-quote, #8b5a2b);
    }
  }

  :deep(.message-content) {
    max-width: var(--chat-bubble-max-width, var(--bubble-max-width, 75%));
  }

  // 純 HTML 訊息：跳過聊天外觀的 75% 寬度限制，由 .message-wrapper.html-only 自行撐滿
  :deep(.message-wrapper.html-only > .message-content) {
    max-width: 100% !important;
    width: 100% !important;
  }

  // 聊天專屬頭像樣式
  :deep(.soft-avatar) {
    border-radius: var(--avatar-border-radius, 50%);
    border: var(--avatar-border-width, 2px) solid
      var(--avatar-border-color, white);
    box-shadow: var(--avatar-shadow, 0 4px 12px var(--color-shadow));
  }
}

// 標題欄（含下拉選單、Rail、暱稱編輯、假時間面板）樣式全部在 ChatScreenHeader.vue（單一來源）。
// 父層 scoped 樣式碰不到子元件內部元素，只會透過根元素 .chat-header 生效，
// 因此這裡不要再定義標題欄相關樣式，以免與子元件重複或造成 safe-top 疊加。

// 搜索欄
.search-bar {
  background: var(--color-surface);
  border-bottom: 1px solid var(--color-border);
  padding: 8px 16px;
  padding-left: calc(16px + var(--safe-left));
  padding-right: calc(16px + var(--safe-right));
  z-index: 9;
}

.search-bar-content {
  display: flex;
  align-items: center;
  gap: 8px;
  background: var(--color-background);
  border-radius: var(--radius-lg);
  padding: 8px 12px;
}

.search-icon {
  width: 20px;
  height: 20px;
  color: var(--color-text-muted);
  flex-shrink: 0;
}

.search-bar-input {
  flex: 1;
  border: none;
  background: transparent;
  font-size: 15px;
  color: var(--color-text);
  outline: none;
  min-width: 0;

  &::placeholder {
    color: var(--color-text-muted);
  }
}

.search-results-count {
  font-size: 13px;
  color: var(--color-text-muted);
  white-space: nowrap;
  padding: 0 8px;
}

.search-nav-buttons {
  display: flex;
  gap: 4px;
}

.search-nav-btn {
  width: 32px;
  height: 32px;
  display: flex;
  align-items: center;
  justify-content: center;
  border: none;
  background: transparent;
  color: var(--color-text);
  border-radius: var(--radius-md);
  cursor: pointer;
  transition: all var(--transition-fast);

  svg {
    width: 20px;
    height: 20px;
  }

  &:hover:not(:disabled) {
    background: var(--color-surface-hover);
  }

  &:disabled {
    opacity: 0.4;
    cursor: not-allowed;
  }
}

.search-close-btn {
  width: 32px;
  height: 32px;
  display: flex;
  align-items: center;
  justify-content: center;
  border: none;
  background: transparent;
  color: var(--color-text-muted);
  border-radius: var(--radius-md);
  cursor: pointer;
  transition: all var(--transition-fast);

  svg {
    width: 20px;
    height: 20px;
  }

  &:hover {
    background: var(--color-surface-hover);
    color: var(--color-text);
  }
}

.search-status-hint,
.search-context-hint {
  margin-top: 6px;
  padding: 8px 12px;
  border-radius: var(--radius-md);
  background: color-mix(in srgb, var(--color-primary) 10%, transparent);
  color: var(--color-text);
  font-size: 12px;

  &.error {
    background: rgba(239, 68, 68, 0.12);
    color: #ef4444;
  }

  button {
    margin-left: 8px;
    border: none;
    background: transparent;
    color: var(--color-primary);
    font-weight: 600;
    cursor: pointer;
  }
}

// 搜索結果清單面板
.search-results-panel {
  max-height: 260px;
  overflow-y: auto;
  border-top: 1px solid var(--color-border);
  margin-top: 6px;

  &.search-results-empty {
    padding: 12px 16px;
    font-size: 13px;
    color: var(--color-text-muted);
    text-align: center;
  }
}

.search-result-item {
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding: 8px 16px;
  cursor: pointer;
  transition: background var(--transition-fast);
  border-bottom: 1px solid var(--color-border);

  &:last-child {
    border-bottom: none;
  }

  &:hover,
  &.active {
    background: var(--color-surface-hover);
  }
}

.search-result-meta {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 11px;
  color: var(--color-text-muted);
}

.search-result-role {
  font-weight: 600;
  padding: 1px 6px;
  border-radius: 999px;
  font-size: 11px;

  &.role-user {
    background: color-mix(in srgb, var(--color-primary) 15%, transparent);
    color: var(--color-primary);
  }

  &.role-ai {
    background: color-mix(in srgb, var(--color-success, #4caf50) 15%, transparent);
    color: var(--color-success, #4caf50);
  }

  &.role-system {
    background: color-mix(in srgb, var(--color-text-muted) 15%, transparent);
    color: var(--color-text-muted);
  }
}

.search-result-time {
  font-size: 11px;
}

.search-result-snippet {
  font-size: 13px;
  color: var(--color-text);
  line-height: 1.4;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;

  mark {
    background: color-mix(in srgb, var(--color-primary) 30%, transparent);
    color: var(--color-primary);
    border-radius: 2px;
    padding: 0 1px;
    font-weight: 600;
  }
}

.search-result-overflow {
  padding: 8px 16px;
  font-size: 12px;
  color: var(--color-text-muted);
  text-align: center;
  border-top: 1px solid var(--color-border);
}

// 搜索欄動畫
.slide-down-enter-active,
.slide-down-leave-active {
  transition: all 0.2s ease;
}

.slide-down-enter-from,
.slide-down-leave-to {
  opacity: 0;
  transform: translateY(-100%);
}

// 訊息列表
.messages-container {
  flex: 1 1 0;
  min-height: 0;
  overflow-y: auto;
  overflow-x: hidden;
  -webkit-overflow-scrolling: touch;
  position: relative;
  // 透明背景，讓 .chat-screen::before 的桌布可見
  background: transparent;

  &::-webkit-scrollbar {
    width: 0;
    display: none;
  }
}

.messages-list {
  padding: 16px;
  padding-left: calc(16px + var(--safe-left));
  padding-right: calc(16px + var(--safe-right));
  display: flex;
  flex-direction: column;
  gap: var(--chat-message-gap, 12px);
  min-height: 100%;
  min-width: 0;
}

// 載入更多歷史訊息
.load-more-sentinel {
  display: flex;
  justify-content: center;
  padding: 8px 0;
  min-height: 1px;
}

.load-more-indicator {
  display: flex;
  align-items: center;
  justify-content: center;
}

.load-more-dots {
  display: flex;
  gap: 4px;

  span {
    width: 6px;
    height: 6px;
    border-radius: 50%;
    background: var(--color-text-secondary, #999);
    opacity: 0.5;
    animation: load-more-bounce 1s infinite ease-in-out;

    &:nth-child(2) {
      animation-delay: 0.15s;
    }
    &:nth-child(3) {
      animation-delay: 0.3s;
    }
  }
}

@keyframes load-more-bounce {
  0%,
  80%,
  100% {
    opacity: 0.3;
    transform: scale(0.8);
  }
  40% {
    opacity: 1;
    transform: scale(1);
  }
}

.load-more-hint {
  font-size: 12px;
  color: var(--color-text-secondary, #999);
  opacity: 0.6;
}

.load-more-button {
  min-height: 36px;
  padding: 6px 14px;
  border: 1px solid color-mix(in srgb, var(--color-primary) 45%, transparent);
  border-radius: 8px;
  background: color-mix(in srgb, var(--color-primary) 12%, transparent);
  color: var(--color-primary);
  font-size: 13px;
  cursor: pointer;
}

.load-more-button:disabled {
  cursor: default;
  opacity: 0.6;
}

.message-memo-wrapper {
  display: contents;
}

// 快捷輸入編輯模態框
.quick-action-editor-overlay {
  position: fixed;
  inset: 0;
  background: rgba(0, 0, 0, 0.5);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 1000;
  padding: 20px;
}

.quick-action-editor {
  background: var(--color-surface, #fff);
  border-radius: 16px;
  width: 100%;
  max-width: 400px;
  max-height: 80vh;
  display: flex;
  flex-direction: column;
  box-shadow: 0 20px 50px rgba(0, 0, 0, 0.2);
}

.editor-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 16px 20px;
  border-bottom: 1px solid var(--color-border, #e2e8f0);

  h3 {
    margin: 0;
    font-size: 18px;
    font-weight: 600;
    color: var(--color-text, #333);
  }

  .close-btn {
    width: 32px;
    height: 32px;
    display: flex;
    align-items: center;
    justify-content: center;
    background: none;
    border: none;
    border-radius: 50%;
    cursor: pointer;
    color: var(--color-text-muted, #999);

    svg {
      width: 20px;
      height: 20px;
    }

    &:hover {
      background: var(--color-background, #f5f5f5);
    }
  }
}

.editor-content {
  flex: 1;
  overflow-y: auto;
  padding: 16px 20px;
}

.custom-actions-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin-bottom: 16px;
}

.custom-action-item {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 12px;
  background: var(--color-background, #f5f5f5);
  border-radius: 8px;

  .action-label {
    font-weight: 500;
    color: var(--color-text, #333);
    min-width: 60px;
  }

  .action-text {
    flex: 1;
    color: var(--color-text-secondary, #666);
    font-size: 13px;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .remove-btn {
    width: 24px;
    height: 24px;
    display: flex;
    align-items: center;
    justify-content: center;
    background: none;
    border: none;
    border-radius: 50%;
    cursor: pointer;
    color: var(--color-text-muted, #999);

    svg {
      width: 16px;
      height: 16px;
    }

    &:hover {
      background: rgba(229, 62, 62, 0.1);
      color: var(--color-error, #e53e3e);
    }
  }
}

.empty-hint {
  text-align: center;
  color: var(--color-text-muted, #999);
  font-size: 14px;
  padding: 20px;
}

.add-action-form {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding-top: 16px;
  border-top: 1px solid var(--color-border, #e2e8f0);
}

.form-row {
  display: flex;
  gap: 8px;
}

.form-input {
  flex: 1;
  padding: 10px 12px;
  border: 1px solid var(--color-border, #e2e8f0);
  border-radius: 8px;
  font-size: 14px;
  color: var(--color-text, #333);
  background: var(--color-background, #fff);
  outline: none;

  &::placeholder {
    color: var(--color-text-muted, #999);
  }

  &:focus {
    border-color: var(--color-primary, #7dd3a8);
  }
}

.hint-input {
  flex: 2;
}

.add-btn {
  padding: 10px 20px;
  background: var(--color-primary, #7dd3a8);
  border: none;
  border-radius: 8px;
  color: white;
  font-size: 14px;
  font-weight: 500;
  cursor: pointer;
  transition: all 0.2s;

  &:hover:not(:disabled) {
    filter: brightness(1.1);
  }

  &:disabled {
    opacity: 0.5;
    cursor: not-allowed;
  }
}

.editor-footer {
  display: flex;
  gap: 12px;
  padding: 16px 20px;
  border-top: 1px solid var(--color-border, #e2e8f0);
  justify-content: flex-end;

  .cancel-btn {
    padding: 10px 24px;
    background: var(--color-background, #f5f5f5);
    border: 1px solid var(--color-border, #e2e8f0);
    border-radius: 20px;
    color: var(--color-text-secondary, #666);
    font-size: 14px;
    cursor: pointer;
    transition: all 0.2s;

    &:hover {
      background: #eee;
    }
  }

  .save-btn {
    padding: 10px 24px;
    background: var(--color-primary, #7dd3a8);
    border: none;
    border-radius: 20px;
    color: white;
    font-size: 14px;
    font-weight: 500;
    cursor: pointer;
    transition: all 0.2s;

    &:hover {
      filter: brightness(1.1);
    }
  }
}

// 日期分隔符
.date-banner {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  margin: 0 12px 6px;
  padding: 8px 12px;
  border-radius: 14px;
  background: var(--color-surface, #fff);
  border: 1px solid var(--color-border, #e5e7eb);
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.06);
  font-size: 13px;
  color: var(--color-text-primary, #1f2937);
}

.date-banner-text {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.date-banner-end {
  flex-shrink: 0;
  padding: 5px 12px;
  border: none;
  border-radius: 999px;
  background: var(--color-primary, #7dd3a8);
  color: var(--color-on-primary-contrast, #fff);
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;

  &:disabled {
    opacity: 0.6;
    cursor: default;
  }
}

.date-separator {
  display: flex;
  justify-content: center;
  padding: 8px 0 4px;

  // 經典排版：舊版的「── 今天 ──」樣式
  &.classic {
    align-items: center;
    gap: 12px;
    padding: 16px 0;
    margin: 8px 0;

    .separator-text {
      line-height: normal;
      padding: 4px 12px;
      border-radius: 12px;
    }
  }
}

.separator-line {
  flex: 1;
  height: 1px;
  background: var(--color-border, #e2e8f0);
}

.separator-text {
  font-size: 12px;
  line-height: 18px;
  color: var(--color-text-muted, #999);
  font-variant-numeric: tabular-nums;
  padding: 2px 10px;
  // 保留淡底，避免在自訂桌布上看不清楚
  background: var(--color-surface, #fff);
  border-radius: 999px;
}

.system-notification {
  display: flex;
  justify-content: center;
  padding: 8px 0;
  margin: 4px 0;
  cursor: default;

  &.is-selected {
    background: rgba(var(--color-primary-rgb, 76, 175, 80), 0.15);
    border-radius: 8px;
  }
}

.system-notification-text {
  font-size: 12px;
  color: var(--color-text-muted, #999);
  padding: 4px 16px;
  background: rgba(128, 128, 128, 0.1);
  border-radius: 12px;
}

.archive-notice {
  padding: 10px 16px 4px;
  text-align: center;
  font-size: 11px;
  letter-spacing: 0.04em;
  color: var(--color-text-muted, #999);
}

.dice-roll-notice {
  display: flex;
  justify-content: center;
  padding: 6px 16px;
  margin: 4px 0;
  cursor: default;

  &.is-selected {
    background: rgba(var(--color-primary-rgb, 76, 175, 80), 0.15);
    border-radius: 8px;
  }
}

.dice-roll-card {
  display: inline-flex;
  align-items: flex-start;
  gap: 6px;
  max-width: 85%;
  padding: 8px 14px;
  border-radius: 14px;
  font-size: 13px;
  line-height: 1.5;
  white-space: pre-line;
  background: var(--color-surface, #fff);
  border: 1px solid rgba(128, 128, 128, 0.2);
  color: var(--color-text, #333);
}

.dice-roll-icon {
  font-size: 16px;
  line-height: 1.2;
  flex-shrink: 0;
}

.dice-critical,
.dice-extreme,
.dice-hard,
.dice-success {
  .dice-roll-card {
    border-color: rgba(var(--color-primary-rgb, 76, 175, 80), 0.6);
  }
}

.dice-critical {
  .dice-roll-card {
    background: rgba(var(--color-primary-rgb, 76, 175, 80), 0.12);
  }
}

.dice-failure,
.dice-fumble {
  .dice-roll-card {
    border-color: rgba(229, 57, 53, 0.5);
  }
}

.dice-fumble {
  .dice-roll-card {
    background: rgba(229, 57, 53, 0.1);
  }
}

.user-recalled-notification {
  align-items: center;
  gap: 4px;
}

.diary-notice {
  align-items: center;
  gap: 4px;
  cursor: pointer;
}

.diary-notice-sticker {
  flex-shrink: 0;
  transform: rotate(-8deg);
}

.diary-notice-icon {
  width: 14px;
  height: 14px;
  color: var(--color-text-muted, #999);
  flex-shrink: 0;
}

.diary-notice-action {
  font-size: 11px;
  color: var(--color-primary, #7dd3a8);
  padding: 2px 6px;
}

.recall-undo-btn {
  background: none;
  border: none;
  font-size: 11px;
  color: var(--color-primary, #7dd3a8);
  cursor: pointer;
  padding: 2px 6px;
  margin-left: 2px;
  opacity: 0.7;
  transition: opacity 0.15s;

  &:hover {
    opacity: 1;
    text-decoration: underline;
  }
}

.recall-notification-icon {
  width: 14px;
  height: 14px;
  color: var(--color-text-muted, #999);
  flex-shrink: 0;
}

.blocked-msg-badge {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 4px;
  padding: 2px 0;
}

.blocked-badge-icon {
  // 對齊主題色族 → --color-error
  color: var(--color-error, #ff4d4f);
  font-size: 12px;
}

.blocked-badge-text {
  font-size: 11px;
  // 對齊主題色族 → --color-error
  color: var(--color-error, #ff4d4f);
  opacity: 0.8;
}

.message-memo-wrapper {
}

// 逐條轉發的來源標示（貼在訊息上方，靠訊息那一側）
.forwarded-from-label {
  padding: 4px 56px 0;
  font-size: 11px;
  color: var(--color-text-secondary);
  opacity: 0.8;

  &.user {
    text-align: right;
  }
}

// 編輯模態框
.edit-modal-overlay {
  position: fixed;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  background: rgba(0, 0, 0, 0.5);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 1000;
  padding: 20px;
}

.edit-modal {
  background: var(--color-surface, #fff);
  border-radius: 16px;
  width: 100%;
  max-width: 500px;
  box-shadow: 0 20px 50px rgba(0, 0, 0, 0.2);
  overflow: hidden;
}

.edit-modal-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 16px 20px;
  border-bottom: 1px solid var(--color-border, #e2e8f0);

  h3 {
    margin: 0;
    font-size: 18px;
    font-weight: 600;
    color: var(--color-text, #333);
  }

  .close-btn {
    width: 32px;
    height: 32px;
    display: flex;
    align-items: center;
    justify-content: center;
    background: none;
    border: none;
    border-radius: 50%;
    cursor: pointer;
    color: var(--color-text-muted, #999);

    svg {
      width: 20px;
      height: 20px;
    }

    &:hover {
      background: var(--color-background, #f5f5f5);
    }
  }
}

.edit-label {
  display: block;
  padding: 10px 20px 4px;
  font-size: 12px;
  font-weight: 600;
  color: var(--color-text-muted, #999);
  text-transform: uppercase;
  letter-spacing: 0.05em;
}

.edit-label-thought {
  color: #9b8ec4;
  border-top: 1px solid var(--color-border, #e2e8f0);
  padding-top: 12px;
}

.edit-textarea {
  width: 100%;
  padding: 16px 20px;
  border: none;
  resize: none;
  font-size: 15px;
  line-height: 1.6;
  color: var(--color-text, #333);
  background: var(--color-background, #f5f5f5);
  outline: none;

  &:focus {
    background: var(--color-surface, #fff);
  }
}

.edit-textarea-thought {
  background: var(--color-surface-hover, #f5f0ff);
  font-style: italic;
  color: var(--color-text-secondary, #6b5b95);

  &:focus {
    background: var(--color-surface, #ede8ff);
  }
}

.edit-modal-actions {
  display: flex;
  gap: 12px;
  padding: 16px 20px;
  justify-content: flex-end;
  border-top: 1px solid var(--color-border, #e2e8f0);

  button {
    padding: 10px 24px;
    border-radius: 20px;
    font-size: 14px;
    font-weight: 500;
    cursor: pointer;
    transition: all 0.2s;
  }

  .cancel-btn {
    background: var(--color-background, #f5f5f5);
    border: 1px solid var(--color-border, #e2e8f0);
    color: var(--color-text-secondary, #666);

    &:hover {
      background: #eee;
    }
  }

  .save-btn {
    background: linear-gradient(135deg, #a8e6cf, #7dd3a8);
    border: none;
    color: white;

    &:hover {
      transform: translateY(-1px);
      box-shadow: 0 4px 12px rgba(125, 211, 168, 0.4);
    }
  }
}

// 下拉動畫
.dropdown-enter-active,
.dropdown-leave-active {
  transition: all 0.2s cubic-bezier(0.34, 1.56, 0.64, 1);
}

.dropdown-enter-from,
.dropdown-leave-to {
  opacity: 0;
  transform: translateY(-8px) scale(0.95);
}

// 淡入淡出動畫
.fade-enter-active,
.fade-leave-active {
  transition: opacity 0.2s ease;
}

.fade-enter-from,
.fade-leave-to {
  opacity: 0;
}

// 表情包面板滑入動畫
.slide-up-enter-active,
.slide-up-leave-active {
  transition: all 0.3s cubic-bezier(0.34, 1.56, 0.64, 1);
}

.slide-up-enter-from,
.slide-up-leave-to {
  opacity: 0;
  transform: translateY(100%);
}

// 下滑動畫
.slide-down-enter-active,
.slide-down-leave-active {
  transition: all 0.3s cubic-bezier(0.34, 1.56, 0.64, 1);
}

.slide-down-enter-from,
.slide-down-leave-to {
  opacity: 0;
  transform: translateY(-100%);
}

// 刪除模式工具欄
.delete-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 12px 16px;
  padding-left: calc(16px + var(--safe-left));
  padding-right: calc(16px + var(--safe-right));
  background: var(--color-surface);
  border-bottom: 1px solid var(--color-border);

  .cancel-select-btn {
    padding: 8px 16px;
    background: transparent;
    border: 1px solid var(--color-border);
    border-radius: 20px;
    color: var(--color-text-secondary);
    font-size: 14px;
    cursor: pointer;
    transition: all 0.2s;

    &:hover {
      background: var(--color-background);
    }
  }

  .select-count {
    font-size: 14px;
    color: var(--color-text);
    font-weight: 500;
  }

  .delete-selected-btn {
    padding: 8px 20px;
    background: var(--color-error, #e53e3e);
    border: none;
    border-radius: 20px;
    color: white;
    font-size: 14px;
    font-weight: 500;
    cursor: pointer;
    transition: all 0.2s;

    &:hover:not(:disabled) {
      // 對齊主題色族：darken --color-error 一點作為 hover 態
      background: color-mix(in srgb, var(--color-error) 85%, #000);
      transform: scale(1.02);
    }

    &:disabled {
      opacity: 0.5;
      cursor: not-allowed;
    }
  }

  // 與左側「取消」等寬，讓計數置中
  .select-count-spacer {
    width: 64px;
  }
}

// 「選擇到這裡」：黏在訊息列表左上角，不佔版面
.select-to-here-anchor {
  position: sticky;
  top: 0;
  height: 0;
  z-index: 5;
}

.select-to-here-btn {
  position: absolute;
  top: 8px;
  left: calc(12px + var(--safe-left));
  display: flex;
  align-items: center;
  gap: 4px;
  padding: 6px 12px;
  border-radius: 999px;
  background: var(--color-surface);
  border: 1px solid var(--color-border);
  color: var(--color-primary);
  font-size: 13px;
  font-weight: 500;
  box-shadow: 0 2px 10px rgba(0, 0, 0, 0.12);

  &:active {
    transform: scale(0.96);
  }
}

// 多選模式動作列
.selection-action-bar {
  display: flex;
  justify-content: space-around;
  flex-shrink: 0;
  padding: 10px 12px calc(10px + var(--safe-bottom, 0px));
  padding-left: calc(12px + var(--safe-left));
  padding-right: calc(12px + var(--safe-right));
  background: var(--color-surface);
  border-top: 1px solid var(--color-border);

  .selection-action {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 6px;
    min-width: 56px;
    font-size: 12px;
    color: var(--color-text);

    &:disabled {
      opacity: 0.4;
      cursor: not-allowed;
    }

    &.danger .selection-action-icon {
      color: var(--color-error, #e53e3e);
    }
  }

  .selection-action-icon {
    width: 44px;
    height: 44px;
    display: flex;
    align-items: center;
    justify-content: center;
    border-radius: 50%;
    background: var(--color-background);
    transition: transform 0.15s;
  }

  .selection-action:active:not(:disabled) .selection-action-icon {
    transform: scale(0.92);
  }
}

// ===== 功能模態框樣式 =====
.feature-modal-overlay {
  position: fixed;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  background: rgba(0, 0, 0, 0.5);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 1000;
  padding: 20px;
}

.feature-modal {
  background: var(--color-surface, #fff);
  border-radius: 20px;
  width: 100%;
  max-width: 400px;
  max-height: calc(100vh - 40px);
  max-height: calc(100dvh - 40px);
  padding: 24px;
  box-sizing: border-box;
  overflow-y: auto;
  box-shadow: 0 20px 50px rgba(0, 0, 0, 0.2);

  &.choice-modal {
    max-width: 340px;
  }
}

.feature-modal-title {
  display: flex;
  align-items: center;
  gap: 8px;
  margin: 0 0 12px;
  font-size: 18px;
  font-weight: 600;
  color: var(--color-text, #333);

  .title-icon {
    width: 24px;
    height: 24px;
    color: var(--color-primary, #7dd3a8);
  }
}

.feature-modal-tip {
  margin: 0 0 16px;
  font-size: 14px;
  color: var(--color-text-muted, #999);
}

.force-avatar-preview {
  margin: 0 0 16px;
  border-radius: 12px;
  overflow: hidden;
  border: 2px solid var(--color-border, #e2e8f0);
  background: var(--color-background, #f5f5f5);

  img {
    width: 100%;
    max-height: 200px;
    object-fit: contain;
    display: block;
  }
}

.feature-modal-input {
  width: 100%;
  padding: 14px 16px;
  border: 2px solid var(--color-border, #e2e8f0);
  border-radius: 12px;
  font-size: 15px;
  color: var(--color-text, #333);
  background: var(--color-background, #f5f5f5);
  outline: none;
  transition: all 0.2s;

  &:focus {
    border-color: var(--color-primary, #7dd3a8);
    background: #fff;
  }

  &::placeholder {
    color: var(--color-text-muted, #999);
  }
}

.feature-modal-textarea {
  width: 100%;
  padding: 14px 16px;
  border: 2px solid var(--color-border, #e2e8f0);
  border-radius: 12px;
  font-size: 15px;
  color: var(--color-text, #333);
  background: var(--color-background, #f5f5f5);
  outline: none;
  resize: none;
  transition: all 0.2s;
  font-family: inherit;

  &:focus {
    border-color: var(--color-primary, #7dd3a8);
    background: #fff;
  }

  &::placeholder {
    color: var(--color-text-muted, #999);
  }
}

.feature-modal-actions {
  display: flex;
  gap: 12px;
  margin-top: 20px;
}

.modal-btn {
  flex: 1;
  padding: 12px 20px;
  border-radius: 12px;
  font-size: 15px;
  font-weight: 500;
  cursor: pointer;
  transition: all 0.2s;

  &.cancel {
    background: var(--color-background, #f5f5f5);
    border: 1px solid var(--color-border, #e2e8f0);
    color: var(--color-text-secondary, #666);

    &:hover {
      background: #eee;
    }
  }

  &.confirm {
    background: var(--color-primary, #7dd3a8);
    border: none;
    color: white;

    &:hover {
      filter: brightness(1.05);
      transform: translateY(-1px);
    }
  }

  &.full-width {
    margin-top: 16px;
  }
}

// 話題選擇按鈕
.choice-buttons {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.choice-btn {
  display: flex;
  align-items: center;
  gap: 14px;
  width: 100%;
  padding: 16px;
  background: var(--color-background, #f5f5f5);
  border: 2px solid transparent;
  border-radius: 14px;
  cursor: pointer;
  transition: all 0.2s;
  text-align: left;

  &:hover {
    background: var(--color-primary-light, rgba(125, 211, 168, 0.15));
    border-color: var(--color-primary, #7dd3a8);
  }

  &:active {
    transform: scale(0.98);
  }
}

.choice-icon {
  width: 44px;
  height: 44px;
  display: flex;
  align-items: center;
  justify-content: center;
  background: var(--color-surface, #fff);
  border-radius: 12px;
  flex-shrink: 0;

  svg {
    width: 24px;
    height: 24px;
    color: var(--color-primary, #7dd3a8);
  }
}

.choice-text {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.choice-label {
  font-size: 15px;
  font-weight: 600;
  color: var(--color-text, #333);
}

.choice-desc {
  font-size: 13px;
  color: var(--color-text-muted, #999);
}

// ===== 跳轉魔法消息樣式 =====
.timetravel-message {
  display: flex;
  justify-content: center;
  padding: 16px 0;
}

.timetravel-content {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 10px 20px;
  background: linear-gradient(
    135deg,
    rgba(125, 211, 168, 0.15),
    rgba(137, 207, 240, 0.15)
  );
  border-radius: 20px;
  border: 1px dashed var(--color-primary, #7dd3a8);

  .timetravel-icon {
    width: 18px;
    height: 18px;
    color: var(--color-primary, #7dd3a8);
  }

  .timetravel-text {
    font-size: 14px;
    color: var(--color-text-secondary, #666);
    font-style: italic;
  }
}

// ===== 小劇場消息樣式 =====
.small-theater-message {
  display: flex;
  justify-content: center;
  padding: 16px 0;
}

.small-theater-content {
  max-width: 85%;
  padding: 16px 20px;
  background: rgba(245, 169, 184, 0.08);
  border-radius: 16px;
  border: 1px solid rgba(245, 169, 184, 0.3);
  text-align: center;

  .small-theater-badge {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 4px 12px;
    background: rgba(245, 169, 184, 0.2);
    border-radius: 12px;
    font-size: 12px;
    color: #d4849a;
    margin-bottom: 10px;
  }

  .small-theater-text {
    font-size: 14px;
    color: var(--color-text-secondary, #666);
    line-height: 1.6;
  }
}

// ===== 小劇場模態框樣式 =====
.theater-modal {
  max-width: 360px;
  width: 92%;

  .theater-notice {
    display: flex;
    align-items: flex-start;
    gap: 8px;
    background: rgba(137, 207, 240, 0.1);
    border: 1px solid rgba(137, 207, 240, 0.3);
    border-radius: 10px;
    padding: 10px 12px;
    font-size: 13px;
    color: var(--color-text-secondary, #666);
    line-height: 1.5;
    margin-bottom: 16px;

    .notice-icon {
      width: 16px;
      height: 16px;
      flex-shrink: 0;
      margin-top: 1px;
      color: #89cff0;
    }
  }

  .theater-warn {
    background: rgba(255, 179, 71, 0.1);
    border-color: rgba(255, 179, 71, 0.3);

    .notice-icon.warn {
      color: #ffb347;
    }
  }

  .theater-choice-btns {
    display: flex;
    flex-direction: column;
    gap: 10px;
    margin-bottom: 12px;

    .theater-choice-btn {
      display: flex;
      align-items: center;
      gap: 12px;
      padding: 14px 16px;
      border-radius: 12px;
      border: 1px solid rgba(255, 255, 255, 0.1);
      background: rgba(255, 255, 255, 0.04);
      cursor: pointer;
      text-align: left;
      transition: all 0.2s;

      svg {
        width: 22px;
        height: 22px;
        flex-shrink: 0;
        color: var(--color-primary, #7dd3a8);
      }

      .choice-title {
        display: block;
        font-size: 14px;
        font-weight: 500;
        color: var(--color-text, #333);
      }

      .choice-desc {
        display: block;
        font-size: 12px;
        color: var(--color-text-secondary, #888);
        margin-top: 2px;
      }

      &:hover {
        background: rgba(125, 211, 168, 0.1);
        border-color: rgba(125, 211, 168, 0.3);
      }

      &.no-branch {
        svg {
          color: #ffb347;
        }
        &:hover {
          background: rgba(255, 179, 71, 0.08);
          border-color: rgba(255, 179, 71, 0.3);
        }
      }
    }
  }

  .theater-options {
    display: flex;
    flex-direction: column;
    gap: 4px;
    margin-bottom: 16px;

    .theater-option-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 12px 0;
      border-bottom: 1px solid var(--color-border, rgba(0, 0, 0, 0.08));
      cursor: pointer;

      &:last-child {
        border-bottom: none;
      }

      .option-info {
        flex: 1;
        margin-right: 12px;

        .option-label {
          display: block;
          font-size: 14px;
          color: var(--color-text, #333);
        }

        .option-hint {
          display: block;
          font-size: 12px;
          color: var(--color-text-secondary, #888);
          margin-top: 2px;
        }
      }

      .toggle-switch {
        width: 40px;
        height: 22px;
        border-radius: 11px;
        // 關閉狀態：用 border token，深淺色模式都能看見
        background: var(--color-border, #d1d5db);
        position: relative;
        flex-shrink: 0;
        transition: background 0.2s;
        cursor: pointer;

        .toggle-thumb {
          position: absolute;
          top: 3px;
          left: 3px;
          width: 16px;
          height: 16px;
          border-radius: 50%;
          background: #fff;
          // 加陰影讓白底時也能看出圓點輪廓
          box-shadow: 0 1px 3px rgba(0, 0, 0, 0.25);
          transition: transform 0.2s;
        }

        &.active {
          background: var(--color-primary, #7dd3a8);
          .toggle-thumb {
            transform: translateX(18px);
          }
        }
      }
    }
  }

  .theater-forwarded-preview {
    background: rgba(255, 255, 255, 0.04);
    border: 1px solid rgba(255, 255, 255, 0.08);
    border-radius: 10px;
    padding: 10px 12px;
    max-height: 200px;
    overflow-y: auto;
    margin-bottom: 16px;

    .forwarded-msg-row {
      padding: 4px 0;
      font-size: 13px;
      color: var(--color-text-secondary, #888);
      line-height: 1.4;

      &.is-user .forwarded-sender {
        color: var(--color-primary, #7dd3a8);
      }

      .forwarded-sender {
        font-weight: 500;
        color: #f5a9b8;
        margin-right: 4px;
      }
    }

    .forwarded-more {
      font-size: 12px;
      color: var(--color-text-secondary, #888);
      text-align: center;
      padding-top: 6px;
    }

    .forwarded-total {
      font-size: 12px;
      color: var(--color-text-secondary, #888);
      text-align: right;
      padding-top: 6px;
      border-top: 1px solid rgba(255, 255, 255, 0.06);
      margin-top: 4px;
    }
  }
}

// ===== 位置分享模態框樣式 =====
.location-modal-content {
  background: var(--color-surface, #fff);
  border-radius: 16px;
  padding: 20px;
  max-width: 360px;
  width: 100%;
  box-shadow: 0 10px 40px rgba(0, 0, 0, 0.2);
}

.location-polaroid {
  background-color: var(--color-surface, #fff);
  padding: 12px;
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.1);
  border-radius: 8px;
}

.location-map-container {
  width: 100%;
  aspect-ratio: 1;
  background-color: #7dd3fc;
  overflow: hidden;
  position: relative;
  border-radius: 4px;

  .location-block {
    position: absolute;
    background-color: #d1d5db;

    &.block1 {
      top: 12%;
      left: 8%;
      width: 20%;
      height: 16%;
    }
    &.block2 {
      top: 12%;
      right: 12%;
      width: 24%;
      height: 20%;
    }
    &.block3 {
      bottom: 16%;
      left: 12%;
      width: 16%;
      height: 24%;
    }
    &.block4 {
      bottom: 12%;
      right: 8%;
      width: 28%;
      height: 20%;
    }
    &.block5 {
      top: 40%;
      left: 32%;
      width: 20%;
      height: 16%;
    }
  }

  .location-road {
    position: absolute;
    background-color: white;

    &.road-h1 {
      top: 32%;
      left: 0;
      width: 100%;
      height: 2px;
    }
    &.road-h2 {
      top: 56%;
      left: 0;
      width: 100%;
      height: 2px;
    }
    &.road-h3 {
      bottom: 32%;
      left: 0;
      width: 100%;
      height: 2px;
    }
    &.road-v1 {
      top: 0;
      left: 28%;
      width: 2px;
      height: 100%;
    }
    &.road-v2 {
      top: 0;
      left: 48%;
      width: 2px;
      height: 100%;
    }
    &.road-v3 {
      top: 0;
      right: 20%;
      width: 2px;
      height: 100%;
    }
  }

  .location-park {
    position: absolute;
    top: 36%;
    right: 24%;
    width: 16%;
    height: 16%;
    background-color: #86efac;
    border-radius: 50%;
  }

  .location-marker {
    position: absolute;
    top: 50%;
    left: 50%;
    transform: translate(-50%, -50%);

    .marker-pin {
      width: 24px;
      height: 24px;
      background-color: #ef4444;
      border-radius: 50%;
      border: 4px solid white;
      box-shadow: 0 4px 12px rgba(0, 0, 0, 0.2);
    }

    .marker-stick {
      position: absolute;
      top: 100%;
      left: 50%;
      transform: translateX(-50%);
      width: 3px;
      height: 12px;
      background-color: #ef4444;
    }
  }
}

.location-caption {
  margin-top: 12px;

  input {
    width: 100%;
    text-align: center;
    color: var(--color-text, #4b5563);
    background-color: transparent;
    border: none;
    outline: none;
    padding: 8px;
    border-radius: 8px;
    font-size: 14px;

    &:focus {
      background-color: var(--color-background, #f9fafb);
    }

    &::placeholder {
      color: var(--color-text-muted, #9ca3af);
    }
  }
}

.location-actions {
  display: flex;
  gap: 12px;
  margin-top: 16px;
}

// ===== 天氣與位置面板樣式（重新設計：堆疊 row + bottom sheet） =====
.wm-panel {
  position: relative; // 讓 .wm-city-sheet 能 absolute 蓋滿
  display: flex;
  flex-direction: column;
  max-height: 85vh;
  background: rgba(255, 255, 255, 0.75);
  backdrop-filter: blur(28px) saturate(180%);
  -webkit-backdrop-filter: blur(28px) saturate(180%);
  border: 1px solid rgba(255, 255, 255, 0.5);
  border-radius: 32px;
  padding: 0;
  width: 90%;
  max-width: 380px;
  box-shadow:
    0 32px 64px rgba(0, 0, 0, 0.15),
    0 0 0 1px rgba(255, 255, 255, 0.3) inset;
  overflow: hidden;
  animation: wm-pop 0.4s cubic-bezier(0.16, 1, 0.3, 1) forwards;
}

.wm-body {
  overflow-y: auto;
  overflow-x: hidden;
  flex: 1 1 auto;
  padding: 4px 20px 16px;
  display: flex;
  flex-direction: column;
  gap: 14px;
}

@keyframes wm-pop {
  0% {
    transform: scale(0.95) translateY(10px);
    opacity: 0;
  }
  100% {
    transform: scale(1) translateY(0);
    opacity: 1;
  }
}

.wm-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 18px 20px 8px;
  flex-shrink: 0;

  .wm-title {
    font-size: 18px;
    font-weight: 800;
    color: var(--color-text, #1a1a1a);
    letter-spacing: -0.02em;
    display: flex;
    align-items: center;
    gap: 8px;

    .wm-title__icon {
      color: var(--color-text-secondary, #666);
    }
  }
}

.wm-header__actions {
  display: flex;
  align-items: center;
  gap: 6px;
}

.wm-icon-btn {
  background: rgba(0, 0, 0, 0.05);
  border: none;
  width: 32px;
  height: 32px;
  display: flex;
  align-items: center;
  justify-content: center;
  color: var(--color-text-secondary, #666);
  cursor: pointer;
  border-radius: 50%;
  transition: background 0.2s ease, transform 0.2s ease;

  &:hover:not(:disabled) {
    background: rgba(0, 0, 0, 0.1);
  }

  &:disabled {
    opacity: 0.5;
    cursor: not-allowed;
  }

  &.is-spinning svg {
    animation: spin 1s linear infinite;
  }
}

// ===== 堆疊式雙列卡片 =====
.wm-stack {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.wm-row {
  all: unset;
  box-sizing: border-box;
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 14px 14px;
  border-radius: 18px;
  cursor: pointer;
  text-align: left;
  border: 1.5px solid transparent;
  transition: background 0.2s ease, border-color 0.2s ease, transform 0.15s ease;

  &--user {
    background: linear-gradient(135deg, #f0f9ff 0%, #ffffff 100%);
    border-color: rgba(186, 230, 253, 0.5);
    color: #1e3a8a;

    .wm-row__icon { color: #3b82f6; }
  }

  &--char {
    background: linear-gradient(135deg, #fdf2f8 0%, #ffffff 100%);
    border-color: rgba(251, 207, 232, 0.5);
    color: #831843;

    .wm-row__icon { color: #ec4899; }
  }

  &:hover {
    border-color: var(--color-primary, #7dd3a8);
    transform: translateY(-1px);

    .wm-row__chevron {
      opacity: 1;
      transform: translateX(2px);
    }
  }
}

.wm-row__icon {
  flex-shrink: 0;
  width: 36px;
  height: 36px;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 10px;
  background: rgba(255, 255, 255, 0.7);
  box-shadow: 0 2px 6px rgba(0, 0, 0, 0.04);
}

.wm-row__avatar {
  flex-shrink: 0;
  width: 36px;
  height: 36px;
  border-radius: 10px;
  object-fit: cover;
  box-shadow: 0 2px 6px rgba(0, 0, 0, 0.05);
}

.wm-row__main {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.wm-row__title {
  font-size: 14px;
  font-weight: 700;
  display: flex;
  align-items: center;
  gap: 4px;
  flex-wrap: wrap;

  &--empty {
    opacity: 0.7;
  }
}

.wm-row__loc {
  font-weight: 700;
}

.wm-row__time {
  font-size: 12px;
  opacity: 0.7;
  font-weight: 600;
}

.wm-row__ip-badge {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  font-size: 10px;
  font-weight: 700;
  padding: 1px 6px;
  border-radius: 999px;
  background: rgba(0, 0, 0, 0.08);
  opacity: 0.8;
  margin-left: 4px;
}

.wm-row__sub {
  font-size: 12px;
  font-weight: 600;
  opacity: 0.85;

  b {
    font-size: 16px;
    font-weight: 800;
    margin-right: 4px;
  }

  &--cta {
    color: var(--color-primary, #5b8def);
    opacity: 1;
  }
}

.wm-row__chevron {
  flex-shrink: 0;
  opacity: 0.4;
  transition: opacity 0.2s ease, transform 0.2s ease;
}

// ===== 時差摘要 =====
.wm-timediff {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 8px 12px;
  border-radius: 12px;
  background: color-mix(in srgb, var(--color-primary, #5b8def) 8%, transparent);
  color: var(--color-text-secondary, #555);
  font-size: 12px;
  font-weight: 600;
}

// ===== 共用 section =====
.wm-section {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.wm-section__label {
  font-size: 12px;
  font-weight: 700;
  color: var(--color-text-secondary, #888);
}

// ===== 對象選擇 chip =====
.wm-target-chips {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 6px;
}

.wm-chip {
  border: 1px solid var(--color-border, rgba(0, 0, 0, 0.08));
  background: rgba(255, 255, 255, 0.72);
  color: var(--color-text-secondary, #666);
  border-radius: 12px;
  padding: 8px 10px;
  font-size: 12px;
  font-weight: 700;
  cursor: pointer;
  transition: all 0.2s ease;

  &.is-active {
    color: var(--color-primary, #5b8def);
    border-color: color-mix(in srgb, var(--color-primary, #5b8def) 50%, transparent);
    background: color-mix(in srgb, var(--color-primary, #5b8def) 10%, white);
  }

  &.is-disabled,
  &:disabled {
    opacity: 0.4;
    cursor: not-allowed;
  }
}

// ===== 預覽 =====
.wm-preview-wrap {
  gap: 6px;
}

.wm-preview-toggle {
  all: unset;
  cursor: pointer;
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 12px;
  font-weight: 700;
  color: var(--color-text-secondary, #666);
  padding: 4px 0;

  &:disabled {
    opacity: 0.4;
    cursor: not-allowed;
  }

  &:hover:not(:disabled) {
    color: var(--color-primary, #5b8def);
  }
}

.wm-preview {
  margin: 0;
  padding: 10px 12px;
  border-radius: 10px;
  background: rgba(0, 0, 0, 0.04);
  font-family: ui-monospace, "SFMono-Regular", "Menlo", "Consolas", monospace;
  font-size: 11px;
  line-height: 1.55;
  color: var(--color-text-secondary, #444);
  white-space: pre-wrap;
  word-break: break-word;
  max-height: 180px;
  overflow-y: auto;
}

// ===== keep-in-this-chat toggle =====
.wm-keep-toggle {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  padding: 10px 12px;
  border-radius: 12px;
  background: rgba(0, 0, 0, 0.03);
  cursor: pointer;

  input[type="checkbox"] {
    margin-top: 2px;
    width: 16px;
    height: 16px;
    flex-shrink: 0;
    accent-color: var(--color-primary, #5b8def);
    cursor: pointer;
  }
}

.wm-keep-toggle__main {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}

.wm-keep-toggle__title {
  font-size: 13px;
  font-weight: 700;
  color: var(--color-text, #222);
}

.wm-keep-toggle__hint {
  font-size: 11px;
  color: var(--color-text-secondary, #777);
  line-height: 1.4;
}

// ===== 底部按鈕 =====
.wm-footer {
  display: flex;
  gap: 12px;
  padding: 14px 20px 18px;
  flex-shrink: 0;
  background: linear-gradient(to top, rgba(255, 255, 255, 0.9) 80%, transparent);

  .wm-footer__btn {
    flex: 1;
  }
}

@keyframes spin {
  to {
    transform: rotate(360deg);
  }
}

// ===== 城市選擇 bottom sheet（覆蓋於 .wm-panel 內） =====
.wm-city-sheet {
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  background: rgba(255, 255, 255, 0.96);
  backdrop-filter: blur(28px) saturate(180%);
  -webkit-backdrop-filter: blur(28px) saturate(180%);
  z-index: 2;
  border-radius: inherit;
}

.wm-city-sheet__header {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 16px 16px 10px;
  flex-shrink: 0;
  border-bottom: 1px solid rgba(0, 0, 0, 0.05);
}

.wm-city-sheet__title {
  flex: 1;
  font-size: 15px;
  font-weight: 700;
  color: var(--color-text, #1a1a1a);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.wm-city-sheet__clear {
  background: transparent;
  border: none;
  color: var(--color-text-secondary, #666);
  font-size: 12px;
  font-weight: 700;
  cursor: pointer;
  padding: 4px 8px;
  border-radius: 8px;

  &:hover {
    color: var(--color-primary, #5b8def);
    background: rgba(0, 0, 0, 0.04);
  }
}

.wm-city-sheet__body {
  flex: 1;
  overflow-y: auto;
  padding: 12px 16px 18px;
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.wm-city-sheet__search {
  display: flex;
  align-items: center;
  gap: 8px;

  &.is-disabled {
    opacity: 0.55;
    cursor: not-allowed;
  }
  padding: 10px 12px;
  border-radius: 12px;
  background: rgba(0, 0, 0, 0.04);
  color: var(--color-text-secondary, #666);
}

.wm-city-sheet__search-input {
  flex: 1;
  border: none;
  background: transparent;
  outline: none;
  font-size: 14px;
  color: var(--color-text, #222);

  &::placeholder {
    color: var(--color-text-secondary, #999);
  }
}

.wm-city-sheet__section {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.wm-city-sheet__section-title {
  font-size: 12px;
  font-weight: 700;
  color: var(--color-text-secondary, #888);
  display: flex;
  align-items: center;
  gap: 6px;
}

.wm-city-sheet__tag {
  font-size: 10px;
}

.wm-city-sheet__list {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.wm-city-sheet__item {
  all: unset;
  cursor: pointer;
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 10px 12px;
  border-radius: 10px;
  font-size: 13px;
  color: var(--color-text, #333);
  transition: background 0.2s ease;

  &:hover {
    background: rgba(0, 0, 0, 0.04);
  }
}

.wm-city-sheet__item-name {
  font-weight: 600;
  flex: 1;
  min-width: 0;
}

.wm-city-sheet__item-region {
  font-weight: 500;
  opacity: 0.8;
}

.wm-city-sheet__item-country {
  font-size: 11px;
  opacity: 0.6;
  font-weight: 600;
}

.wm-city-sheet__city-country {
  font-size: 11px;
  opacity: 0.6;
  font-weight: 500;
  margin-left: 2px;
}

.wm-city-sheet__chip-missing {
  font-size: 10px;
  margin-left: 4px;
  opacity: 0.65;
  color: var(--color-warning, #d97706);
}

.wm-city-sheet__empty {
  padding: 20px 0;
  text-align: center;
  font-size: 13px;
  color: var(--color-text-secondary, #999);
}

.wm-city-sheet__chips {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.wm-city-sheet__chip {
  font-size: 12px;
}

.wm-city-sheet__select {
  width: 100%;
}

.wm-city-sheet__grid {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  max-height: 220px;
  overflow-y: auto;
  padding: 4px 0;
}

.wm-city-sheet__city {
  font-size: 12px;
}

// sheet 動畫
.wm-sheet-enter-active,
.wm-sheet-leave-active {
  transition: transform 0.28s cubic-bezier(0.16, 1, 0.3, 1), opacity 0.2s ease;
}
.wm-sheet-enter-from,
.wm-sheet-leave-to {
  transform: translateY(20px);
  opacity: 0;
}

// ===== 夜晚模式覆蓋（天氣與位置面板） =====
// body.is-night-mode 由 theme store 同步切換；保持 SCSS 巢狀讓 Vue scoped
// 自動把 data-v 附在內層 .wm-* 上，不會誤傷其他元件。
body.is-night-mode {
  .wm-panel {
    background: rgba(28, 32, 50, 0.85);
    color: var(--color-text, #eaeaea);
  }

  .wm-icon-btn {
    background: rgba(255, 255, 255, 0.06);
    color: var(--color-text-secondary, #b0b0c0);

    &:hover:not(:disabled) {
      background: rgba(255, 255, 255, 0.12);
    }
  }

  .wm-row {
    &--user {
      background: linear-gradient(135deg, #1e2a4a 0%, #16213e 100%);
      border-color: rgba(96, 140, 200, 0.25);
      color: #cfe0ff;

      .wm-row__icon {
        color: #7aa9ff;
        background: rgba(255, 255, 255, 0.06);
      }
    }

    &--char {
      background: linear-gradient(135deg, #3a1d2e 0%, #2a1626 100%);
      border-color: rgba(220, 130, 170, 0.25);
      color: #ffd1e3;

      .wm-row__icon {
        color: #ec99c0;
        background: rgba(255, 255, 255, 0.06);
      }
    }

    &:hover {
      border-color: var(--color-primary, #7dd3a8);
    }
  }

  .wm-row__avatar {
    background: rgba(255, 255, 255, 0.06);
  }

  .wm-row__ip-badge {
    background: rgba(255, 255, 255, 0.12);
  }

  .wm-row__sub--cta {
    color: var(--color-primary, #7dd3a8);
  }

  .wm-timediff {
    background: color-mix(in srgb, var(--color-primary, #7dd3a8) 14%, transparent);
    color: var(--color-text-secondary, #b0b0c0);
  }

  .wm-section__label {
    color: var(--color-text-secondary, #a0a0b8);
  }

  .wm-chip {
    background: rgba(255, 255, 255, 0.04);
    border-color: rgba(255, 255, 255, 0.08);
    color: var(--color-text-secondary, #b0b0c0);

    &.is-active {
      border-color: color-mix(in srgb, var(--color-primary, #7dd3a8) 60%, transparent);
      background: color-mix(in srgb, var(--color-primary, #7dd3a8) 18%, transparent);
      color: var(--color-text, #eaeaea);
    }
  }

  .wm-preview-toggle {
    color: var(--color-text-secondary, #b0b0c0);
  }

  .wm-preview {
    background: rgba(255, 255, 255, 0.04);
    color: var(--color-text-secondary, #c0c0d0);
  }

  .wm-keep-toggle {
    background: rgba(255, 255, 255, 0.04);
  }

  .wm-keep-toggle__title {
    color: var(--color-text, #eaeaea);
  }

  .wm-keep-toggle__hint {
    color: var(--color-text-secondary, #a0a0b8);
  }

  .wm-footer {
    background: linear-gradient(to top, rgba(22, 33, 62, 0.9) 80%, transparent);
  }

  .wm-city-sheet {
    background: rgba(22, 28, 48, 0.96);
  }

  .wm-city-sheet__header {
    border-bottom-color: rgba(255, 255, 255, 0.06);
  }

  .wm-city-sheet__title {
    color: var(--color-text, #eaeaea);
  }

  .wm-city-sheet__clear {
    color: var(--color-text-secondary, #b0b0c0);

    &:hover {
      background: rgba(255, 255, 255, 0.06);
    }
  }

  .wm-city-sheet__search {
    background: rgba(255, 255, 255, 0.05);
    color: var(--color-text-secondary, #b0b0c0);
  }

  .wm-city-sheet__search-input {
    color: var(--color-text, #eaeaea);

    &::placeholder {
      color: var(--color-text-secondary, #707080);
    }
  }

  .wm-city-sheet__section-title {
    color: var(--color-text-secondary, #a0a0b8);
  }

  .wm-city-sheet__item {
    color: var(--color-text, #d8d8e8);

    &:hover {
      background: rgba(255, 255, 255, 0.05);
    }
  }

  .wm-city-sheet__empty {
    color: var(--color-text-secondary, #808090);
  }

  // ===== PrimeVue 元件夜間覆蓋（穿透 scoped） =====
  // PvButton：.wm-city-sheet__chip / .wm-city-sheet__city / .wm-target chip
  :deep(.p-button.wm-city-sheet__chip),
  :deep(.p-button.wm-city-sheet__city) {
    background: rgba(255, 255, 255, 0.06);
    border-color: rgba(255, 255, 255, 0.1);
    color: var(--color-text, #eaeaea);

    &:not(:disabled):hover {
      background: rgba(255, 255, 255, 0.12);
      border-color: color-mix(
        in srgb,
        var(--color-primary, #7dd3a8) 50%,
        transparent
      );
      color: var(--color-text, #eaeaea);
    }

    &:disabled {
      background: rgba(255, 255, 255, 0.03);
      color: var(--color-text-secondary, #707080);
    }
  }

  // PvSelect：.wm-city-sheet__select
  :deep(.p-select.wm-city-sheet__select) {
    background: rgba(255, 255, 255, 0.05);
    border-color: rgba(255, 255, 255, 0.12);
    color: var(--color-text, #eaeaea);

    .p-select-label {
      color: var(--color-text, #eaeaea);
    }

    .p-select-label.p-placeholder {
      color: var(--color-text-secondary, #808090);
    }

    .p-select-dropdown {
      color: var(--color-text-secondary, #b0b0c0);
    }

    &:not(.p-disabled):hover {
      border-color: color-mix(
        in srgb,
        var(--color-primary, #7dd3a8) 60%,
        transparent
      );
    }

    &.p-focus,
    &:not(.p-disabled).p-focus {
      border-color: var(--color-primary, #7dd3a8);
      box-shadow: 0 0 0 2px
        color-mix(in srgb, var(--color-primary, #7dd3a8) 30%, transparent);
    }
  }
}

// PvSelect 的 overlay 是 Teleport 到 body 的，無法被 scoped data-v 命中，
// 必須走全域 selector。用 :global 包起來避免被 scoped 機制改寫。
:global(body.is-night-mode .p-select-overlay) {
  background: rgba(22, 28, 48, 0.98);
  border-color: rgba(255, 255, 255, 0.1);
  color: var(--color-text, #eaeaea);
  box-shadow: 0 12px 32px rgba(0, 0, 0, 0.4);
}

:global(body.is-night-mode .p-select-overlay .p-select-list-container) {
  background: transparent;
}

:global(body.is-night-mode .p-select-option) {
  color: var(--color-text, #d8d8e8);

  &:hover {
    background: rgba(255, 255, 255, 0.06);
  }

  &.p-select-option-selected {
    background: color-mix(in srgb, var(--color-primary, #7dd3a8) 22%, transparent);
    color: var(--color-text, #eaeaea);
  }
}

:global(body.is-night-mode .p-select-filter) {
  background: rgba(255, 255, 255, 0.05);
  border-color: rgba(255, 255, 255, 0.1);
  color: var(--color-text, #eaeaea);

  &::placeholder {
    color: var(--color-text-secondary, #707080);
  }
}

// fade 過渡
.fade-enter-active,
.fade-leave-active {
  transition: opacity 0.2s ease;
}
.fade-enter-from,
.fade-leave-to {
  opacity: 0;
}

// ===== 聊天檔案面板 =====
.chat-files-overlay {
  position: fixed;
  inset: 0;
  background: rgba(0, 0, 0, 0.4);
  z-index: 1000;
  display: flex;
  align-items: flex-end;
}

.chat-files-panel {
  width: 100%;
  max-height: 70vh;
  background: var(--color-surface, #fff);
  border-radius: 16px 16px 0 0;
  display: flex;
  flex-direction: column;
  overflow: hidden;
}

.chat-files-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 16px 16px 12px;
  border-bottom: 1px solid var(--color-border, rgba(0, 0, 0, 0.08));
  flex-shrink: 0;
}

.chat-files-title {
  font-size: 16px;
  font-weight: 600;
  color: var(--color-text, #333);
}

.chat-files-header-actions {
  display: flex;
  align-items: center;
  gap: 8px;
}

.chat-files-action-btn {
  padding: 5px 12px;
  border-radius: 16px;
  border: 1px solid var(--color-border, rgba(0,0,0,0.15));
  background: transparent;
  color: var(--color-text, #333);
  font-size: 13px;
  cursor: pointer;
  transition: background 0.15s;

  &:hover {
    background: var(--color-hover, rgba(0,0,0,0.06));
  }

  &.danger {
    // 對齊主題色族 → --color-error
    color: var(--color-error, #e53935);
    border-color: color-mix(in srgb, var(--color-error) 30%, transparent);

    &:hover:not(:disabled) {
      background: color-mix(in srgb, var(--color-error) 8%, transparent);
    }

    &:disabled {
      opacity: 0.4;
      cursor: not-allowed;
    }
  }
}

.chat-files-new-btn {
  display: flex;
  align-items: center;
  gap: 4px;
  padding: 6px 12px;
  border-radius: 20px;
  background: var(--color-primary, #7dd3a8);
  color: #fff;
  font-size: 13px;
  font-weight: 500;
  border: none;
  cursor: pointer;
}

/* ── 分類標題 ── */
.chat-category-header {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 6px 16px 4px;
  cursor: pointer;
  user-select: none;

  &:hover {
    background: var(--color-hover, rgba(0,0,0,0.03));
  }
}

.chat-category-arrow {
  color: var(--color-text-secondary, #999);
  transition: transform 0.2s;
  flex-shrink: 0;

  &.collapsed {
    transform: rotate(-90deg);
  }
}

.chat-category-label {
  font-size: 12px;
  font-weight: 600;
  color: var(--color-text-secondary, #999);
  text-transform: uppercase;
  letter-spacing: 0.04em;
  flex: 1;
}

.chat-category-count {
  font-size: 11px;
  color: var(--color-text-secondary, #bbb);
  background: var(--color-hover, rgba(0,0,0,0.06));
  border-radius: 10px;
  padding: 1px 7px;
}

.chat-category-select-all {
  display: flex;
  align-items: center;
  gap: 4px;
  font-size: 12px;
  color: var(--color-text-secondary, #999);
  cursor: pointer;
  margin-left: 4px;

  input[type="checkbox"] {
    cursor: pointer;
  }
}

.chat-files-list {
  overflow-y: auto;
  flex: 1;
  padding: 8px 0;
}

.chat-file-item {
  display: flex;
  align-items: center;
  padding: 12px 16px;
  gap: 8px;
  cursor: pointer;
  transition: background 0.15s;

  &:hover {
    background: var(--color-hover, rgba(0, 0, 0, 0.04));
  }

  &.active {
    background: var(--color-primary-light, rgba(125, 211, 168, 0.12));

    .chat-file-name {
      color: var(--color-primary, #7dd3a8);
      font-weight: 600;
    }
  }

  &.select-mode {
    padding-left: 12px;
  }

  &.selected {
    background: rgba(125, 211, 168, 0.15);
  }
}

.chat-file-checkbox {
  display: flex;
  align-items: center;
  flex-shrink: 0;
  cursor: pointer;

  input[type="checkbox"] {
    width: 16px;
    height: 16px;
    cursor: pointer;
    accent-color: var(--color-primary, #7dd3a8);
  }
}

.chat-file-info {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.chat-file-name {
  font-size: 14px;
  color: var(--color-text, #333);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.chat-file-meta {
  font-size: 12px;
  color: var(--color-text-secondary, #999);
}

.chat-file-rename-input {
  width: 100%;
  font-size: 14px;
  padding: 4px 8px;
  border: 1px solid var(--color-primary, #7dd3a8);
  border-radius: 6px;
  background: var(--color-surface, #fff);
  color: var(--color-text, #333);
  outline: none;
}

.chat-file-actions {
  display: flex;
  gap: 4px;
  flex-shrink: 0;
}

.chat-file-btn {
  width: 28px;
  height: 28px;
  border-radius: 6px;
  border: none;
  background: transparent;
  color: var(--color-text-secondary, #999);
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  transition:
    background 0.15s,
    color 0.15s;

  &:hover {
    background: var(--color-hover, rgba(0, 0, 0, 0.06));
    color: var(--color-text, #333);
  }

  &.danger:hover {
    // 對齊主題色族 → --color-error
    background: color-mix(in srgb, var(--color-error) 10%, transparent);
    color: var(--color-error, #e53e3e);
  }

  &.pinned {
    color: var(--color-primary, #7dd3a8);
  }
}

// 新建聊天確認彈窗
.new-chat-confirm-overlay {
  position: fixed;
  inset: 0;
  background: rgba(0, 0, 0, 0.5);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 1010;
  padding: 20px;
}

.new-chat-confirm-modal {
  background: var(--color-surface, #fff);
  border-radius: 16px;
  padding: 24px;
  width: min(360px, 90vw);
  display: flex;
  flex-direction: column;
  gap: 12px;

  h3 {
    font-size: 16px;
    font-weight: 600;
    color: var(--color-text, #333);
    margin: 0;
  }

  p {
    font-size: 14px;
    color: var(--color-text-secondary, #666);
    margin: 0;
  }

  .branch-memory-option {
    display: flex;
    align-items: center;
    gap: 8px;
    font-size: 13px;
    color: var(--color-text, #333);
    cursor: pointer;

    input[type="checkbox"] {
      width: 16px;
      height: 16px;
      accent-color: var(--color-primary, #7dd3a8);
      cursor: pointer;
    }
  }

  .branch-affinity-section {
    display: flex;
    flex-direction: column;
    gap: 8px;
    padding: 12px;
    border: 1px solid var(--color-border, rgba(0, 0, 0, 0.08));
    border-radius: 10px;
    background: var(--color-surface-hover, rgba(0, 0, 0, 0.02));
  }

  .branch-affinity-title {
    font-size: 13px;
    font-weight: 600;
    color: var(--color-text, #333);
  }

  .branch-affinity-option {
    display: flex;
    align-items: flex-start;
    gap: 10px;
    cursor: pointer;
    padding: 4px 0;

    input[type="radio"] {
      width: 16px;
      height: 16px;
      margin-top: 2px;
      accent-color: var(--color-primary, #7dd3a8);
      cursor: pointer;
      flex-shrink: 0;
    }
  }

  .branch-affinity-info {
    display: flex;
    flex-direction: column;
    gap: 2px;
    flex: 1;
  }

  .branch-affinity-label {
    font-size: 13px;
    font-weight: 500;
    color: var(--color-text, #333);
  }

  .branch-affinity-desc {
    font-size: 11px;
    color: var(--color-text-secondary, #888);
    line-height: 1.4;
  }

  .branch-affinity-greeting-select {
    width: 100%;
    padding: 6px 8px;
    border-radius: 6px;
    border: 1px solid var(--color-border, rgba(0, 0, 0, 0.15));
    background: var(--color-surface, #fff);
    font-size: 13px;
    color: var(--color-text, #333);
    cursor: pointer;
    margin-top: 2px;
  }
}

// 開場白選擇列表
.greeting-select-list {
  display: flex;
  flex-direction: column;
  gap: 6px;
  max-height: 200px;
  overflow-y: auto;

  .greeting-select-label {
    font-size: 13px;
    font-weight: 500;
    color: var(--color-text, #333);
    margin-bottom: 2px;
  }
}

// 開啟新對話：模式選擇列表
.new-conv-mode-list {
  display: flex;
  flex-direction: column;
  gap: 6px;
  margin-bottom: 4px;
}

.new-conv-mode-option {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  padding: 10px;
  border-radius: 8px;
  border: 1px solid var(--color-border, rgba(0, 0, 0, 0.1));
  cursor: pointer;
  transition: all 0.15s ease;

  &:hover {
    background: var(--color-surface-hover, rgba(0, 0, 0, 0.03));
  }

  &.selected {
    border-color: var(--color-primary, #7dd3a8);
    background: var(--color-primary-light, rgba(125, 211, 168, 0.08));
  }
}

.greeting-option {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  padding: 8px 10px;
  border-radius: 8px;
  border: 1px solid var(--color-border, rgba(0, 0, 0, 0.1));
  cursor: pointer;
  transition: all 0.15s ease;

  &:hover {
    background: var(--color-surface-hover, rgba(0, 0, 0, 0.03));
  }

  &.selected {
    border-color: var(--color-primary, #7dd3a8);
    background: var(--color-primary-light, rgba(125, 211, 168, 0.08));
  }
}

.greeting-radio {
  width: 16px;
  height: 16px;
  min-width: 16px;
  border-radius: 50%;
  border: 2px solid var(--color-border, rgba(0, 0, 0, 0.2));
  display: flex;
  align-items: center;
  justify-content: center;
  margin-top: 2px;

  .selected & {
    border-color: var(--color-primary, #7dd3a8);
  }
}

.greeting-radio-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: var(--color-primary, #7dd3a8);
}

.greeting-option-content {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}

.greeting-option-label {
  font-size: 13px;
  font-weight: 500;
  color: var(--color-text, #333);
}

.greeting-option-preview {
  font-size: 11px;
  color: var(--color-text-secondary, #999);
  line-height: 1.4;
  overflow: hidden;
  text-overflow: ellipsis;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
}

.new-chat-confirm-actions {
  display: flex;
  gap: 8px;
  justify-content: flex-end;
  flex-wrap: wrap;
  margin-top: 4px;

  .btn-cancel {
    padding: 8px 14px;
    border-radius: 8px;
    border: 1px solid var(--color-border, rgba(0, 0, 0, 0.12));
    background: transparent;
    color: var(--color-text-secondary, #666);
    font-size: 13px;
    cursor: pointer;
  }

  .btn-secondary {
    padding: 8px 14px;
    border-radius: 8px;
    border: 1px solid var(--color-primary, #7dd3a8);
    background: transparent;
    color: var(--color-primary, #7dd3a8);
    font-size: 13px;
    cursor: pointer;
  }

  .btn-confirm {
    padding: 8px 14px;
    border-radius: 8px;
    border: none;
    background: var(--color-primary, #7dd3a8);
    color: #fff;
    font-size: 13px;
    cursor: pointer;
  }
}

// slide-up transition
.slide-up-enter-active,
.slide-up-leave-active {
  transition: transform 0.25s ease;

  .chat-files-panel {
    transition: transform 0.25s ease;
  }
}

.slide-up-enter-from,
.slide-up-leave-to {
  .chat-files-panel {
    transform: translateY(100%);
  }
}
</style>

<style lang="scss" scoped>
/* NovelAI 設定 Modal 樣式 */
.novelai-settings-modal {
  background: var(--color-surface, #fff);
  border-radius: 16px;
  width: 100%;
  max-width: 480px;
  max-height: 85vh;
  overflow: hidden;
  display: flex;
  flex-direction: column;

  .modal-header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    padding: 16px 20px;
    border-bottom: 1px solid var(--color-border, #e2e8f0);

    h3 {
      margin: 0;
      font-size: 17px;
      font-weight: 600;
      color: var(--color-text, #333);
      display: flex;
      align-items: center;
      gap: 8px;

      .title-icon {
        width: 22px;
        height: 22px;
        color: var(--color-primary, #7dd3a8);
      }
    }

    .close-btn {
      width: 32px;
      height: 32px;
      display: flex;
      align-items: center;
      justify-content: center;
      background: none;
      border: none;
      border-radius: 50%;
      cursor: pointer;
      color: var(--color-text-muted, #999);

      svg {
        width: 20px;
        height: 20px;
      }

      &:hover {
        background: var(--color-background, #f5f5f5);
      }
    }
  }

  .modal-body {
    flex: 1;
    overflow-y: auto;
    padding: 16px 20px;
    display: flex;
    flex-direction: column;
    gap: 16px;
  }

  .setting-row {
    display: flex;
    justify-content: space-between;
    align-items: center;
    padding: 12px 0;
    border-bottom: 1px solid var(--color-border, #e2e8f0);
  }

  .setting-group {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  .setting-label {
    font-size: 14px;
    font-weight: 500;
    color: var(--color-text, #333);
    display: flex;
    flex-direction: column;
    gap: 2px;
  }

  .setting-hint {
    font-size: 12px;
    color: var(--color-text-secondary, #999);
    font-weight: 400;
  }

  .setting-input.masked {
    -webkit-text-security: disc;
  }

  .setting-input,
  .setting-select {
    padding: 10px 12px;
    border: 1px solid var(--color-border, #e2e8f0);
    border-radius: 8px;
    font-size: 14px;
    background: var(--color-background, #f8f9fa);
    color: var(--color-text, #333);
    outline: none;
    transition: border-color 0.2s;

    &:focus {
      border-color: var(--color-primary, #7dd3a8);
    }
  }

  .setting-textarea {
    padding: 10px 12px;
    border: 1px solid var(--color-border, #e2e8f0);
    border-radius: 8px;
    font-size: 13px;
    background: var(--color-background, #f8f9fa);
    color: var(--color-text, #333);
    outline: none;
    resize: vertical;
    min-height: 60px;
    font-family: inherit;

    &:focus {
      border-color: var(--color-primary, #7dd3a8);
    }
  }

  .setting-range {
    width: 100%;
    height: 6px;
    border-radius: 3px;
    background: var(--color-border, #e2e8f0);
    outline: none;
    -webkit-appearance: none;

    &::-webkit-slider-thumb {
      -webkit-appearance: none;
      width: 18px;
      height: 18px;
      border-radius: 50%;
      background: var(--color-primary, #7dd3a8);
      cursor: pointer;
    }
  }

  .setting-divider {
    font-size: 12px;
    font-weight: 600;
    color: var(--color-text-muted, #aaa);
    text-transform: uppercase;
    letter-spacing: 0.08em;
    padding: 4px 0 2px;
    border-bottom: 1px solid var(--color-border, #e2e8f0);
  }

  .size-presets {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
  }

  .size-preset-btn {
    padding: 8px 12px;
    border: 1px solid var(--color-border, #e2e8f0);
    border-radius: 8px;
    font-size: 12px;
    background: var(--color-background, #f8f9fa);
    color: var(--color-text-secondary, #666);
    cursor: pointer;
    transition: all 0.2s;

    &:hover {
      border-color: var(--color-primary, #7dd3a8);
    }

    &.active {
      background: var(--color-primary, #7dd3a8);
      border-color: var(--color-primary, #7dd3a8);
      color: #fff;
    }
  }

  .toggle-switch {
    position: relative;
    width: 44px;
    height: 24px;

    input {
      opacity: 0;
      width: 0;
      height: 0;
    }

    .toggle-slider {
      position: absolute;
      cursor: pointer;
      inset: 0;
      background: var(--color-border, #ccc);
      border-radius: 24px;
      transition: 0.3s;

      &::before {
        content: "";
        position: absolute;
        height: 18px;
        width: 18px;
        left: 3px;
        bottom: 3px;
        background: white;
        border-radius: 50%;
        transition: 0.3s;
      }
    }

    input:checked + .toggle-slider {
      background: var(--color-primary, #7dd3a8);
    }

    input:checked + .toggle-slider::before {
      transform: translateX(20px);
    }
  }

  .nai-model-row {
    display: flex;
    gap: 8px;
    align-items: stretch;

    .setting-input {
      flex: 1;
      min-width: 0;
    }
  }

  .nai-fetch-models-btn {
    flex-shrink: 0;
    padding: 0 14px;
    border-radius: 12px;
    border: 1px solid var(--color-border, #e2e8f0);
    background: var(--color-background, #f8f9fa);
    color: var(--color-text-secondary, #666);
    font-size: 13px;
    cursor: pointer;

    &:disabled {
      opacity: 0.6;
      cursor: default;
    }

    &:active:not(:disabled) {
      transform: scale(0.96);
    }
  }

  .modal-footer {
    display: flex;
    gap: 12px;
    padding: 16px 20px;
    justify-content: flex-end;
    border-top: 1px solid var(--color-border, #e2e8f0);

    &.nai-footer {
      justify-content: space-between;
      align-items: center;
    }

    .footer-left {
      display: flex;
      gap: 8px;
      align-items: center;
    }

    .footer-right {
      display: flex;
      gap: 12px;
      align-items: center;
    }

    .btn-icon-text {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      padding: 6px 12px;
      border-radius: 16px;
      border: 1px solid var(--color-border, #e2e8f0);
      background: var(--color-background, #f8f9fa);
      color: var(--color-text-secondary, #666);
      font-size: 12px;
      cursor: pointer;
      transition: all 0.2s;

      svg {
        width: 14px;
        height: 14px;
        flex-shrink: 0;
      }

      &:hover {
        border-color: var(--color-primary, #7dd3a8);
        color: var(--color-primary, #7dd3a8);
      }

      &:active {
        transform: scale(0.96);
      }
    }

    .btn-cancel,
    .btn-confirm {
      padding: 10px 24px;
      border-radius: 20px;
      font-size: 14px;
      font-weight: 500;
      cursor: pointer;
      transition: all 0.2s;
    }

    .btn-cancel {
      background: var(--color-background, #f5f5f5);
      border: 1px solid var(--color-border, #e2e8f0);
      color: var(--color-text-secondary, #666);

      &:hover {
        background: #eee;
      }
    }

    .btn-confirm {
      background: var(--color-primary, #7dd3a8);
      border: none;
      color: white;

      &:hover {
        filter: brightness(1.05);
        transform: translateY(-1px);
      }
    }
  }
}

// ===== 平板適配（iPad / Android Tablet） =====
@media (min-width: 768px) {
  // 輸入區在寬螢幕上增加觸控區域和間距
  .input-area {
    padding: 12px 24px;
    padding-bottom: calc(12px + var(--safe-bottom));
    padding-left: calc(24px + var(--safe-left));
    padding-right: calc(24px + var(--safe-right));
  }

  .input-container {
    gap: 12px;
  }

  // 發送按鈕在平板上加大觸控區域
  .send-btn {
    width: 44px;
    height: 44px;
    min-width: 44px;
    min-height: 44px;

    svg {
      width: 24px;
      height: 24px;
    }
  }

  // 所有輸入區按鈕加大觸控區域（符合 Apple HIG 44pt 最小觸控目標）
  .input-btn {
    width: 44px;
    height: 44px;
    min-width: 44px;
    min-height: 44px;

    svg {
      width: 24px;
      height: 24px;
    }
  }

  // 輸入框加大
  .message-input {
    min-height: 44px;
    font-size: 16px; // 防止 iOS Safari 自動縮放
    padding: 11px 68px 11px 18px;
  }

  // 表情按鈕位置微調
  .emoji-btn-inner {
    width: 32px;
    height: 32px;
    right: 10px;
  }

  .expand-btn-inner {
    right: 42px;
    width: 32px;
    height: 32px;
  }

  // 更多功能面板在平板上可以顯示更多列
  .features-grid {
    grid-template-columns: repeat(5, 1fr);
  }

}

// ===== 封鎖系統樣式 =====

.friend-request-btn {
  padding: 10px 24px;
  border-radius: 20px;
  border: 1px solid rgba(255, 255, 255, 0.3);
  background: rgba(255, 255, 255, 0.1);
  color: white;
  font-size: 14px;
  cursor: pointer;
  transition: all 0.2s;
  &:hover {
    background: rgba(255, 255, 255, 0.2);
  }
}

.friend-request-dialog {
  background: var(--color-surface, #fff);
  border-radius: 16px;
  padding: 20px;
  width: 320px;
  max-width: 90vw;
}

.block-modal-overlay {
  position: fixed;
  inset: 0;
  z-index: 1000;
  display: flex;
  align-items: center;
  justify-content: center;
  background: rgba(0, 0, 0, 0.5);
}

.block-cancel-btn {
  padding: 8px 16px;
  border-radius: 8px;
  border: 1px solid var(--color-border);
  background: transparent;
  cursor: pointer;
}

.block-submit-btn {
  padding: 8px 16px;
  border-radius: 8px;
  border: none;
  background: var(--color-primary, #4a90e2);
  color: white;
  cursor: pointer;
  &:disabled {
    opacity: 0.5;
    cursor: not-allowed;
  }
}
</style>
