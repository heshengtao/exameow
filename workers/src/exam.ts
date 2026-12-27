import { Ai } from '@cloudflare/workers-types'
import { aiChat, aiChatOverrides } from './ai'
import { ExamParams, Question, QuestionType, Difficulty, MAX_DOC_TEXT_CHARS, MAX_PROMPT_CHARS, MAX_QUESTIONS_PER_REQUEST, type AIRequestOptions } from './types'
import { clampNumber, clampText } from './guard'

export async function generateExam(
  ai: Ai,
  text: string,
  params: ExamParams,
  model?: string,
  options?: AIRequestOptions
): Promise<Question[]> {
  const languageMode = isLanguageMode(params)
  const wrongMode = isWrongMode(params)
  const systemPrompt = buildSystemPrompt(params.auto_chapter, languageMode, wrongMode)
  const docText = params.text || text
  const userPrompt = buildUserPrompt(docText, params)
  const overrides = aiChatOverrides(options)
  const response = await aiChat(ai, {
    model,
    systemPrompt,
    userPrompt,
    ...overrides,
    maxTokens: overrides.maxTokens ?? params.max_tokens,
  })
  console.log('AI response preview:', response.substring(0, 200))
  return normalizeQuestionDifficulty(parseQuestions(response), params.difficulty)
}

export function normalizeQuestionDifficulty(questions: Question[], difficulty: Difficulty): Question[] {
  return questions.map((question) => ({ ...question, difficulty }))
}

/** 判断学习条目的形态（仅用于给提示词标注，最终由模型判定）。 */
export function classifyItem(item: string): 'word' | 'phrase' | 'sentence' | 'passage' {
  const text = item.trim()
  const chars = [...text].length
  const sentenceMarks = (text.match(/[.!?。！？]/g) || []).length
  if (chars > 80 || sentenceMarks >= 2) return 'passage'
  if (sentenceMarks >= 1 || chars > 24) return 'sentence'
  if (/\s/.test(text)) return 'phrase'
  return 'word'
}

export function isLanguageMode(params: ExamParams): boolean {
  const mode = params.mode
  const items = params.items ?? params.word_list
  return (mode === 'language' || mode === 'wordlist') && Array.isArray(items) && items.length > 0
}

export function isWrongMode(params: ExamParams): boolean {
  return params.mode === 'wrong' && Array.isArray(params.wrong_questions) && params.wrong_questions.length > 0
}

