import type { AIConfig, ExamParams, Question, QuestionType, Difficulty } from '@exameow/shared'
import { resolveAIOptions } from '@exameow/shared'
import { chatRequest } from './chatRequest'

/** English display names for language codes embedded in prompts. */
const LANGUAGE_NAMES: Record<string, string> = {
  zh: 'Simplified Chinese',
  'zh-cn': 'Simplified Chinese',
  'zh-sg': 'Simplified Chinese',
  'zh-hans': 'Simplified Chinese',
  'zh-tw': 'Traditional Chinese',
  'zh-hk': 'Traditional Chinese',
  'zh-mo': 'Traditional Chinese',
  'zh-hant': 'Traditional Chinese',
  en: 'English',
  'en-us': 'English',
  'en-gb': 'English',
  'en-au': 'English',
  'en-ca': 'English',
  tr: 'Turkish',
  'tr-tr': 'Turkish',
  ja: 'Japanese',
  'ja-jp': 'Japanese',
  ko: 'Korean',
  'ko-kr': 'Korean',
  es: 'Spanish',
  'es-es': 'Spanish',
  'es-mx': 'Spanish',
  fr: 'French',
  'fr-fr': 'French',
  de: 'German',
  'de-de': 'German',
  ru: 'Russian',
  'ru-ru': 'Russian',
  ar: 'Arabic',
  'ar-sa': 'Arabic',
}

/**
 * Human-readable English name for a language code used inside a prompt.
 * Unknown codes fall back to the code itself, so a label is never empty.
 */
export function languageName(language: string): string {
  const tag = (language ?? '').trim()
  if (!tag) return ''
  const key = tag.toLowerCase()
  const exact = LANGUAGE_NAMES[key]
  if (exact) return exact
  const base = key.split(/[-_]/)[0] ?? ''
  if (base === 'zh') {
    return /tw|hk|mo|hant/.test(key) ? 'Traditional Chinese' : 'Simplified Chinese'
  }
  return LANGUAGE_NAMES[base] ?? tag
}

/**
 * True when the requested prompt language is Turkish. Accepts BCP-47 codes
 * (`tr`, `tr-TR`, `tr_TR`) and display names (`Turkish`, `Türkçe`).
 */
export function isTurkish(language: string): boolean {
  const tag = (language ?? '').trim().toLowerCase()
  return (
    tag === 'tr' ||
    tag.startsWith('tr-') ||
    tag.startsWith('tr_') ||
    tag === 'turkish' ||
    tag === 'türkçe' ||
    tag === 'turkce'
  )
}

/**
 * Value for a `Language:` prompt line: `Turkish (tr)` for known codes, the raw
 * code otherwise. API payloads and stored data keep the raw code.
 */
export function languageLabel(language: string): string {
  const code = (language ?? '').trim()
  const name = languageName(code)
  return name === code ? code : `${name} (${code})`
}

/** Extra output-quality rules for Turkish; empty for every other language. */
export function qualityRules(language: string): string {
  if (!isTurkish(language)) return ''
  return `

## Turkish Output Quality (MANDATORY)
These rules apply to every Turkish word you produce here (stems, options, answers, analyses, explanations, feedback).
- Write natural, fluent, grammatically correct Turkish as used in Turkish schools and universities. Never translate word by word from another language.
- Make every question stem self-contained, unambiguous and measurable. State negations explicitly ("Aşağıdakilerden hangisi yanlıştır?"), so a "which is NOT" question cannot be misread.
- Make every option agree with the stem in person, number and case (ek), and keep options parallel in form and length. The correct option must never be the longest, the most detailed, or the only one written in a different pattern.
- Keep distractors plausible, homogeneous and mutually exclusive. No joke options; do not use "hepsi" / "hiçbiri" unless the source material supports them.
- Never leak the answer through language: no option that is the only one in another grammatical form, no option that solely repeats the stem's wording, no "genellikle" / "çoğunlukla" hedge placed only in the correct option.
- Keep established technical, scientific and medical terms in standard Turkish (TDK, Tıp Terimleri). Put the original Latin/Greek term in parentheses when it helps understanding.
- Preserve the meaning and scientific accuracy of the source. Never add facts that are not in the source document.
- Use Turkish number and date conventions in the text (3,14 / 1.250 / 12.12.2026). Never change machine-readable JSON values (ids, option letters A–H, "True"/"False") for style.
- Write analyses, explanations and feedback in Turkish, in the same language as the questions.

### Source material in another language
- If the source is English or mixed-language, translate it faithfully into Turkish instead of paraphrasing loosely.
- Keep proper nouns, cited formulas and units exactly as written; do not add or drop content; keep the document title recognizable rather than inventing a new one.`
}

/**
 * Extra grading rules for Turkish short answers; empty for other languages.
 * Only changes how answers are compared — `correct`/`feedback` stay identical.
 */
export function gradingQualityRules(language: string): string {
  if (!isTurkish(language)) return ''
  return `

## Turkish Grading Rules (MANDATORY)
- The question and the reference answer are in Turkish. Accept answers that are semantically equivalent even when Turkish suffixes or case markers differ ("osmoz" ≈ "osmozla", "İstanbul" ≈ "istanbul").
- Tolerate diacritic slips (ç/c, ğ/g, ı/i, ö/o, ş/s, ü/u) and capitalization differences only when the meaning is unaffected.
- Require the key concept, not exact wording. Keep the JSON fields exactly "correct" (boolean) and "feedback" (string), and write "feedback" in Turkish.`
}

