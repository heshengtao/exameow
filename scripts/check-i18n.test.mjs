/**
 * Self-tests for scripts/check-i18n.mjs.
 *
 * Each test feeds deliberately broken fixture data (never the real locales file)
 * and asserts the checker reports it. Run with:
 *   node --test scripts/check-i18n.test.mjs
 */
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'

import { checkI18n, looksLikeBrandTerm, parseLocales, placeholdersOf } from './check-i18n.mjs'

const CHECKER = fileURLToPath(new URL('./check-i18n.mjs', import.meta.url))

const DEFAULT_KEYS = ['appName', 'save', 'greeting', 'brand']

const EN_BODY = `  appName: 'Exameow',
  save: 'Save',
  greeting: 'Hello {name}, you have {count} items',
  brand: 'Tavily',`

const TR_BODY = `  appName: 'Exameow',
  save: 'Kaydet',
  greeting: 'Merhaba {name}, {count} öğeniz var',
  brand: 'Tavily',`

/** Builds a minimal but structurally realistic locales.ts fixture. */
function buildLocales({ keys = DEFAULT_KEYS, blocks = { en: EN_BODY, tr: TR_BODY }, union = "'en' | 'tr'", supported = ['en', 'tr'] } = {}) {
  const out = [`export type Locale = ${union}`, '', 'export interface LocaleMessages {']
  for (const key of keys) out.push(`  ${key}: string`)
  out.push('}')
  for (const [name, body] of Object.entries(blocks)) {
    out.push('', `export const ${name}: LocaleMessages = {`, body, '}')
  }
  out.push('', 'export interface LocaleOption { code: Locale }', '', 'export const SUPPORTED_LOCALES: LocaleOption[] = [')
  for (const code of supported) out.push(`  { code: '${code}', name: 'X', nativeName: 'X' },`)
  out.push(']')
  return out.join('\n')
}

/** Builds a matching store fixture, so store-wiring checks pass by default. */
function buildStore({ imports = ['en', 'tr'], map = ['  en,', '  tr,'], dir = "newLoc === 'ar' ? 'rtl' : 'ltr'" } = {}) {
  return [
    'import {',
    ...imports.map((name) => `  ${name},`),
    "} from '@/i18n/locales'",
    '',
    'const localeMap: Record<Locale, LocaleMessages> = {',
    ...map,
    '}',
    '',
    'document.documentElement.dir = ' + dir,
    'document.documentElement.lang = newLoc',
    'document.title = active.appWindowTitle || active.appName',
  ].join('\n')
}

function run({ localesSource, storeSource = buildStore(), locale, allLocales } = {}) {
  return checkI18n({ localesSource, storeSource, locale, allLocales })
}

const problemsText = (result) => result.problems.join('\n')

// ---------------------------------------------------------------------------

test('baseline fixture is clean (no false positives)', () => {
  const result = run({ localesSource: buildLocales() })
  assert.deepEqual(result.problems, [])
  assert.deepEqual(result.warnings, [])
  assert.equal(result.blocks.length, 2)
  assert.equal(result.blocks[1].entries.size, 4)
})

test('missing key in one locale is a problem', () => {
  const result = run({ localesSource: buildLocales({ blocks: { en: EN_BODY, tr: TR_BODY.replace("  save: 'Kaydet',\n", '') } }) })
  assert.match(problemsText(result), /tr: 1 keys missing → save/)
})

test('duplicate key inside a locale block is reported with both line numbers', () => {
  const tr = `${TR_BODY}\n  save: 'Sakla',`
  const result = run({ localesSource: buildLocales({ blocks: { en: EN_BODY, tr } }) })
  const text = problemsText(result)
  assert.match(text, /tr\.save: duplicate key \(lines \d+ and \d+\) — the later value silently wins/)
  // The runtime keeps the later value; the checker must not double count it.
  assert.equal(result.blocks[1].entries.size, 4)
  assert.equal(result.blocks[1].entries.get('save').value, 'Sakla')
})

test('undeclared key is a problem', () => {
  const result = run({ localesSource: buildLocales({ blocks: { en: EN_BODY, tr: `${TR_BODY}\n  oops: 'x',` } }) })
  assert.match(problemsText(result), /tr: 1 undeclared keys → oops/)
})

