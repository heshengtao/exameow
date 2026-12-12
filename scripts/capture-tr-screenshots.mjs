#!/usr/bin/env node
/**
 * Capture Turkish UI screenshots with headless Chrome over the DevTools protocol.
 *
 * Requires a running frontend dev server (default http://localhost:5273).
 * Usage: node scripts/capture-tr-screenshots.mjs [--base=http://localhost:5273] [--out=screenshots/tr]
 *
 * Why a script: the UI is a hash-routed SPA and the locale lives in localStorage,
 * so a plain `--screenshot` run cannot reach the Turkish state. This drives a real
 * browser, seeds localStorage, navigates to each route and saves a PNG.
 */
import { mkdirSync, writeFileSync, readFileSync, rmSync, existsSync } from 'node:fs'
import { spawn } from 'node:child_process'
import { dirname, resolve, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { tmpdir } from 'node:os'

const __dirname = dirname(fileURLToPath(import.meta.url))
const repo = resolve(__dirname, '..')

const args = process.argv.slice(2)
const argOf = (name, fallback) => args.find((a) => a.startsWith(`--${name}=`))?.split('=').slice(1).join('=') || fallback
const BASE = argOf('base', 'http://localhost:5273')
const LOCALE = argOf('locale', 'tr')
const OUT = resolve(repo, argOf('out', `screenshots/${LOCALE}`))
const CHROME =
  [
    process.env.CHROME_PATH,
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
  ].filter((p) => p && existsSync(p))[0] || 'chrome'

const bank = {
  id: 'bank-tr-1',
  name: 'Türkçe Dil Bilgisi',
  createdAt: Date.now() - 86400000 * 2,
  source: 'ai-generated',
  questions: [
    {
      id: 'q1',
      type: 'single_choice',
      stem: 'Aşağıdaki cümlelerin hangisinde yazım yanlışı vardır?',
      options: [
        'Her sabah okula yürüyerek gidiyor.',
        'Bu konuda hiç bir bilgim yok.',
        'Öğretmenimiz bize kitap önerdi.',
        'Sınav sonuçları yarın açıklanacak.',
      ],
      answer: 'B',
      analysis: '“Hiçbir” bitişik yazılır; “hiç bir” biçimi yanlıştır.',
      subject: 'Türkçe',
      chapter: 'Yazım Kuralları',
      difficulty: 'easy',
    },
    {
      id: 'q2',
      type: 'multi_choice',
      stem: 'Aşağıdakilerden hangileri noktalama işaretleridir?',
      options: ['Virgül', 'Nokta', 'Ünlem', 'Soru'],
      answer: 'A,B,C',
      analysis: 'Virgül, nokta ve ünlem noktalama işaretidir; “soru” bir cümle türüdür.',
      subject: 'Türkçe',
      chapter: 'Noktalama',
      difficulty: 'medium',
    },
    {
      id: 'q3',
      type: 'true_false',
      stem: 'Türkçede “ğ” harfi bir sözcüğün başında bulunabilir.',
      options: ['Doğru', 'Yanlış'],
      answer: 'Yanlış',
      analysis: '“Ğ” harfi Türkçe sözcüklerin başında yer almaz.',
      subject: 'Türkçe',
      chapter: 'Ses Bilgisi',
      difficulty: 'easy',
    },
    {
      id: 'q4',
      type: 'fill_blank',
      stem: '“IŞIK” sözcüğünün küçük harflerle yazımı ______ biçimindedir.',
      options: [],
      answer: 'ışık',
      analysis: 'Türkçede “I” harfi küçük yazıldığında “ı” olur.',
      subject: 'Türkçe',
      chapter: 'Büyük-Küçük Harf',
      difficulty: 'medium',
    },
    {
      id: 'q5',
      type: 'short_answer',
      stem: 'Cümlenin ögelerini kısaca açıklayınız.',
      options: [],
      answer: 'Özne, yüklem, nesne, dolaylı tümleç ve zarf tümleci.',
      analysis: 'Türkçede cümle beş temel ögeden oluşabilir.',
      subject: 'Türkçe',
      chapter: 'Cümle Bilgisi',
      difficulty: 'hard',
    },
  ],
}

const routes = [
  { name: '01-practice', hash: '#/practice' },
  { name: '02-generate', hash: '#/generate' },
  { name: '04-search', hash: '#/search' },
  { name: '05-search-text', hash: '#/search/text' },
  { name: '06-mine', hash: '#/mine' },
  { name: '07-settings', hash: '#/mine/settings' },
  { name: '08-config', hash: '#/mine/config' },
  { name: '08b-config-opencode', hash: '#/mine/config', click: 'OpenCode' },
  { name: '09-records', hash: '#/mine/records' },
  { name: '10-published', hash: '#/mine/published' },
  { name: '11-joined', hash: '#/mine/joined' },
  { name: '12-privacy', hash: '#/privacy' },
  { name: '13-terms', hash: '#/terms' },
  // `00-tauri-app.png` is captured separately from the native Tauri window; this
// script only drives the web build, so the generated set starts at 01.
// Second-level screens need a click; the labels come from the Turkish locale.
  { name: '14-question', hash: '#/practice', click: 'Soru Bankasına Gir' },
  { name: '15-import-dialog', hash: '#/practice', click: 'Soru Bankası İçe Aktar' },
  { name: '16-question-card', hash: '#/practice', click: ['Soru Bankasına Gir', 'Sıralı Alıştırma', 'Alıştırmayı Başlat'] },
]

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

async function waitForDevtools(readPort, retries = 60) {
  for (let i = 0; i < retries; i++) {
    const port = readPort()
    if (port) {
      try {
        const res = await fetch(`http://127.0.0.1:${port}/json/version`)
        if (res.ok) return port
      } catch {}
    }
    await sleep(250)
  }
  throw new Error('Chrome DevTools endpoint did not come up')
}

function cdp(ws) {
  let id = 0
  const pending = new Map()
  ws.addEventListener('message', (ev) => {
    const msg = JSON.parse(ev.data)
    if (msg.id && pending.has(msg.id)) {
      const { resolve: res, reject } = pending.get(msg.id)
      pending.delete(msg.id)
      msg.error ? reject(new Error(JSON.stringify(msg.error))) : res(msg.result)
    }
  })
  return (method, params = {}) =>
    new Promise((res, reject) => {
      const msgId = ++id
      pending.set(msgId, { resolve: res, reject })
      ws.send(JSON.stringify({ id: msgId, method, params }))
    })
}

const profile = join(tmpdir(), `exameow-tr-shots-${Date.now()}`)
mkdirSync(OUT, { recursive: true })

const chrome = spawn(
  CHROME,
  [
    '--headless=new',
    // port 0 → the browser picks a free port and writes it to DevToolsActivePort,
    // so we never collide with a Chrome the user already has open.
    '--remote-debugging-port=0',
    `--user-data-dir=${profile}`,
    '--no-first-run',
    '--no-default-browser-check',
    '--disable-gpu',
    '--hide-scrollbars',
    '--lang=tr-TR',
    '--window-size=1440,900',
    'about:blank',
  ],
  { stdio: 'ignore' },
)

function readDevtoolsPort() {
  try {
    const line = readFileSync(join(profile, 'DevToolsActivePort'), 'utf8').split('\n')[0]
    const port = Number(line?.trim())
    return Number.isFinite(port) && port > 0 ? port : null
  } catch {
    return null
  }
}

try {
  const PORT = await waitForDevtools(readDevtoolsPort)
  const list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json()
  const page = list.find((t) => t.type === 'page')
  if (!page) throw new Error('No page target found')

  const ws = new WebSocket(page.webSocketDebuggerUrl)
  await new Promise((res, rej) => {
    ws.addEventListener('open', res, { once: true })
    ws.addEventListener('error', rej, { once: true })
  })
  const send = cdp(ws)

  await send('Page.enable')
  await send('Runtime.enable')
  await send('Emulation.setDeviceMetricsOverride', {
    width: 1440,
    height: 900,
    deviceScaleFactor: 1,
    mobile: false,
  })

  // Seed state on the real origin first.
  await send('Page.navigate', { url: BASE })
  await sleep(2500)
  await send('Runtime.evaluate', {
    expression: `
      localStorage.setItem('exameow-locale', ${JSON.stringify(LOCALE)}.replace(/"/g, "'"));
      localStorage.setItem('exameow-banks', ${JSON.stringify(JSON.stringify([bank]))});
      localStorage.removeItem('exameow-practice-session');
      localStorage.setItem('exameow-wrong', JSON.stringify({
        ${JSON.stringify('q2')}: { questionId: 'q2', wrongCount: 2, consecutiveCorrect: 1, lastWrongAt: Date.now() - 3600000, addedAt: Date.now() - 7200000 }
      }));
      'ok'
    `,
  })

  for (const route of routes) {
    await send('Page.navigate', { url: `${BASE}/${route.hash}` })
    await sleep(400)
    // Same-document hash navigation does not re-run app startup, and the Pinia
    // stores read localStorage only once at boot. Reload so every screenshot
    // reflects the seeded state.
    await send('Page.reload', { ignoreCache: false })
    await sleep(1800)

    if (route.click) {
      const labels = Array.isArray(route.click) ? route.click : [route.click]
      for (const label of labels) {
        await send('Runtime.evaluate', {
          expression: `(() => {
            const label = ${JSON.stringify(label)};
            const selector = 'button, a, [role="button"], label, li, div';
            const hits = [...document.querySelectorAll(selector)]
              .filter((el) => {
                const text = (el.textContent || '').trim();
                return text.includes(label) && text.length < 90;
              })
              .sort((a, b) => (a.textContent || '').length - (b.textContent || '').length);
            const hit = hits[0];
            if (!hit) return 'not-found';
            hit.click();
            return 'clicked:' + (hit.tagName || '');
          })()`,
        })
        await sleep(1400)
      }
    }

    const shot = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false })
    writeFileSync(join(OUT, `${route.name}.png`), Buffer.from(shot.data, 'base64'))
    console.log(`[shot] ${route.name}`)
  }

  ws.close()
  console.log(`\nSaved ${routes.length} screenshots to ${OUT}`)
} finally {
  chrome.kill()
  await sleep(500)
  try {
    rmSync(profile, { recursive: true, force: true })
  } catch {}
}
