import { existsSync, statSync } from 'node:fs'
import { dirname, extname, join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const FRONTEND_SRC = join(dirname(fileURLToPath(import.meta.url)), '..', 'frontend', 'src')

const CANDIDATE_EXTS = ['.ts', '.tsx', '.mts', '.js', '.mjs', '.json']

function existingFile(path) {
  try {
    return statSync(path).isFile()
  } catch {
    return false
  }
}

/** Resolve a base path to a file on disk, trying the usual file extensions. */
function resolveFile(base) {
  if (existingFile(base)) return base
  for (const ext of CANDIDATE_EXTS) {
    if (existingFile(base + ext)) return base + ext
  }
  for (const ext of CANDIDATE_EXTS) {
    const idx = join(base, `index${ext}`)
    if (existingFile(idx)) return idx
  }
  // `.js` specifiers written by TS-style imports may point at a `.ts` source file.
  if (base.endsWith('.js') && existingFile(base.slice(0, -3) + '.ts')) {
    return base.slice(0, -3) + '.ts'
  }
  return null
}

export async function resolve(specifier, context, nextResolve) {
  if (specifier.startsWith('@/')) {
    const target = resolveFile(join(FRONTEND_SRC, specifier.slice(2)))
    if (target) return { url: pathToFileURL(target).href, shortCircuit: true }
  }

  const isRelative = specifier.startsWith('./') || specifier.startsWith('../')
  const hasExtension = extname(specifier) !== ''
  if (isRelative && !hasExtension && context.parentURL?.startsWith('file:')) {
    const target = resolveFile(join(dirname(fileURLToPath(context.parentURL)), specifier))
    if (target) return { url: pathToFileURL(target).href, shortCircuit: true }
  }

  return nextResolve(specifier, context)
}

// No custom `load` hook: Node's built-in type stripping must stay in charge of
// `.ts` files. Overriding `format` here would bypass the TypeScript transform.
