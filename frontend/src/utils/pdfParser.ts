import * as pdfjsLib from 'pdfjs-dist'
import { recognizeImage } from './ocr'
import { assemblePdfText, normalizePageText } from './pdfText'

pdfjsLib.GlobalWorkerOptions.workerSrc = new URL(
  'pdfjs-dist/build/pdf.worker.min.mjs',
  import.meta.url
).toString()

const MIN_CHARS_PER_PAGE = 30
const MAX_PDF_RENDER_SIDE = 2000

function renderScaleForViewport(viewport: { width: number; height: number }): number {
  const longSide = Math.max(viewport.width, viewport.height)
  if (longSide <= MAX_PDF_RENDER_SIDE) return 1
  return MAX_PDF_RENDER_SIDE / longSide
}

// page.getTextContent() 内部对 ReadableStream 做 for-await 迭代，
// 旧版 WKWebView 不支持 ReadableStream 异步迭代器（TypeError），
// 这里改用 streamTextContent() + getReader() 手动消费，兼容性更好。
async function getPageText(page: any): Promise<string> {
  const stream = page.streamTextContent()
  const reader = stream.getReader()
  const items: any[] = []
  try {
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      if (value?.items?.length) items.push(...value.items)
    }
  } finally {
    reader.releaseLock()
  }
  return normalizePageText(items.map((item: any) => item.str))
}

export async function extractPdfText(file: File): Promise<string> {
  const arrayBuffer = await file.arrayBuffer()
  const loadingTask = pdfjsLib.getDocument({ data: arrayBuffer })
  const pdf = await loadingTask.promise

  const texts: string[] = []

  try {
    for (let i = 1; i <= pdf.numPages; i++) {
      const page = await pdf.getPage(i)
      const pageText = await getPageText(page)
      if (pageText) texts.push(pageText)
    }

    return assemblePdfText(texts)
  } finally {
    await loadingTask.destroy()
  }
}

export async function extractPdfTextWithOcr(
  file: File,
  onProgress: (done: number, total: number, ocrPages: number) => void,
  signal?: AbortSignal,
): Promise<string> {
  const arrayBuffer = await file.arrayBuffer()
  const loadingTask = pdfjsLib.getDocument({ data: arrayBuffer })
  const pdf = await loadingTask.promise
  if (signal?.aborted) {
    await loadingTask.destroy()
    throw new DOMException('Cancelled', 'AbortError')
  }

  const total = pdf.numPages
  const texts: string[] = []
  let ocrPages = 0

  try {
    for (let i = 1; i <= total; i++) {
      if (signal?.aborted) throw new DOMException('Cancelled', 'AbortError')

      let page: any
      let pageText = ''
      try {
        page = await pdf.getPage(i)
        pageText = await getPageText(page)
      } catch (e: any) {
        if (e?.name === 'AbortError') throw e
        console.warn(`[pdfParser] Failed to extract text for page ${i}:`, e)
        onProgress(i, total, ocrPages)
        continue
      }

      if (pageText.length >= MIN_CHARS_PER_PAGE) {
        if (pageText) texts.push(pageText)
      } else {
        const viewport = page.getViewport({ scale: renderScaleForViewport(page.getViewport({ scale: 1 })) })
        const canvas = document.createElement('canvas')
        canvas.width = Math.round(viewport.width)
        canvas.height = Math.round(viewport.height)
        const ctx = canvas.getContext('2d')
        if (!ctx) throw new Error('canvas 2d context unavailable')
        await page.render({ canvasContext: ctx, viewport } as unknown as Parameters<typeof page.render>[0]).promise
        if (signal?.aborted) {
          canvas.width = 0
          canvas.height = 0
          throw new DOMException('Cancelled', 'AbortError')
        }
        try {
          const text = await recognizeImage(canvas)
          if (signal?.aborted) throw new DOMException('Cancelled', 'AbortError')
          if (text) texts.push(text)
          ocrPages++
        } catch (e: any) {
          if (e?.name === 'AbortError') throw e
          console.warn(`[pdfParser] OCR failed for page ${i}:`, e)
        } finally {
          canvas.width = 0
          canvas.height = 0
        }
      }

      onProgress(i, total, ocrPages)
    }

    return assemblePdfText(texts)
  } finally {
    await loadingTask.destroy()
  }
}

export async function getPdfPageCount(file: File, signal?: AbortSignal): Promise<number> {
  const arrayBuffer = await file.arrayBuffer()
  if (signal?.aborted) throw new DOMException('Cancelled', 'AbortError')
  const loadingTask = pdfjsLib.getDocument({ data: arrayBuffer })
  const pdf = await loadingTask.promise
  if (signal?.aborted) {
    await loadingTask.destroy()
    throw new DOMException('Cancelled', 'AbortError')
  }
  const num = pdf.numPages
  await loadingTask.destroy()
  return num
}

