#!/usr/bin/env node
/**
 * i18n completeness checker.
 *
 * Validates `frontend/src/i18n/locales.ts` (and its wiring in
 * `frontend/src/stores/i18n.ts`) without a TypeScript toolchain:
 *   1. every locale block exposes exactly the keys declared in `LocaleMessages`
 *   2. `{placeholder}` sets match English (order-insensitive, duplicates matter)
 *   3. `SUPPORTED_LOCALES` ↔ `Locale` union ↔ `localeMap` all agree, and every
 *      locale block is actually imported and registered in the store
 *   4. duplicates inside a block, non-string values, empty values, runaway
 *      escapes and untranslated-looking text are reported
 *
 * The parser is a small tolerant scanner, not a regex-per-line: it understands
 * escaped quotes, multi-line strings, line/block comments, trailing comments and
 * nested object values.
 *
 * Usage: node scripts/check-i18n.mjs [--locale=tr] [--all] [--strict]
 *                                     [--file=locales.ts] [--store=i18n.ts]
 *   --locale=xx  additionally report values identical to English for that locale
 *   --all        same, for every locale (surfaces pre-existing debt)
 *   --strict     exit non-zero on warnings (used by CI / release checks)
 *   --file/--store  override the input files (used by check-i18n.test.mjs)
 *
 * Self-test: node --test scripts/check-i18n.test.mjs
 */
import { readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = dirname(fileURLToPath(import.meta.url))
export const DEFAULT_LOCALES_FILE = resolve(__dirname, '../frontend/src/i18n/locales.ts')
export const DEFAULT_STORE_FILE = resolve(__dirname, '../frontend/src/stores/i18n.ts')

// ---------------------------------------------------------------------------
// Tolerant scanner for TS object literals
// ---------------------------------------------------------------------------

function skipTrivia(src, i) {
  for (;;) {
    const c = src[i]
    if (c === ' ' || c === '\t' || c === '\n' || c === '\r') { i++; continue }
    if (c === '/' && src[i + 1] === '/') {
      while (i < src.length && src[i] !== '\n') i++
      continue
    }
    if (c === '/' && src[i + 1] === '*') {
      const end = src.indexOf('*/', i + 2)
      i = end < 0 ? src.length : end + 2
      continue
    }
    return i
  }
}

/** Reads a quoted string starting at `i` (which must be a quote). */
function readStringLiteral(src, i) {
  const quote = src[i]
  let j = i + 1
  let raw = ''
  while (j < src.length) {
    const c = src[j]
    if (c === '\\') { raw += c + (src[j + 1] ?? ''); j += 2; continue }
    if (c === quote) return { raw, end: j + 1, closed: true }
    raw += c
    j++
  }
  return { raw, end: j, closed: false }
}

/** Skips a value expression; returns the index of the delimiter that ends it. */
function skipValue(src, i) {
  let depth = 0
  while (i < src.length) {
    const c = src[i]
    if (c === '"' || c === "'" || c === '`') { i = readStringLiteral(src, i).end; continue }
    if (c === '/' && (src[i + 1] === '/' || src[i + 1] === '*')) { i = skipTrivia(src, i); continue }
    if (c === '{' || c === '[' || c === '(') { depth++; i++; continue }
    if (c === '}' || c === ']' || c === ')') {
      if (depth === 0) return i
      depth--
      i++
      continue
    }
    if (c === ',' && depth === 0) return i
    i++
  }
  return i
}

const ESCAPES = { n: '\n', r: '\r', t: '\t', b: '\b', f: '\f', v: '\v', 0: '\0' }
const decodeString = (raw) =>
  raw.replace(/\\(u\{[0-9a-fA-F]+\}|x[0-9a-fA-F]{2}|u[0-9a-fA-F]{4}|[\s\S])/g, (_, e) =>
    Object.prototype.hasOwnProperty.call(ESCAPES, e) ? ESCAPES[e] : e,
  )

function makeLineLookup(src) {
  const starts = [0]
  for (let i = 0; i < src.length; i++) if (src[i] === '\n') starts.push(i + 1)
  return (index) => {
    let lo = 0
    let hi = starts.length - 1
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1
      if (starts[mid] <= index) lo = mid
      else hi = mid - 1
    }
    return lo + 1
  }
}

