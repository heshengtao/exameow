export const MAX_LANGUAGE_ITEMS = 300
export const MAX_LANGUAGE_ITEMS_TOTAL_CHARS = 20000

export type ItemKind = 'word' | 'phrase' | 'sentence' | 'passage'

/**
 * 解析学语言模式的学习条目文本：
 * - 主规则：每行一条（单词 / 短语 / 句子 / 语法点 / 短文片段）
 * - 容错：若只有一行且包含逗号/顿号/分号/Tab，则按这些符号拆分
 * - 去掉行首的列表序号（1. / 1、 / 1) / - / • / *）与首尾空白
 * - 去重并保持原顺序，忽略空行
 */
export function parseItems(text: string): string[] {
  if (!text) return []
  const normalized = text.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n')
  const rawLines = normalized.split('\n')
  const nonEmptyLines = rawLines.map((line) => line.trim()).filter((line) => line.length > 0)

  let parts: string[]
  if (nonEmptyLines.length === 1 && /[,，、;；\t]/.test(nonEmptyLines[0]!)) {
    parts = nonEmptyLines[0]!.split(/[,，、;；\t]+/)
  } else {
    parts = rawLines
  }

  const seen = new Set<string>()
  const items: string[] = []
  for (const part of parts) {
    const cleaned = part
      .replace(/^\s*(?:[-*•·]|\d+\s*[.、)）])\s*/, '')
      .trim()
    if (!cleaned) continue
    if (seen.has(cleaned)) continue
    seen.add(cleaned)
    items.push(cleaned)
  }
  return items
}

/**
 * 粗略判断条目形态，仅用于 UI 提示与给提示词加类型标注，
 * 最终由模型自行判断条目类型。
 */
export function classifyItem(item: string): ItemKind {
  const text = item.trim()
  const chars = [...text].length
  const sentenceMarks = (text.match(/[.!?。！？]/g) || []).length
  if (chars > 80 || sentenceMarks >= 2) return 'passage'
  if (sentenceMarks >= 1 || chars > 24) return 'sentence'
  if (/\s/.test(text)) return 'phrase'
  return 'word'
}

export function summarizeItemKinds(items: string[]): Record<ItemKind, number> {
  const counts: Record<ItemKind, number> = { word: 0, phrase: 0, sentence: 0, passage: 0 }
  for (const item of items) {
    counts[classifyItem(item)] += 1
  }
  return counts
}
