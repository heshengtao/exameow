import type { ModelInfo } from '@exameow/shared'
import { isOpenCodeEndpoint } from '@exameow/shared'
import { normalizeEndpoint } from '@/utils/endpoint'

export async function fetchModelsFromEndpoint(endpoint: string, apiKey: string): Promise<ModelInfo[]> {
  const url = `${normalizeEndpoint(endpoint)}/models`
  // No OpenCode session header here on purpose: opencode.ai does not list it in
  // Access-Control-Allow-Headers, so adding it would break this browser request.
  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${apiKey}` },
  })
  if (!res.ok) throw new Error(`HTTP ${res.status}: ${await res.text().catch(() => '')}`)
  const data = await res.json()
  const list: any[] = data.data || data || []
  // The OpenCode catalog also lists image/embedding/decision models; this app
  // only generates text, so keep chat entries (providers that omit `type` pass).
  // Free-tier chat models are dropped too: OpenCode rejects every third-party
  // client for them with HTTP 403.
  const isOpenCode = isOpenCodeEndpoint(endpoint)
  const chatOnly = isOpenCode
    ? list.filter(
        (m) =>
          (!m.type || m.type === 'chat') &&
          m?.cost?.text?.input?.price !== 0,
      )
    : list
  return chatOnly.map((m: any) => ({
    id: m.id || m.name || m.model,
    ...(typeof m.name === 'string' && m.name ? { name: m.name } : {}),
    ...(typeof m.type === 'string' && m.type ? { type: m.type } : {}),
    ...(m.capabilities && typeof m.capabilities === 'object' ? { capabilities: m.capabilities } : {}),
  }))
}
