import { test } from 'node:test'
import assert from 'node:assert/strict'
import { assemblePdfText, normalizeCompatChars, normalizePageText } from './pdfText.ts'

// The browser PDF pipeline used to re-join hyphenated line breaks in two
// implementations (here and in packages/core/src/parser/pdf.rs). The rule also
// rewrote real compounds, ranges and list markers, and the Rust side even ran
// across page boundaries. These tests pin the lossless behaviour.

test('normalizePageText keeps a hyphenated line break instead of welding words', () => {
  // pdf.js hands over fragments, joined with a space: "kelime-" + "sonu".
  assert.equal(normalizePageText(['kelime-', 'sonu']), 'kelime- sonu')
  assert.equal(normalizePageText(['self-', 'esteem']), 'self- esteem')
  assert.equal(normalizePageText(['e-', 'posta']), 'e- posta')
})

test('normalizePageText never welds a numeric range, list marker or dash', () => {
  assert.equal(normalizePageText(['2019-', '2020']), '2019- 2020')
  assert.equal(normalizePageText(['madde', '- alt madde']), 'madde - alt madde')
  assert.equal(normalizePageText(['bitti', '-', 'sonra']), 'bitti - sonra')
  assert.equal(normalizePageText(['2019–', '2020']), '2019– 2020')
  assert.equal(normalizePageText(['ısı', '—', 'ölçüm']), 'ısı — ölçüm')
})

test('normalizePageText leaves URLs, code and headings alone', () => {
  assert.equal(normalizePageText(['https://ornek.test/a-', 'b']), 'https://ornek.test/a- b')
  assert.equal(normalizePageText(['kod: if a-1 < 0']), 'kod: if a-1 < 0')
  assert.equal(normalizePageText(['Başlık-', 'Devam']), 'Başlık- Devam')
})

test('normalizePageText collapses whitespace and keeps Turkish text byte for byte', () => {
  const sentence = 'Öğrenciler sınavda başarılı olmak için düzenli çalışmalıdır.'
  assert.equal(normalizePageText([sentence]), sentence)
  assert.equal(normalizePageText(['  Çığlık,  ', '', ' şölen, güneş, özgürlük. ']), 'Çığlık, şölen, güneş, özgürlük.')
  assert.equal(normalizePageText(['İSTANBUL ve IŞIK']), 'İSTANBUL ve IŞIK')
})

test('normalizePageText repairs CJK compatibility code points only', () => {
  assert.equal(normalizePageText(['⼈⼤⽹']), '人大网')
  assert.equal(normalizeCompatChars('Türkçe ığüşöçİ'), 'Türkçe ığüşöçİ')
})

test('pages stay separate: a hyphen at a page end never reaches the next page', () => {
  const text = assemblePdfText(['Birinci sayfa: kelime-', 'sonu ile devam eder.'])
  assert.equal(text, 'Birinci sayfa: kelime-\n\nsonu ile devam eder.')
  assert.equal(text.includes('kelimesonu'), false)
  assert.equal(text.includes('kelime-\nsonu'), false)
})

test('pages keep document order', () => {
  const text = assemblePdfText(['Birinci sayfa.', 'İkinci sayfa.', 'Üçüncü sayfa.'])
  assert.equal(text, 'Birinci sayfa.\n\nİkinci sayfa.\n\nÜçüncü sayfa.')
  assert.ok(text.indexOf('Birinci') < text.indexOf('İkinci'))
  assert.ok(text.indexOf('İkinci') < text.indexOf('Üçüncü'))
})
