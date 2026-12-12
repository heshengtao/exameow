<script setup lang="ts">
import { computed } from 'vue'
import { useRouter } from 'vue-router'
import { useI18nStore } from '@/stores/i18n'
import { privacyDoc } from '@/i18n/legal'
import { ArrowLeftIcon } from '@heroicons/vue/24/outline'

const router = useRouter()
const i18n = useI18nStore()
const doc = computed(() => privacyDoc(i18n.locale))
</script>

<template>
  <div class="max-w-3xl mx-auto pb-10">
    <div class="flex items-center gap-2 mb-6">
      <button class="btn-icon" :aria-label="i18n.t('btnBack')" :title="i18n.t('btnBack')" @click="router.back()">
        <ArrowLeftIcon class="w-5 h-5" />
      </button>
      <h1 class="text-display-sm">{{ i18n.t('privacyTitle') }}</h1>
    </div>

    <div class="space-y-5 text-body-md" style="color: rgb(var(--md-on-surface))">
      <p class="text-body-sm" style="color: rgb(var(--md-on-surface-variant))">{{ doc.effectiveDate }}</p>

      <section v-for="section in doc.sections" :key="section.title" class="card-outlined p-5 space-y-2">
        <h2 class="text-title-sm">{{ section.title }}</h2>
        <p>{{ section.paragraphs[0] }}</p>
        <ul v-if="section.list?.length" class="list-disc pl-5 space-y-1">
          <li v-for="(item, index) in section.list" :key="index">{{ item }}</li>
        </ul>
        <p v-for="(paragraph, index) in section.paragraphs.slice(1)" :key="index">{{ paragraph }}</p>
      </section>

      <p class="text-center text-body-sm">
        <a class="underline" style="color: rgb(var(--md-primary))" href="#/terms">{{ i18n.t('termsTitle') }}</a>
      </p>
    </div>
  </div>
</template>
