/**
 * OpenCode hosted-model API (Zen / Console pay-as-you-go and Go).
 *
 * OpenCode exposes an OpenAI-compatible surface at these base URLs:
 *   - Zen : https://opencode.ai/inference/openai/v1
 *   - Go  : https://opencode.ai/inference/go/openai/v1
 * so `<base>/chat/completions` and `<base>/models` both work without any
 * gateway-specific request shape. OpenCode translates Chat Completions to a
 * model's native protocol, which is why Exameow does not need per-model
 * adapters. See https://opencode.ai/docs/console/harnesses.
 */

export type OpenCodeService = 'zen' | 'go'

export const OPENCODE_ZEN_BASE = 'https://opencode.ai/inference/openai/v1'
export const OPENCODE_GO_BASE = 'https://opencode.ai/inference/go/openai/v1'

/** Where a user creates a personal API key (shown only as a help link). */
export const OPENCODE_CONSOLE_URL = 'https://opencode.ai/console'

export function openCodeBaseFor(service: OpenCodeService): string {
  return service === 'go' ? OPENCODE_GO_BASE : OPENCODE_ZEN_BASE
}

/** True for the OpenCode hosts only, never for lookalike domains. */
export function isOpenCodeEndpoint(endpoint: string): boolean {
  const host = endpointHost(endpoint)
  return host === 'opencode.ai' || (host?.endsWith('.opencode.ai') ?? false)
}

/** Zen or Go, derived from the path; `null` when the endpoint is not OpenCode. */
export function openCodeServiceOf(endpoint: string): OpenCodeService | null {
  if (!isOpenCodeEndpoint(endpoint)) return null
  try {
    const path = new URL(endpoint.trim()).pathname.toLowerCase()
    return path.includes('/go/') || path.endsWith('/go') ? 'go' : 'zen'
  } catch {
    return 'zen'
  }
}

/**
 * A stable, per-app-session identifier. OpenCode uses it to keep a conversation
 * on one route and to reuse its prompt cache; Go requires it on every request.
 */
let sessionId: string | null = null

export function openCodeSessionId(): string {
  if (sessionId) return sessionId
  const cryptoObj = typeof globalThis !== 'undefined' ? (globalThis.crypto as Crypto | undefined) : undefined
  if (cryptoObj && typeof cryptoObj.randomUUID === 'function') {
    sessionId = `ses_${cryptoObj.randomUUID().replace(/-/g, '')}`
  } else {
    sessionId = `ses_${Date.now().toString(36)}${Math.random().toString(36).slice(2)}`
  }
  return sessionId
}

/**
 * Extra request headers for OpenCode endpoints (none for every other provider).
 * The session header is OpenCode's documented routing/caching hint, not an
 * impersonation of another client.
 */
export function openCodeRequestHeaders(endpoint: string): Record<string, string> {
  return isOpenCodeEndpoint(endpoint) ? { 'x-opencode-session': openCodeSessionId() } : {}
}

function endpointHost(endpoint: string): string | null {
  try {
    return new URL(endpoint.trim()).hostname.toLowerCase()
  } catch {
    return null
  }
}
