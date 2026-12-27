import { Difficulty, QuestionType } from './types'
import { generateExam, normalizeQuestionDifficulty } from './exam'
import type { Ai } from '@cloudflare/workers-types'
import type { Question } from './types'

function assertEqual<T>(actual: T, expected: T, message: string): void {
  if (actual !== expected) throw new Error(`${message}: expected ${String(expected)}, got ${String(actual)}`)
}

function assertOk(value: boolean, message: string): void {
  if (!value) throw new Error(message)
}

const questions: Question[] = [
  {
    id: 'q1', type: QuestionType.SingleChoice, stem: 'One?', options: ['A'], answer: 'A', analysis: '',
  },
  {
    id: 'q2', type: QuestionType.TrueFalse, stem: 'Two?', options: ['True', 'False'], answer: 'True', analysis: '',
    difficulty: Difficulty.Easy,
  },
]

const normalized = normalizeQuestionDifficulty(questions, Difficulty.Hard)
assertOk(normalized.every((question) => question.difficulty === Difficulty.Hard), 'normalized questions should have the requested difficulty')

const aiResponse = [
  {
    id: 'q1', type: QuestionType.SingleChoice, stem: 'One?', options: ['A', 'B'], answer: 'A', analysis: '',
  },
  {
    id: 'q2', type: QuestionType.TrueFalse, stem: 'Two?', options: ['True', 'False'], answer: 'True', analysis: '', difficulty: Difficulty.Easy,
  },
]

const mockAi = {
  run: async () => ({ response: aiResponse }),
} as unknown as Ai

const generated = await generateExam(mockAi, 'Boundary test content', {
  question_types: [QuestionType.SingleChoice, QuestionType.TrueFalse],
  count: 2,
  difficulty: Difficulty.Hard,
  language: 'en-US',
}, 'mock-model')

assertEqual(generated.length, 2, 'generated question count')
assertOk(generated.every((question) => question.difficulty === Difficulty.Hard), 'generated questions should have the requested difficulty')

// ---- 学语言模式 ----
import { buildSystemPrompt, buildUserPrompt, buildLanguageSystemPrompt, isLanguageMode } from './exam'

const languageParams = {
  question_types: [QuestionType.SingleChoice, QuestionType.FillBlank],
  count: 2,
  type_counts: { single_choice: 1, fill_blank: 1 },
  difficulty: Difficulty.Easy,
  language: 'zh-CN',
  mode: 'language' as const,
  items: ['あ', 'い', 'う'],
}

assertOk(isLanguageMode(languageParams), 'language mode should be detected')

const languageSystem = buildSystemPrompt(false, true)
assertOk(languageSystem.includes('TARGET ITEMS'), 'language system prompt should describe target items')
assertOk(!languageSystem.includes('provided document content'), 'language system prompt should not mention document')
assertOk(languageSystem.includes('VERBATIM'), 'language system prompt should require verbatim items')
assertOk(languageSystem.includes('grammar point'), 'language system prompt should cover grammar points')
assertEqual(languageSystem, buildLanguageSystemPrompt(false), 'system prompt dispatches to language builder')

const languageUser = buildUserPrompt('あ\nい\nう', languageParams)
assertOk(languageUser.includes('TARGET ITEMS (3 items'), 'language user prompt should list target items')
assertOk(languageUser.includes('- [word] あ'), 'language user prompt should tag item kinds')
assertOk(!languageUser.includes('DOCUMENT CONTENT'), 'language user prompt should not include document section')
assertOk(languageUser.includes('Sentence constraint:'), 'language user prompt should include sentence constraint')
assertOk(languageUser.includes('most common beginner vocabulary'), 'easy difficulty should constrain sentence difficulty')

const mixedUser = buildUserPrompt('', {
  ...languageParams,
  items: ['apple', 'take off', 'I have been to Kyoto.'],
})
assertOk(mixedUser.includes('- [phrase] take off'), 'multi-word item should be tagged as phrase')
assertOk(mixedUser.includes('- [sentence] I have been to Kyoto.'), 'sentence item should be tagged as sentence')