test('placeholder mismatch is a problem and reordering is not', () => {
  const swapped = `${TR_BODY.replace('{name}, {count}', '{count} öğe, {name}')}`
  assert.deepEqual(run({ localesSource: buildLocales({ blocks: { en: EN_BODY, tr: swapped } }) }).problems, [])

  const renamed = TR_BODY.replace('{count} öğeniz var', '{adet} öğeniz var')
  const result = run({ localesSource: buildLocales({ blocks: { en: EN_BODY, tr: renamed } }) })
  const text = problemsText(result)
  assert.match(text, /tr\.greeting: placeholders differ/)
  assert.match(text, /unknown \{adet\}; missing \{count\}/)
})

test('repeated placeholder multiplicity is significant', () => {
  assert.deepEqual(placeholdersOf('{n} of {n}'), ['n', 'n'])
  assert.notDeepEqual(placeholdersOf('{n} of {n}'), placeholdersOf('{n} of {m}'))

  // t() only replaces the first occurrence, so a repeated placeholder must warn.
  const en = `${EN_BODY}\n  twice: '{n} of {n} done',`
  const tr = `${TR_BODY}\n  twice: '{n}/{n} tamam',`
  const keys = [...DEFAULT_KEYS, 'twice']
  const result = run({ localesSource: buildLocales({ keys, blocks: { en, tr } }) })
  assert.deepEqual(result.problems, [])
  assert.match(result.warnings.join('\n'), /en\.twice: placeholder \{n\} appears more than once/)
  assert.match(result.warnings.join('\n'), /tr\.twice: placeholder \{n\} appears more than once/)
})

test('escaped quotes, apostrophes and trailing comments parse correctly', () => {
  const en = `${EN_BODY}\n  quoted: 'It\\'s a "test"', // trailing comment\n  apostrophe: "L\\'école",`
  const keys = [...DEFAULT_KEYS, 'quoted', 'apostrophe']
  const tr = `${TR_BODY}\n  quoted: 'Bu bir "test"',\n  apostrophe: 'Okul',`
  const result = run({ localesSource: buildLocales({ keys, blocks: { en, tr } }) })
  assert.deepEqual(result.problems, [])
  assert.equal(result.blocks[0].entries.get('quoted').value, 'It\'s a "test"')
  assert.equal(result.blocks[0].entries.get('apostrophe').value, "L'école")
})

test('multi-line template strings do not create phantom keys', () => {
  const en = `${EN_BODY}\n  multi: \`first line\n  second: line with colon\n  third line\`,`
  const keys = [...DEFAULT_KEYS, 'multi']
  const tr = `${TR_BODY}\n  multi: \`satır bir\n  satır iki\`,`
  const result = run({ localesSource: buildLocales({ keys, blocks: { en, tr } }) })
  assert.deepEqual(result.problems, [])
  assert.equal(result.blocks[0].entries.size, 5)
  assert.match(result.blocks[0].entries.get('multi').value, /second: line with colon/)
})

test('nested object values are reported instead of silently skipped', () => {
  const tr = `${TR_BODY.replace("  save: 'Kaydet',", '  save: { label: \'Kaydet\', hint: \'x\' },')}`
  const result = run({ localesSource: buildLocales({ blocks: { en: EN_BODY, tr } }) })
  assert.match(problemsText(result), /tr\.save: value is an object, not a string literal \(line \d+\)/)
})

test('a locale block that exists but is not registered in the store is reported', () => {
  const result = run({
    localesSource: buildLocales({ union: "'en' | 'tr' | 'de'", supported: ['en', 'tr', 'de'], blocks: { en: EN_BODY, tr: TR_BODY, de: TR_BODY } }),
    storeSource: buildStore({ imports: ['en', 'tr'], map: ['  en,', '  tr,'] }),
  })
  const text = problemsText(result)
  assert.match(text, /Locale block 'de' \(line \d+\) is never imported in stores\/i18n\.ts — it can never be displayed/)
})

test('a registered block that is not imported is reported', () => {
  const result = run({
    localesSource: buildLocales(),
    storeSource: buildStore({ imports: ['en'], map: ['  en,', '  tr,'] }),
  })
  assert.match(problemsText(result), /localeMap\['tr'\] uses 'tr' but stores\/i18n\.ts does not import it/)
})

test('a supported locale missing from localeMap is reported', () => {
  const result = run({ localesSource: buildLocales(), storeSource: buildStore({ imports: ['en'], map: ['  en,'] }) })
  const text = problemsText(result)
  assert.match(text, /localeMap in stores\/i18n\.ts has no entry for 'tr'/)
  assert.match(text, /Locale block 'tr' \(line \d+\) is never imported/)
})

