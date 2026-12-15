<template>
  <Teleport to="body">
    <Transition name="photo-preview-fade">
      <div
        v-if="isVisible"
        class="photo-preview-modal"
        @click="handleBackdropClick"
      >
        <div class="photo-preview-header">
          <button class="photo-preview-close" @click="close">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor">
              <path d="M18 6L6 18M6 6l12 12" stroke-width="2" />
            </svg>
          </button>
          <div class="photo-preview-actions">
            <button
              v-if="canRegenerate"
              class="photo-preview-regenerate"
              @click.stop="regeneratePhoto"
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor">
                <path
                  d="M17.65 6.35C16.2 4.9 14.21 4 12 4c-4.42 0-7.99 3.58-7.99 8s3.57 8 7.99 8c3.73 0 6.84-2.55 7.73-6h-2.08c-.82 2.33-3.04 4-5.65 4-3.31 0-6-2.69-6-6s2.69-6 6-6c1.66 0 3.14.69 4.22 1.78L13 11h7V4l-2.35 2.35z"
                  stroke-width="2"
                />
              </svg>
              <span>重生</span>
            </button>
            <button class="photo-preview-download" @click.stop="downloadPhoto">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor">
                <path
                  d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4M7 10l5 5 5-5M12 15V3"
                  stroke-width="2"
                />
              </svg>
              <span>下載</span>
            </button>
          </div>
        </div>

        <div class="photo-preview-content">
          <img
            :src="imageUrl"
            :alt="caption || '照片預覽'"
            class="photo-preview-image"
            @click.stop
          />
        </div>

        <div v-if="caption || date || canReadImage || canSetStyleRef || prompt" class="photo-preview-info">
          <div v-if="caption" class="photo-preview-caption">{{ caption }}</div>
          <div v-if="date" class="photo-preview-date">{{ date }}</div>
          <div v-if="canReadImage" class="photo-preview-note">
            <span>{{ note ? `圖片備註：${note}` : "還沒有圖片備註" }}</span>
            <button
              class="photo-preview-note-action"
              :disabled="readingImage"
              @click.stop="emit('readImage')"
            >
              {{ readingImage ? "讀圖中…" : note ? "重新讀圖" : "讀圖" }}
            </button>
          </div>
          <div v-if="prompt" class="photo-preview-note">
            <button class="photo-preview-note-action" @click.stop="showPrompt = !showPrompt">
              {{ showPrompt ? "收起提示詞" : "看提示詞" }}
            </button>
            <div v-if="showPrompt" class="photo-preview-prompt" @click.stop>{{ prompt }}</div>
          </div>
          <div v-if="canSetStyleRef" class="photo-preview-note">
            <span>{{
              isStyleRef
                ? styleNote
                  ? `畫風參考：${styleNote}`
                  : "這張是這個聊天的畫風參考"
                : "設成畫風參考，這個聊天生圖會照這張的畫風調整"
            }}</span>
            <button
              class="photo-preview-note-action"
              :disabled="styleRefBusy"
              @click.stop="emit('toggleStyleRef')"
            >
              {{ styleRefBusy ? "看畫風中…" : isStyleRef ? "取消畫風參考" : "設為畫風參考" }}
            </button>
          </div>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>

<script setup lang="ts">
import { ref, watch } from "vue";

interface Props {
  visible: boolean;
  imageUrl: string;
  caption?: string;
  date?: string;
  canRegenerate?: boolean;
  /** 模型看圖時寫的圖片備註 */
  note?: string;
  /** 顯示「讀圖」按鈕（user 傳的圖） */
  canReadImage?: boolean;
  readingImage?: boolean;
  /** 顯示「設為畫風參考」（文生圖能用、圖片資料在本機） */
  canSetStyleRef?: boolean;
  /** 這張是這個聊天的畫風參考圖 */
  isStyleRef?: boolean;
  /** 正在讓模型看畫風 */
  styleRefBusy?: boolean;
  /** 模型寫的畫風筆記 */
  styleNote?: string;
  /** 生這張圖用的提示詞（模型寫的，@char / @user 是外觀標籤的記號） */
  prompt?: string;
}

const props = defineProps<Props>();
const emit = defineEmits<{
  (e: "update:visible", value: boolean): void;
  (e: "regenerate"): void;
  (e: "readImage"): void;
  (e: "toggleStyleRef"): void;
}>();

const isVisible = ref(props.visible);
const showPrompt = ref(false);

watch(
  () => props.visible,
  (newVal) => {
    isVisible.value = newVal;
    if (newVal) {
      showPrompt.value = false;
      document.body.style.overflow = "hidden";
    } else {
      document.body.style.overflow = "";
    }
  }
);

