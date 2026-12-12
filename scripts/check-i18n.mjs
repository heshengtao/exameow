#!/usr/bin/env node
/**
 * i18n completeness checker.
 *
 * Validates `frontend/src/i18n/locales.ts` without a TypeScript toolchain:
 *   1. every locale object exposes exactly the keys declared in `LocaleMessages`
 *   2. `{placeholder}` sets are identical to English (no broken interpolation)
 *   3. `SUPPORTED_LOCALES` lists every locale constant exactly once
 *
 * Usage: node scripts/check-i18n.mjs [--locale=tr] [--strict]
 *   --locale=xx  additionally report values identical to English for that locale
 *   --strict     exit non-zero on warnings (used by CI / release checks)
 */
import { readFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = dirname(fileURLToPath(import.meta.url))
const LOCALES_FILE = resolve(__dirname, '../frontend/src/i18n/locales.ts')

const args = process.argv.slice(2)
const localeArg = args.find((a) => a.startsWith('--locale='))?.split('=')[1]
const strict = args.includes('--strict')

const source = readFileSync(LOCALES_FILE, 'utf8')
const lines = source.split(/\r?\n/)

/** Keys declared in the `LocaleMessages` interface. */
function parseInterfaceKeys() {
  const start = lines.findIndex((l) => l.includes('export interface LocaleMessages'))
  if (start < 0) throw new Error('LocaleMessages interface not found')
  const keys = []
  for (let i = start + 1; i < lines.length; i++) {
    const line = lines[i]
    if (/^\}/.test(line)) break
    const m = line.match(/^\s{2}([A-Za-z0-9_]+)\??:\s*string\s*$/)
    if (m) keys.push(m[1])
  }
  return keys
}

/** Parse `export const name: LocaleMessages = { ... }` blocks. */
function parseLocaleBlocks() {
  const blocks = []
  for (let i = 0; i < lines.length; i++) {
    const m = lines[i].match(/^export const (\w+): LocaleMessages = \{$/)
    if (!m) continue
    const entries = new Map()
    let depth = 0
    for (let j = i + 1; j < lines.length; j++) {
      const line = lines[j]
      if (/^\}$/.test(line)) break
      // top-level `  key: 'value',` or `  key: "value",`
      const kv = line.match(/^\s{2}([A-Za-z0-9_]+):\s*(?:"((?:[^"\\]|\\.)*)"|'((?:[^'\\]|\\.)*)'|`((?:[^`\\]|\\.)*)`)\s*,?\s*$/)
      if (kv) {
        entries.set(kv[1], kv[2] ?? kv[3] ?? kv[4] ?? '')
      } else if (/^\s{2}[A-Za-z0-9_]+:/.test(line) && !/[,[{]\s*$/.test(line) && !/\{$/.test(line)) {
        depth++
        entries.set(line.match(/^\s{2}([A-Za-z0-9_]+):/)[1], null)
      }
    }
    blocks.push({ name: m[1], entries, line: i + 1 })
  }
  return blocks
}

const placeholderOf = (value) => [...(value || '').matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort()

const interfaceKeys = parseInterfaceKeys()
const blocks = parseLocaleBlocks()
const problems = []
const warnings = []

if (blocks.length === 0) problems.push('No locale blocks found in locales.ts')
if (interfaceKeys.length === 0) problems.push('No keys found in LocaleMessages interface')

const en = blocks.find((b) => b.name === 'en')
if (!en) problems.push('English locale block (en) not found')

// 1. Interface coverage
for (const block of blocks) {
  const missing = interfaceKeys.filter((k) => !block.entries.has(k))
  const unknown = [...block.entries.keys()].filter((k) => !interfaceKeys.includes(k))
  if (missing.length) problems.push(`${block.name}: ${missing.length} keys missing → ${missing.slice(0, 8).join(', ')}${missing.length > 8 ? ', …' : ''}`)
  if (unknown.length) problems.push(`${block.name}: ${unknown.length} undeclared keys → ${unknown.slice(0, 8).join(', ')}`)
}

// 2. Placeholder parity against English
if (en) {
  for (const block of blocks) {
    if (block === en) continue
    for (const [key, value] of block.entries) {
      const base = en.entries.get(key)
      if (base == null || value == null) continue
      const a = placeholderOf(base).join(',')
      const b = placeholderOf(value).join(',')
      if (a !== b) problems.push(`${block.name}.${key}: placeholders differ (en: [${a}] vs ${block.name}: [${b}])`)
    }
  }
}

// 3. SUPPORTED_LOCALES wiring
const supportedBlock = source.slice(source.indexOf('export const SUPPORTED_LOCALES'))
const listedCodes = [...supportedBlock.matchAll(/code:\s*'([^']+)'/g)].map((m) => m[1])
const localeUnion = source.match(/export type Locale = ([^\n]+)/)?.[1] || ''
const unionCodes = [...localeUnion.matchAll(/'([^']+)'/g)].map((m) => m[1])

for (const code of unionCodes) {
  if (!listedCodes.includes(code)) problems.push(`Locale '${code}' is in the Locale type but missing from SUPPORTED_LOCALES`)
}
for (const code of listedCodes) {
  if (!unionCodes.includes(code)) problems.push(`SUPPORTED_LOCALES lists '${code}' but the Locale type does not`)
}
const dupes = listedCodes.filter((c, i) => listedCodes.indexOf(c) !== i)
if (dupes.length) problems.push(`SUPPORTED_LOCALES has duplicate entries: ${[...new Set(dupes)].join(', ')}`)

// 4. Untranslated-looking values for one locale
if (localeArg) {
  const block = blocks.find((b) => b.name === localeArg || b.name.toLowerCase() === localeArg.toLowerCase())
  if (!block) {
    problems.push(`Requested locale '${localeArg}' not found`)
  } else if (en) {
    for (const [key, value] of block.entries) {
      const base = en.entries.get(key)
      if (typeof value !== 'string' || typeof base !== 'string') continue
      if (value === base && base.length > 2 && /[A-Za-z]/.test(base)) {
        warnings.push(`${block.name}.${key}: identical to English → "${base}"`)
      }
      if (/[\u4e00-\u9fff]/.test(value) && !/[\u4e00-\u9fff]/.test(base)) {
        warnings.push(`${block.name}.${key}: contains CJK characters → "${value}"`)
      }
    }
  }
}

// Report
const keyCount = interfaceKeys.length
console.log(`locales.ts: ${blocks.length} locale(s), ${keyCount} interface keys`)
for (const block of blocks) {
  console.log(`  ${block.name.padEnd(5)} ${String(block.entries.size).padStart(4)} keys (line ${block.line})`)
}

if (warnings.length) {
  console.log(`\n⚠ warnings (${warnings.length}):`)
  for (const w of warnings) console.log(`  - ${w}`)
}
if (problems.length) {
  console.log(`\n✖ problems (${problems.length}):`)
  for (const p of problems) console.log(`  - ${p}`)
  process.exit(1)
}
console.log('\n✔ i18n check passed')
if (strict && warnings.length) process.exit(1)