/**
 * System prompt for exam generation in a specific language. Keeps
 * `buildSystemPrompt` unchanged for callers/tests that only need the base rules.
 */
export function buildSystemPromptForLanguage(autoChapter = false, language: string): string {
  return buildSystemPrompt(autoChapter) + qualityRules(language)
}

export function buildSystemPrompt(autoChapter = false): string {
  const questionTypes = [
    'single_choice', 'multi_choice', 'true_false', 'fill_blank', 'short_answer',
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
  const difficultyMap: Record<string, string> = {
    easy: 'easy questions suitable for beginners',
    medium: 'moderate difficulty questions requiring understanding',
    hard: 'challenging questions requiring deep analysis',
  }

  const difficultyStr = difficultyMap[params.difficulty] || difficultyMap.medium

  const chapterNote = params.auto_chapter
    ? `\nChapter tagging is enabled. Previously used chapter names (reuse when applicable): ${JSON.stringify(params.chapter_names ?? [])}`
    : ''

  const topicNote = params.topic_filter
    ? `\nFocus on this topic: ${params.topic_filter}`
    : ''

  const batchNote =
    params.batch_index !== undefined &&
    params.batch_total &&
    params.batch_total > 1
      ? `\nThis is batch ${params.batch_index}/${params.batch_total} of the document. Focus on different content than other batches would.`
      : ''

  const docName = params.source_name
    ? params.source_name.includes('、') || params.source_name.includes(', ')
      ? `\nThe documents are collectively titled: ${params.source_name}\nWhen questions need to reference a specific document, use its individual title above — do NOT say "the document" or "the text".`
      : `\nThe document title is: ${params.source_name}\nWhen questions need to reference this document, use "${params.source_name}" — do NOT say "the document" or "the text".`
    : ''

  const customPrompt = params.custom_prompt?.trim()
  const customNote = customPrompt
    ? `\n\n## Additional Instructions (user-provided, highest priority)\n${customPrompt}\n\n## Document rules still apply`
    : ''

  const maxChars = 32000
  const textSection =
    text.length > maxChars
      ? text.slice(0, (maxChars * 6) / 10) +
        '\n\n...(middle omitted)...\n\n' +
        text.slice(text.length - (maxChars * 4) / 10)
      : text

  const countInstruction = params.type_counts
    ? (() => {
        const parts: string[] = []
        let total = 0
        for (const [key, cnt] of Object.entries(params.type_counts)) {
          if (cnt > 0) {
            parts.push(`${cnt} ${key} questions`)
            total += cnt
          }
        }
        return `Generate exactly the following breakdown of ${total} questions:\n${parts.join('\n')}`
      })()
    : `Generate ${params.count} questions.\nQuestion types: ${params.question_types.join(', ')}`

  return `${countInstruction}
Difficulty: ${difficultyStr}
Language: ${languageLabel(params.language)}${topicNote}${chapterNote}${batchNote}${docName}${customNote}

DOCUMENT CONTENT:
${textSection}`
}

export function normalizeQuestionDifficulty(questions: Question[], difficulty: Difficulty): Question[] {
  return questions.map((question) => ({ ...question, difficulty }))
}

export function extractJsonPayload(input: string): string {
  const text = input.trim()
  const start = text.search(/[[{]/)
  if (start < 0) throw new Error('AI response contains no JSON')
  const slice = text.slice(start)
  const stack: string[] = []
  let inString = false
  let escaped = false
  for (let i = 0; i < slice.length; i++) {
    const ch = slice[i]!
    if (inString) {
      if (escaped) escaped = false
      else if (ch === '\\') escaped = true
      else if (ch === '"') inString = false
      continue
    }
    if (ch === '"') inString = true
    else if (ch === '[' || ch === '{') stack.push(ch)
    else if (ch === ']' || ch === '}') {
      const open = stack.pop()
      if (!open || (open === '[') !== (ch === ']')) {
        throw new Error('AI response has unbalanced JSON')
      }
      if (stack.length === 0) return slice.slice(0, i + 1)
    }
  }
  throw new Error('AI response JSON is truncated (unclosed array or object)')
}

function parseQuestions(jsonStr: string): Question[] {
  const parsed = JSON.parse(extractJsonPayload(jsonStr))

  let questions: Question[]
  if (Array.isArray(parsed)) {
    questions = parsed
  } else if (parsed && typeof parsed === 'object' && Array.isArray(parsed.questions)) {
    questions = parsed.questions
  } else {
    throw new Error('AI response is neither an array nor { questions: [...] }')
  }

  if (!questions.length) {
    throw new Error('AI returned empty questions array')
  }
  // Reject a balanced but non-question payload such as `[1]` or `["x"]`.
  if (!questions.every((question) => question && typeof question === 'object' && !Array.isArray(question))) {
    throw new Error('AI response is not a question array')
  }

  return questions
}

export async function callCustomAI(
  text: string,
  params: ExamParams,
  config: AIConfig,
  signal?: AbortSignal,
): Promise<Question[]> {
  const content = await chatRequest(
    buildSystemPromptForLanguage(params.auto_chapter, params.language),
    buildUserPrompt(text, params),
    config,
    resolveAIOptions(config),
    signal,
  )

  return normalizeQuestionDifficulty(parseQuestions(content), params.difficulty)
}
