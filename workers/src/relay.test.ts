import { grade } from './relay'
import { QuestionType } from './types'
import type { Question } from './types'

// Run with: npx jiti src/relay.test.ts
//
// Mirrors `frontend/tests/fillBlankAnswer.test.ts` and
// `packages/server/src/relay.rs` (relay::answer_matching_tests): a question must
// grade identically on the app, the Worker and the Axum server.

function assertEqual(actual: unknown, expected: unknown, label: string) {
  if (actual !== expected) throw new Error(`${label}: expected ${String(expected)}, got ${String(actual)}`)
}

function q(type: QuestionType, answer: string): Question {
  return { id: 'q', type, stem: 'S', options: [], answer, analysis: '' }
}

// fill_blank: presentation noise is folded away.
assertEqual(grade(q(QuestionType.FillBlank, '北京'), '北京。'), true, 'trailing punctuation')
assertEqual(grade(q(QuestionType.FillBlank, 'ABC'), 'ＡＢＣ'), true, 'full width')
assertEqual(grade(q(QuestionType.FillBlank, 'an apple'), 'an  apple'), true, 'double space')
assertEqual(grade(q(QuestionType.FillBlank, '北京/Beijing'), '北京'), true, 'author alternative')
assertEqual(grade(q(QuestionType.FillBlank, 'km/h'), 'km'), false, 'slash inside one answer is not an alternative')
assertEqual(grade(q(QuestionType.FillBlank, '北京'), '上海'), false, 'different answer')
assertEqual(grade(q(QuestionType.FillBlank, '北京'), ''), false, 'empty answer')
// Neither fold may be global: English keeps the ASCII I, Turkish keeps ı/i.
assertEqual(grade(q(QuestionType.FillBlank, 'insulin'), 'INSULIN'), true, 'ASCII-fold english answer')
assertEqual(grade(q(QuestionType.FillBlank, 'ışık'), 'IŞIK'), true, 'Turkish-fold turkish answer')
assertEqual(grade(q(QuestionType.FillBlank, 'istanbul'), 'İSTANBUL'), true, 'Turkish-fold dotted capital')
assertEqual(grade(q(QuestionType.FillBlank, 'isik'), 'ışık'), false, 'answer grading is diacritic-sensitive')
assertEqual(grade(q(QuestionType.FillBlank, 'siki'), 'sıkı'), false, 'answer grading keeps dotless i')

// true_false: canonical values win, legacy exams still grade.
assertEqual(grade(q(QuestionType.TrueFalse, 'True'), 'A'), true, 'canonical true + A')
assertEqual(grade(q(QuestionType.TrueFalse, 'False'), 'A'), false, 'canonical false + A')
assertEqual(grade(q(QuestionType.TrueFalse, 'False'), 'B'), true, 'canonical false + B')
assertEqual(grade(q(QuestionType.TrueFalse, 'FALSE'), 'B'), true, 'legacy FALSE is false')
assertEqual(grade(q(QuestionType.TrueFalse, '对'), 'A'), true, 'legacy 对')
assertEqual(grade(q(QuestionType.TrueFalse, '不正确'), 'B'), true, 'negated legacy')
assertEqual(grade(q(QuestionType.TrueFalse, 'True'), 'DOĞRU'), true, 'Turkish true')
assertEqual(grade(q(QuestionType.TrueFalse, 'False'), 'Doğru'), false, 'Turkish true is not false')
assertEqual(grade(q(QuestionType.TrueFalse, 'False'), 'YANLIŞ'), true, 'Turkish false')
assertEqual(grade(q(QuestionType.TrueFalse, 'True'), ''), false, 'empty true/false answer')
// Turkish negation wins over the `doğru` substring, exactly like the app.
assertEqual(grade(q(QuestionType.TrueFalse, 'True'), 'Doğru değil'), false, 'Turkish negation is not true')
assertEqual(grade(q(QuestionType.TrueFalse, 'False'), 'Doğru değil'), true, 'Turkish negation means false')
assertEqual(grade(q(QuestionType.TrueFalse, 'True'), 'Doğru/False'), false, 'mixed answer is not true')
assertEqual(grade(q(QuestionType.TrueFalse, 'False'), 'Yalnış'), true, 'misspelled yanlış is false')

// choice types unchanged.
assertEqual(grade(q(QuestionType.SingleChoice, 'B'), 'B'), true, 'single choice')
assertEqual(grade(q(QuestionType.MultiChoice, 'A,C'), 'CA'), true, 'multi choice order insensitive')

console.log('workers relay: answer matching ok')
