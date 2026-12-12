/**
 * Turkish-aware text folding for comparisons and search.
 *
 * Turkish has two distinct letters that JavaScript's `toLowerCase()` merges:
 * `I` (dotless capital, lowercases to `ı`) and `İ` (dotted capital, lowercases to
 * `i` + U+0307). Without folding, `"IŞIK"` and `"ışık"` never compare equal and
 * `"İSTANBUL"` keeps a stray combining dot.
 *
 * These helpers only ever operate on copies used for comparison. Stored data,
 * IDs, file names and API payloads must keep their original characters.
 */

/**
 * Locale-independent, Turkish-correct lowercase.
 *
 * `I → ı`, `İ → i`, then plain lowercasing; any leftover combining dot is
 * removed so `İSTANBUL`, `İstanbul` and `istanbul` all fold to `istanbul`.
 * Other languages are unaffected: no other locale writes this pair, and NFC
 * keeps accented letters composed.
 */
export function turkishLower(value: string): string {
  return value
    .replace(/\u0130/g, 'i') // İ → i
    .replace(/I/g, '\u0131') // I → ı
    .toLowerCase()
    .normalize('NFC')
    .replace(/\u0307/g, '') // stray combining dot above
}

/**
 * Diacritic-insensitive form, so a user typing `isik` still finds `ışık`.
 *
 * Used only as a fallback after the exact fold fails, so distinct words are
 * never merged when the user typed the diacritics correctly.
 */
export function foldForSearch(value: string): string {
  return turkishLower(value)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\u0131/g, 'i')
    .replace(/\s+/g, ' ')
}

/**
 * Case-insensitive (and, as a fallback, diacritic-insensitive) substring test.
 *
 * Returns true when the exact Turkish-correct fold matches; only then falls
 * back to the diacritic-free fold, keeping precision for correctly typed text.
 */
export function matchesQuery(haystack: string, needle: string): boolean {
  const query = needle.trim()
  if (!query) return true
  if (turkishLower(haystack).includes(turkishLower(query))) return true
  return foldForSearch(haystack).includes(foldForSearch(query))
}
