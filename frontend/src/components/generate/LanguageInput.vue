<script setup lang="ts">
import { ref, computed } from 'vue'
import { useExamStore } from '@/stores/exam'
import { useI18nStore } from '@/stores/i18n'
import { MAX_LANGUAGE_ITEMS, summarizeItemKinds } from '@/utils/languageItems'
import { DocumentArrowUpIcon, XMarkIcon } from '@heroicons/vue/24/outline'

const i18n = useI18nStore()
const store = useExamStore()
const props = defineProps<{ isTauri: boolean }>()

const webFileInput = ref<HTMLInputElement>()
const isDragOver = ref(false)
const importError = ref('')

const count = computed(() => store.languageItems.length)
const tooMany = computed(() => count.value >= MAX_LANGUAGE_ITEMS)
const kindSummary = computed(() => {
  const counts = summarizeItemKinds(store.languageItems)
  const parts: string[] = []
  if (counts.word > 0) parts.push(i18n.t('genLanguageKindWord', { n: counts.word }))
  if (counts.phrase > 0) parts.push(i18n.t('genLanguageKindPhrase', { n: counts.phrase }))
  if (counts.sentence > 0) parts.push(i18n.t('genLanguageKindSentence', { n: counts.sentence }))
  if (counts.passage > 0) parts.push(i18n.t('genLanguageKindPassage', { n: counts.passage }))
  return parts.join(' · ')
})

async function handleFiles(inputs: (string | File)[]) {
  importError.value = ''
  try {
    const added = await store.importLanguageFiles(inputs)
    if (added === 0) importError.value = i18n.t('genErrorNoText')
  } catch (e: any) {
    importError.value = e?.message || String(e)
  }
}

async function pick() {
  if (props.isTauri) {
    try {
      const mod: any = await import('@tauri-apps/plugin-dialog')
      const result = await mod.open({
        multiple: true,
        filters: [{ name: 'All Files', extensions: ['*'] }],
      })
      if (result) {
        const results = Array.isArray(result) ? result : [result]
        const paths = results.map((r: any) => (typeof r === 'string' ? r : r.path))
        await handleFiles(paths)
        return
      }
    } catch (e) {
      console.warn('[LanguageInput] tauri dialog failed, fallback to web input:', e)
    }
  }
  webFileInput.value?.click()
}

function onWebFilesChange(event: Event) {
  const input = event.target as HTMLInputElement
  if (input.files?.length) {
    handleFiles(Array.from(input.files))
    input.value = ''
  }
}

function onDrop(e: DragEvent) {
  e.preventDefault()
  isDragOver.value = false
  if (e.dataTransfer?.files?.length) {
    handleFiles(Array.from(e.dataTransfer.files))
  }
}

function clearAll() {
  store.languageText = ''
  importError.value = ''
}
</script>

<template>
  <div
    class="w-full h-full flex flex-col gap-3"
    @dragover.prevent="isDragOver = true"
    @dragleave="isDragOver = false"
    @drop="onDrop"
  >
    <textarea
      v-model="store.languageText"
      :placeholder="i18n.t('genLanguagePlaceholder')"
      :disabled="store.generating"
      rows="8"
      class="input-outlined text-sm !py-3 !rounded-2xl w-full resize-y flex-1 min-h-[180px] font-mono leading-relaxed"
      :style="isDragOver ? { borderColor: 'rgb(var(--md-primary))', backgroundColor: 'rgba(var(--md-primary) / 0.06)' } : {}"
    ></textarea>

    <div class="flex flex-wrap items-center justify-between gap-2">
      <div class="flex items-center gap-2">
        <button
          class="btn-tonal text-xs !h-9 !px-3 gap-1.5"
          :disabled="store.generating || store.languageImporting"
          @click="pick"
        >
          <DocumentArrowUpIcon class="w-4 h-4" />
          <span>{{ store.languageImporting ? i18n.t('genLanguageImporting') : i18n.t('genLanguageUpload') }}</span>
        </button>
        <button
          v-if="count > 0"
          class="btn-text text-xs !h-9 !px-2 gap-1"
          :disabled="store.generating"
          @click="clearAll"
        >
          <XMarkIcon class="w-3.5 h-3.5" />
          <span>{{ i18n.t('genLanguageClear') }}</span>
        </button>
      </div>
      <span
        class="text-body-sm font-medium tabular-nums text-right"
        :style="{ color: tooMany ? 'rgb(var(--md-error))' : 'rgb(var(--md-primary))' }"
      >
        {{ tooMany ? i18n.t('genLanguageTooMany', { max: MAX_LANGUAGE_ITEMS }) : i18n.t('genLanguageCount', { n: count }) }}
        <span v-if="!tooMany && kindSummary" class="block text-[11px] font-normal" style="color: rgb(var(--md-on-surface-variant))">{{ kindSummary }}</span>
      </span>
    </div>

    <p class="text-[11px] leading-relaxed m-0" style="color: rgb(var(--md-on-surface-muted))">
      {{ i18n.t('genLanguageHint') }}
    </p>
    <p v-if="importError" class="text-body-sm m-0" style="color: rgb(var(--md-error))">{{ importError }}</p>

    <input ref="webFileInput" type="file" multiple class="hidden" @change="onWebFilesChange" />
  </div>
</template>
