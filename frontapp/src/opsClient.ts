// opsClient.ts — 运营管理平台独立请求层（v1.13.0）。
// 与用户 App 的 backendClient 完全分离：独立 token 存储、独立 401 处理（不触碰用户会话）。
// v1.13.1 修复：token 内存+localStorage 双写（iframe/隐私模式下 localStorage 可能被浏览器
// 拦截——此前静默失败导致「登录后立即被弹回登录页」）；401 才清会话，网络错误不清。
const OPS_TOKEN_KEY = 'lezhi_ops_token_v1'
let memToken: string | null = null

export function opsToken(): string | null {
  if (memToken) return memToken
  try { memToken = localStorage.getItem(OPS_TOKEN_KEY) } catch { /* 存储不可用：仅内存 */ }
  return memToken
}
export function saveOpsToken(t: string): void {
  memToken = t
  try { localStorage.setItem(OPS_TOKEN_KEY, t) } catch { /* 存储不可用：本页面会话仍有效 */ }
}
export function clearOpsToken(): void {
  memToken = null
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