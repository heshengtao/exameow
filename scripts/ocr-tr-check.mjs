#!/usr/bin/env node
// Turkish OCR QA check — drives the real app OCR pipeline in a browser.
//
//   node scripts/ocr-tr-check.mjs [--rebuild] [--models]
//
// Steps:
//   1. (re)build image-only fixtures in packages/core/tests/fixtures with headless Chrome
//   2. assert the PDF has no text layer (pdfjs getTextContent() -> 0 items)
//   3. start headless Chrome, open the Vite dev server (http://localhost:5273),
//      import /src/utils/ocr.ts (the exact app module) and run recognizeImage()
//      on the Turkish and English PNGs
//   4. score the raw OCR text per word / per Turkish character
//
// --models additionally compares alternative ppu-paddle-ocr presets fetched from
// the library's model CDN (v6 small, v5 latin). It downloads 10-40 MB, so it is
// opt-in and NOT part of the default regression check.
//
// Requires: Vite dev server on 5273, Chrome. No npm deps beyond the repo's own
// (pdfjs-dist from frontend/node_modules). QA tool only — not shipped in the app.

import { execFileSync, spawn } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync, existsSync, mkdirSync } from 'node:fs'
import { createServer } from 'node:net'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import os from 'node:os'

const __dirname = dirname(fileURLToPath(import.meta.url))
const ROOT = resolve(__dirname, '..')
const FIX = join(ROOT, 'packages/core/tests/fixtures')
const CHROME =
  [
    process.env.CHROME_BIN,
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
  ].filter((p) => p && existsSync(p))[0] || 'chrome'
const DEV_URL = process.env.OCR_DEV_URL || 'http://localhost:5273/'
const REBUILD = process.argv.includes('--rebuild')
const COMPARE_MODELS = process.argv.includes('--models')

const TR_EXPECTED = [
  'Çığlık', 'şoför', 'öğle', 'ıslak', 'Öğrenciler', 'Türkçe', 'çözdü', 'güldü',
  'Şişli', 'güneşli', 'gün', 'üzüm', 'çay', 'içtik', 'IŞIK', 'hızı', 'insulin', 'negatif',
  'İZMİR', 'ÜÇ', 'ÖĞRENCİ', 'GÜZEL', 'ŞİİR', 'OKUDU',
]
const EN_EXPECTED = ['bright', 'student', 'solved', 'question', 'exam', 'Light', 'travels', 'vacuum', 'insulin', 'negative', 'juice', 'tea']
const TR_CHARS = 'çÇğĞıİöÖşŞüÜ'.split('')

const MODEL_CDN = 'https://media.githubusercontent.com/media/PT-Perkasa-Pilar-Utama/ppu-paddle-ocr-models/main'
const MODEL_COMPARE = [
  {
    name: 'v6-small (library default)',
    model: {
      detection: `${MODEL_CDN}/detection/ort/PP-OCRv6_small_det.ort`,
      recognition: `${MODEL_CDN}/recognition/ort/PP-OCRv6_small_rec.ort`,
      charactersDictionary: `${MODEL_CDN.replace('media.githubusercontent.com/media', 'raw.githubusercontent.com')}/recognition/ppocrv6_dict.txt`,
    },
  },
  {
    name: 'v5-latin-mobile',
    model: {
      detection: `${MODEL_CDN}/detection/PP-OCRv5_mobile_det_infer.onnx`,
      recognition: `${MODEL_CDN}/recognition/multi/latin/v5/latin_PP-OCRv5_mobile_rec_infer.onnx`,
      charactersDictionary: `${MODEL_CDN.replace('media.githubusercontent.com/media', 'raw.githubusercontent.com')}/recognition/multi/latin/v5/ppocrv5_latin_dict.txt`,
    },
  },
  {
    // smaller swap: keep the bundled v6-tiny detector, replace only recognition
    name: 'v6-tiny-det + v5-latin-rec',
    model: {
      detection: '/ocr/detection.onnx',
      recognition: `${MODEL_CDN}/recognition/multi/latin/v5/latin_PP-OCRv5_mobile_rec_infer.onnx`,
      charactersDictionary: `${MODEL_CDN.replace('media.githubusercontent.com/media', 'raw.githubusercontent.com')}/recognition/multi/latin/v5/ppocrv5_latin_dict.txt`,
    },
  },
]

