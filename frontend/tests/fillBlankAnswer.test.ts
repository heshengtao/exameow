import { test } from 'node:test'
import assert from 'node:assert/strict'
import { matchesFillBlank, normalizeFillBlank } from '../src/utils/fillBlankAnswer.ts'

// A blank is typed, so the same correct answer arrives with presentation noise.
// These cases must match `workers/src/relay.ts` and `packages/server/src/relay.rs`.

test('presentation noise does not change the answer', () => {
  assert.equal(matchesFillBlank('北京', '北京'), true)
  assert.equal(matchesFillBlank('北京。', '北京'), true)
  assert.equal(matchesFillBlank('北京．', '北京'), true)
  assert.equal(matchesFillBlank('ＡＢＣ', 'ABC'), true)
  assert.equal(matchesFillBlank('an  apple', 'an apple'), true)
  assert.equal(matchesFillBlank('  Beijing ', 'beijing'), true)
  assert.equal(matchesFillBlank('3.14。', '3.14'), true)
})

test('a genuinely different answer is still wrong', () => {
  assert.equal(matchesFillBlank('上海', '北京'), false)
  assert.equal(matchesFillBlank('beijin', 'beijing'), false)
  assert.equal(matchesFillBlank('3.15', '3.14'), false)
})

test('author alternatives are accepted, slashes inside an answer are not', () => {
  assert.equal(matchesFillBlank('北京', '北京/Beijing'), true)
  assert.equal(matchesFillBlank('Beijing', '北京/Beijing'), true)
  assert.equal(matchesFillBlank('北京', '北京（或 Beijing）'), false) // not an alternative syntax we accept
  // "km/h", "2/3" and "TCP/IP" are single answers — the CJK guard keeps them whole.
  assert.equal(matchesFillBlank('km', 'km/h'), false)
  assert.equal(matchesFillBlank('km/h', 'km/h'), true)
  assert.equal(matchesFillBlank('2', '2/3'), false)
  assert.equal(matchesFillBlank('TCP', 'TCP/IP'), false)
  assert.equal(matchesFillBlank('TCP/IP', 'TCP/IP'), true)
})

// The regression: Turkish folding was applied to every answer, so an English
// reference "insulin" could never match a typed "INSULIN". Grading now accepts
// a match under either fold, and the two folds stay mutually exclusive.
test('English answers keep the ASCII I rule', () => {
  assert.equal(matchesFillBlank('INSULIN', 'insulin'), true)
  assert.equal(matchesFillBlank('insulin', 'INSULIN'), true)
  assert.equal(matchesFillBlank('FILL', 'fill'), true)
  assert.equal(matchesFillBlank('SINGLE', 'single'), true)
  assert.equal(matchesFillBlank('ISLAM', 'islam'), true)
})

test('Turkish answers keep the dotless/dotted I rule', () => {
  assert.equal(matchesFillBlank('IŞIK', 'ışık'), true)
  assert.equal(matchesFillBlank('ışık', 'IŞIK'), true)
  assert.equal(matchesFillBlank('İSTANBUL', 'istanbul'), true)
  assert.equal(matchesFillBlank('istanbul', 'İSTANBUL'), true)
})

test('answer grading never ignores diacritics', () => {
  // These must stay wrong: `foldForSearch` is search-only.
  assert.equal(matchesFillBlank('ışık', 'isik'), false)
  assert.equal(matchesFillBlank('isik', 'ışık'), false)
  assert.equal(matchesFillBlank('sıkı', 'siki'), false)
  assert.equal(matchesFillBlank('siki', 'sıkı'), false)
})

test('NFC and NFD spellings of the same answer grade equal', () => {
  for (const word of ['İstanbul', 'ışık', 'çğü']) {
    assert.notEqual(word.normalize('NFC'), word.normalize('NFD'), `${word} should decompose`)
    assert.equal(matchesFillBlank(word.normalize('NFC'), word.normalize('NFD')), true, word)
    assert.equal(matchesFillBlank(word.normalize('NFD'), word.normalize('NFC')), true, word)
  }
})

test('an empty answer is never correct', () => {
  assert.equal(matchesFillBlank(null, '北京'), false)
  assert.equal(matchesFillBlank('', '北京'), false)
  assert.equal(matchesFillBlank('   ', '北京'), false)
  assert.equal(matchesFillBlank('。', '北京'), false)
})

test('normalisation is idempotent', () => {
  for (const value of ['北京。', 'ＡＢＣ', 'an  apple', 'beijing']) {
    const once = normalizeFillBlank(value)
    assert.equal(normalizeFillBlank(once), once, value)
  }
})