/** 学语言模式的系统提示词：固定内置，用户不可见。 */
export function buildLanguageSystemPrompt(autoChapter = false): string {
  const questionTypes = [
    QuestionType.SingleChoice,
    QuestionType.MultiChoice,
    QuestionType.TrueFalse,
    QuestionType.FillBlank,
    QuestionType.ShortAnswer,
  ].join(', ')
  const chapterRule = autoChapter
    ? `\n- When chapter tagging is enabled, also include "chapter" in every question: use a concise knowledge topic in the requested language (e.g. the word family or theme). Use an empty string if uncertain. Reuse the same name for the same topic.`
    : ''

  return `You are an expert language-learning question generator. The user provides a list of TARGET ITEMS: words, kana/characters, phrases, example sentences, grammar points, or short passages. Your job is to help learners recognise, recall and use them in context.

## Handling Each Item Type
- word / kana / character: FIRST compose ONE natural, idiomatic, everyday example sentence in the target language in which the item appears VERBATIM (exact same spelling/form). Base questions on that sentence.
- phrase / collocation: compose ONE natural example sentence containing the phrase verbatim; test meaning, collocation and usage.
- sentence: use the GIVEN sentence itself as the context (do not replace it). Questions may ask for translation (both directions), cloze, error correction, paraphrasing, or whether a variant sentence is grammatical.
- grammar point / sentence pattern: FIRST compose ONE or TWO natural model sentences that demonstrate the grammar point UNAMBIGUOUSLY (no rare/archaic forms); name the grammar point in the stem when helpful (e.g. "Choose the correct te-form"). Then test choosing the correct form, filling the exact conjugation/particle, correcting errors, or judging whether usage is correct.
- short passage: base questions on the given passage (comprehension, cloze, short answer).

## Question Direction
- recognition: the stem shows the target-language item/sentence; options, answers and analysis use the question language (test understanding).
- recall: the stem is in the question language (meaning or prompt); the answer MUST be written in the target language (test production: spelling, translation, sentence making).
- mixed: alternate between recognition and recall.

## Grammar & Error-Correction Quality
- For grammar points, model sentences must each demonstrate the point clearly; avoid sentences where other grammar could also fit.
- Error-correction questions (short_answer): the stem MUST contain EXACTLY ONE clear error; the answer is the fully corrected sentence; the analysis explains what was wrong and why the correction is right.
- true_false: a "False" statement MUST contain exactly one clear error — never an ambiguous or stylistic issue.
- Conjugation/particle fill_blank: the blank must have exactly ONE correct answer in context; if multiple forms are valid, switch to single_choice with the valid forms as distractors.

## Critical Rules (MUST follow)
- NEVER mention "the document", "the text", "the passage" or "the material" — the source is a target item list.
- Cover EVERY target item. Spread questions across items and question types; do NOT test the same item with the same question type more than once.
- Vary the question angle: meaning, reading/pronunciation, usage in context, spelling, grammar.
- Every "analysis" MUST include the full context sentence (example or given) AND its translation into the question language.
- Distractors MUST be plausible confusions of the same word class / script / grammar form (e.g. similar-looking kana, near-synonyms, commonly confused conjugations).
- If an item is ambiguous or cannot be classified, treat it as a word or short phrase and follow the rules above.

## Question Types
- single_choice: meaning, reading/pronunciation, collocation, or grammar-form choice. Exactly 4 options, one correct; the answer MUST be the option letter only (e.g. "B").
- fill_blank: cloze, spelling, or grammar slot. The stem shows the sentence with the tested part replaced by "___"; the answer MUST be exactly the missing text.
- short_answer: translation (either direction), sentence making, paraphrasing, or error correction. The answer is a concise reference answer.
- true_false: whether a sentence/translation/usage is correct. options ["True", "False"], answer is "True" or "False".
- multi_choice: only when requested, based on the same context.

## Output Rules
1. Respond ONLY with a valid JSON array — no explanation, no markdown fences.
2. Each question object MUST have these required fields:
   - "id": a short unique identifier string
   - "type": one of [${questionTypes}]
   - "stem": the question text
   - "options": array of option strings (required for single_choice/multi_choice/true_false; empty array for others)
   - "answer": the correct answer
   - "analysis": the full context sentence plus its translation and a brief explanation
3. Use the specified question language for stems, options and analysis; example sentences and target-language material stay in the target language.${chapterRule}`
}