function chrome(args) {
  execFileSync(CHROME, args, { stdio: ['ignore', 'ignore', 'pipe'] })
}

function buildFixtures() {
  mkdirSync(FIX, { recursive: true })
  const targets = [
    ['ocr-tr-source.html', 'ocr-tr.png'],
    ['ocr-en-source.html', 'ocr-en.png'],
  ]
  for (const [html, png] of targets) {
    const out = join(FIX, png)
    if (REBUILD || !existsSync(out)) {
      chrome([
        '--headless=new', '--disable-gpu', '--hide-scrollbars',
        `--screenshot=${out}`, '--window-size=1200,640', '--force-device-scale-factor=2',
        'file:///' + join(FIX, html).replace(/\\/g, '/'),
      ])
      console.log(`built ${png}`)
    }
  }
  const pdf = join(FIX, 'ocr-tr-image-only.pdf')
  if (REBUILD || !existsSync(pdf)) {
    chrome([
      '--headless=new', '--disable-gpu', '--no-pdf-header-footer',
      `--print-to-pdf=${pdf}`,
      'file:///' + join(FIX, 'ocr-tr-pdf-source.html').replace(/\\/g, '/'),
    ])
    console.log('built ocr-tr-image-only.pdf')
  }
}

async function assertNoTextLayer() {
  const pdfjs = await import(pathToFileURL(join(ROOT, 'frontend/node_modules/pdfjs-dist/legacy/build/pdf.mjs')).href)
  const data = new Uint8Array(readFileSync(join(FIX, 'ocr-tr-image-only.pdf')))
  const loadingTask = pdfjs.getDocument({ data })
  const doc = await loadingTask.promise
  let items = 0
  let text = ''
  const pages = doc.numPages
  for (let i = 1; i <= pages; i++) {
    const content = await (await doc.getPage(i)).getTextContent()
    items += content.items.length
    text += content.items.map((x) => x.str).join('')
  }
  await loadingTask.destroy()
  if (items !== 0) throw new Error(`PDF has a text layer (${items} items) — OCR path not forced`)
  return { pages, items, text }
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

class Cdp {
  constructor(url) {
    this.ws = new WebSocket(url)
    this.id = 0
    this.pending = new Map()
    this.ready = new Promise((res, rej) => {
      this.ws.onopen = () => res()
      this.ws.onerror = () => rej(new Error('CDP socket error'))
    })
    this.ws.onmessage = (ev) => {
      const msg = JSON.parse(typeof ev.data === 'string' ? ev.data : ev.data.toString())
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve: ok, reject: bad } = this.pending.get(msg.id)
        this.pending.delete(msg.id)
        msg.error ? bad(new Error(msg.error.message)) : ok(msg.result)
      }
    }
  }
  send(method, params = {}, sessionId) {
    const id = ++this.id
    const payload = { id, method, params }
    if (sessionId) payload.sessionId = sessionId
    return new Promise((ok, bad) => {
      this.pending.set(id, { resolve: ok, reject: bad })
      this.ws.send(JSON.stringify(payload))
    })
  }
  close() {
    try { this.ws.close() } catch {}
  }
}

async function startChrome() {
  const profile = mkdtempSync(join(os.tmpdir(), 'exameow-ocr-'))
  const proc = spawn(
    CHROME,
    [
      '--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check',
      '--remote-debugging-port=0', `--user-data-dir=${profile}`, '--window-size=1400,1000',
      'about:blank',
    ],
    { stdio: 'ignore' },
  )
  const portFile = join(profile, 'DevToolsActivePort')
  for (let i = 0; i < 100; i++) {
    if (existsSync(portFile)) {
      const port = Number(readFileSync(portFile, 'utf8').split('\n')[0])
      if (port) return { proc, profile, port }
    }
    await sleep(100)
  }
  proc.kill()
  throw new Error('Chrome did not expose a DevTools port')
}

// Vite serves ppu-paddle-ocr/web as a pre-bundled dep; find the exact URL the
// app module itself imports so the comparison uses the same library instance.
async function ppuDepUrl() {
  const src = await (await fetch(new URL('/src/utils/ocr.ts', DEV_URL))).text()
  const m = src.match(/from\s+"(\/node_modules\/\.vite\/deps\/ppu-paddle-ocr_web\.js[^"]*)"/) ||
    src.match(/import\("(\/node_modules\/\.vite\/deps\/ppu-paddle-ocr_web\.js[^"]*)"\)/)
  if (!m) throw new Error('could not locate the Vite-bundled ppu-paddle-ocr/web dep')
  return m[1]
}

