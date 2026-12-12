import { test } from 'node:test'
import assert from 'node:assert/strict'
import { errorHintKey, isFatalAIError, localizeError } from './errorMessages.ts'
import type { LocaleMessages } from '@/i18n/locales'

test('HTTP status codes map to the matching hint', () => {
  assert.equal(errorHintKey('AI request failed (401)'), 'errApiKeyRejected')
  assert.equal(errorHintKey('HTTP 403 Forbidden'), 'errForbidden')
  assert.equal(errorHintKey('status: 404'), 'errNotFound')
  assert.equal(errorHintKey('429 Too Many Requests'), 'errRateLimited')
  assert.equal(errorHintKey('HTTP 503'), 'errServerError')
})

test('transport and payload failures are recognized', () => {
  assert.equal(errorHintKey('TypeError: Failed to fetch'), 'errNetwork')
  assert.equal(errorHintKey('request timed out after 30s'), 'errTimeout')
  assert.equal(errorHintKey('This model maximum context length is 8192 tokens'), 'errContextTooLong')
  assert.equal(errorHintKey('Unexpected token < in JSON at position 0'), 'errBadResponse')
  assert.equal(errorHintKey('No file uploaded'), 'errNoFile')
  assert.equal(errorHintKey('Invalid params JSON'), 'errInvalidParams')
  assert.equal(errorHintKey('File parse error: bad zip'), 'errFileParse')
})

test('OpenCode typed errors get their own hints without breaking generic ones', () => {
  assert.equal(
    errorHintKey('HTTP 403: {"error":{"type":"FreeTierError","message":"free tier is only for OpenCode"}}'),
    'errOpenCodeFree',
  )
  assert.equal(
    errorHintKey('HTTP 403: {"error":{"type":"EntitlementError","message":"OpenCode Go subscription required."}}'),
    'errModelAccess',
  )
  assert.equal(
    errorHintKey('HTTP 429: {"error":{"type":"GoUsageLimitError","message":"limit reached"}}'),
    'errQuotaExceeded',
  )
  assert.equal(
    errorHintKey('HTTP 400: {"error":{"message":"Unsupported parameter: reasoning_effort"}}'),
    'errModelUnsupported',
  )
  assert.equal(
    errorHintKey('HTTP 404: {"error":{"code":"model_not_found"}}'),
    'errModelAccess',
  )
  // Existing generic mappings still win when the body carries no OpenCode type.
  assert.equal(errorHintKey('HTTP 403 Forbidden'), 'errForbidden')
  assert.equal(errorHintKey('429 Too Many Requests'), 'errRateLimited')
})

test('only configuration errors stop retries and request splitting', () => {
  assert.equal(isFatalAIError('HTTP 401 Unauthorized: invalid credential'), true)
  assert.equal(isFatalAIError('HTTP 403: model_not_found'), true)
  assert.equal(isFatalAIError('HTTP 400: Unsupported parameter: temperature'), true)
  assert.equal(isFatalAIError('HTTP 429: GoUsageLimitError'), true)
  // Transient failures must still be retryable (and splitting can help for
  // an over-long context).
  assert.equal(isFatalAIError('429 Too Many Requests'), false)
  assert.equal(isFatalAIError('HTTP 503 Service Unavailable'), false)
  assert.equal(isFatalAIError('request timed out'), false)
  assert.equal(isFatalAIError('TypeError: Failed to fetch'), false)
  assert.equal(isFatalAIError('context length exceeded'), false)
})

test('unrecognized messages are left untouched', () => {
  assert.equal(errorHintKey('something entirely new'), null)
  assert.equal(errorHintKey(''), null)
  assert.equal(localizeError('something entirely new', () => 'x'), 'something entirely new')
})

test('localizeError keeps the technical text for diagnostics', () => {
  const t = ((key: keyof LocaleMessages) => `TR:${String(key)}`) as any
  const out = localizeError('HTTP 401 Unauthorized', t)
  assert.equal(out, 'TR:errApiKeyRejected (HTTP 401 Unauthorized)')
})

test('localizeError never duplicates an existing hint', () => {
  const t = ((key: keyof LocaleMessages) => `TR:${String(key)}`) as any
  const once = localizeError('HTTP 401 Unauthorized', t)
  assert.equal(localizeError(once, t), once)
})

test('a missing translation key falls back to the raw error', () => {
  const t = ((key: keyof LocaleMessages) => String(key)) as any
  assert.equal(localizeError('HTTP 401 Unauthorized', t), 'HTTP 401 Unauthorized')
})