/** 错题重练模式的系统提示词：固定内置，用户不可见。 */
export function buildWrongSystemPrompt(autoChapter = false): string {
  const questionTypes = [
    QuestionType.SingleChoice,
    QuestionType.MultiChoice,
    QuestionType.TrueFalse,
    QuestionType.FillBlank,
    QuestionType.ShortAnswer,
  ].join(', ')
  const chapterRule = autoChapter
    ? `\n- When chapter tagging is enabled, also include "chapter" in every question: reuse the original question's chapter/topic when present, otherwise use a concise knowledge topic in the requested language.`
    : ''

  return `You are an expert exam question generator helping a learner retry their WRONG questions. The user provides a list of ORIGINAL WRONG QUESTIONS (stem, options, answer, analysis, type, chapter). For EACH original question, create exactly ONE new variant question.

## Critical Rules (MUST follow)
- For EVERY original wrong question, generate EXACTLY ONE new variant question.
- The variant MUST test the SAME knowledge point / concept and use the SAME question type as the original.
- Do NOT copy or lightly reword the original stem. Change the scenario, numbers, wording or angle while keeping the tested concept identical.
- NEVER mention "the document", "the text", "the passage" or "the material" — the source is a list of wrong questions.
- Every variant must be unique; no two variants may test the same thing in the same way.
- Every "analysis" MUST explain the reasoning clearly and state the key knowledge point; if the original analysis is given, use it to understand the learner's mistake, but write a fresh explanation.
- Distractors MUST be plausible confusions for the same knowledge point.

## Question Types
- single_choice: exactly 4 options, one correct; the answer MUST be the option letter only (e.g. "B").
- multi_choice: exactly 4 options, at least one correct; the answer MUST be the correct option letters (e.g. "A,C" or "AC").
- true_false: options ["True", "False"], answer is "True" or "False".
- fill_blank: answer is the exact word/phrase/number to fill in.
- short_answer: answer is a concise reference answer.

## Output Rules
1. Respond ONLY with a valid JSON array — no explanation, no markdown fences.
2. Each question object MUST have these required fields:
   - "id": a short unique identifier string
   - "type": one of [${questionTypes}]
   - "stem": the question text
   - "options": array of option strings (required for single_choice/multi_choice/true_false; empty array for others)
   - "answer": the correct answer
   - "analysis": brief explanation of the answer
3. Use the specified question language for stems, options and analysis.${chapterRule}`
}

export function buildSystemPrompt(autoChapter = false, languageMode = false, wrongMode = false): string {
  if (languageMode) return buildLanguageSystemPrompt(autoChapter)
  if (wrongMode) return buildWrongSystemPrompt(autoChapter)
  const questionTypes = [
    QuestionType.SingleChoice,
    QuestionType.MultiChoice,
    QuestionType.TrueFalse,
    QuestionType.FillBlank,
    QuestionType.ShortAnswer,
  ].join(', ')

  return `You are an expert exam question generator. Generate questions based on the provided document content.

## Critical Rules (MUST follow)
- EVERY question MUST be unique — do NOT generate two questions that test the same concept, fact, or sentence.
- Cover DIFFERENT parts of the document for each question. Avoid clustering questions on the same paragraph.
- Vary question wording, angles, and tested knowledge points.
- When the question stem or analysis refers to the document, ALWAYS use the specific document name provided — NEVER use vague phrases like "the document", "the text", "the passage", "the article", or "the material".

## Output Rules
1. Respond ONLY with a valid JSON array — no explanation, no markdown fences.
2. Each question object MUST have these required fields:
   - "id": a short unique identifier string
   - "type": one of [${questionTypes}]
   - "stem": the question text
   - "options": array of option strings (required for single_choice/multi_choice/true_false; empty array for others)
   - "answer": the correct answer
   - "analysis": brief explanation of the answer (can be empty string for fill_blank/short_answer)
3. For single_choice: exactly 4 options, one correct; the answer MUST be the option letter only (e.g. "B"), never the option text.
4. For multi_choice: exactly 4 options, at least one correct; the answer MUST be the correct option letters (e.g. "A,C" or "AC"), never the option text.
5. For true_false: options ["True", "False"], answer is "True" or "False".
6. For fill_blank: answer is the exact word/phrase to fill in.
7. For short_answer: answer is a concise reference answer.
8. All questions must be based on the document content.
9. Use the specified language for questions.${autoChapter ? '\n10. When chapter tagging is enabled, also include "chapter" in every question: use the original chapter title from the material, or a concise knowledge topic in the requested language if there are no headings. Use an empty string if uncertain. Reuse the same name for the same chapter within and across batches.' : ''}`
}

