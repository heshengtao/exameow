import { Channel, invoke } from '@tauri-apps/api/core'
import type { AIConfig, AIRequestOptions, AnswerResult, ChatMessage, ChatToolOptions, ExamParams, ExplainParams, ExplainResult, FetchResponse, JudgeParams, JudgeResult, ModelInfo, Question, SearchConfig, WebSearchResponse } from '@exameow/shared'
import type { ChatStreamHandlers } from '@/utils/chatStream'
import { fetchApiKeyOf, searchApiKeyOf } from '@/utils/searchConfig'

interface TauriChatEvent {
  type?: string
  text?: string
  message?: string
  id?: string
  phase?: string
  name?: string
  detail?: string
  ok?: boolean
  count?: number
}

export interface GenerateResult {
  questions: Question[]
}

export interface OtaStatus {
  status: string
  version: string | null
  error: string | null
}

async function invokeAI<T>(
  command: string,
  args: Record<string, unknown>,
  signal?: AbortSignal,
): Promise<T> {
  if (signal?.aborted) throw new DOMException('Cancelled', 'AbortError')
  const requestId = crypto.randomUUID()
  const cancel = () => {
    void invoke('cancel_ai_request', { requestId }).catch(() => {})
  }
  signal?.addEventListener('abort', cancel, { once: true })
  try {
    const result = await invoke<T>(command, { ...args, requestId })
    if (signal?.aborted) throw new DOMException('Cancelled', 'AbortError')
    return result
  } catch (error) {
    if (signal?.aborted) throw new DOMException('Cancelled', 'AbortError')
    throw error
  } finally {
    signal?.removeEventListener('abort', cancel)
  }
}