/**
 * Parses the body of `{ ... }` starting at the opening brace.
 * Returns entries in source order. JavaScript keeps the last duplicate, so the
 * map keeps the last value while `duplicates` records every earlier occurrence.
 */
function parseObjectBody(src, openIndex) {
  const lineAt = makeLineLookup(src)
  const entries = []
  const duplicates = []
  const seen = new Map()
  let i = openIndex + 1
  for (;;) {
    i = skipTrivia(src, i)
    if (i >= src.length) break
    if (src[i] === '}') break
    if (src[i] === ',') { i++; continue }

    const keyStart = i
    let key = ''
    if (src[i] === '"' || src[i] === "'") {
      const lit = readStringLiteral(src, i)
      key = decodeString(lit.raw)
      i = lit.end
    } else {
      while (i < src.length && /[A-Za-z0-9_$]/.test(src[i])) { key += src[i]; i++ }
    }
    i = skipTrivia(src, i)
    if (!key) { i = keyStart + 1; continue }
    if (src[i] !== ':') {
      // object shorthand (`zh,`) — an identifier that refers to itself
      if (src[i] === ',' || src[i] === '}' || src[i] === undefined) {
        entries.push({ key, line: lineAt(keyStart), type: 'expression', raw: key, value: key, shorthand: true })
        if (seen.has(key)) duplicates.push({ key, firstLine: seen.get(key), line: lineAt(keyStart) })
        seen.set(key, lineAt(keyStart))
      } else i = keyStart + 1
      continue
    }
    i = skipTrivia(src, i + 1)

    const line = lineAt(i)
    let entry
    if (src[i] === "'" || src[i] === '"' || src[i] === '`') {
      const lit = readStringLiteral(src, i)
      const after = skipTrivia(src, lit.end)
      const isConcat = src[after] === '+'
      entry = {
        key,
        line,
        type: isConcat ? 'expression' : 'string',
        raw: lit.raw,
        value: decodeString(lit.raw),
        closed: lit.closed,
      }
      i = isConcat ? skipValue(src, after) : lit.end
    } else {
      const end = skipValue(src, i)
      entry = {
        key,
        line,
        type: src[i] === '{' ? 'object' : src[i] === '[' ? 'array' : 'expression',
        raw: src.slice(i, Math.min(end, i + 40)),
        value: null,
      }
      i = end
    }

    if (seen.has(key)) duplicates.push({ key, firstLine: seen.get(key), line })
    seen.set(key, line)
    entries.push(entry)
  }
  return { entries, duplicates }
}

/** Extracts the values of a `key: 'text'` style block (for localeMap). */
function parseFlatMap(src, headerIndex) {
  const open = src.indexOf('{', headerIndex)
  if (open < 0) return []
  const { entries } = parseObjectBody(src, open)
  return entries
}

// ---------------------------------------------------------------------------
// Structured parsing
// ---------------------------------------------------------------------------

/**
 * @param {string} source contents of locales.ts
 * @returns {{interfaceKeys: string[], blocks: Array<{name: string, line: number,
 *   entries: Map<string, any>, order: string[], duplicates: any[]}>,
 *   supported: Array<{code: string, name: string, nativeName: string}>, unionCodes: string[], errors: string[]}}
 */
