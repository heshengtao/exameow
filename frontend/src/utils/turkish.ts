/**
 * Turkish-aware text folding for comparisons and search.
 *
 * Folding here has to serve three independent axes, and conflating them was the
 * cause of a real regression:
 *
 * 1. **UI language** — the interface locale. It must never change how a stored
 *    answer is graded.
 * 2. **Content language** — the language of the question itself. A Turkish user
 *    grading an English question ("INSULIN") and an English user grading a
 *    Turkish question ("IŞIK") both have to get the right result, so no single
 *    fold can be correct for every string.
 * 3. **Locale-dependent casing** — JavaScript's `toLowerCase()` is
 *    locale-independent: `'I'` → `'i'` and `'İ'` → `'i'` + U+0307. Turkish
 *    needs the opposite mapping for the dotless pair (`I` → `ı`, `İ` → `i`).
 *
 * The rule that follows:
 *
 * - [`turkishLower`] is the **Turkish semantics** fold. Use it where the text is
 *   known to be Turkish (Turkish aliases, Turkish labels).
 * - [`asciiLower`] is plain lowercasing, correct for English and every other
 *   Latin language.
 * - [`answerForms`] / [`sameAnswer`] return/compare **both** folds and accept a
 *   match on either, which is what exact grading needs: `'INSULIN'` matches
 *   `'insulin'` (ASCII fold) and `'IŞIK'` matches `'ışık'` (Turkish fold)
 *   without either fold being applied globally.
 * - [`foldForSearch`] is diacritic-insensitive and is **search-only**. It is
 *   deliberately never used to grade an answer: in an exact answer `ışık` and
 *   `isik` are different words.
 *
 * All helpers only ever operate on copies used for comparison. Stored data,
 * IDs, file names and API payloads must keep their original characters.
 */

/**
 * Turkish-correct lowercase: `I → ı`, `İ → i`, combining dot removed.
 *
 * NFC input is normalised first so the decomposed spelling `I` + U+0307 (which
 * is how NFD renders `İ`) is folded exactly like the precomposed `İ`.
 *
 * This fold is only correct for Turkish text. Applying it to English turns
 * `'INSULIN'` into `'ınsulın'`; use [`asciiLower`] or [`sameAnswer`] for text
 * whose language is unknown.
 */
export function turkishLower(value: string): string {
  return value
    .normalize('NFC') // compose İ before mapping it
    .replace(/\u0130/g, 'i') // İ → i
    .replace(/I/g, '\u0131') // I → ı
    .toLowerCase()
    .normalize('NFC')
    .replace(/\u0307/g, '') // stray combining dot above
}

/**
 * Plain (non-Turkish) lowercase: `I → i`, other languages untouched.
 *
 * NFC-then-strip also makes the decomposed `I` + U+0307 spelling of `İ` fold to
 * a single `i`, so NFC and NFD copies of the same word compare equal.
 */
export function asciiLower(value: string): string {
  return value
    .normalize('NFC')
    .toLowerCase()
    .normalize('NFC')
    .replace(/\u0307/g, '')
}

/**
 * Diacritic-insensitive form, so a user typing `isik` still finds `ışık`.
 *
 * Search only. It merges `ı` with `i` and strips accents, so it must never be
 * used to grade an answer — `sıkı` and `siki` are different words.
 */
export function foldForSearch(value: string): string {
  return asciiLower(value)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\u0131/g, 'i')
    .replace(/\s+/g, ' ')
}

/**
 * Case-insensitive (and, as a fallback, diacritic-insensitive) substring test.
 *
 * Used by filter boxes and bank search. Returns true when the exact Turkish fold
 * matches; only then falls back to the diacritic-free fold, keeping precision
 * for correctly typed text.
 */
export function matchesQuery(haystack: string, needle: string): boolean {
  const query = needle.trim()
  if (!query) return true
  if (turkishLower(haystack).includes(turkishLower(query))) return true
  return foldForSearch(haystack).includes(foldForSearch(query))
}

/** The two mutually exclusive folds an exact answer is compared under. */
export interface AnswerForms {
  /** Turkish semantics: `I → ı`, `İ → i`. */
  turkish: string
  /** ASCII/English semantics: plain lowercase, `I → i`. */
  ascii: string
}

/** Both folds of a string. Callers that need one fold should pick explicitly. */
export function answerForms(value: string): AnswerForms {
  return { turkish: turkishLower(value), ascii: asciiLower(value) }
}

/**
 * Exact answer equality under either fold.
 *
 * A match on either fold counts, so neither Turkish nor English content is
 * corrupted by the other language's I rule:
 *
 * - `INSULIN` / `insulin` → match (ASCII fold)
 * - `IŞIK` / `ışık` → match (Turkish fold)
 * - `İSTANBUL` / `istanbul` → match (Turkish fold)
 * - `ışık` / `isik` → no match (diacritics are meaningful in an exact answer)
 * - `sıkı` / `siki` → no match
 *
 * This is the helper grading should use. Do not replace it with
 * [`foldForSearch`]: that would accept `isik` for `ışık`.
 */
export function sameAnswer(a: string, b: string): boolean {
  const left = answerForms(a)
  const right = answerForms(b)
  return left.turkish === right.turkish || left.ascii === right.ascii
}
