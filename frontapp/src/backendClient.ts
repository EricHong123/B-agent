// 后端接入层（frontapp/appBackend）：在线时所有流程经 /api 走服务端权威裁决
// （vite 代理 /api → 127.0.0.1:8787，浏览器不直连后端端口）；
// 后端不可达时 backendOnline() 为 false，各流程自动降级为前端本地模拟（PRD §6.6 离线兜底）。
import { CONFIG } from './data/config'

const TOKEN_KEY = 'lezhi_backend_v1'
/** null=未探测；true/false=最近一次探测/网络失败结果 */
let online: boolean | null = null

interface TokenDoc { token: string; phone: string }

function readToken(): TokenDoc | null {
  try {
    const raw = localStorage.getItem(TOKEN_KEY)
    return raw ? (JSON.parse(raw) as TokenDoc) : null
  } catch { return null }
}

export function getBackendToken(): string | null {
  return readToken()?.token ?? null
}

export function clearBackendToken(): void {
  try { localStorage.removeItem(TOKEN_KEY) } catch { /* noop */ }
}

/** 探测后端可用性（1.5s 超时）；结果缓存供 backendOnline() 同步读取 */
export async function probeBackend(timeoutMs = 1500): Promise<boolean> {
  try {
    const ctl = new AbortController()
    const timer = setTimeout(() => ctl.abort(), timeoutMs)
    const r = await fetch('/api/healthz', { signal: ctl.signal })
    clearTimeout(timer)
    online = r.ok
  } catch {
    online = false
  }
  return online === true
}

export function backendOnline(): boolean {
  return online === true
}

export interface CallResult { ok: boolean; status: number; data: any }

/**
 * 统一请求入口：永不 throw。
 * 401 → 清除本地 token（后端会话失效，下次 bootSync 重新建档）；
 * 网络层失败 → 标记离线，调用方应降级本地逻辑；
 * 422 → 业务拒绝（如解锁码 invalid/used），ok=false 但 data 可用。
 */
export async function apiCall(path: string, opts: { method?: string; body?: unknown } = {}): Promise<CallResult> {
  const token = getBackendToken()
  try {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' }
    if (token) headers.Authorization = `Bearer ${token}`
    const r = await fetch('/api' + path, {
      method: opts.method || 'GET',
      headers,
      body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined
    })
    let data: any = null
    try { data = await r.json() } catch { /* 空响应体 */ }
    if (r.status === 401) clearBackendToken()
    return { ok: r.ok, status: r.status, data }
  } catch {
    online = false
    return { ok: false, status: 0, data: null }
  }
}

/** 确保后端账号存在：演示验证码与前端一致（CONFIG.demoSmsCode）；失败静默，调用方降级 */
export async function ensureAccount(phone: string): Promise<boolean> {
  const exist = readToken()
  if (exist && exist.phone === phone && exist.token) return true
  if (!(await probeBackend())) return false
  const s = await apiCall('/auth/send-code', { method: 'POST', body: { phone } })
  if (!s.ok) return false
  const v = await apiCall('/auth/verify', { method: 'POST', body: { phone, code: CONFIG.demoSmsCode } })
  if (v.ok && v.data && v.data.token) {
    try { localStorage.setItem(TOKEN_KEY, JSON.stringify({ token: v.data.token, phone } as TokenDoc)) } catch { /* noop */ }
    return true
  }
  return false
}