const close = () => {
  emit("update:visible", false);
};

const handleBackdropClick = (e: MouseEvent) => {
  if (e.target === e.currentTarget) {
    close();
  }
};

const downloadPhoto = async () => {
  try {
    const response = await fetch(props.imageUrl);
    const blob = await response.blob();
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `photo_${Date.now()}.jpg`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    window.URL.revokeObjectURL(url);
  } catch (error) {
    console.error("下載照片失敗:", error);
  }
};

const regeneratePhoto = () => {
  emit("regenerate");
  close();
};
</script>

<style scoped lang="scss">
.photo-preview-modal {
  position: fixed;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  background: rgba(0, 0, 0, 0.95);
  z-index: 10000;
  display: flex;
  flex-direction: column;
  touch-action: none;
}

.photo-preview-header {
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: max(16px, var(--safe-area-inset-top, env(safe-area-inset-top, 0px))) max(16px, var(--safe-area-inset-right, env(safe-area-inset-right, 0px))) 16px max(16px, var(--safe-area-inset-left, env(safe-area-inset-left, 0px)));
  background: linear-gradient(
    to bottom,
    rgba(0, 0, 0, 0.6) 0%,
    transparent 100%
  );
  z-index: 10;
}

.photo-preview-close,
.photo-preview-regenerate,
.photo-preview-download {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 16px;
  background: rgba(255, 255, 255, 0.1);
  border: none;
  border-radius: 20px;
  color: white;
  font-size: 14px;
  cursor: pointer;
  transition: all 0.2s;
  backdrop-filter: blur(10px);

  svg {
    width: 20px;
    height: 20px;
  }

  &:active {
    transform: scale(0.95);
    background: rgba(255, 255, 255, 0.2);
  }
}

.photo-preview-actions {
  display: flex;
  align-items: center;
  gap: 8px;
}

.photo-preview-content {
  flex: 1;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 80px 20px 100px;
  overflow: hidden;
}

.photo-preview-image {
  max-width: 100%;
  max-height: 100%;
  object-fit: contain;
  border-radius: 8px;
  box-shadow: 0 10px 40px rgba(0, 0, 0, 0.5);
}

.photo-preview-info {
  position: absolute;
  bottom: 0;
  left: 0;
  right: 0;
  padding: 20px max(20px, var(--safe-area-inset-right, env(safe-area-inset-right, 0px))) max(20px, var(--safe-area-inset-bottom, env(safe-area-inset-bottom, 0px))) max(20px, var(--safe-area-inset-left, env(safe-area-inset-left, 0px)));
  background: linear-gradient(
    to top,
    rgba(0, 0, 0, 0.8) 0%,
    transparent 100%
  );
  color: white;
  text-align: center;
  // 說明或提示詞很長時在這裡面捲動，不要蓋到上面的按鈕
  max-height: 60vh;
  overflow-y: auto;
  touch-action: pan-y;
}

.photo-preview-caption {
  font-size: 16px;
  margin-bottom: 8px;
  font-weight: 500;
  // 自己寫提示詞生的圖，說明就是整串英文提示詞：預設只顯示幾行
  display: -webkit-box;
  -webkit-line-clamp: 4;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.photo-preview-date {
  font-size: 14px;
  opacity: 0.7;
}

.photo-preview-note {
  margin-top: 8px;
  font-size: 13px;
  line-height: 1.6;
  color: rgba(255, 255, 255, 0.6);
}

.photo-preview-prompt {
  margin-top: 6px;
  max-height: 30vh;
  overflow-y: auto;
  font-size: 12px;
  line-height: 1.5;
  text-align: left;
  word-break: break-word;
  color: rgba(255, 255, 255, 0.8);
  user-select: text;
  -webkit-user-select: text;
  touch-action: pan-y;
}

.photo-preview-note-action {
  margin-left: 6px;

  &:disabled {
    opacity: 0.5;
    cursor: default;
  }

  padding: 1px 10px;
  background: none;
  border: 1px solid rgba(255, 255, 255, 0.35);
  border-radius: 999px;
  color: rgba(255, 255, 255, 0.85);
  font-size: 12px;
  white-space: nowrap;
  cursor: pointer;

  &:active {
    background: rgba(255, 255, 255, 0.15);
  }

  &:disabled {
    opacity: 0.5;
    cursor: default;
  }
}

.photo-preview-fade-enter-active,
.photo-preview-fade-leave-active {
  transition: opacity 0.3s ease;

  .photo-preview-image {
    transition: transform 0.3s ease;
  }
}

.photo-preview-fade-enter-from,
.photo-preview-fade-leave-to {
  opacity: 0;

  .photo-preview-image {
    transform: scale(0.9);
  }
}
</style>
