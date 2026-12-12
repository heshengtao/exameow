/// <reference types="node" />
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { QuestionType } from '@exameow/shared'
import { asciiFold, normalizeDifficultyLabel, normalizeQuestionTypeLabel, turkishFold } from './questionLabels.ts'
import { EXPORT_LABELS } from './exportLabels.ts'
import { TEMPLATE_COPY } from './templateSchema.ts'
import { headerRole } from './questionMedia.ts'

test('English labels keep matching after the Turkish fold was introduced', () => {
  assert.equal(normalizeQuestionTypeLabel('MULTIPLE CHOICE'), QuestionType.MultiChoice)
  assert.equal(normalizeQuestionTypeLabel('Single Choice'), QuestionType.SingleChoice)
  assert.equal(normalizeQuestionTypeLabel('SINGLE CHOICE'), QuestionType.SingleChoice)
  assert.equal(normalizeQuestionTypeLabel('FILL IN THE BLANK'), QuestionType.FillBlank)
  assert.equal(normalizeQuestionTypeLabel('True or False'), QuestionType.TrueFalse)
  assert.equal(normalizeQuestionTypeLabel('TRUE OR FALSE'), QuestionType.TrueFalse)
  assert.equal(normalizeQuestionTypeLabel('SHORT ANSWER'), QuestionType.ShortAnswer)
})

test('Turkish type labels resolve in every casing', () => {
  assert.equal(normalizeQuestionTypeLabel('ÇOKTAN SEÇMELİ'), QuestionType.MultiChoice)
  assert.equal(normalizeQuestionTypeLabel('Çoktan Seçmeli'), QuestionType.MultiChoice)
  assert.equal(normalizeQuestionTypeLabel('çoktan seçmeli'), QuestionType.MultiChoice)
  assert.equal(normalizeQuestionTypeLabel('TEK DOĞRU SEÇENEKLİ'), QuestionType.SingleChoice)
  assert.equal(normalizeQuestionTypeLabel('Tek Doğru Seçenekli'), QuestionType.SingleChoice)
  assert.equal(normalizeQuestionTypeLabel('DOĞRU/YANLIŞ'), QuestionType.TrueFalse)
  assert.equal(normalizeQuestionTypeLabel('Doğru/Yanlış'), QuestionType.TrueFalse)
  assert.equal(normalizeQuestionTypeLabel('BOŞLUK DOLDURMA'), QuestionType.FillBlank)
  assert.equal(normalizeQuestionTypeLabel('Boşluk Doldurma'), QuestionType.FillBlank)
  assert.equal(normalizeQuestionTypeLabel('AÇIK UÇLU'), QuestionType.ShortAnswer)
  assert.equal(normalizeQuestionTypeLabel('Açık Uçlu'), QuestionType.ShortAnswer)
})

test('Turkish and ASCII folds differ only where Turkish casing demands it', () => {
  assert.equal(turkishFold('AÇIK UÇLU'), 'açıkuçlu')
  assert.equal(asciiFold('AÇIK UÇLU'), 'açikuçlu')
  assert.equal(turkishFold('MULTIPLE CHOICE'), 'multıplechoıce')
  assert.equal(asciiFold('MULTIPLE CHOICE'), 'multiplechoice')
  assert.equal(normalizeQuestionTypeLabel(''), null)
  assert.equal(normalizeQuestionTypeLabel('   '), null)
  assert.equal(normalizeQuestionTypeLabel('not a type at all'), null)
})

test('Difficulty labels resolve in Turkish, English and other locales', () => {
  assert.equal(normalizeDifficultyLabel('KOLAY'), 'easy')
  assert.equal(normalizeDifficultyLabel('Kolay'), 'easy')
  assert.equal(normalizeDifficultyLabel('kolay'), 'easy')
  assert.equal(normalizeDifficultyLabel('Orta'), 'medium')
  assert.equal(normalizeDifficultyLabel('ORTA'), 'medium')
  assert.equal(normalizeDifficultyLabel('Normal'), 'medium')
  assert.equal(normalizeDifficultyLabel('Zor'), 'hard')
  assert.equal(normalizeDifficultyLabel('ZOR'), 'hard')
  assert.equal(normalizeDifficultyLabel('Easy'), 'easy')
  assert.equal(normalizeDifficultyLabel('MEDIUM'), 'medium')
  assert.equal(normalizeDifficultyLabel('hard'), 'hard')
  assert.equal(normalizeDifficultyLabel('简单'), 'easy')
  assert.equal(normalizeDifficultyLabel('Fácil'), 'easy')
  assert.equal(normalizeDifficultyLabel('unknown'), undefined)
})

test('Turkish export labels round-trip through the importer', () => {
  const expectedTypes: Record<string, QuestionType> = {
    single_choice: QuestionType.SingleChoice,
    multi_choice: QuestionType.MultiChoice,
    true_false: QuestionType.TrueFalse,
    fill_blank: QuestionType.FillBlank,
    short_answer: QuestionType.ShortAnswer,
  }
  for (const [type, label] of Object.entries(EXPORT_LABELS.tr.types)) {
    assert.equal(normalizeQuestionTypeLabel(label), expectedTypes[type], `${label} should map back to ${type}`)
  }
  for (const [difficulty, label] of Object.entries(EXPORT_LABELS.tr.difficulties)) {
    assert.equal(normalizeDifficultyLabel(label), difficulty, `${label} should map back to ${difficulty}`)
  }
})

test('Turkish XLSX template headers are recognized by the importer', () => {
  const { headers } = TEMPLATE_COPY.tr
  assert.equal(headerRole(headers.stem), 'stem')
  assert.equal(headerRole(headers.type), 'type')
  assert.equal(headerRole(headers.answer), 'answer')
  assert.equal(headerRole(headers.analysis), 'analysis')
  assert.equal(headerRole(headers.subject), 'subject')
  assert.equal(headerRole(headers.chapter), 'chapter')
  assert.equal(headerRole(headers.difficulty), 'difficulty')
  assert.equal(headerRole(headers.options[0] ?? ''), 'option')
  assert.equal(headerRole(headers.stemImage), 'stemImage')
  // Exported headers carry " (zorunlu)" / newline suffixes; they must still resolve.
  assert.equal(headerRole(`${headers.stem} (zorunlu)`), 'stem')
  assert.equal(headerRole(`${headers.answer}\n (zorunlu)`), 'answer')
  assert.equal(headerRole(`${headers.chapter}\n (silme)`), 'chapter')
})
