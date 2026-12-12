import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  answerForms,
  asciiLower,
  foldForSearch,
  matchesQuery,
  sameAnswer,
  turkishLower,
} from './turkish.ts'

const nfd = (value: string) => value.normalize('NFD')
const nfc = (value: string) => value.normalize('NFC')

test('turkishLower folds the dotted/dotless i pair the way Turkish does', () => {
  assert.equal(turkishLower('IŞIK'), 'ışık')
  assert.equal(turkishLower('İSTANBUL'), 'istanbul')
  assert.equal(turkishLower('I'), 'ı')
  assert.equal(turkishLower('İ'), 'i')
  // No combining dot may survive (that would break every equality check).
  assert.equal(turkishLower('İ').length, 1)
  assert.equal(turkishLower('İZMİR'), 'izmir')
  assert.equal(turkishLower('DOĞRU'), 'doğru')
})

test('turkishLower is Turkish semantics only — it corrupts English on purpose', () => {
  // This is the regression the answer helpers exist to avoid. Do not "fix" it
  // by using one global fold.
  assert.equal(turkishLower('INSULIN'), 'ınsulın')
  assert.equal(turkishLower('FILL'), 'fıll')
  // asciiLower is the English-correct fold.
  assert.equal(asciiLower('INSULIN'), 'insulin')
  assert.equal(asciiLower('FILL'), 'fill')
  assert.equal(asciiLower('IŞIK'), 'işik')
  assert.equal(asciiLower('İSTANBUL'), 'istanbul')
  assert.equal(asciiLower('ÄÖÜ'), 'äöü')
})

test('NFC and NFD spellings fold to the same value', () => {
  for (const word of ['İstanbul', 'ışık', 'çğü']) {
    assert.notEqual(nfc(word), nfd(word), `${word} should decompose`)
    assert.equal(turkishLower(nfd(word)), turkishLower(nfc(word)), word)
    assert.equal(asciiLower(nfd(word)), asciiLower(nfc(word)), word)
    assert.equal(sameAnswer(nfd(word), nfc(word)), true, word)
  }
  // NFD `İ` is `I` + U+0307; it must not fold to a dotless `ı`.
  assert.equal(turkishLower('I\u0307STANBUL'), 'istanbul')
})

test('answerForms exposes both folds for callers that need one explicitly', () => {
  assert.deepEqual(answerForms('INSULIN'), { turkish: 'ınsulın', ascii: 'insulin' })
  assert.deepEqual(answerForms('IŞIK'), { turkish: 'ışık', ascii: 'işik' })
})

test('sameAnswer accepts a match under either fold', () => {
  // English uppercase I: ASCII fold.
  assert.equal(sameAnswer('INSULIN', 'insulin'), true)
  assert.equal(sameAnswer('insulin', 'INSULIN'), true)
  assert.equal(sameAnswer('FILL', 'fill'), true)
  assert.equal(sameAnswer('SINGLE', 'single'), true)
  assert.equal(sameAnswer('ISLAM', 'islam'), true)
  // Turkish dotless/dotted I: Turkish fold.
  assert.equal(sameAnswer('IŞIK', 'ışık'), true)
  assert.equal(sameAnswer('ışık', 'IŞIK'), true)
  assert.equal(sameAnswer('İSTANBUL', 'istanbul'), true)
  assert.equal(sameAnswer('istanbul', 'İSTANBUL'), true)
})

test('sameAnswer is exact: diacritics and dotless i stay meaningful', () => {
  assert.equal(sameAnswer('ışık', 'isik'), false)
  assert.equal(sameAnswer('isik', 'ışık'), false)
  assert.equal(sameAnswer('sıkı', 'siki'), false)
  assert.equal(sameAnswer('siki', 'sıkı'), false)
  assert.equal(sameAnswer('çğü', 'cgu'), false)
  assert.equal(sameAnswer('', 'x'), false)
})

test('foldForSearch removes diacritics so a keyboard-only query still matches', () => {
  assert.equal(foldForSearch('IŞIK'), 'isik')
  assert.equal(foldForSearch('ışık'), 'isik')
  assert.equal(foldForSearch('İSTANBUL'), 'istanbul')
  assert.equal(foldForSearch('ÇĞİÖŞÜ'), 'cgiosu')
  assert.equal(foldForSearch('Öğretmen'), 'ogretmen')
  // English keeps its letters: this is the same tolerant fold as for Turkish.
  assert.equal(foldForSearch('INSULIN'), 'insulin')
})

test('matchesQuery is exact first, diacritic-tolerant second', () => {
  assert.equal(matchesQuery('Işık hızı nedir?', 'IŞIK'), true)
  assert.equal(matchesQuery('Işık hızı nedir?', 'ışık'), true)
  assert.equal(matchesQuery('Işık hızı nedir?', 'isik'), true)
  assert.equal(matchesQuery('Işık hızı nedir?', 'ISTANBUL'), false)
  assert.equal(matchesQuery('İstanbul', 'istanbul'), true)
  // An empty query matches everything (that is how filter boxes behave).
  assert.equal(matchesQuery('herhangi', ''), true)
})

test('matchesQuery works in both language directions', () => {
  // Upper-case English query vs lower-case English content (the regression).
  assert.equal(matchesQuery('insulin resistance', 'INSULIN'), true)
  assert.equal(matchesQuery('INSULIN RESISTANCE', 'insulin'), true)
  assert.equal(matchesQuery('fill in the blank', 'FILL'), true)
  // Diacritic-free Turkish query vs Turkish content and vice versa.
  assert.equal(matchesQuery('ışık kirliliği', 'ISIK'), true)
  assert.equal(matchesQuery('ISIK KIRLILIGI', 'ışık'), true)
  // Unrelated words never match.
  assert.equal(matchesQuery('insulin', 'isik'), false)
  assert.equal(matchesQuery('ışık', 'siki'), false)
})

test('matchesQuery tolerates diacritics but not different vowels', () => {
  // Tolerant fallback deliberately matches a diacritic-free query …
  assert.equal(matchesQuery('sıkı', 'siki'), true)
  // … but it never treats ı/i as the same letter.
  assert.equal(matchesQuery('kar', 'kır'), false)
})
