import { defineStore } from 'pinia'
import { ref, computed, watch } from 'vue'
import type { AIConfig, ChatToolConfig, ChatToolName, ChatToolOptions, FetchProvider, ModelInfo, ReasoningEffort, SearchConfig, SearchProvider, TokenParameter, VendorId } from '@exameow/shared'
import { isOpenCodeEndpoint, openCodeBaseFor, openCodeServiceOf, type OpenCodeService } from '@exameow/shared'
import { api } from '@/api'
import { isCloudflare, isTauri } from '@/utils/platform'
import type { ServerConfigInfo } from '@/api/http'

import { DEFAULT_CF_MODEL } from '@/api/cf-models'
import { fetchModelsFromEndpoint } from '@/utils/modelList'
import { normalizeEndpoint, withV1Suffix } from '@/utils/endpoint'

export type AIProvider = 'cf-free' | 'custom' | 'server'

/** Last non-OpenCode endpoint, restored when the user switches back. */
const CUSTOM_ENDPOINT_KEY = 'exameow_custom_endpoint'
/** OpenCode model capabilities, cached so parameter support survives a restart. */
const MODEL_CAPS_KEY = 'exameow_model_caps'

interface ModelCap {
  temperature?: boolean
  reasoning?: boolean
  efforts?: string[]
}

/** Prompt-cache/routing id and capability key are scoped per OpenCode service. */
function capKey(service: OpenCodeService | null, id: string): string {
  return `${service ?? 'custom'}:${id}`
}

function readModelCaps(): Record<string, ModelCap> {
  try {
    const raw = localStorage.getItem(MODEL_CAPS_KEY)
    const parsed = raw ? JSON.parse(raw) : null
    return parsed && typeof parsed === 'object' ? parsed : {}
  } catch {
    return {}
  }
}

const SEARCH_PROVIDERS: SearchProvider[] = ['deepseek', 'tavily', 'exa', 'firecrawl', 'bocha']
const FETCH_PROVIDERS: FetchProvider[] = ['deepseek', 'tavily', 'jina', 'exa', 'firecrawl']
const CRAWL_PROVIDERS: FetchProvider[] = ['tavily']

function clampInt(value: unknown, min: number, max: number, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback
  return Math.min(max, Math.max(min, Math.round(value)))
}

function sanitizeKeys(raw: unknown): Partial<Record<VendorId, string>> {
  if (!raw || typeof raw !== 'object') return {}
  const out: Partial<Record<VendorId, string>> = {}
  for (const [key, value] of Object.entries(raw)) {
    if (typeof value === 'string' && value.trim()) out[key as VendorId] = value
  }
  return out
}