export function parseLocales(source) {
  const errors = []
  const lineAt = makeLineLookup(source)

  // LocaleMessages interface
  const interfaceKeys = []
  const ifaceStart = source.indexOf('export interface LocaleMessages')
  if (ifaceStart < 0) errors.push('LocaleMessages interface not found')
  else {
    const open = source.indexOf('{', ifaceStart)
    const close = source.indexOf('\n}', open)
    const body = source.slice(open + 1, close < 0 ? undefined : close)
    for (const line of body.split(/\r?\n/)) {
      const m = line.match(/^\s{2}([A-Za-z0-9_]+)\??:\s*(string|number|boolean)\s*(?:\/\/.*)?$/)
      if (!m) {
        if (/^\s{2}[A-Za-z0-9_]+\??:\s*[A-Za-z]/.test(line)) {
          errors.push(`LocaleMessages.${line.trim()}: only string members are supported by the checker`)
        }
        continue
      }
      interfaceKeys.push(m[1])
    }
  }

  // locale blocks
  const blocks = []
  const blockRe = /export const (\w+)\s*:\s*LocaleMessages\s*=\s*\{/g
  for (let m = blockRe.exec(source); m; m = blockRe.exec(source)) {
    const open = m.index + m[0].length - 1
    const { entries, duplicates } = parseObjectBody(source, open)
    const map = new Map()
    for (const e of entries) map.set(e.key, e)
    blocks.push({
      name: m[1],
      line: lineAt(m.index),
      entries: map,
      duplicates,
    })
  }
  if (blocks.length === 0) errors.push('No `export const xx: LocaleMessages = { ... }` blocks found')

  // SUPPORTED_LOCALES (array literal after the type annotation)
  const supported = []
  const supportedAt = source.indexOf('export const SUPPORTED_LOCALES')
  if (supportedAt < 0) errors.push('SUPPORTED_LOCALES not found')
  else {
    const eq = source.indexOf('=', supportedAt)
    const open = source.indexOf('[', eq)
    let depth = 1
    let close = open + 1
    for (; close < source.length && depth > 0; close++) {
      if (source[close] === '[') depth++
      else if (source[close] === ']') depth--
    }
    const body = source.slice(open + 1, close - 1)
    for (const m of body.matchAll(/\{[^}]*\}/g)) {
      const code = m[0].match(/code:\s*'([^']+)'/)?.[1]
      if (!code) continue
      supported.push({
        code,
        name: m[0].match(/name:\s*'([^']*)'/)?.[1] ?? '',
        nativeName: m[0].match(/nativeName:\s*'([^']*)'/)?.[1] ?? '',
      })
    }
    if (supported.length === 0) errors.push('SUPPORTED_LOCALES has no entries')
  }

  // Locale union — may span several lines joined by `|`
  const unionCodes = []
  const unionAt = source.search(/export type Locale\s*=/)
  if (unionAt < 0) errors.push('`export type Locale` not found')
  else {
    const afterEq = source.slice(source.indexOf('=', unionAt) + 1)
    let text = ''
    for (const line of afterEq.split(/\r?\n/)) {
      text += line
      if (!/\|\s*$/.test(line.trim())) break
    }
    const unionEnd = text.search(/export\b/)
    for (const m of (unionEnd < 0 ? text : text.slice(0, unionEnd)).matchAll(/'([^']+)'/g)) unionCodes.push(m[1])
  }

  return { interfaceKeys, blocks, supported, unionCodes, errors }
}

/**
 * Parses the store wiring: which locale constants are imported and which code
 * maps to which constant.
 * @returns {{imported: string[], localeMap: Map<string, string>, rtlCodes: string[], errors: string[]}}
 */
export function parseStore(source) {
  const errors = []
  const imported = []
  for (const m of source.matchAll(/import\s+(?:type\s+)?\{([^}]*)\}\s*from\s*'@\/i18n\/locales'/g)) {
    for (const part of m[1].split(',')) {
      const name = part.trim().split(/\s+as\s+/).pop()
      if (name && /^[A-Za-z_$][\w$]*$/.test(name)) imported.push(name)
    }
  }

  const localeMap = new Map()
  const header = source.indexOf('localeMap')
  if (header < 0) errors.push('localeMap not found in store')
  else {
    for (const entry of parseFlatMap(source, header)) {
      // `zh,` is shorthand (identifier === code), `'zh-TW': zhTW` is explicit.
      if (entry.type === 'string') localeMap.set(entry.value, entry.value)
      else if (entry.raw && /^[A-Za-z_$][\w$]*$/.test(entry.raw.trim())) localeMap.set(entry.key, entry.raw.trim())
      else localeMap.set(entry.key, '')
    }
    if (localeMap.size === 0) errors.push('localeMap is empty')
  }

  const rtlCodes = [...source.matchAll(/===\s*'(ar|he|fa|ur)'/g)].map((m) => m[1])
  if (!/document\.documentElement\.lang/.test(source)) errors.push('store never sets document.documentElement.lang')
  if (!/document\.title/.test(source)) errors.push('store never sets document.title')
  if (!/document\.documentElement\.dir/.test(source)) errors.push('store never sets document.documentElement.dir')

  return { imported, localeMap, rtlCodes, errors }
}

// ---------------------------------------------------------------------------
// Checks
// ---------------------------------------------------------------------------

export const PLACEHOLDER_RE = /\{(\w+)\}/g
export const placeholdersOf = (value) => [...String(value ?? '').matchAll(PLACEHOLDER_RE)].map((m) => m[1]).sort()

