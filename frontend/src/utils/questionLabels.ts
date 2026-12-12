import { Difficulty, QuestionType } from '@exameow/shared'
import { turkishLower } from './turkish'

/**
 * Label normalization for CSV/XLSX imports.
 *
 * Two folds are computed for every label and every hint:
 *
 * - `turkishFold`: `İ → i`, `I → ı`, lowercase, combining dot removed. Correct for
 *   Turkish text, where `'I'.toLowerCase()` yields a dotted `i` and `'İ'` yields
 *   `i` + U+0307 — without this, `'ÇOKTAN SEÇMELİ'` and `'çoktan seçmeli'` would not
 *   meet, and `'AÇIK UÇLU'` would fold to the wrong vowel.
 * - `asciiFold`: plain lowercasing. Needed because the Turkish fold rewrites the
 *   ASCII letters in English labels (`'MULTIPLE CHOICE'` → `multıplechoıce`).
 *
 * A label matches when either fold contains the same fold of a hint, so Turkish
 * and ASCII spellings both keep working. Spaces, slashes and brackets are dropped
 * so `'Doğru/Yanlış'` and `'doğru yanlış'` meet too.
 */
const SEPARATORS = /[\s/\-_.·:;()（）[\]{}'"“”]+/g

function fold(value: string, turkish: boolean): string {
  const text = turkish ? turkishLower(value.trim()) : value.trim().toLowerCase()
  return text.replace(/\u0307/g, '').replace(SEPARATORS, '')
}

/** Turkish-aware fold (dotless/dotted i preserved). */
export function turkishFold(value: string): string {
  return fold(value, true)
}

/** Plain lowercase fold, keeps ASCII letters untouched. */
export function asciiFold(value: string): string {
  return fold(value, false)
}

interface FoldedPair {
  tr: string
  ascii: string
}

function pair(value: string): FoldedPair {
  return { tr: turkishFold(value), ascii: asciiFold(value) }
}

function contains(haystack: FoldedPair, needle: FoldedPair): boolean {
  return haystack.tr.includes(needle.tr) || haystack.ascii.includes(needle.ascii)
}

function equals(label: FoldedPair, hint: FoldedPair): boolean {
  return label.tr === hint.tr || label.ascii === hint.ascii
}

const TYPE_HINTS: Record<QuestionType, string[]> = {
  [QuestionType.SingleChoice]: ['单选', '單選', 'single', '単一選択', '単一', '단일', 'única', 'unica', 'choixunique', 'einzelauswahl', 'одиночный', 'اختيارواحد', 'tekdoğruseçenekli', 'tekseçenekli', 'tekdoğru'],
  [QuestionType.MultiChoice]: ['多选', '多選', '多项', 'multi', '複数', '복수', '다중', 'múltiple', 'multiple', 'mehrfach', 'множествен', 'متعدد', 'çoktanseçmeli', 'birdenfazladoğruseçenekli', 'çoklu'],
  [QuestionType.TrueFalse]: ['判断', '判斷', 'true', 'false', '对错', '對錯', '是非', '正誤', '참', '거짓', 'verdadero', 'falso', 'vrai', 'faux', 'wahr', 'falsch', 'верно', 'неверно', 'صح', 'خطأ', 'doğruyanlış'],
  [QuestionType.FillBlank]: ['填空', 'fill', 'blank', '穴埋め', '빈칸', 'completar', 'trous', 'lücke', 'пропуск', 'فراغ', 'boşlukdoldurma'],
  [QuestionType.ShortAnswer]: ['简答', '簡答', '问答', '問答', 'short', 'essay', '主观', '主觀', '記述', '서술', 'respuestacorta', 'réponsecourte', 'kurzantwort', 'краткий', 'إجابةقصيرة', 'açıkuçlu', 'kısacevap'],
}

const TYPE_ORDER: QuestionType[] = [
  QuestionType.TrueFalse,
  QuestionType.MultiChoice,
  QuestionType.SingleChoice,
  QuestionType.FillBlank,
  QuestionType.ShortAnswer,
]

const FOLDED_HINTS: Record<QuestionType, FoldedPair[]> = Object.fromEntries(
  Object.entries(TYPE_HINTS).map(([type, hints]) => [type, hints.map(pair)]),
) as Record<QuestionType, FoldedPair[]>

/**
 * Labels that are too generic to match as substrings: a bare "Doğru"/"Yanlış"
 * only means True/False when it is the whole cell.
 */
const EXACT_HINTS: Array<{ label: string; type: QuestionType }> = [
  { label: 'doğru', type: QuestionType.TrueFalse },
  { label: 'yanlış', type: QuestionType.TrueFalse },
  { label: 'correct', type: QuestionType.TrueFalse },
  { label: 'incorrect', type: QuestionType.TrueFalse },
]

const FOLDED_EXACT = EXACT_HINTS.map((item) => ({ ...pair(item.label), type: item.type }))

/** Recognizes a question type label in any supported locale. */
export function normalizeQuestionTypeLabel(label: string): QuestionType | null {
  const value = pair(label)
  if (!value.tr && !value.ascii) return null

  const exact = FOLDED_EXACT.find((item) => equals(value, item))
  if (exact) return exact.type

  for (const type of TYPE_ORDER) {
    if (FOLDED_HINTS[type].some((hint) => contains(value, hint))) return type
  }
  return null
}

const DIFFICULTY_HINTS: Array<{ labels: string[]; value: Difficulty }> = [
  {
    labels: ['简单', '簡單', 'easy', '易', '簡単', '쉬움', 'fácil', 'facile', 'leicht', 'легко', 'سهل', 'kolay'],
    value: Difficulty.Easy,
  },
  {
    labels: ['中等', '适中', '適中', 'medium', '中', '普通', '보통', 'medio', 'moyen', 'mittel', 'средне', 'متوسط', 'orta', 'normal'],
    value: Difficulty.Medium,
  },
  {
    labels: ['困难', '困難', 'hard', '难', '難', '難しい', '어려움', 'difícil', 'difficile', 'schwer', 'сложно', 'صعب', 'zor'],
    value: Difficulty.Hard,
  },
]

const FOLDED_DIFFICULTIES = DIFFICULTY_HINTS.flatMap((group) =>
  group.labels.map((label) => ({ ...pair(label), value: group.value })),
)

/** Recognizes a difficulty label in any supported locale. */
export function normalizeDifficultyLabel(label: string): Difficulty | undefined {
  const value = pair(label)
  if (!value.tr && !value.ascii) return undefined
  const match = FOLDED_DIFFICULTIES.find((item) => equals(value, item))
  return match?.value
}
