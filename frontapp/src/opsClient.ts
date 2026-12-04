// opsClient.ts — 运营管理平台独立请求层（v1.13.0）。
// 与用户 App 的 backendClient 完全分离：独立 token 存储、独立 401 处理（不触碰用户会话）。
//
// v1.13.2 重构（修复「登录后自动退出」）：
// 1) 会话单一真源：token 保存在模块级变量，localStorage 仅作「刷新后恢复」的旁路持久化。
//    此前读取顺序是「内存 → localStorage」，一旦 localStorage 在页面加载时被清空
//    （预览 iframe 的存储隔离 / PWA Service Worker 抢占 / 隐私模式），会话即丢失并被弹回登录页。
// 2) 只有服务端明确返回 401 才判定会话失效；网络抖动、5xx、存储异常一律不清会话。
// 3) 跨标签页同步（storage 事件）+ 诊断链路（页面右下角可查，便于定位再次出现的退出原因）。
const OPS_TOKEN_KEY = 'lezhi_ops_token_v1'

/** 会话单一真源：非空即视为已登录，不受 localStorage 被清影响 */
let currentToken: string | null = null

type Diag = { at: string; line: string }
/** 环形诊断日志（仅保留最近 20 条，不含任何 PII/密码） */
const diag: Diag[] = []
function note(line: string) {
  diag.push({ at: new Date().toISOString().slice(11, 19), line })
  if (diag.length > 20) diag.shift()
}
/** 供 /admin 诊断面板展示 */
export function opsDiagnostics(): Diag[] {
  return diag.slice(-20)
}

function readStored(): string | null {
  try {
    return localStorage.getItem(OPS_TOKEN_KEY)
  } catch {
    note('localStorage 不可读（隐私模式/存储被隔离）→ 仅内存会话')
    return null
  }
}

/** 当前 ops 会话 token：内存优先，内存为空时尝试从存储恢复（仅一次） */
export function opsToken(): string | null {
  if (currentToken) return currentToken
  const stored = readStored()
  if (stored) {
    currentToken = stored
    note('会话已从本地存储恢复')
  }
  return currentToken
}

export function saveOpsToken(t: string): void {
  currentToken = t
  note('登录成功，会话已写入内存')
  try {
    localStorage.setItem(OPS_TOKEN_KEY, t)
  } catch {
    note('会话写入 localStorage 失败 → 本次刷新后需重新登录')
  }
}

export function clearOpsToken(): void {
  currentToken = null
  try {
    localStorage.removeItem(OPS_TOKEN_KEY)
  } catch { /* noop */ }
}

// 开发服务器热更新会重置模块状态（内存 token 丢失 → 表现为「登录着突然被退出」）。
// 自接受 HMR 更新：改本文件及其依赖时保留会话状态，不触发整页重载。
if (typeof import.meta !== 'undefined' && (import.meta as any).hot) {
  ;(import.meta as any).hot.accept(() => {})
}

/** 跨标签页：其他标签退出/登录时同步本标签状态 */
if (typeof window !== 'undefined') {
  window.addEventListener('storage', (e) => {
    if (e.key !== OPS_TOKEN_KEY) return
    if (e.newValue) {
      currentToken = e.newValue
      note('其他标签页登录 → 已同步')
    } else {
      currentToken = null
      note('其他标签页退出 → 本标签同步')
    }
  })
}

export interface OpsResult { ok: boolean; status: number; data: any }

export async function opsCall(path: string, opts: { method?: string; body?: unknown } = {}): Promise<OpsResult> {
  const method = opts.method || 'GET'
  const headers: Record<string, string> = { 'Content-Type': 'application/json' }
  const t = opsToken()
  if (t) headers.Authorization = `Bearer ${t}`
  try {
    const r = await fetch('/api/ops' + path, {
      method,
      headers,
      body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined
    })
    let data: any = null
    try { data = await r.json() } catch { /* 空响应体 */ }
    note(`${method} ${path} → ${r.status}`)
    // 仅 401 判定会话失效；网络错误/5xx 不清会话（避免误登出）
    if (r.status === 401 && method !== '/login') clearOpsToken()
    return { ok: r.ok, status: r.status, data }
  } catch (e: any) {
    note(`${method} ${path} → 网络失败（${e?.message || 'unknown'}），保留会话`)
    return { ok: false, status: 0, data: null }
  }
}