const legacyParams = {
  question_types: [QuestionType.SingleChoice],
  count: 1,
  difficulty: Difficulty.Easy,
  language: 'zh-CN',
  mode: 'wordlist' as const,
  word_list: ['apple'],
}
assertOk(isLanguageMode(legacyParams), 'legacy wordlist mode should still be accepted')
assertOk(buildUserPrompt('apple', legacyParams).includes('- [word] apple'), 'legacy word_list should be read as items')

const docUser = buildUserPrompt('Sample content', {
  question_types: [QuestionType.SingleChoice],
  count: 1,
  difficulty: Difficulty.Easy,
  language: 'zh-CN',
})
assertOk(docUser.includes('DOCUMENT CONTENT'), 'document mode prompt must stay unchanged')
assertOk(!docUser.includes('TARGET ITEMS'), 'document mode prompt should not include target items')
assertOk(!buildSystemPrompt(false, false).includes('TARGET ITEMS'), 'document mode system prompt must stay unchanged')

const directedUser = buildUserPrompt('', {
  ...languageParams,
  direction: 'recall',
  target_language: 'ja',
})
assertOk(directedUser.includes('Question direction: recall'), 'direction should be rendered in prompt')
assertOk(directedUser.includes('Target language: ja.'), 'target language should be rendered in prompt')
assertOk(languageUser.includes('Question direction: mixed'), 'direction defaults to mixed')
assertOk(languageUser.includes('Target language: auto-detect from the items'), 'target language defaults to auto-detect')
assertOk(languageSystem.includes('## Question Direction'), 'system prompt should include direction rules')
assertOk(languageSystem.includes('Error-correction questions'), 'system prompt should include error-correction quality rules')

// ---- 错题重练模式 ----
import { buildWrongSystemPrompt, isWrongMode } from './exam'

const wrongParams = {
  question_types: [QuestionType.SingleChoice, QuestionType.FillBlank],
  count: 2,
  type_counts: { single_choice: 1, fill_blank: 1 },
  difficulty: Difficulty.Medium,
  language: 'zh-CN',
  mode: 'wrong' as const,
  wrong_questions: [
    '[type] single_choice\n[stem] 2+2=?\n[options]\nA. 3\nB. 4\n[answer] B',
    '[type] fill_blank\n[stem] 水的化学式是 ___',
  ],
}

assertOk(isWrongMode(wrongParams), 'wrong mode should be detected')
assertOk(!isWrongMode({ ...wrongParams, wrong_questions: [] }), 'empty wrong_questions should not activate wrong mode')
const wrongSystem = buildSystemPrompt(false, false, true)
assertOk(wrongSystem.includes('WRONG questions'), 'wrong system prompt should describe retrying wrong questions')
assertOk(wrongSystem.includes('SAME knowledge point'), 'wrong system prompt should require same knowledge point')
assertOk(wrongSystem.includes('EXACTLY ONE new variant'), 'wrong system prompt should require one variant per original')
assertEqual(wrongSystem, buildWrongSystemPrompt(false), 'system prompt dispatches to wrong builder')

const wrongUser = buildUserPrompt('', wrongParams)
assertOk(wrongUser.includes('ORIGINAL WRONG QUESTIONS (2)'), 'wrong user prompt should list original wrong questions')
assertOk(wrongUser.includes('### Wrong #1'), 'wrong user prompt should number wrong questions')
assertOk(wrongUser.includes('2+2=?'), 'wrong user prompt should include original stem')
assertOk(wrongUser.includes('Generate exactly ONE new variant'), 'wrong user prompt should require one variant each')
assertOk(!wrongUser.includes('DOCUMENT CONTENT'), 'wrong user prompt should not include document section')
assertOk(!wrongUser.includes('TARGET ITEMS'), 'wrong user prompt should not include target items')

const wrongCustom = buildUserPrompt('', { ...wrongParams, custom_prompt: '用简单词汇' })
assertOk(wrongCustom.includes('## Wrong-question retry rules still apply'), 'custom prompt tail should match wrong mode')
