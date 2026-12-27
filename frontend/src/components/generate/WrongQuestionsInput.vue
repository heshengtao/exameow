<script setup lang="ts">
import { computed } from 'vue'
import { useRouter } from 'vue-router'
import { useExamStore } from '@/stores/exam'
import { useI18nStore } from '@/stores/i18n'
import { MAX_WRONG_ITEMS } from '@/utils/wrongItems'
import { QuestionType } from '@exameow/shared'
import { ArrowRightOnRectangleIcon, CheckCircleIcon } from '@heroicons/vue/24/outline'

const router = useRouter()
const store = useExamStore()
const i18n = useI18nStore()

const typeKeys: Record<string, string> = {
  [QuestionType.SingleChoice]: 'typeSingle',
  [QuestionType.MultiChoice]: 'typeMulti',
  [QuestionType.TrueFalse]: 'typeTrueFalse',
  [QuestionType.FillBlank]: 'typeFillBlank',
  [QuestionType.ShortAnswer]: 'typeShortAnswer',
}

const selectedCount = computed(() => store.wrongSelectedItems.length)
const tooMany = computed(() => store.wrongSelectedKeys.length >= MAX_WRONG_ITEMS)

function isSelected(key: string): boolean {
  return store.wrongSelectedKeys.includes(key)
}

function goPractice() {
  router.push('/practice')
}
</script>

<template>
  <div class="w-full h-full flex flex-col gap-3">
    <div class="flex flex-wrap items-center justify-between gap-2">
      <div>
        <div class="text-title-sm font-semibold">{{ i18n.t('genWrongTitle') }}</div>
        <div class="text-[11px] mt-0.5" style="color: rgb(var(--md-on-surface-variant))">
          {{ tooMany
            ? i18n.t('genWrongTooMany', { max: MAX_WRONG_ITEMS })
            : i18n.t('genWrongSelected', { n: selectedCount }) }}
        </div>
      </div>
      <div v-if="store.wrongCandidates.length > 0" class="flex items-center gap-1.5">
        <button
          class="btn-text text-xs !h-8 !px-2"
          :disabled="store.generating"
          @click="store.selectAllWrong()"
        >
          {{ i18n.t('genWrongSelectAll') }}
        </button>
        <button
          class="btn-text text-xs !h-8 !px-2"
          :disabled="store.generating || selectedCount === 0"
          @click="store.clearWrongSelection()"
        >
          {{ i18n.t('genWrongClear') }}
        </button>
      </div>
    </div>

    <div
      v-if="store.wrongCandidates.length === 0"
      class="flex-1 flex flex-col items-center justify-center gap-3 text-center px-4 py-6 rounded-2xl"
      style="background-color: rgb(var(--md-surface-container-low))"
    >
      <CheckCircleIcon class="w-10 h-10" style="color: rgb(var(--md-primary))" />
      <div class="text-body-md font-semibold">{{ i18n.t('genWrongEmpty') }}</div>
      <p class="text-body-sm m-0" style="color: rgb(var(--md-on-surface-variant))">{{ i18n.t('genWrongEmptyHint') }}</p>
      <button class="btn-tonal text-xs !h-9" @click="goPractice">
        {{ i18n.t('genWrongGoPractice') }}
        <ArrowRightOnRectangleIcon class="w-4 h-4" />
      </button>
    </div>

    <div v-else class="flex-1 overflow-y-auto max-h-[320px] space-y-2 pr-1">
      <label
        v-for="item in store.wrongCandidates"
        :key="item.key"
        class="flex items-start gap-3 p-3 rounded-2xl cursor-pointer transition-colors border"
        :style="{
          backgroundColor: isSelected(item.key)
            ? 'rgba(var(--md-primary) / 0.08)'
            : 'rgb(var(--md-surface-container-low))',
          borderColor: isSelected(item.key)
            ? 'rgb(var(--md-primary))'
            : 'rgb(var(--md-outline-variant) / 0.4)',
          opacity: store.generating ? 0.6 : 1,
        }"
      >
        <input
          type="checkbox"
          class="mt-0.5 shrink-0 accent-[rgb(var(--md-primary))]"
          :checked="isSelected(item.key)"
          :disabled="store.generating || (!isSelected(item.key) && tooMany)"
          @change="store.toggleWrongSelection(item.key)"
        />
        <div class="min-w-0 flex-1">
          <div class="flex flex-wrap items-center gap-1.5 mb-1">
            <span
              class="inline-flex items-center px-2 h-5 rounded-full text-[10px] font-bold"
              style="background-color: rgb(var(--md-primary-container)); color: rgb(var(--md-on-primary-container))"
            >{{ i18n.t(typeKeys[item.question.type] || 'typeSingle' as any) }}</span>
            <span class="text-[10px] truncate max-w-[140px]" style="color: rgb(var(--md-on-surface-variant))">{{ item.bankName }}</span>
            <span
              class="ml-auto inline-flex items-center px-2 h-5 rounded-full text-[10px] font-bold shrink-0"
              style="background-color: rgba(var(--md-error) / 0.12); color: rgb(var(--md-error))"
            >{{ i18n.t('genWrongTimes', { n: item.wrongCount }) }}</span>
          </div>
          <p class="text-xs leading-relaxed m-0 break-words display-clamp-2" style="color: rgb(var(--md-on-surface))">{{ item.question.stem }}</p>
        </div>
      </label>
    </div>

    <p class="text-[11px] leading-relaxed m-0" style="color: rgb(var(--md-on-surface-muted))">
      {{ i18n.t('genWrongHint') }}
    </p>
  </div>
</template>

<style scoped>
.display-clamp-2 {
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}
</style>
