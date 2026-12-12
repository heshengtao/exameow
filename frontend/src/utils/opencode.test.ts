import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  OPENCODE_GO_BASE,
  OPENCODE_ZEN_BASE,
  isOpenCodeEndpoint,
  openCodeBaseFor,
  openCodeRequestHeaders,
  openCodeServiceOf,
  type AIRequestOptions,
  type AIConfig,
} from '@exameow/shared'
import { chatRequest } from './chatRequest.ts'
import { fetchModelsFromEndpoint } from './modelList.ts'

const baseOptions: AIRequestOptions = {
  token_parameter: 'max_tokens',
  omit_temperature: false,
  retries: 0,
}

function configFor(endpoint: string): AIConfig {
  return { endpoint, api_key: 'oc_sk_test', model: 'deepseek-v4.1-flash' }
}

test('OpenCode bases are the documented OpenAI-compatible endpoints', () => {
  assert.equal(OPENCODE_ZEN_BASE, 'https://opencode.ai/inference/openai/v1')
  assert.equal(OPENCODE_GO_BASE, 'https://opencode.ai/inference/go/openai/v1')
  assert.equal(openCodeBaseFor('zen'), OPENCODE_ZEN_BASE)
  assert.equal(openCodeBaseFor('go'), OPENCODE_GO_BASE)
})

test('only real OpenCode hosts are detected', () => {
  assert.equal(isOpenCodeEndpoint(OPENCODE_ZEN_BASE), true)
  assert.equal(isOpenCodeEndpoint(OPENCODE_GO_BASE), true)
  assert.equal(isOpenCodeEndpoint('https://opencode.ai/zen/v1'), true)
  assert.equal(isOpenCodeEndpoint('https://evilopencode.ai/v1'), false)
  assert.equal(isOpenCodeEndpoint('https://opencode.ai.example.com/v1'), false)
  assert.equal(isOpenCodeEndpoint('https://api.openai.com/v1'), false)
  assert.equal(isOpenCodeEndpoint('not a url'), false)
})

test('Zen and Go are not mixed up', () => {
  assert.equal(openCodeServiceOf(OPENCODE_ZEN_BASE), 'zen')
  assert.equal(openCodeServiceOf(OPENCODE_GO_BASE), 'go')
  assert.equal(openCodeServiceOf('https://opencode.ai/zen/go/v1'), 'go')
  assert.equal(openCodeServiceOf('https://api.openai.com/v1'), null)
})

test('the session header is stable and only sent to OpenCode', () => {
  const headers = openCodeRequestHeaders(OPENCODE_ZEN_BASE)
  assert.match(headers['x-opencode-session']!, /^ses_[a-z0-9]+$/i)
  assert.equal(headers['x-opencode-session'], openCodeRequestHeaders(OPENCODE_GO_BASE)['x-opencode-session'])
  assert.deepEqual(openCodeRequestHeaders('https://api.openai.com/v1'), {})
})

test('chat requests hit <base>/chat/completions exactly once', async () => {
  const originalFetch = globalThis.fetch
  const calls: Array<{ url: string; init?: RequestInit }> = []
  globalThis.fetch = (async (url: string | URL | Request, init?: RequestInit) => {
    calls.push({ url: String(url), init })
    return new Response(JSON.stringify({ choices: [{ message: { content: 'ok' } }] }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    })
  }) as typeof fetch

  try {
    const content = await chatRequest('sys', 'user', configFor(OPENCODE_GO_BASE), baseOptions)
    assert.equal(content, 'ok')
    assert.equal(calls.length, 1)
    assert.equal(calls[0]!.url, `${OPENCODE_GO_BASE}/chat/completions`)
    assert.ok(!calls[0]!.url.includes('/v1/v1'))
    const headers = calls[0]!.init!.headers as Record<string, string>
    assert.equal(headers.Authorization, 'Bearer oc_sk_test')
    assert.ok(headers['x-opencode-session'])
    const body = JSON.parse(String(calls[0]!.init!.body))
    assert.equal(body.model, 'deepseek-v4.1-flash')
    assert.equal(body.reasoning_effort, undefined)
    assert.equal(body.temperature, undefined)
  } finally {
    globalThis.fetch = originalFetch
  }
})

test('non-OpenCode providers get no OpenCode-only header', async () => {
  const originalFetch = globalThis.fetch
  let headers: Record<string, string> = {}
  globalThis.fetch = (async (_url: string | URL | Request, init?: RequestInit) => {
    headers = init!.headers as Record<string, string>
    return new Response(JSON.stringify({ choices: [{ message: { content: 'ok' } }] }), { status: 200 })
  }) as typeof fetch

  try {
    await chatRequest('sys', 'user', configFor('https://api.example.com/v1'), baseOptions)
    assert.equal(headers.Authorization, 'Bearer oc_sk_test')
    assert.equal(headers['x-opencode-session'], undefined)
  } finally {
    globalThis.fetch = originalFetch
  }
})

test('model list keeps chat models, drops free ones, and stays CORS-safe', async () => {
  const originalFetch = globalThis.fetch
  let requestedUrl = ''
  let requestedHeaders: Record<string, string> = {}
  globalThis.fetch = (async (url: string | URL | Request, init?: RequestInit) => {
    requestedUrl = String(url)
    requestedHeaders = init!.headers as Record<string, string>
    return new Response(
      JSON.stringify({
        data: [
          { id: 'glm-5.3', name: 'GLM 5.3', type: 'chat', cost: { text: { input: { price: 0.15 } } } },
          { id: 'deepseek-v4.1-flash-free', name: 'DeepSeek Free', type: 'chat', cost: { text: { input: { price: 0 } } } },
          { id: 'text-embedding-3-small', name: 'Embedding', type: 'embedding' },
          { id: 'gpt-6.3-astra', name: 'GPT 6.3 Astra', type: 'chat', cost: { text: { input: { price: 8 } } } },
        ],
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } },
    )
  }) as typeof fetch

  try {
    const models = await fetchModelsFromEndpoint(OPENCODE_ZEN_BASE, 'oc_sk_test')
    assert.equal(requestedUrl, `${OPENCODE_ZEN_BASE}/models`)
    assert.equal(requestedHeaders.Authorization, 'Bearer oc_sk_test')
    // opencode.ai does not allow this header in the CORS preflight for /models.
    assert.equal(requestedHeaders['x-opencode-session'], undefined)
    assert.deepEqual(
      models.map((m) => m.id),
      ['glm-5.3', 'gpt-6.3-astra'],
    )
    assert.equal(models[0]!.name, 'GLM 5.3')
  } finally {
    globalThis.fetch = originalFetch
  }
})