/** Brand / technical nouns that are legitimately identical across locales. */
const BRAND_TOKENS = new Set([
  'exameow', 'tavily', 'deepseek', 'openai', 'cloudflare', 'github', 'jina', 'appimage',
  'mcp', 'cli', 'api', 'url', 'key', 'model', 'ai', 'ocr', 'json', 'http', 'https',
  'csv', 'xlsx', 'pdf', 'docx', 'pptx', 'html', 'epub', 'odt',
  // OpenCode product names stay untranslated by design.
  'opencode', 'zen',
])
const ACRONYM_RE = /^[A-Z0-9]{2,6}$/
export function looksLikeBrandTerm(value) {
  const text = String(value ?? '').trim()
  if (!text || text.length > 24) return false
  if (!/^[\x20-\x7e]+$/.test(text)) return false // non-ASCII: a real translation
  // Product names like "OpenCode Go" contain a generic word (`Go`) but are
  // still brands; match them as a whole before splitting into tokens.
  if (/^opencode(?:\s+(?:zen|go))?$/i.test(text)) return true
  const tokens = text.split(/[\s/+,·—-]+/).filter(Boolean)
  if (tokens.length === 0 || tokens.length > 3) return false
  return tokens.every((token) => {
    const bare = token.replace(/[.…:]+$/, '')
    return BRAND_TOKENS.has(bare.toLowerCase()) || ACRONYM_RE.test(bare)
  })
}

const CJK_RE = /[\u3040-\u30ff\u3400-\u9fff\uf900-\ufaff\uac00-\ud7af]/
const LATIN_LOCALE_BLOCKS = new Set(['es', 'fr', 'de', 'tr'])
/** Keys that intentionally carry a native-language label in every locale. */
const NATIVE_NAME_KEYS = new Set(['langZh', 'langEn', 'practiceLangZh', 'practiceLangEn'])

/**
 * Runs every check.
 * @param {{localesSource: string, storeSource?: string, locale?: string, allLocales?: boolean}} input
 */
