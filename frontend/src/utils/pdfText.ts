// Pure text helpers for the browser-side PDF pipeline.
//
// They live in their own module so they can be unit-tested with `node --test`
// without pulling in pdf.js or the OCR runtime.

// macOS Quartz 生成的 PDF 常把汉字映射到 Kangxi 部首/CJK 兼容字符码点
//（如 ⼈⼤⽹），视觉相同但码点不同，会严重影响搜题匹配，按 NFKC 归一化回标准汉字
export function normalizeCompatChars(s: string): string {
  return s.replace(/[\u2E80-\u2EFF\u2F00-\u2FDF\uF900-\uFAFF]/g, (ch) => ch.normalize('NFKC'))
}

/**
 * Normalise one page of extracted PDF text items.
 *
 * Items are joined with a space because pdf.js hands them over as fragments;
 * runs of whitespace are then collapsed and CJK compatibility code points are
 * repaired.
 *
 * Deliberately lossless beyond that: a hyphen between two fragments is kept.
 * An earlier version also re-joined hyphenated words ("kelime- sonu" →
 * "kelimesonu"), but by the time the items are joined, the line break that
 * caused the hyphen is gone, so the rule cannot tell a wrapped word from a real
 * compound ("self- esteem", "e- posta"), a numeric range ("2019- 2020"), a URL
 * or a code fragment — and it silently rewrote all of them. The extracted text
 * is the input of record for the AI prompt and for question text, so a visible
 * hyphen is preferable to a silently corrupted word.
 */
export function normalizePageText(items: string[]): string {
  return normalizeCompatChars(items.join(' ').replace(/\s+/g, ' ').trim())
}

/**
 * Assemble per-page texts in document order, one blank line between pages.
 *
 * Empty pages are dropped by the caller. The blank line is the only page marker
 * the model gets, and it guarantees that no word is ever joined across a page
 * boundary.
 */
export function assemblePdfText(pages: string[]): string {
  return pages.join('\n\n')
}
