// opsClient.ts — 运营管理平台独立请求层（v1.13.0）。
// 与用户 App 的 backendClient 完全分离：独立 token 存储、独立 401 处理（不触碰用户会话）。
const OPS_TOKEN_KEY = 'lezhi_ops_token_v1'

export function opsToken(): string | null {
  try { return localStorage.getItem(OPS_TOKEN_KEY) } catch { return null }
}
export function saveOpsToken(t: string): void {
  try { localStorage.setItem(OPS_TOKEN_KEY, t) } catch { /* noop */ }
}
export function clearOpsToken(): void {
  try { localStorage.removeItem(OPS_TOKEN_KEY) } catch { /* noop */ }
}

export interface OpsResult { ok: boolean; status: number; data: any }

export async function opsCall(path: string, opts: { method?: string; body?: unknown } = {}): Promise<OpsResult> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' }
  const t = opsToken()
  if (t) headers.Authorization = `Bearer ${t}`
  try {
    const r = await fetch('/api/ops' + path, {
      method: opts.method || 'GET',
      headers,
      body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined
    })
    let data: any = null
    try { data = await r.json() } catch { /* 空响应体 */ }
    if (r.status === 401) clearOpsToken()
    return { ok: r.ok, status: r.status, data }
  } catch {
    return { ok: false, status: 0, data: null }
  }
}