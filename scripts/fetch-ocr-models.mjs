import { mkdirSync, existsSync, readFileSync, writeFileSync, rmSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { createRequire } from 'node:module'

const __dirname = dirname(fileURLToPath(import.meta.url))
const frontendDir = resolve(__dirname, '../frontend')
const ocrDir = join(frontendDir, 'public/ocr')

const require = createRequire(join(frontendDir, 'package.json'))
const ppuEntry = pathToFileURL(require.resolve('ppu-paddle-ocr/web')).href

// PP-OCRv5 latin is the multilingual model that actually covers Turkish:
// measured on a rendered Turkish page it recovers 12/12 of `çÇğĞıİöÖşŞüÜ`
// (v6-tiny drops every uppercase Turkish letter) while keeping English at
// 12/12. See scripts/ocr-tr-check.mjs for the benchmark.
const MODEL = (await import(ppuEntry)).V5_LATIN_MOBILE_MODEL
const MODEL_ID = 'pp-ocrv5-latin-mobile'
const MARKER = join(ocrDir, '.model')

const targets = [
  { url: MODEL.detection, file: 'detection.onnx' },
  { url: MODEL.recognition, file: 'recognition.onnx' },
  { url: MODEL.charactersDictionary, file: 'dict.txt' },
]

mkdirSync(ocrDir, { recursive: true })

// Models are cached across builds, so a model swap must invalidate the cache:
// otherwise an existing checkout keeps serving the previous weights forever.
const cachedModel = existsSync(MARKER) ? readFileSync(MARKER, 'utf8').trim() : ''
if (cachedModel !== MODEL_ID) {
  for (const { file } of targets) {
    rmSync(join(ocrDir, file), { force: true })
  }
  console.log(`[ocr] model changed (${cachedModel || 'none'} -> ${MODEL_ID}), refetching`)
}

for (const { url, file } of targets) {
  const dest = join(ocrDir, file)
  if (existsSync(dest)) {
    console.log(`[ocr] skip ${file} (exists)`)
    continue
  }
  console.log(`[ocr] downloading ${file} from ${url}`)
  let res = await fetch(url)
  if (!res.ok) {
    console.warn(`[ocr] first attempt failed ${res.status}, retrying once...`)
    res = await fetch(url)
  }
  if (!res.ok) throw new Error(`download failed ${res.status}: ${url}`)
  const buf = Buffer.from(await res.arrayBuffer())
  writeFileSync(dest, buf)
  console.log(`[ocr] downloaded ${file} (${buf.byteLength} bytes)`)
}

writeFileSync(MARKER, `${MODEL_ID}\n`)
console.log(`OCR assets ready (${MODEL_ID}).`)