function pageExpression(b64, plans, depUrl) {
  return `(async () => {
    const ocr = await import(new URL('/src/utils/ocr.ts', location.href).href);
    const bin = atob(${JSON.stringify(b64)});
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    const bmp = await createImageBitmap(new Blob([bytes], { type: 'image/png' }));
    const canvas = document.createElement('canvas');
    canvas.width = bmp.width; canvas.height = bmp.height;
    canvas.getContext('2d').drawImage(bmp, 0, 0);
    const results = [];
    let ppu = null;
    for (const plan of ${JSON.stringify(plans)}) {
      const t0 = performance.now();
      try {
        let text;
        if (plan.model) {
          if (!ppu) ppu = await import(${JSON.stringify(depUrl)});
          const service = new ppu.PaddleOcrService({ model: plan.model });
          await service.initialize();
          text = (await service.recognize(canvas, { noCache: true })).text || '';
          if (service.destroy) await service.destroy();
        } else {
          text = await ocr.recognizeImage(canvas);
        }
        results.push({ name: plan.name, text: text.trim(), ms: Math.round(performance.now() - t0) });
      } catch (e) {
        results.push({ name: plan.name, error: String(e && e.message || e), ms: Math.round(performance.now() - t0) });
      }
    }
    return { width: canvas.width, height: canvas.height, results };
  })()`
}

async function runPlans(cdp, sessionId, pngPath, plans, depUrl) {
  const b64 = readFileSync(pngPath).toString('base64')
  for (let attempt = 1; attempt <= 2; attempt++) {
    try {
      const res = await cdp.send(
        'Runtime.evaluate',
        { expression: pageExpression(b64, plans, depUrl), awaitPromise: true, returnByValue: true, timeout: 900000 },
        sessionId,
      )
      if (res.exceptionDetails) {
        const d = res.exceptionDetails
        throw new Error('page evaluation failed: ' + (d.exception?.description || d.text))
      }
      return res.result.value
    } catch (e) {
      // HMR / SPA re-navigation can drop the target mid-run; one retry is enough
      if (attempt === 2 || !/navigated or closed/i.test(e.message)) throw e
      await sleep(1500)
    }
  }
}

function lev(a, b) {
  const m = a.length, n = b.length
  const dp = Array.from({ length: m + 1 }, (_, i) => [i, ...Array(n).fill(0)])
  for (let j = 1; j <= n; j++) dp[0][j] = j
  for (let i = 1; i <= m; i++)
    for (let j = 1; j <= n; j++)
      dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
  return dp[m][n]
}

function score(text, expected) {
  // split on whitespace/punctuation, then trim edge punctuation so "negatif." == "negatif"
  const words = text
    .split(/[^\p{L}\p{N}.]+/u)
    .map((w) => w.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, ''))
    .filter(Boolean)
  const rows = expected.map((w) => {
    const hit = words.find((x) => x === w)
    if (hit) return { word: w, ok: true, got: w }
    // closest candidate, to show what the model produced instead
    let best = null
    for (const cand of words) {
      const d = lev(w, cand)
      if (!best || d < best.d) best = { cand, d }
    }
    return { word: w, ok: false, got: best && best.d <= Math.max(2, Math.ceil(w.length / 2)) ? best.cand : null }
  })
  const ok = rows.filter((r) => r.ok).length
  return { rows, ok, total: expected.length, pct: Math.round((ok / expected.length) * 1000) / 10 }
}

function printScore(label, s) {
  console.log(`\n[${label}] words: ${s.ok}/${s.total} (${s.pct}%)`)
  for (const r of s.rows) console.log(`  ${r.ok ? 'OK  ' : 'MISS'} ${r.word.padEnd(12)} ${r.ok ? '' : r.got ? `-> ${r.got}` : ''}`)
}