export const tauriApi = {
  async parseFileText(filePath: string): Promise<string> {
    return invoke<string>('parse_file_text', { filePath })
  },

  async parseFileBytes(base64Data: string, fileExt: string): Promise<string> {
    return invoke<string>('parse_file_bytes', { base64Data, fileExt })
  },

  async getModels(endpoint: string, apiKey: string): Promise<ModelInfo[]> {
    return invoke<ModelInfo[]>('get_models', { endpoint, apiKey })
  },

  async generateExam(
    filePath: string,
    params: ExamParams,
    endpoint: string,
    apiKey: string,
    model: string,
    options?: AIRequestOptions,
    signal?: AbortSignal,
  ): Promise<GenerateResult> {
    if (signal?.aborted) throw new DOMException('Cancelled', 'AbortError')
    const fpType = typeof filePath
    const fpVal = fpType === 'string' ? filePath : JSON.stringify(filePath)
    console.log('[bridge] generateExam filePath type:', fpType, 'val:', fpVal)
    const safePath = typeof filePath === 'string' ? filePath : String(filePath || 'file')
    console.log('[bridge] safePath:', safePath)
    try {
      return await invokeAI<GenerateResult>(
        'generate_exam',
        {
          filePath: safePath,
          paramsJson: JSON.stringify(params),
          endpoint,
          apiKey,
          model,
          options,
        },
        signal,
      )
    } catch (e: any) {
      signal?.throwIfAborted()
      const message = (e?.message || String(e) || 'generate_exam failed').trim()
      // Keep the file-path context in the console for debugging, but surface the
      // real backend/API error to the UI — release builds cannot open devtools.
      console.error(`[DIAG] filePath type=${fpType} val=${fpVal} safePath=${safePath} | ${message}`)
      throw new Error(message)
    }
  },

  async exportCsv(questions: Question[], savePath: string, locale = 'zh'): Promise<void> {
    return invoke<void>('export_csv', { questionsJson: JSON.stringify(questions), savePath, locale })
  },

  async exportXlsx(questions: Question[], savePath: string, locale = 'zh'): Promise<void> {
    return invoke<void>('export_xlsx', { questionsJson: JSON.stringify(questions), savePath, locale })
  },

  async exportXlsxData(questions: Question[], locale = 'zh'): Promise<string> {
    return invoke<string>('export_xlsx_data', { questionsJson: JSON.stringify(questions), locale })
  },

  async writeFile(savePath: string, contentBase64: string): Promise<void> {
    return invoke<void>('write_file', { savePath, contentBase64 })
  },

  async saveToCache(filename: string, contentBase64: string): Promise<string> {
    return invoke<string>('save_to_cache', { filename, contentBase64 })
  },

  async otaCheck(): Promise<OtaStatus> {
    return invoke<OtaStatus>('ota_check')
  },

  async otaDownload(): Promise<OtaStatus> {
    return invoke<OtaStatus>('ota_download')
  },

  async otaNotifyReady(): Promise<void> {
    return invoke<void>('ota_notify_ready')
  },

  async otaCurrent(): Promise<OtaStatus> {
    return invoke<OtaStatus>('ota_current')
  },

  async otaReset(): Promise<void> {
    return invoke<void>('ota_reset')
  },

  async saveToDownloads(filename: string, contentBase64: string): Promise<string> {
    return invoke<string>('save_to_downloads', { filename, contentBase64 })
  },

  async answerQuestion(
    question: string,
    language: string,
    endpoint: string,
    apiKey: string,
    model: string,
    options?: AIRequestOptions,
    signal?: AbortSignal,
  ): Promise<AnswerResult> {
    return invokeAI<AnswerResult>(
      'answer_question',
      { question, language, endpoint, apiKey, model, options },
      signal,
    )
  },

  async judgeAnswer(
    params: JudgeParams,
    language: string,
    endpoint: string,
    apiKey: string,
    model: string,
    options?: AIRequestOptions,
    signal?: AbortSignal,
  ): Promise<JudgeResult> {
    return invokeAI<JudgeResult>(
      'judge_answer',
      {
        stem: params.stem,
        referenceAnswer: params.reference_answer,
        analysis: params.analysis ?? '',
        userAnswer: params.user_answer,
        language,
        endpoint,
        apiKey,
        model,
        options,
      },
      signal,
    )
  },

  async explainQuestion(
    params: ExplainParams,
    language: string,
    endpoint: string,
    apiKey: string,
    model: string,
    options?: AIRequestOptions,
    signal?: AbortSignal,
  ): Promise<ExplainResult> {
    return invokeAI<ExplainResult>(
      'explain_question',
      {
        stem: params.stem,
        referenceAnswer: params.reference_answer,
        analysis: params.analysis ?? '',
        language,
        endpoint,
        apiKey,
        model,
        options,
        searchResults: params.search_results ?? [],
      },
      signal,
    )
  },

  async webSearch(config: SearchConfig, query: string, signal?: AbortSignal): Promise<WebSearchResponse> {
    return invokeAI<WebSearchResponse>(
      'web_search',
      {
        provider: config.provider,
        apiKey: searchApiKeyOf(config),
        query,
        maxResults: config.max_results,
      },
      signal,
    )
  },

  async fetchPages(
    config: SearchConfig,
    urls: string[],
    mode: 'extract' | 'crawl',
    signal?: AbortSignal,
  ): Promise<FetchResponse> {
    return invokeAI<FetchResponse>(
      'fetch_pages',
      {
        provider: config.fetch_provider,
        apiKey: fetchApiKeyOf(config),
        urls,
        mode,
        maxChars: config.max_content_chars,
        limit: config.crawl_limit,
      },
      signal,
    )
  },

  async chatStream(
    messages: ChatMessage[],
    endpoint: string,
    apiKey: string,
    model: string,
    options: AIRequestOptions | undefined,
    handlers: ChatStreamHandlers,
    signal?: AbortSignal,
    toolOptions?: ChatToolOptions | null,
  ): Promise<void> {
    if (signal?.aborted) return
    const requestId = crypto.randomUUID()
    let settled = false
    const channel = new Channel<TauriChatEvent>()
    channel.onmessage = (event) => {
      if (signal?.aborted) return
      if (event?.type === 'delta' && typeof event.text === 'string') {
        handlers.onDelta(event.text)
      } else if (event?.type === 'tool') {
        handlers.onTool?.({
          id: typeof event.id === 'string' ? event.id : '',
          phase: event.phase === 'start' ? 'start' : 'end',
          name: typeof event.name === 'string' ? event.name : '',
          detail: typeof event.detail === 'string' ? event.detail : undefined,
          ok: typeof event.ok === 'boolean' ? event.ok : undefined,
          count: typeof event.count === 'number' ? event.count : undefined,
        })
      } else if (event?.type === 'error') {
        settled = true
        if (event.message === 'Cancelled') return
        handlers.onError(new Error(event.message || 'AI error'))
      } else if (event?.type === 'done') {
        settled = true
        handlers.onDone()
      }
    }
    const cancel = () => {
      void invoke('cancel_ai_request', { requestId }).catch(() => {})
    }
    signal?.addEventListener('abort', cancel, { once: true })
    try {
      await invoke('chat_with_ai', {
        onEvent: channel,
        messages,
        endpoint,
        apiKey,
        model,
        options,
        tools: toolOptions?.names ?? [],
        toolConfig: toolOptions?.config ?? null,
        requestId,
      })
    } catch (error) {
      if (!signal?.aborted && !settled) handlers.onError(error)
    } finally {
      signal?.removeEventListener('abort', cancel)
    }
  },

  async saveConfig(config: AIConfig): Promise<void> {
    return invoke<void>('save_config', {
      config: {
        endpoint: config.endpoint,
        api_key: config.api_key,
        model: config.model,
        max_tokens: config.max_tokens,
        token_parameter: config.token_parameter,
        temperature: config.temperature,
        omit_temperature: config.omit_temperature,
        reasoning_effort: config.reasoning_effort,
        extra_prompt: config.extra_prompt,
        retries: config.retries,
        timeout_seconds: config.timeout_seconds,
        search: config.search,
      },
    })
  },

  async loadConfig(): Promise<AIConfig | null> {
    return invoke<AIConfig | null>('load_config')
  },

  async captureScreen(x: number, y: number, w: number, h: number, force = false): Promise<Uint8Array> {
    const res = await invoke<Uint8Array | ArrayBuffer | number[]>('capture_screen', {
      x: Math.round(x), y: Math.round(y), w: Math.round(w), h: Math.round(h), force,
    })
    if (res instanceof Uint8Array) return res
    if (res instanceof ArrayBuffer) return new Uint8Array(res)
    return new Uint8Array(res)
  },

  async createRecordWindows(titles?: { overlay?: string; float?: string }): Promise<void> {
    return invoke<void>('create_record_windows', {
      overlayTitle: titles?.overlay,
      floatTitle: titles?.float,
    })
  },

  async closeRecordWindows(): Promise<void> {
    return invoke<void>('close_record_windows')
  },

  async resizeRecordOverlay(w: number, h: number): Promise<void> {
    return invoke<void>('resize_record_overlay', { w, h })
  },

  async openAppSettings(): Promise<void> {
    return invoke<void>('open_app_settings')
  },

  async checkScreenPermission(): Promise<boolean> {
    return invoke<boolean>('check_screen_permission')
  },

  async requestScreenPermission(): Promise<boolean> {
    return invoke<boolean>('request_screen_permission')
  },

  async openScreenRecordingSettings(): Promise<void> {
    return invoke<void>('open_screen_recording_settings')
  },
}
