import { test } from 'node:test'
import assert from 'node:assert/strict'
import { turkishLower, foldForSearch, matchesQuery } from './turkish.ts'

test('turkishLower folds the dotted/dotless i pair the way Turkish does', () => {
  assert.equal(turkishLower('IŞIK'), 'ışık')
  assert.equal(turkishLower('İSTANBUL'), 'istanbul')
  assert.equal(turkishLower('I'), 'ı')
  assert.equal(turkishLower('İ'), 'i')
  // No combining dot may survive (that would break every equality check).
  assert.equal(turkishLower('İ').length, 1)
  assert.equal(turkishLower('İZMİR'), 'izmir')
})

test('turkishLower leaves other languages alone', () => {
  assert.equal(turkishLower('English STAYS'), 'english stays')
  assert.equal(turkishLower('ÄÖÜ'), 'äöü')
})

test('foldForSearch removes diacritics so a keyboard-only query still matches', () => {
  assert.equal(foldForSearch('IŞIK'), 'isik')
  assert.equal(foldForSearch('ÇĞİÖŞÜ'), 'cgiosu')
  assert.equal(foldForSearch('Öğretmen'), 'ogretmen')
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

test('matchesQuery tolerates diacritics but not different vowels', () => {
  // Tolerant fallback deliberately matches a diacritic-free query …
  assert.equal(matchesQuery('sıkı', 'siki'), true)
  // … but it never treats ı/i as the same letter.
  assert.equal(matchesQuery('kar', 'kır'), false)
})
