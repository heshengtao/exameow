import type { AIConfig, AnswerResult, ChatMessage, ChatToolOptions, ExamParams, ExplainParams, ExplainResult, FetchResponse, JudgeParams, JudgeResult, ModelInfo, SearchConfig, WebSearchResponse } from '@exameow/shared'
import { resolveAIOptions } from '@exameow/shared'
import type { ChatStreamHandlers } from '@/utils/chatStream'
import { tauriApi, type GenerateResult as TauriGenerateResult } from './bridge'
import { httpApi, type GenerateResult as HttpGenerateResult, type ServerConfigInfo } from './http'
import { cfApi } from './cf'
import { useI18nStore } from '@/stores/i18n'

let _isTauri: boolean | null = null
let _isCloudflare: boolean | null = null

function isTauri(): boolean {
  if (_isTauri === null) {
    _isTauri = '__TAURI__' in window || '__TAURI_INTERNALS__' in window
  }
  return _isTauri
}

function isCloudflare(): boolean {
  if (_isCloudflare === null) {
    _isCloudflare = import.meta.env.VITE_CLOUDFLARE === 'true'
  }
  return _isCloudflare
}

export const api = {
  async getModels(config: AIConfig): Promise<ModelInfo[]> {
    if (isTauri()) {
      return tauriApi.getModels(config.endpoint, config.api_key)
    }
    if (isCloudflare()) {
      if (config.endpoint && config.api_key) {
        return httpApi.getModels(config.endpoint, config.api_key)
      }
      return cfApi.getModels()
    }
    return httpApi.getModels(config.endpoint, config.api_key)
  },

  async generateExam(
    fileOrPath: File | string,
    params: ExamParams,
    config: AIConfig,
    signal?: AbortSignal,
  ): Promise<{ questions: import('@exameow/shared').Question[] }> {
    if (isTauri()) {
      return tauriApi.generateExam(
        fileOrPath as string,
        params,
        config.endpoint,
        config.api_key,
        config.model,
        resolveAIOptions(config),
        signal,
      )
    }
    if (isCloudflare()) {
      return cfApi.generateExam(fileOrPath as File, params, config, signal)
    }
    return httpApi.generateExam(fileOrPath as File, params, config, signal)
  },

  async answerQuestion(
    question: string,
    language: string,
    config: AIConfig,
    signal?: AbortSignal,
  ): Promise<AnswerResult> {
    if (isTauri()) {
      if (signal?.aborted) throw new DOMException('Cancelled', 'AbortError')
      return tauriApi.answerQuestion(question, language, config.endpoint, config.api_key, config.model, resolveAIOptions(config), signal)
    }
    if (isCloudflare()) {
      return cfApi.answerQuestion(question, language, config, signal)
    }
    return httpApi.answerQuestion(question, language, config, signal)
  },

  async judgeAnswer(
    params: JudgeParams,
    language: string,
    config: AIConfig,
    signal?: AbortSignal,
  ): Promise<JudgeResult> {
    if (isTauri()) {
      if (signal?.aborted) throw new DOMException('Cancelled', 'AbortError')
      return tauriApi.judgeAnswer(params, language, config.endpoint, config.api_key, config.model, resolveAIOptions(config), signal)
    }
    if (isCloudflare()) {
      return cfApi.judgeAnswer(params, language, config, signal)
    }
    return httpApi.judgeAnswer(params, language, config, signal)
  },

  async explainQuestion(
    params: ExplainParams,
    language: string,
    config: AIConfig,
    signal?: AbortSignal,
  ): Promise<ExplainResult> {
    if (isTauri()) {
      if (signal?.aborted) throw new DOMException('Cancelled', 'AbortError')
      return tauriApi.explainQuestion(params, language, config.endpoint, config.api_key, config.model, resolveAIOptions(config), signal)
    }
    if (isCloudflare()) {
      return cfApi.explainQuestion(params, language, config, signal)
    }
    return httpApi.explainQuestion(params, language, config, signal)
  },

  async webSearch(
    config: SearchConfig,
    query: string,
    signal?: AbortSignal,
  ): Promise<WebSearchResponse> {
    if (isTauri()) {
      return tauriApi.webSearch(config, query, signal)
    }
    if (isCloudflare()) {
      return cfApi.webSearch(config, query, signal)
    }
    return httpApi.webSearch(config, query, signal)
  },

  async fetchPages(
    config: SearchConfig,
    urls: string[],
    mode: 'extract' | 'crawl',
    signal?: AbortSignal,
  ): Promise<FetchResponse> {
    if (isTauri()) {
      return tauriApi.fetchPages(config, urls, mode, signal)
    }
    if (isCloudflare()) {
      return cfApi.fetchPages(config, urls, mode, signal)
    }
    return httpApi.fetchPages(config, urls, mode, signal)
  },

  async chatStream(
    messages: ChatMessage[],
    config: AIConfig,
    handlers: ChatStreamHandlers,
    signal?: AbortSignal,
    toolOptions?: ChatToolOptions | null,
  ): Promise<void> {
    if (isTauri()) {
      return tauriApi.chatStream(
        messages,
        config.endpoint,
        config.api_key,
        config.model,
        resolveAIOptions(config),
        handlers,
        signal,
        toolOptions,
      )
    }
    if (isCloudflare()) {
      return cfApi.chatStream(messages, config, handlers, signal, toolOptions)
    }
    return httpApi.chatStream(messages, config, handlers, signal, toolOptions)
  },

  async exportCsv(
    questions: import('@exameow/shared').Question[],
    savePath?: string,
    filename?: string,
  ): Promise<void> {
    const locale = useI18nStore().locale
    if (isTauri()) {
      return tauriApi.exportCsv(questions, savePath!, locale)
    }
    if (isCloudflare()) {
      return cfApi.exportCsv(questions, filename, locale)
    }
    return httpApi.exportCsv(questions, filename, locale)
  },

  async exportXlsx(
    questions: import('@exameow/shared').Question[],
    savePath?: string,
    filename?: string,
  ): Promise<void> {
    const locale = useI18nStore().locale
    if (isTauri()) {
      return tauriApi.exportXlsx(questions, savePath!, locale)
    }
    if (isCloudflare()) {
      return cfApi.exportXlsx(questions, filename, locale)
    }
    return httpApi.exportXlsx(questions, filename, locale)
  },

  async exportXlsxData(
    questions: import('@exameow/shared').Question[],
  ): Promise<string> {
    return tauriApi.exportXlsxData(questions, useI18nStore().locale)
  },

  async saveConfig(config: AIConfig): Promise<void> {
    if (isTauri()) {
      return tauriApi.saveConfig(config)
    }
    if (isCloudflare()) {
      return cfApi.saveConfig(config)
    }
    return httpApi.saveConfig(config)
  },

  async loadConfig(): Promise<AIConfig | null> {
    if (isTauri()) {
      return tauriApi.loadConfig()
    }
    if (isCloudflare()) {
      return cfApi.loadConfig()
    }
    return httpApi.loadConfig()
  },

  async getServerInfo(): Promise<ServerConfigInfo | null> {
    if (isTauri() || isCloudflare()) return null
    return httpApi.getServerInfo()
  },

  async captureScreen(x: number, y: number, w: number, h: number, force = false): Promise<Uint8Array> {
    if (!isTauri()) {
      throw new Error('Screen capture is only available in the desktop/mobile app')
    }
    return tauriApi.captureScreen(x, y, w, h, force)
  },

  async createRecordWindows(titles?: { overlay?: string; float?: string }): Promise<void> {
    if (!isTauri()) throw new Error('Not available on this platform')
    return tauriApi.createRecordWindows(titles)
  },

  async closeRecordWindows(): Promise<void> {
    if (!isTauri()) throw new Error('Not available on this platform')
    return tauriApi.closeRecordWindows()
  },

  async openAppSettings(): Promise<void> {
    if (!isTauri()) throw new Error('Not available on this platform')
    return tauriApi.openAppSettings()
  },

  async resizeRecordOverlay(w: number, h: number): Promise<void> {
    if (!isTauri()) throw new Error('Not available on this platform')
    return tauriApi.resizeRecordOverlay(w, h)
  },

  async checkScreenPermission(): Promise<boolean> {
    if (!isTauri()) return true
    return tauriApi.checkScreenPermission()
  },

  async requestScreenPermission(): Promise<boolean> {
    if (!isTauri()) return true
    return tauriApi.requestScreenPermission()
  },

  async openScreenRecordingSettings(): Promise<void> {
    if (!isTauri()) return
    return tauriApi.openScreenRecordingSettings()
  },
}
