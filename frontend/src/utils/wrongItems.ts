import type { Question, QuestionBank, WrongQuestionEntry } from '@exameow/shared'

/** Backend accepts at most 100 original wrong questions per request. */
export const MAX_WRONG_ITEMS = 100

export interface WrongCandidate {
  /** Stable composite key: `${bankId}::${questionId}` */
  key: string
  bankId: string
  bankName: string
  question: Question
  wrongCount: number
  lastWrongAt: number
}

export function wrongCandidateKey(bankId: string, questionId: string): string {
  return `${bankId}::${questionId}`
}

/** Collect all recorded wrong questions across practice banks, most problematic first. */
export function collectWrongCandidates(
  data: Record<string, Record<string, WrongQuestionEntry>>,
  banks: QuestionBank[],
): WrongCandidate[] {
  const bankById = new Map(banks.map(b => [b.id, b]))
  const result: WrongCandidate[] = []
  for (const [bankId, entries] of Object.entries(data || {})) {
    const bank = bankById.get(bankId)
    if (!bank) continue
    const questionById = new Map(bank.questions.map(q => [q.id, q]))
    for (const entry of Object.values(entries || {})) {
      const question = questionById.get(entry.questionId)
      if (!question) continue
      result.push({
        key: wrongCandidateKey(bankId, entry.questionId),
        bankId,
        bankName: bank.name,
        question,
        wrongCount: entry.wrongCount,
        lastWrongAt: entry.lastWrongAt,
      })
    }
  }
  return result.sort((a, b) =>
    b.wrongCount - a.wrongCount || b.lastWrongAt - a.lastWrongAt,
  )
}

/**
 * Serialize one original wrong question into a compact, structured block for the
 * prompt. The leading `[type]` line also lets batching reconstruct the exact
 * per-type question counts.
 */
export function serializeWrongQuestion(
  question: Question,
  meta: { wrongCount?: number; bankName?: string } = {},
): string {
  const lines: string[] = []
  lines.push(`[type] ${question.type}`)
  if (question.chapter) lines.push(`[chapter] ${question.chapter}`)
  if (meta.bankName) lines.push(`[source] ${meta.bankName}`)
  if (meta.wrongCount) lines.push(`[wrong_count] ${meta.wrongCount}`)
  lines.push(`[stem] ${question.stem}`)
  if (question.options?.length) {
    lines.push(`[options]\n${question.options.map((opt, i) => `${String.fromCharCode(65 + i)}. ${opt}`).join('\n')}`)
  }
  lines.push(`[answer] ${question.answer}`)
  if (question.analysis) lines.push(`[analysis] ${question.analysis}`)
  return lines.join('\n')
}

/** Read the question type from a serialized wrong-question block. */
export function wrongBlockType(block: string): string | null {
  const match = block.match(/^\[type\]\s*([a-z_]+)/)
  return match ? match[1]! : null
}