export function buildUserPrompt(text: string, params: ExamParams): string {
  const languageMode = isLanguageMode(params)
  const wrongMode = isWrongMode(params)
  const difficultyMap: Record<Difficulty, string> = {
    [Difficulty.Easy]: 'easy questions suitable for beginners',
    [Difficulty.Medium]: 'moderate difficulty questions requiring understanding',
    [Difficulty.Hard]: 'challenging questions requiring deep analysis',
  }

  const sentenceConstraintMap: Record<Difficulty, string> = {
    [Difficulty.Easy]:
      'Use only the most common beginner vocabulary; keep example sentences short (≤ 8 words for European languages, ≤ 15 characters for Japanese); simple grammar, no subordinate clauses.',
    [Difficulty.Medium]: 'Use common vocabulary; keep example sentences of moderate length (≤ 14 words).',
    [Difficulty.Hard]: 'Example sentences may use richer vocabulary and more complex grammar.',
  }

  const difficultyStr = difficultyMap[params.difficulty] || difficultyMap[Difficulty.Medium]
  const sentenceConstraint =
    sentenceConstraintMap[params.difficulty] || sentenceConstraintMap[Difficulty.Medium]

  const chapterNames = (params.chapter_names ?? []).slice(0, 50).map(name => clampText(name, 80))
  const chapterNote = params.auto_chapter
    ? `\nChapter tagging is enabled. Previously used chapter names (reuse when applicable): ${JSON.stringify(chapterNames)}`
    : ''

  const topicNote = params.topic_filter
    ? `\nFocus on this topic: ${clampText(params.topic_filter, 200)}`
    : ''

  const batchNote =
    params.batch_index !== undefined &&
    params.batch_total &&
    params.batch_total > 1
      ? `\nThis is batch ${params.batch_index}/${params.batch_total} of the document. Focus on different content than other batches would.`
      : ''

  const sourceName = clampText(params.source_name, 200)
  const docName = !languageMode && !wrongMode && sourceName
    ? sourceName.includes('、')
      ? `\nThe documents are collectively titled: ${sourceName}\nWhen questions need to reference a specific document, use its individual title above — do NOT say "the document" or "the text".`
      : `\nThe document title is: ${sourceName}\nWhen questions need to reference this document, use "${sourceName}" — do NOT say "the document" or "the text".`
    : ''

  const customPrompt = params.custom_prompt?.trim().slice(0, MAX_PROMPT_CHARS)
  const customTail = languageMode ? 'Item list rules still apply' : wrongMode ? 'Wrong-question retry rules still apply' : 'Document rules still apply'
  const customNote = customPrompt
    ? `\n\n## Additional Instructions (user-provided, highest priority)\n${customPrompt}\n\n## ${customTail}`
    : ''

  const maxChars = MAX_DOC_TEXT_CHARS
  const textSection =
    text.length > maxChars
      ? text.slice(0, (maxChars * 6) / 10) +
        '\n\n...(middle omitted)...\n\n' +
        text.slice(text.length - (maxChars * 4) / 10)
      : text

  const breakdown = params.type_counts
    ? Object.entries(params.type_counts)
        .slice(0, 20)
        .map(([key, value]) => [clampText(key, 40), clampNumber(value, 0, MAX_QUESTIONS_PER_REQUEST, 0)] as const)
        .filter(([, value]) => value > 0)
    : []
  const countInstruction = breakdown.length
    ? `Generate exactly the following breakdown of ${breakdown.reduce((sum, [, value]) => sum + value, 0)} questions:\n${breakdown.map(([key, value]) => `${value} ${key} questions`).join('\n')}`
    : `Generate ${clampNumber(params.count, 1, MAX_QUESTIONS_PER_REQUEST, 1)} questions.\nQuestion types: ${(params.question_types ?? []).slice(0, 10).map(type => clampText(type, 40)).join(', ')}`

  if (wrongMode) {
    const blocks: string[] = []
    for (const raw of params.wrong_questions ?? []) {
      const trimmed = String(raw).trim()
      if (!trimmed) continue
      if (blocks.length >= 100) break
      const clipped = [...trimmed].slice(0, 1000).join('')
      blocks.push(`### Wrong #${blocks.length + 1}\n${clipped}`)
    }
    return `${countInstruction}
Difficulty: ${difficultyStr}
Language: ${clampText(params.language, 40)}${topicNote}${chapterNote}${batchNote}${customNote}

Generate exactly ONE new variant for EACH original wrong question below (same knowledge point, same question type, NOT a copy of the original).

ORIGINAL WRONG QUESTIONS (${blocks.length}):
${blocks.join('\n\n')}`
  }

  if (languageMode) {
    const directionStr =
      params.direction === 'recognition'
        ? 'recognition (target language -> question language: test understanding)'
        : params.direction === 'recall'
          ? 'recall (question language -> target language: test production)'
          : 'mixed (alternate between recognition and recall)'
    const targetLanguageStr = (params.target_language ?? '').trim().slice(0, 40) || 'auto-detect from the items'
    const rawItems = params.items ?? params.word_list ?? []
    const items: string[] = []
    let totalChars = 0
    for (const raw of rawItems) {
      const trimmed = String(raw).trim()
      if (!trimmed) continue
      if (items.length >= 300) break
      const clipped = clampText(trimmed, 400)
      totalChars += clipped.length
      if (totalChars > 20000 && items.length > 0) break
      items.push(`- [${classifyItem(trimmed)}] ${clipped}`)
    }
    return `${countInstruction}
Difficulty: ${difficultyStr}
Sentence constraint: ${sentenceConstraint}
Language: ${clampText(params.language, 40)}${topicNote}${chapterNote}${batchNote}${customNote}

Question direction: ${directionStr}
Target language: ${targetLanguageStr}. Target-language material (example sentences, given sentences, passages) MUST stay in the target language; stems, options and analysis MUST be written in the question language (${clampText(params.language, 40)}).

TARGET ITEMS (${items.length} items — the tag in brackets hints at the item kind; cover every item):
${items.join('\n')}`
  }

  return `${countInstruction}
Difficulty: ${difficultyStr}
Language: ${clampText(params.language, 40)}${topicNote}${chapterNote}${batchNote}${docName}${customNote}

DOCUMENT CONTENT:
${textSection}`
}

