import { Difficulty, QuestionType } from './types'
import type { Question } from './types'
import { generateCsvContent, generateXlsxBuffer } from './export'

function assertEqual<T>(actual: T, expected: T, message: string): void {
  if (actual !== expected) throw new Error(`${message}: expected ${String(expected)}, got ${String(actual)}`)
}

function csvRow(content: string, rowIndex: number): string[] {
  const rows = content.replace(/^\uFEFF/, '').split('\n')
  return rows[rowIndex]!.split(',').map((cell) => cell.slice(1, -1).replace(/""/g, '"'))
}

const questions: Question[] = [
  {
    id: 'q1', type: QuestionType.SingleChoice, stem: 'Populated', options: ['A'], answer: 'A', analysis: '',
    subject: 'Subject', chapter: 'Chapter', difficulty: Difficulty.Hard,
  },
  {
    id: 'q2', type: QuestionType.ShortAnswer, stem: 'Missing', options: [], answer: 'Answer', analysis: '',
  },
]

const csv = generateCsvContent(questions)
assertEqual(csvRow(csv, 0)[14], '难度', 'Worker CSV difficulty header position')
assertEqual(csvRow(csv, 1)[14], '困难', 'Worker CSV populated difficulty position')
assertEqual(csvRow(csv, 2)[14], '', 'Worker CSV missing difficulty position')

function unzipStoredFile(zip: Uint8Array, wantedName: string): string {
  const decoder = new TextDecoder()
  const view = new DataView(zip.buffer, zip.byteOffset, zip.byteLength)
  for (let offset = 0; offset + 30 <= zip.byteLength;) {
    if (view.getUint32(offset, true) !== 0x04034b50) break
    const nameLength = view.getUint16(offset + 26, true)
    const extraLength = view.getUint16(offset + 28, true)
    const compressedSize = view.getUint32(offset + 18, true)
    const name = decoder.decode(zip.subarray(offset + 30, offset + 30 + nameLength))
    const dataStart = offset + 30 + nameLength + extraLength
    if (name === wantedName) return decoder.decode(zip.subarray(dataStart, dataStart + compressedSize))
    offset = dataStart + compressedSize
  }
  throw new Error(`missing ZIP entry ${wantedName}`)
}

const sheet = unzipStoredFile(generateXlsxBuffer(questions), 'xl/worksheets/sheet1.xml')
const shared = unzipStoredFile(generateXlsxBuffer(questions), 'xl/sharedStrings.xml')
assertEqual(sheet.includes('r="O1"'), true, 'Worker XLSX difficulty header column')
assertEqual(sheet.includes('r="O2"'), true, 'Worker XLSX populated difficulty column')
assertEqual(sheet.includes('r="O3"'), true, 'Worker XLSX missing difficulty column')
assertEqual(shared.includes('<t>难度</t>'), true, 'Worker XLSX difficulty header')
assertEqual(shared.includes('<t>困难</t>'), true, 'Worker XLSX populated difficulty')

// True/false answers must map to √/× identically to the app and the Rust export:
// case-insensitive (dOĞRu, tRuE), legacy A/B and the Turkish spellings.
const tfQuestions: Question[] = [
  { id: 't1', type: QuestionType.TrueFalse, stem: 'T1', options: [], answer: 'dOĞRu', analysis: '' },
  { id: 't2', type: QuestionType.TrueFalse, stem: 'T2', options: [], answer: 'tRuE', analysis: '' },
  { id: 't3', type: QuestionType.TrueFalse, stem: 'T3', options: [], answer: 'A', analysis: '' },
  { id: 't4', type: QuestionType.TrueFalse, stem: 'T4', options: [], answer: 'YANLIŞ', analysis: '' },
  { id: 't5', type: QuestionType.TrueFalse, stem: 'T5', options: [], answer: 'B', analysis: '' },
]
const tfShared = unzipStoredFile(generateXlsxBuffer(tfQuestions), 'xl/sharedStrings.xml')
assertEqual(tfShared.includes('<t>√</t>'), true, 'Worker XLSX true answers map to √')
assertEqual(tfShared.includes('<t>×</t>'), true, 'Worker XLSX false answers map to ×')
for (const raw of ['dOĞRu', 'tRuE', 'A', 'YANLIŞ', 'B']) {
  assertEqual(tfShared.includes(`<t>${raw}</t>`), false, `Worker XLSX raw answer ${raw} leaked`)
}
