/** 他的日記：從聊天日記那張表讀住在小屋的那個人寫的，記住你看到哪一篇（不呼叫 AI、不改內容） */
import { computed, ref, watch, type Ref } from "vue";
import { pickLatestChatDiary } from "@/composables/useCharJournal";
import { db, DB_STORES, type DiaryEntry } from "@/db/database";
import { loadDiaryBook } from "@/services/diaryBook";
import { scheduleSelfHostedAutoSync } from "@/services/selfHostedSyncState";
import type { DiaryData } from "@/types/diary";
import type { DiaryBook } from "@/utils/diaryStyle";
import { hasUnread } from "./houseDiary";
import { loadHouseLifeState, saveHouseLifeState } from "./houseLife";

export function useHouseDiary(charId: Ref<string | null>) {
  /** 舊到新 */
  const pages = ref<DiaryData[]>([]);
  const book = ref<DiaryBook | null>(null);
  /** 每個角色看到哪一篇（那篇的時間） */
  const seen = ref<Record<string, number>>(loadHouseLifeState().diarySeen);
  const seenAt = computed(() => (charId.value && seen.value[charId.value]) || 0);
  const unread = computed(() => hasUnread(pages.value, seenAt.value));

  async function load() {
    const id = charId.value;
    if (!id) {
      pages.value = [];
      return;
    }
    try {
      await db.init();
      const got = pickLatestChatDiary(await db.getAll<DiaryEntry>(DB_STORES.DIARIES), id)?.pages ?? [];
      const cover = got.length ? await loadDiaryBook(id).catch(() => null) : null;
      if (charId.value !== id) return;
      pages.value = got;
      book.value = cover;
    } catch {
      // 讀不到就當成沒有，下次打開再試
    }
  }
  watch(charId, () => void load(), { immediate: true });

  function markSeen(at: number) {
    const id = charId.value;
    if (!id || at <= seenAt.value) return;
    const state = loadHouseLifeState();
    seen.value = { ...state.diarySeen, [id]: at };
    saveHouseLifeState({ ...state, diarySeen: seen.value });
  }

  async function toggleFavorite(id: string) {
    const entry = await db.get<DiaryEntry>(DB_STORES.DIARIES, id);
    if (!entry) return;
    const isFavorite = !entry.isFavorite;
    await db.put(DB_STORES.DIARIES, { ...entry, isFavorite, updatedAt: Date.now() });
    scheduleSelfHostedAutoSync();
    pages.value = pages.value.map((p) => (p.id === id ? { ...p, isFavorite } : p));
  }

  return { pages, book, seenAt, unread, load, markSeen, toggleFavorite };
}