test('SUPPORTED_LOCALES and the Locale union must agree', () => {
  const result = run({ localesSource: buildLocales({ union: "'en' | 'tr' | 'ja'", supported: ['en', 'tr'] }) })
  assert.match(problemsText(result), /Locale 'ja' is in the Locale type but missing from SUPPORTED_LOCALES/)

  const extra = run({ localesSource: buildLocales({ supported: ['en', 'tr', 'ja'] }) })
  assert.match(problemsText(extra), /SUPPORTED_LOCALES lists 'ja' but the Locale type does not/)
})

test('identical-to-English: brand terms become notes, phrases become warnings', () => {
  const tr = TR_BODY.replace("  save: 'Kaydet',", "  save: 'Save',")
  const result = run({ localesSource: buildLocales({ blocks: { en: EN_BODY, tr } }), locale: 'tr' })
  assert.equal(result.problems.length, 0)
  assert.match(result.warnings.join('\n'), /tr\.save: identical to English, looks untranslated → "Save"/)
  assert.match(result.notes.join('\n'), /tr\.appName: kept in English as a brand\/technical term → "Exameow"/)
  assert.ok(looksLikeBrandTerm('API URL'))
  assert.ok(!looksLikeBrandTerm('Save the file'))
})

test('untranslated CJK text in a Latin-script locale is a warning', () => {
  const tr = TR_BODY.replace("  save: 'Kaydet',", "  save: '保存',")
  const result = run({ localesSource: buildLocales({ blocks: { en: EN_BODY, tr } }) })
  assert.match(result.warnings.join('\n'), /tr\.save: untranslated CJK text left in a Latin-script locale/)
})

test('over-escaped values are flagged as runaway escapes', () => {
  const en = `${EN_BODY}\n  broken: 'Today\\\\\\'s Accuracy',`
  const keys = [...DEFAULT_KEYS, 'broken']
  const tr = `${TR_BODY}\n  broken: 'Bugün',`
  const result = run({ localesSource: buildLocales({ keys, blocks: { en, tr } }) })
  assert.match(result.warnings.join('\n'), /en\.broken: runaway escape sequence/)
})

test('unbalanced braces hint at a broken placeholder', () => {
  const tr = TR_BODY.replace('{count} öğeniz var', '{count öğeniz var')
  const result = run({ localesSource: buildLocales({ blocks: { en: EN_BODY, tr } }) })
  const text = [...result.warnings, ...result.problems].join('\n')
  assert.match(text, /tr\.greeting: unbalanced braces in value/)
  assert.match(problemsText(result), /tr\.greeting: placeholders differ/)
})

test('parses every block even when a locale value is missing entirely', () => {
  const parsed = parseLocales(buildLocales())
  assert.deepEqual(parsed.blocks.map((b) => b.name), ['en', 'tr'])
  assert.deepEqual(parsed.unionCodes, ['en', 'tr'])
  assert.deepEqual(parsed.supported.map((s) => s.code), ['en', 'tr'])
  assert.deepEqual(parsed.errors, [])
})

test('the CLI reports broken fixtures and exits non-zero (end-to-end)', () => {
  const dir = mkdtempSync(join(tmpdir(), 'i18n-fixture-'))
  const localesFile = join(dir, 'locales.ts')
  const storeFile = join(dir, 'store.ts')
  writeFileSync(localesFile, buildLocales({ blocks: { en: EN_BODY, tr: `${TR_BODY}\n  save: 'Sakla',` } }))
  writeFileSync(storeFile, buildStore())

  const result = spawnSync(process.execPath, [CHECKER, `--file=${localesFile}`, `--store=${storeFile}`, '--locale=tr'], { encoding: 'utf8' })
  assert.equal(result.status, 1)
  assert.match(result.stdout, /tr\.save: duplicate key/)
  assert.match(result.stdout, /✖ problems \(1\)/)

  const clean = spawnSync(process.execPath, [CHECKER, `--file=${localesFile}`, `--store=${storeFile}`], { encoding: 'utf8' })
  assert.equal(clean.status, 1) // still the duplicate

  writeFileSync(localesFile, buildLocales())
  const ok = spawnSync(process.execPath, [CHECKER, `--file=${localesFile}`, `--store=${storeFile}`], { encoding: 'utf8' })
  assert.equal(ok.status, 0)
  assert.match(ok.stdout, /✔ i18n check passed/)
})
