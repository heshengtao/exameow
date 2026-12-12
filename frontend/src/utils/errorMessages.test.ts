import { test } from 'node:test'
import assert from 'node:assert/strict'
import { errorHintKey, localizeError } from './errorMessages.ts'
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
