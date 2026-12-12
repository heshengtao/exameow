import { test } from 'node:test'
import assert from 'node:assert/strict'
import { QuestionType, type AIConfig, type ExamParams } from '@exameow/shared'
import { callCustomAI, extractJsonPayload } from './aiClient.ts'

test('extracts a fenced or prose-wrapped JSON array', () => {
  const body = '[{"id":"q1"}]'
  assert.equal(extractJsonPayload(body), body)
  assert.equal(extractJsonPayload('```json\n' + body + '\n```'), body)
  assert.equal(extractJsonPayload('Here you go:\n' + body + '\nDone.'), body)
})

test('extracts the wrapper object form', () => {
  const body = '{"questions":[{"id":"q1"}]}'
  assert.equal(extractJsonPayload(body), body)
  assert.equal(extractJsonPayload('Sure:\n' + body), body)
})

test('rejects truncated or unbalanced JSON', () => {
  assert.throws(() => extractJsonPayload('[{"id":"q1"}'), /truncated/)
  assert.throws(() => extractJsonPayload('[{"id":"q1"}}'), /unbalanced/)
  assert.throws(() => extractJsonPayload('no json here'), /no JSON/)
})

test('brackets inside strings do not end the payload', () => {
  const body = '[{"stem":"A [ bracket } brace?"}]'
  assert.equal(extractJsonPayload(body), body)
})

test('a balanced but non-question payload is rejected by the parser', async () => {
  const originalFetch = globalThis.fetch
  globalThis.fetch = (async () =>
    new Response(JSON.stringify({ choices: [{ message: { content: 'Here: [1]' } }] }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    })) as typeof fetch
  const params: ExamParams = {
    question_types: [QuestionType.SingleChoice],
    count: 1,
    difficulty: 'easy',
    language: 'tr',
  }
  const config: AIConfig = {
    endpoint: 'https://api.example.com/v1',
    api_key: 'test',
    model: 'test',
    temperature: 0.7,
    omit_temperature: false,
  }
  try {
    await assert.rejects(() => callCustomAI('Belge', params, config), /not a question array/)
  } finally {
    globalThis.fetch = originalFetch
  }
})