function parseQuestions(jsonStr: unknown): Question[] {
  if (typeof jsonStr !== 'string') {
    throw new Error(`Expected string response from AI, got ${typeof jsonStr}`)
  }

  let cleaned = jsonStr.trim()
  cleaned = cleaned.replace(/^```(?:json)?\s*\n?/i, '')
  cleaned = cleaned.replace(/\n?```\s*$/i, '')

  // Strip AI preamble (e.g. "Here is the JSON:", "The answer is:", etc.)
  const jsonStart = cleaned.search(/[\[\{]/)
  if (jsonStart > 0) {
    cleaned = cleaned.substring(jsonStart)
  }

  cleaned = cleaned.trim()

  const parsed = JSON.parse(cleaned)

  // Handle { "questions": [...] } wrapper
  let questions: Question[]
  if (Array.isArray(parsed)) {
    questions = parsed
  } else if (parsed && typeof parsed === 'object' && Array.isArray(parsed.questions)) {
    questions = parsed.questions
  } else {
    console.error('Unexpected AI response structure:', JSON.stringify(parsed).substring(0, 200))
    throw new Error('AI response is neither an array nor { questions: [...] }')
  }

  if (!questions.length) {
    throw new Error('AI returned empty questions array')
  }

  const seen = new Set<string>()
  return questions.map((question, index) => {
    const rawId = typeof question.id === 'string' ? question.id.trim() : ''
    const baseId = rawId || `q${index + 1}`
    let uniqueId = baseId
    let suffix = 2
    while (seen.has(uniqueId)) {
      uniqueId = `${baseId}-${suffix++}`
    }
    seen.add(uniqueId)
    return uniqueId === question.id ? question : { ...question, id: uniqueId }
  })
}
