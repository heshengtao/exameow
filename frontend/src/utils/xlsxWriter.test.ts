import { test } from 'node:test'
import assert from 'node:assert/strict'
import type { Question } from '@exameow/shared'
import { buildXlsx } from './xlsxWriter.ts'

// buildXlsx produces a stored (uncompressed) ZIP, so the shared-strings part is
// readable UTF-8. This checks the answer cell without unzipping. Cells are
// written as `<t xml:space="preserve">value</t>`.
function sharedStrings(questions: Question[]): string {
  return new TextDecoder().decode(buildXlsx(questions).buffer)
}

function tf(answer: string): Question {
  return { id: `t-${answer}`, type: 'true_false', stem: 'Soru', options: [], answer, analysis: '' }
}

test('true/false answers export as √/× with case-insensitive Turkish folding', () => {
  const xml = sharedStrings([tf('dOĞRu'), tf('tRuE'), tf('A'), tf('YANLIŞ'), tf('B'), tf('f')])
  assert.ok(xml.includes('>√</t>'), 'true answers map to √')
  assert.ok(xml.includes('>×</t>'), 'false answers map to ×')
  for (const raw of ['dOĞRu', 'tRuE', 'A', 'YANLIŞ', 'B', 'f', 'DOĞRU']) {
    assert.ok(!xml.includes(`>${raw}</t>`), `raw answer ${raw} must not be exported`)
  }
})

test('unrecognized or empty true/false answers pass through untouched', () => {
  const xml = sharedStrings([tf('belirsiz'), tf('')])
  assert.ok(xml.includes('>belirsiz</t>'))
  assert.ok(!xml.includes('>√</t>'))
  assert.ok(!xml.includes('>×</t>'))
})
