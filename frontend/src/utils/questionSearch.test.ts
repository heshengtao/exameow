import { test } from 'node:test'
import assert from 'node:assert/strict'
import { QuestionType } from '@exameow/shared'
import type { Question, QuestionBank } from '@exameow/shared'
import { normalizeText, searchQuestions } from './questionSearch.ts'

const nfd = (value: string) => value.normalize('NFD')

function question(id: string, stem: string, options: string[] = []): Question {
  return {
    id,
    type: QuestionType.SingleChoice,
    stem,
    options,
    answer: 'A',
    analysis: '',
  }
}

function bank(id: string, name: string, questions: Question[]): QuestionBank {
  return { id, name, questions, createdAt: 0, source: 'ai-generated' }
}

const settings = { bankIds: null, scope: 'stem' as const, types: null }

test('normalizeText folds upper-case English like lower-case English', () => {
  assert.equal(normalizeText('INSULIN'), normalizeText('insulin'))
  assert.equal(normalizeText('FILL IN THE BLANK'), normalizeText('fill in the blank'))
  // Width folding still happens.
  assert.equal(normalizeText('ＡＢＣ'), 'abc')
})

test('normalizeText is diacritic-tolerant for Turkish', () => {
  assert.equal(normalizeText('IŞIK'), normalizeText('ışık'))
  assert.equal(normalizeText('IŞIK'), 'isik')
  assert.equal(normalizeText('İSTANBUL'), 'istanbul')
  assert.equal(normalizeText(nfd('İstanbul')), 'istanbul')
})

test('an upper-case English query finds lower-case English content', () => {
  const banks = [
    bank('b1', 'Bio', [
      question('q1', 'Insulin is a hormone.', ['Pancreas', 'Liver']),
      question('q2', 'The heart pumps blood.', ['Yes', 'No']),
    ]),
  ]
  const hits = searchQuestions('INSULIN', banks, settings)
  assert.deepEqual(hits.map((hit) => hit.question.id), ['q1'])
  assert.equal(hits[0]!.tier, 'exact')
})

test('a diacritic-free query finds Turkish content and vice versa', () => {
  const banks = [
    bank('b1', 'Fizik', [
      question('q1', 'Işık hızı nedir?', ['c', '2c']),
      question('q2', 'Ses hızı nedir?', ['340 m/s', '3 m/s']),
    ]),
  ]
  // Keyboard-only query for "ışık hızı".
  const hits = searchQuestions('isik hizi', banks, { ...settings, scope: 'stem_options' })
  assert.ok(hits.some((hit) => hit.question.id === 'q1'))
  assert.ok(!hits.some((hit) => hit.question.id === 'q2'))
  // Upper-case Turkish query still finds the same row.
  const upper = searchQuestions('IŞIK HIZI', banks, { ...settings, scope: 'stem_options' })
  assert.ok(upper.some((hit) => hit.question.id === 'q1'))
})

test('unrelated queries do not match', () => {
  const banks = [bank('b1', 'Bio', [question('q1', 'Insulin is a hormone.', ['Pancreas'])])]
  // No shared bigrams at all — search is fuzzy but not arbitrary.
  assert.deepEqual(searchQuestions('zurafa', banks, settings), [])
})
