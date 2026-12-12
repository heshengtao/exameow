import type { LocaleMessages } from '@/i18n/locales'

/**
 * Turns raw backend / transport errors into something a human can act on.
 *
 * The technical text is never thrown away: the localized explanation is put in
 * front and the original error follows in parentheses, so bug reports still
 * carry the real message from the Axum server, the Cloudflare Worker or the
 * model endpoint.
 */

export type Translate = (key: keyof LocaleMessages, params?: Record<string, string | number>) => string

type MessageKey = keyof LocaleMessages

interface MessageRule {
  pattern: RegExp
  key: MessageKey
}

/** Transport status codes: matched only when the message actually looks like an HTTP status. */
function statusOf(message: string): number | null {
  const explicit = message.match(/(?:http|https|status|statuscode|code|error)\s*[:=]?\s*(\d{3})\b/i)
  const parenthesised = message.match(/\((\d{3})\)/)
  const raw = explicit?.[1] ?? parenthesised?.[1]
  if (!raw) return null
  const code = Number(raw)
  return code >= 100 && code <= 599 ? code : null
}

const STATUS_RULES: Record<number, MessageKey> = {
  401: 'errApiKeyRejected',
  403: 'errForbidden',
  404: 'errNotFound',
  408: 'errTimeout',
  429: 'errRateLimited',
}

const CONTEXT_PATTERN =
  /context length|context_length|maximum context|too many tokens|token limit|reduce the length/i
const NETWORK_PATTERN =
  /failed to fetch|fetch failed|networkerror|network error|load failed|econnrefused|econnreset|enotfound|enetunreach|dns|err_network|err_internet|connection (?:refused|reset|closed)|offline/i
const JSON_PATTERN =
  /unexpected token|json\.parse|json parse error|failed to parse (?:json|response|body)|invalid json|unexpected end of json|not valid json|ai response (?:contains no json|json is truncated|has unbalanced json|is not a question array|is neither an array|has no questions)/i
const TRUNCATED_PATTERN = /response was truncated|finish_reason[^\n]{0,20}length|output was cut off/i
const MISSING_KEY_PATTERN = /api[ _-]?key|apikey|unauthorized|no auth|missing key/i
const QUOTA_PATTERN = /quota|free tier|daily limit|exceeded your current/i
const TIMEOUT_PATTERN = /timed? ?out|timeout|etimedout|deadline exceeded/i
const SERVER_PATTERN = /internal server error|bad gateway|service unavailable|gateway time-?out|upstream error/i

const BACKEND_RULES: MessageRule[] = [
  { pattern: /no file uploaded/i, key: 'errNoFile' },
  { pattern: /file too large|payload too large|request entity too large/i, key: 'errFileTooLarge' },
  { pattern: /expected multipart\/form-data|failed to parse form data|multipart/i, key: 'errInvalidParams' },
  { pattern: /file parse error|could not parse file|parse file/i, key: 'errFileParse' },
  { pattern: /no params provided|invalid params json|invalid params|missing params/i, key: 'errInvalidParams' },
  { pattern: /question is empty|user answer is empty|messages are empty|is empty/i, key: 'errEmptyInput' },
  { pattern: /ai request failed|ai request/i, key: 'errAiRequest' },
  { pattern: /demo quota is exhausted|quota is exhausted|quota/i, key: 'errQuotaExhausted' },
  { pattern: /too many requests|rate limit/i, key: 'errRateLimited' },
  { pattern: /search error|search failed/i, key: 'errSearchFailed' },
  { pattern: /fetch error|crawl error/i, key: 'errFetchFailed' },
]

/**
 * OpenCode reports provider-side failures with a typed body such as
 * `{"error":{"type":"FreeTierError",...}}`. These are more specific than the
 * bare status code, so they are matched before the generic 401/403/429 map.
 */
const OPENCODE_RULES: MessageRule[] = [
  {
    pattern: /freetiererror|opencode[^\n]*free|free[^\n]*opencode/i,
    key: 'errOpenCodeFree',
  },
  {
    pattern: /entitlementerror|subscription required|no active (?:go|subscription)|not entitled/i,
    key: 'errModelAccess',
  },
  {
    pattern: /insufficient_quota|usage_not_included|credit ?limit ?exceeded|budget ?limit ?error|go ?usage ?limit|free ?usage ?limit|billing_error|out of credits/i,
    key: 'errQuotaExceeded',
  },
  {
    pattern: /unsupported (?:parameter|value)|reasoning_effort[^\n]{0,40}(?:not supported|unsupported)|temperature[^\n]{0,40}(?:not supported|unsupported)|parameter[^\n]{0,40}not supported/i,
    key: 'errModelUnsupported',
  },
  {
    pattern: /model_not_found|(?:model|model id)[^\n]{0,40}(?:not found|unavailable|does not exist)/i,
    key: 'errModelAccess',
  },
  {
    pattern: /missingsessionid|x-opencode-session/i,
    key: 'errAiRequest',
  },
]

export function errorHintKey(message: string): MessageKey | null {
  const text = (message ?? '').trim()
  if (!text) return null

  for (const rule of OPENCODE_RULES) {
    if (rule.pattern.test(text)) return rule.key
  }

  const status = statusOf(text)
  if (status !== null) {
    const statusKey = STATUS_RULES[status]
    if (statusKey) return statusKey
    if (status >= 500) return 'errServerError'
  }

  if (TIMEOUT_PATTERN.test(text)) return 'errTimeout'
  if (SERVER_PATTERN.test(text)) return 'errServerError'
  if (TRUNCATED_PATTERN.test(text)) return 'errContextTooLong'
  if (CONTEXT_PATTERN.test(text)) return 'errContextTooLong'
  if (QUOTA_PATTERN.test(text)) return 'errQuotaExhausted'
  if (JSON_PATTERN.test(text)) return 'errBadResponse'
  if (NETWORK_PATTERN.test(text)) return 'errNetwork'
  if (MISSING_KEY_PATTERN.test(text)) return 'errMissingApiKey'

  for (const rule of BACKEND_RULES) {
    if (rule.pattern.test(text)) return rule.key
  }
  return null
}

const FATAL_HINTS = new Set<MessageKey>([
  'errApiKeyRejected',
  'errForbidden',
  'errNotFound',
  'errMissingApiKey',
  'errInvalidParams',
  'errModelAccess',
  'errOpenCodeFree',
  'errModelUnsupported',
  'errQuotaExceeded',
  'errQuotaExhausted',
])

/**
 * True when retrying or re-splitting the same request cannot help (bad key,
 * missing model access, unsupported parameter, exhausted quota). Callers use
 * this to avoid burning extra API calls on a configuration error.
 */
export function isFatalAIError(message: string): boolean {
  const key = errorHintKey(message)
  return key !== null && FATAL_HINTS.has(key)
}

/**
 * Returns `hint (original message)` when the error is recognizable,
 * and the untouched message otherwise.
 */
export function localizeError(message: string, t: Translate): string {
  const raw = (message ?? '').trim()
  if (!raw) return raw

  const key = errorHintKey(raw)
  if (!key) return raw

  const hint = t(key)
  if (!hint || hint === key) return raw
  // Never prepend a hint that is already part of the message.
  if (raw.startsWith(hint) || raw.includes(`(${hint})`)) return raw
  return `${hint} (${raw})`
}