export const useConfigStore = defineStore('config', () => {
  const endpoint = ref('')
  const apiKey = ref('')
  const model = ref('')
  const maxTokens = ref<number | null>(null)
  const tokenParameter = ref<TokenParameter>('max_tokens')
  const temperature = ref<number | null>(0.7)
  const reasoningEffort = ref<ReasoningEffort | ''>('')
  const extraPrompt = ref('')
  const retries = ref(0)
  const timeoutSeconds = ref<number | null>(null)
  const models = ref<ModelInfo[]>([])
  const modelCaps = ref<Record<string, ModelCap>>(readModelCaps())
  /** Per-preset keys kept in memory so switching never sends a key to another host. */
  const presetKeys = ref<{ custom?: string; opencode?: string }>({})
  const loading = ref(false)
  const testingConnection = ref(false)
  const aiProvider = ref<AIProvider>('cf-free')
  const serverInfo = ref<ServerConfigInfo | null>(null)
  const searchEnabled = ref(false)
  const searchProvider = ref<SearchProvider>('deepseek')
  const searchKeys = ref<Partial<Record<VendorId, string>>>({})
  const searchMaxResults = ref(5)
  const fetchProvider = ref<FetchProvider>('jina')
  const maxContentChars = ref(4000)
  const crawlLimit = ref(5)
  const toolsEnabled = ref(false)
  const maxToolRounds = ref(3)

  /** Per-vendor keys are exposed as the active provider's key so switching never overwrites. */
  const searchApiKey = computed({
    get: () => searchKeys.value[searchProvider.value] ?? '',
    set: (value: string) => {
      searchKeys.value = { ...searchKeys.value, [searchProvider.value]: value }
    },
  })
  const fetchApiKey = computed({
    get: () => searchKeys.value[fetchProvider.value] ?? '',
    set: (value: string) => {
      searchKeys.value = { ...searchKeys.value, [fetchProvider.value]: value }
    },
  })

  const openCodeService = computed<OpenCodeService | null>(() => openCodeServiceOf(endpoint.value))
  const isOpenCode = computed(() => openCodeService.value !== null)

  const configured = computed(() => {
    if (!isCloudflare() && !isTauri() && aiProvider.value === 'server') {
      return true
    }
    if (!isCloudflare()) {
      return !!endpoint.value && !!apiKey.value && !!model.value
    }
    if (aiProvider.value === 'cf-free') {
      return !!model.value
    }
    return !!endpoint.value && !!apiKey.value && !!model.value
  })

  const searchConfigured = computed(
    () => searchEnabled.value && searchApiKey.value.trim().length > 0,
  )
  const fetchConfigured = computed(
    () => fetchProvider.value === 'jina' || fetchApiKey.value.trim().length > 0,
  )
  const crawlSupported = computed(() => CRAWL_PROVIDERS.includes(fetchProvider.value))

  async function loadSaved() {
    const saved = await api.loadConfig()
    if (saved) {
      if (saved.endpoint) endpoint.value = saved.endpoint
      if (saved.endpoint && !isOpenCodeEndpoint(saved.endpoint)) {
        localStorage.setItem(CUSTOM_ENDPOINT_KEY, saved.endpoint)
      }
      if (saved.api_key) apiKey.value = saved.api_key
      presetKeys.value = { [isOpenCode.value ? 'opencode' : 'custom']: apiKey.value }
      model.value = saved.model
      maxTokens.value = typeof saved.max_tokens === 'number' ? saved.max_tokens : null
      tokenParameter.value = saved.token_parameter === 'max_completion_tokens' ? 'max_completion_tokens' : 'max_tokens'
      if (typeof saved.temperature === 'number') temperature.value = saved.temperature
      else if (saved.omit_temperature === true) temperature.value = null
      reasoningEffort.value = saved.reasoning_effort ?? ''
      extraPrompt.value = saved.extra_prompt ?? ''
      retries.value = typeof saved.retries === 'number' ? saved.retries : 0
      timeoutSeconds.value = typeof saved.timeout_seconds === 'number' ? saved.timeout_seconds : null
      if (saved.search) {
        searchEnabled.value = saved.search.enabled === true
        searchProvider.value = SEARCH_PROVIDERS.includes(saved.search.provider as SearchProvider)
          ? (saved.search.provider as SearchProvider)
          : 'deepseek'
        searchKeys.value = sanitizeKeys(saved.search.keys)
        if (!searchKeys.value[searchProvider.value] && saved.search.api_key) {
          searchKeys.value = {
            ...searchKeys.value,
            [searchProvider.value]: saved.search.api_key,
          }
        }
        searchMaxResults.value = clampInt(saved.search.max_results, 1, 10, 5)
        fetchProvider.value = FETCH_PROVIDERS.includes(saved.search.fetch_provider as FetchProvider)
          ? (saved.search.fetch_provider as FetchProvider)
          : 'jina'
        maxContentChars.value = clampInt(saved.search.max_content_chars, 500, 20000, 4000)
        crawlLimit.value = clampInt(saved.search.crawl_limit, 1, 10, 5)
        toolsEnabled.value = saved.search.tools_enabled === true
        maxToolRounds.value = clampInt(saved.search.max_tool_rounds, 1, 5, 3)
      }
    }
    if (isCloudflare()) {
      const provider = localStorage.getItem('exameow_ai_provider')
      if (provider === 'custom' || provider === 'cf-free') {
        aiProvider.value = provider
      }
      if (!model.value) {
        endpoint.value = 'cloudflare-worker'
        apiKey.value = 'cloudflare-worker'
      }
      return
    }
    if (isTauri()) return
    serverInfo.value = await api.getServerInfo()
    const storedProvider = localStorage.getItem('exameow_ai_provider')
    if (storedProvider === 'server' && serverInfo.value?.has_env_ai) {
      aiProvider.value = 'server'
      if (!model.value && serverInfo.value?.model) model.value = serverInfo.value.model
      return
    }
    if (endpoint.value || apiKey.value || model.value) return
    if (serverInfo.value?.has_env_ai) {
      aiProvider.value = 'server'
      if (serverInfo.value.model) model.value = serverInfo.value.model
      localStorage.setItem('exameow_ai_provider', 'server')
    }
  }

  /**
   * Resolve the provider's model list. Keeps the historical `/v1` fallback for
   * hand-typed endpoints, but never for OpenCode (whose base is already exact,
   * so retrying would only produce a confusing `/v1/v1` request).
   */
  async function loadModelList(allowV1Fallback: boolean): Promise<ModelInfo[]> {
    if (isCloudflare() && aiProvider.value === 'cf-free') {
      return api.getModels({ endpoint: '', api_key: '', model: '' })
    }
    if (!isCloudflare() && !isTauri() && aiProvider.value === 'server') {
      return api.getModels({ endpoint: '', api_key: '', model: '' })
    }
    const target = normalizeEndpoint(endpoint.value)
    if (!target || !apiKey.value) throw new Error('Endpoint and API key are required')
    const fetchAt = (value: string) =>
      isCloudflare() && aiProvider.value === 'custom'
        ? fetchModelsFromEndpoint(value, apiKey.value)
        : api.getModels({ endpoint: value, api_key: apiKey.value, model: '' })
    try {
      return await fetchAt(target)
    } catch (firstError) {
      const candidate = allowV1Fallback && !isOpenCodeEndpoint(target) ? withV1Suffix(target) : null
      if (!candidate) throw firstError
      const list = await fetchAt(candidate)
      endpoint.value = candidate
      return list
    }
  }

  async function fetchModels() {
    loading.value = true
    try {
      models.value = await loadModelList(true)
      cacheModelCapabilities(models.value)
      // Drop a selection the refreshed catalog no longer offers, but never
      // reset a still-valid one.
      if (
        model.value &&
        models.value.length > 0 &&
        !models.value.some((entry) => entry.id === model.value)
      ) {
        model.value = ''
      }
    } catch (e: any) {
      throw new Error(e.message || String(e))
    } finally {
      loading.value = false
    }
  }

  /**
   * Remember which parameters each OpenCode model accepts, so a later
   * generation does not send `temperature`/`reasoning_effort` to a model that
   * rejects them (the OpenCode catalog marks 32 of 84 chat models this way).
   */
  function cacheModelCapabilities(list: ModelInfo[]) {
    if (!isOpenCode.value) return
    const service = openCodeService.value
    const next: Record<string, ModelCap> = { ...modelCaps.value }
    let changed = false
    for (const model of list) {
      const caps = model.capabilities
      if (!caps) continue
      const cap: ModelCap = {}
      if (typeof caps.temperature === 'boolean') cap.temperature = caps.temperature
      if (typeof caps.reasoning?.supported === 'boolean') cap.reasoning = caps.reasoning.supported
      if (Array.isArray(caps.reasoning?.effort)) cap.efforts = caps.reasoning.effort
      if (cap.temperature === undefined && cap.reasoning === undefined && !cap.efforts) continue
      next[capKey(service, model.id)] = cap
      changed = true
    }
    if (!changed) return
    modelCaps.value = next
    try {
      localStorage.setItem(MODEL_CAPS_KEY, JSON.stringify(next))
    } catch {
      // A full quota only loses the optimisation, not the setting itself.
    }
  }

  /**
   * Cheap connectivity/auth check: lists models instead of sending study
   * material to the provider. Returns the model count on success.
   */
  async function testConnection(): Promise<{ ok: boolean; count?: number; error?: string }> {
    testingConnection.value = true
    try {
      // Same discovery path as "fetch models", so a missing `/v1` can still be
      // corrected for hand-typed endpoints (OpenCode keeps its exact base).
      const list = await loadModelList(true)
      cacheModelCapabilities(list)
      return { ok: true, count: list.length }
    } catch (e: any) {
      return { ok: false, error: e?.message || String(e) }
    } finally {
      testingConnection.value = false
    }
  }

  function rememberCustomEndpoint() {
    const current = endpoint.value.trim()
    if (!current || isOpenCodeEndpoint(current)) return
    localStorage.setItem(CUSTOM_ENDPOINT_KEY, current)
  }

  /** Keep the current key with its own preset instead of carrying it over. */
  function stashApiKey() {
    presetKeys.value = {
      ...presetKeys.value,
      [isOpenCode.value ? 'opencode' : 'custom']: apiKey.value,
    }
  }

  /** Switch the custom-API card to OpenCode without losing the typed endpoint. */
  function setOpenCodePreset() {
    setOpenCodeService(openCodeService.value ?? 'zen')
  }

  /** Restore the last hand-typed endpoint and its key, if any. */
  function setCustomPreset() {
    if (!isOpenCode.value) return
    stashApiKey()
    const remembered = localStorage.getItem(CUSTOM_ENDPOINT_KEY)
    endpoint.value = remembered ?? ''
    apiKey.value = presetKeys.value.custom ?? ''
    model.value = ''
    models.value = []
  }

  function setOpenCodeService(service: OpenCodeService) {
    const target = openCodeBaseFor(service)
    if (target === endpoint.value) return
    if (!isOpenCode.value) {
      rememberCustomEndpoint()
      stashApiKey()
      endpoint.value = target
      apiKey.value = presetKeys.value.opencode ?? ''
    } else {
      endpoint.value = target
    }
    model.value = ''
    models.value = []
  }

  async function save() {
    localStorage.setItem('exameow_ai_provider', aiProvider.value)
    rememberCustomEndpoint()
    stashApiKey()
    if (!isCloudflare() && !isTauri() && aiProvider.value === 'server') {
      // Server-provided AI needs no key, but web-search settings still need to persist.
      const existing = await api.loadConfig()
      await api.saveConfig({ ...(existing ?? buildConfig()), search: buildSearchConfig() })
      return
    }
    endpoint.value = normalizeEndpoint(endpoint.value)
    await api.saveConfig(buildConfig())
  }

  /** What the user chose; this is the shape that gets persisted. */
  function buildConfig(): AIConfig {
    return {
      endpoint: endpoint.value,
      api_key: apiKey.value,
      model: model.value,
      max_tokens: maxTokens.value ?? undefined,
      token_parameter: tokenParameter.value,
      temperature: temperature.value ?? undefined,
      omit_temperature: temperature.value === null,
      reasoning_effort: reasoningEffort.value || undefined,
      extra_prompt: extraPrompt.value.trim() || undefined,
      retries: retries.value,
      timeout_seconds: timeoutSeconds.value ?? undefined,
      search: buildSearchConfig(),
    }
  }

  /**
   * User intent plus the selected model's capability limits. Only used to build
   * requests; saving keeps the intent so switching models/providers does not
   * erase the user's temperature or reasoning choice.
   */
  function effectiveConfig(): AIConfig {
    const config = buildConfig()
    if (!isOpenCode.value) return config
    const capability = modelCaps.value[capKey(openCodeService.value, model.value)]
    if (!capability) return config
    if (capability.temperature === false) config.omit_temperature = true
    if (capability.reasoning === false) {
      config.reasoning_effort = undefined
    } else if (
      config.reasoning_effort &&
      capability.efforts &&
      !capability.efforts.includes(config.reasoning_effort)
    ) {
      config.reasoning_effort = undefined
    }
    return config
  }

  function buildSearchConfig(): SearchConfig {
    return {
      enabled: searchEnabled.value,
      provider: searchProvider.value,
      max_results: clampInt(searchMaxResults.value, 1, 10, 5),
      fetch_provider: fetchProvider.value,
      max_content_chars: clampInt(maxContentChars.value, 500, 20000, 4000),
      crawl_limit: clampInt(crawlLimit.value, 1, 10, 5),
      keys: { ...searchKeys.value },
      tools_enabled: toolsEnabled.value,
      max_tool_rounds: clampInt(maxToolRounds.value, 1, 5, 3),
    }
  }

  function getSearchConfig(): SearchConfig | null {
    if (!searchConfigured.value) return null
    return buildSearchConfig()
  }

  function getSearchSettings(): SearchConfig {
    return buildSearchConfig()
  }

  function getToolOptions(): ChatToolOptions | null {
    if (!toolsEnabled.value) return null
    const searchKey = searchApiKey.value.trim()
    const names: ChatToolName[] = []
    if (searchKey) names.push('web_search')
    if (fetchConfigured.value) {
      names.push('web_fetch')
      if (crawlSupported.value) names.push('web_crawl')
    }
    if (names.length === 0) return null

    const config: ChatToolConfig = {
      max_rounds: clampInt(maxToolRounds.value, 1, 5, 3),
    }
    if (searchKey) {
      config.search = {
        provider: searchProvider.value,
        api_key: searchKey,
        max_results: clampInt(searchMaxResults.value, 1, 10, 5),
      }
    }
    if (fetchConfigured.value) {
      config.fetch = {
        provider: fetchProvider.value,
        api_key: fetchApiKey.value.trim(),
        max_chars: clampInt(maxContentChars.value, 500, 20000, 4000),
        crawl_limit: clampInt(crawlLimit.value, 1, 10, 5),
      }
    }
    return { names, config }
  }

  function getConfig(): AIConfig {
    if (!isCloudflare() && !isTauri() && aiProvider.value === 'server') {
      return { ...effectiveConfig(), endpoint: '', api_key: '' }
    }
    return effectiveConfig()
  }

  function setProvider(provider: AIProvider) {
    aiProvider.value = provider
    models.value = []
    if (provider === 'cf-free' && !model.value) {
      model.value = DEFAULT_CF_MODEL
    }
    if (provider === 'server' && !model.value && serverInfo.value?.model) {
      model.value = serverInfo.value.model
    }
  }

  return {
    endpoint,
    apiKey,
    model,
    maxTokens,
    tokenParameter,
    temperature,
    reasoningEffort,
    extraPrompt,
    retries,
    timeoutSeconds,
    models,
    loading,
    testingConnection,
    configured,
    aiProvider,
    serverInfo,
    openCodeService,
    isOpenCode,
    searchEnabled,
    searchProvider,
    searchApiKey,
    searchMaxResults,
    fetchProvider,
    fetchApiKey,
    maxContentChars,
    crawlLimit,
    crawlSupported,
    toolsEnabled,
    maxToolRounds,
    searchConfigured,
    fetchConfigured,
    loadSaved,
    fetchModels,
    testConnection,
    setOpenCodePreset,
    setCustomPreset,
    setOpenCodeService,
    save,
    getConfig,
    getSearchConfig,
    getSearchSettings,
    getToolOptions,
    setProvider,
  }
})
