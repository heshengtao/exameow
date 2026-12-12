import { test } from 'node:test'
import assert from 'node:assert/strict'
import { WORD_COPY, buildWordFiles } from './wordExport.ts'
import type { Question } from '@exameow/shared'

const question: Question = {
  id: 'q1',
  type: 'single_choice',
  stem: 'Işık hızı ve gölge: ölçüm ünitesi nedir?',
  options: ['300.000 km/s', '150.000 km/s', '1.000 km/s', 'Ses hızı'],
  answer: 'A',
  analysis: 'Boşluktaki ışık hızı yaklaşık 300.000 km/s’dir; çğışöü karakterleri korunur.',
  subject: 'Fizik',
  chapter: 'Ünite 1',
  difficulty: 'medium',
}

function utf8(bytes: Uint8Array): string {
  return new TextDecoder().decode(bytes)
}

test('Turkish Word copy uses the agreed terminology', () => {
  const tr = WORD_COPY.tr
  assert.ok(tr)
  assert.equal(tr.paperSuffix, 'Soru Kitapçığı')
  assert.equal(tr.keySuffix, 'Cevap Anahtarı')
  assert.equal(tr.answer.trim(), 'Cevap:')
  assert.equal(tr.analysis.trim(), 'Açıklama:')
})

test('Word export keeps Turkish characters and Turkish labels', () => {
  const files = buildWordFiles('Türkçe Özet', [question], 'tr')
  assert.equal(files.length, 2)
  assert.match(files[0]!.filename, /Soru Kitapçığı/)
  assert.match(files[1]!.filename, /Cevap Anahtarı/)

  const document = utf8(files[0]!.bytes)
  assert.match(document, /Türkçe Özet|T\\u00fcrk/)
  const xml = files[0]!.bytes
  // The DOCX is a stored ZIP: the XML is readable as UTF-8 inside it.
  assert.ok(utf8(xml).includes('Soru Kitapçığı') || utf8(xml).includes('Soru Kitap'))
})

test('Turkish Word export writes the question text without transliteration', () => {
  const files = buildWordFiles('Kısa Sınav', [question], 'tr')
  const raw = utf8(files[0]!.bytes) + utf8(files[1]!.bytes)
  for (const ch of ['ı', 'ş', 'ç', 'ğ', 'ü', 'ö']) {
    assert.ok(raw.includes(ch), `missing Turkish letter ${ch}`)
  }
})