export function checkI18n({ localesSource, storeSource, locale, allLocales }) {
  const problems = []
  const warnings = []
  const notes = []
  const parsed = parseLocales(localesSource)
  problems.push(...parsed.errors)

  const { interfaceKeys, blocks, supported, unionCodes } = parsed
  const en = blocks.find((b) => b.name === 'en')
  if (!en) problems.push('English locale block (en) not found')
  if (interfaceKeys.length === 0 && parsed.errors.length === 0) problems.push('No keys found in LocaleMessages interface')

  // 1. Interface coverage, duplicates, non-string and empty values
  for (const block of blocks) {
    const missing = interfaceKeys.filter((k) => !block.entries.has(k))
    const unknown = [...block.entries.keys()].filter((k) => !interfaceKeys.includes(k))
    if (missing.length) {
      problems.push(
        `${block.name}: ${missing.length} keys missing → ${missing.slice(0, 8).join(', ')}${missing.length > 8 ? ', …' : ''}`,
      )
    }
    if (unknown.length) problems.push(`${block.name}: ${unknown.length} undeclared keys → ${unknown.slice(0, 8).join(', ')}`)

    for (const dup of block.duplicates) {
      problems.push(
        `${block.name}.${dup.key}: duplicate key (lines ${dup.firstLine} and ${dup.line}) — the later value silently wins`,
      )
    }

    for (const entry of block.entries.values()) {
      if (entry.type !== 'string') {
        const kind = entry.type === 'object' ? 'an object' : entry.type === 'array' ? 'an array' : 'an expression'
        problems.push(
          `${block.name}.${entry.key}: value is ${kind}, not a string literal (line ${entry.line}) — LocaleMessages declares \`string\`, so this entry cannot be validated`,
        )
        continue
      }
      if (!entry.closed) problems.push(`${block.name}.${entry.key}: unterminated string literal (line ${entry.line})`)
      if (entry.value === '') warnings.push(`${block.name}.${entry.key}: empty value (line ${entry.line}) renders as blank text`)
      if (entry.value.includes('\\')) {
        warnings.push(
          `${block.name}.${entry.key}: runaway escape sequence in value (line ${entry.line}) — the UI would show a stray backslash: ${JSON.stringify(entry.value.slice(0, 60))}`,
        )
      }
      const opens = (entry.value.match(/\{/g) ?? []).length
      const closes = (entry.value.match(/\}/g) ?? []).length
      if (opens !== closes) {
        warnings.push(`${block.name}.${entry.key}: unbalanced braces in value (line ${entry.line}) — a typo in a {placeholder}?`)
      }
      const names = placeholdersOf(entry.value)
      const repeated = [...new Set(names.filter((p, i) => names.indexOf(p) !== i))]
      if (repeated.length) {
        warnings.push(
          `${block.name}.${entry.key}: placeholder {${repeated.join('}, {')}} appears more than once (line ${entry.line}) — stores/i18n.ts t() only replaces the first occurrence`,
        )
      }
      if (LATIN_LOCALE_BLOCKS.has(block.name) && !NATIVE_NAME_KEYS.has(entry.key) && CJK_RE.test(entry.value)) {
        warnings.push(`${block.name}.${entry.key}: untranslated CJK text left in a Latin-script locale → "${entry.value.slice(0, 60)}"`)
      }
    }
  }

  // 2. Placeholder parity against English (order-insensitive, multiplicity-aware)
  if (en) {
    for (const block of blocks) {
      if (block === en) continue
      for (const [key, value] of block.entries) {
        const base = en.entries.get(key)
        if (!base || base.type !== 'string' || value.type !== 'string') continue
        const a = placeholdersOf(base.value).join(',')
        const b = placeholdersOf(value.value).join(',')
        if (a === b) continue
        const enSet = new Set(placeholdersOf(base.value))
        const locSet = new Set(placeholdersOf(value.value))
        const added = [...locSet].filter((p) => !enSet.has(p))
        const dropped = [...enSet].filter((p) => !locSet.has(p))
        const detail = [added.length ? `unknown {${added.join('}, {')}}` : '', dropped.length ? `missing {${dropped.join('}, {')}}` : '']
          .filter(Boolean)
          .join('; ')
        problems.push(
          `${block.name}.${key}: placeholders differ (en: [${a}] vs ${block.name}: [${b}])${detail ? ` — ${detail}` : ''}`,
        )
      }
    }
  }

  // 3. SUPPORTED_LOCALES ↔ Locale union
  const listedCodes = supported.map((s) => s.code)
  for (const code of unionCodes) {
    if (!listedCodes.includes(code)) problems.push(`Locale '${code}' is in the Locale type but missing from SUPPORTED_LOCALES`)
  }
  for (const code of listedCodes) {
    if (!unionCodes.includes(code)) problems.push(`SUPPORTED_LOCALES lists '${code}' but the Locale type does not`)
  }
  const dupes = listedCodes.filter((c, i) => listedCodes.indexOf(c) !== i)
  if (dupes.length) problems.push(`SUPPORTED_LOCALES has duplicate entries: ${[...new Set(dupes)].join(', ')}`)
  for (const s of supported) {
    if (!s.nativeName) warnings.push(`SUPPORTED_LOCALES.${s.code}: empty nativeName`)
  }

  // 4. Store wiring: localeMap covers every code, every block is registered
  if (storeSource != null) {
    const store = parseStore(storeSource)
    problems.push(...store.errors.map((e) => `stores/i18n.ts: ${e}`))
    for (const code of listedCodes) {
      if (!store.localeMap.has(code)) problems.push(`localeMap in stores/i18n.ts has no entry for '${code}' — the language cannot be selected`)
    }
    for (const [code, ident] of store.localeMap) {
      if (!unionCodes.includes(code)) problems.push(`localeMap maps '${code}' which is not in the Locale union`)
      if (!store.imported.includes(ident)) problems.push(`localeMap['${code}'] uses '${ident}' but stores/i18n.ts does not import it from '@/i18n/locales'`)
      if (!blocks.some((b) => b.name === ident)) problems.push(`localeMap['${code}'] points at '${ident}', which has no LocaleMessages block in locales.ts`)
    }
    for (const block of blocks) {
      if (!store.imported.includes(block.name)) {
        problems.push(`Locale block '${block.name}' (line ${block.line}) is never imported in stores/i18n.ts — it can never be displayed`)
      } else if (![...store.localeMap.values()].includes(block.name)) {
        problems.push(`Locale block '${block.name}' (line ${block.line}) is imported but not registered in localeMap`)
      }
    }
    const registered = new Set([...store.localeMap.values()])
    for (const code of unionCodes) {
      if (!store.localeMap.has(code) && !blocks.some((b) => b.name === code) && !registered.has(code)) {
        problems.push(`Locale '${code}' has no block and no localeMap entry`)
      }
    }
    for (const code of ['ar', 'he', 'fa', 'ur']) {
      if (unionCodes.includes(code) && !store.rtlCodes.includes(code)) {
        warnings.push(`Locale '${code}' is RTL but stores/i18n.ts never marks it as rtl`)
      }
    }
  }

  // 5. Untranslated-looking values (opt-in: --locale=xx or --all)
  const checked = locale
    ? blocks.filter((b) => b.name === locale || b.name.toLowerCase() === locale.toLowerCase())
    : allLocales
      ? blocks
      : []
  if (locale && checked.length === 0) problems.push(`Requested locale '${locale}' not found`)
  if (en) {
    for (const block of checked) {
      if (block === en) continue
      for (const [key, value] of block.entries) {
        const base = en.entries.get(key)
        if (value.type !== 'string' || !base || base.type !== 'string') continue
        if (value.value === base.value && base.value.length > 2 && /[A-Za-z]/.test(base.value)) {
          if (looksLikeBrandTerm(base.value)) {
            notes.push(`${block.name}.${key}: kept in English as a brand/technical term → "${base.value}"`)
          } else {
            warnings.push(
              `${block.name}.${key}: identical to English, looks untranslated → "${base.value}" (translate it, or extend BRAND_TOKENS in scripts/check-i18n.mjs if it is a proper noun)`,
            )
          }
        }
      }
    }
  }

  return { interfaceKeys, blocks, supported, unionCodes, problems, warnings, notes }
}