async function main() {
  buildFixtures()
  const pdfCheck = await assertNoTextLayer()
  console.log(`PDF text layer: ${pdfCheck.items} items (empty => image-only)`)

  const depUrl = COMPARE_MODELS ? await ppuDepUrl() : null
  const plans = [
    { name: 'app-pipeline' },
    ...(COMPARE_MODELS ? MODEL_COMPARE : []),
  ]

  const { proc, profile, port } = await startChrome()
  let cdp
  try {
    const version = await (await fetch(`http://127.0.0.1:${port}/json/version`)).json()
    cdp = new Cdp(version.webSocketDebuggerUrl)
    await cdp.ready
    const { targetId } = await cdp.send('Target.createTarget', { url: DEV_URL })
    const { sessionId } = await cdp.send('Target.attachToTarget', { targetId, flatten: true })
    await cdp.send('Page.enable', {}, sessionId)
    await cdp.send('Runtime.enable', {}, sessionId)

    // the SPA needs to be loaded, not rendered; Vite transforms the module on demand
    for (let i = 0; i < 300; i++) {
      const { result } = await cdp.send('Runtime.evaluate', { expression: 'document.readyState', returnByValue: true }, sessionId)
      if (result.value === 'complete') break
      await sleep(100)
    }

    const trRun = await runPlans(cdp, sessionId, join(FIX, 'ocr-tr.png'), plans, depUrl)
    const enRun = await runPlans(cdp, sessionId, join(FIX, 'ocr-en.png'), plans, depUrl)

    const tr = []
    for (const r of trRun.results) {
      if (r.error) { tr.push({ ...r, score: null }); continue }
      const s = score(r.text, TR_EXPECTED)
      const chars = TR_CHARS.map((c) => ({ char: c, present: r.text.includes(c), inSource: TR_EXPECTED.join(' ').includes(c) }))
      tr.push({ ...r, score: s, chars })
      console.log(`\n=== TURKISH raw OCR [${r.name}] ${trRun.width}x${trRun.height} ${r.ms}ms ===\n${r.text}`)
      printScore(r.name, s)
      console.log('chars: ' + chars.map((c) => `${c.char}:${c.inSource ? (c.present ? 'y' : 'LOST') : '-'}`).join(' '))
    }

    const en = []
    for (const r of enRun.results) {
      if (r.error) { en.push({ ...r, score: null }); continue }
      const s = score(r.text, EN_EXPECTED)
      en.push({ ...r, score: s })
      console.log(`\n=== ENGLISH raw OCR [${r.name}] ${enRun.width}x${enRun.height} ${r.ms}ms ===\n${r.text}`)
      printScore(r.name, s)
    }

    const report = {
      timestamp: new Date().toISOString(),
      endpoint: DEV_URL,
      pdfTextLayerItems: pdfCheck.items,
      turkish: { image: 'ocr-tr.png', size: [trRun.width, trRun.height], runs: tr },
      english: { image: 'ocr-en.png', size: [enRun.width, enRun.height], runs: en },
    }
    const out = join(FIX, 'ocr-tr-report.json')
    writeFileSync(out, JSON.stringify(report, null, 2) + '\n')
    console.log(`\nreport: ${out}`)

    const appTr = tr.find((r) => r.name === 'app-pipeline')
    if (appTr?.score) {
      const lost = appTr.score.rows.filter((r) => !r.ok).map((r) => r.word)
      if (lost.length) console.log(`\nTurkish words lost (app pipeline): ${lost.join(', ')}`)
      // Regression gate, not a perfection gate: the recognition model still
      // confuses dotless ı with i in rare words. The check fails when a model
      // swap drops a Turkish letter entirely (the v6-tiny failure mode) or when
      // word accuracy falls below the level one-diacritic noise can explain.
      const charsOk = (appTr.chars || []).every((c) => !c.inSource || c.present)
      const wordsOk = appTr.score.pct >= 90
      if (!charsOk) console.log('\nFAIL: at least one Turkish letter was never produced')
      if (!wordsOk) console.log(`\nFAIL: Turkish word accuracy ${appTr.score.pct}% < 90%`)
      process.exitCode = charsOk && wordsOk ? 0 : 1
    }
  } finally {
    cdp?.close()
    proc.kill()
    await sleep(300)
    try { rmSync(profile, { recursive: true, force: true }) } catch {}
  }
}

main().catch((e) => {
  console.error('FAILED:', e.message)
  process.exit(1)
})