// ---------------------------------------------------------------------------
// CLI
// ---------------------------------------------------------------------------

export function formatReport(result, { locale, strict }) {
  const out = []
  out.push(`locales.ts: ${result.blocks.length} locale(s), ${result.interfaceKeys.length} interface keys`)
  for (const block of result.blocks) {
    out.push(`  ${block.name.padEnd(5)} ${String(block.entries.size).padStart(4)} keys (line ${block.line})`)
  }
  out.push(`SUPPORTED_LOCALES: ${result.supported.map((s) => s.code).join(', ')}`)

  if (result.notes.length) {
    out.push(`\nℹ notes (${result.notes.length}) — expected, not failures:`)
    for (const n of result.notes) out.push(`  - ${n}`)
  }
  if (result.warnings.length) {
    out.push(`\n⚠ warnings (${result.warnings.length}):`)
    for (const w of result.warnings) out.push(`  - ${w}`)
  }
  if (result.problems.length) {
    out.push(`\n✖ problems (${result.problems.length}):`)
    for (const p of result.problems) out.push(`  - ${p}`)
  }
  if (result.problems.length === 0) {
    const suffix = locale ? ` (locale=${locale})` : ''
    out.push(`\n✔ i18n check passed${suffix}`)
    if (strict && result.warnings.length) out.push('✖ --strict: warnings are treated as failures')
  }
  return out.join('\n')
}

function main() {
  const args = process.argv.slice(2)
  const locale = args.find((a) => a.startsWith('--locale='))?.split('=')[1]
  const allLocales = args.includes('--all')
  const strict = args.includes('--strict')
  const localesFile = args.find((a) => a.startsWith('--file='))?.split('=')[1] ?? DEFAULT_LOCALES_FILE
  const storeFile = args.find((a) => a.startsWith('--store='))?.split('=')[1] ?? DEFAULT_STORE_FILE

  let localesSource
  try {
    localesSource = readFileSync(localesFile, 'utf8')
  } catch (error) {
    console.error(`✖ cannot read ${localesFile}: ${error.message}`)
    process.exit(1)
  }
  let storeSource = null
  try {
    storeSource = readFileSync(storeFile, 'utf8')
  } catch (error) {
    console.warn(`⚠ cannot read ${storeFile}, skipping store wiring checks: ${error.message}`)
  }

  const result = checkI18n({ localesSource, storeSource, locale, allLocales })
  console.log(formatReport(result, { locale, strict }))
  if (result.problems.length) process.exit(1)
  if (strict && result.warnings.length) process.exit(1)
}

if (process.argv[1] && resolve(process.argv[1]) === resolve(fileURLToPath(import.meta.url))) main()
