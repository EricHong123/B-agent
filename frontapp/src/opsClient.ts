// opsClient.ts — 运营管理平台独立请求层（v1.13.0）。
// 与用户 App 的 backendClient 完全分离：独立 token 存储、独立 401 处理（不触碰用户会话）。
//
// v1.13.2 重构（修复「登录后自动退出」）：
// 1) 会话单一真源：token 保存在模块级变量，localStorage 仅作「刷新后恢复」的旁路持久化。
//    此前读取顺序是「内存 → localStorage」，一旦 localStorage 在页面加载时被清空
//    （预览 iframe 的存储隔离 / PWA Service Worker 抢占 / 隐私模式），会话即丢失并被弹回登录页。
// 2) 仅非 /login 接口的 401 且请求 token 仍为当前会话时才登出；迟到的旧会话 401 不得清掉新登录。
//    网络抖动、5xx、存储异常一律不清会话。
// 3) 跨标签页同步（storage 事件）+ 诊断链路（页面右下角可查，便于定位再次出现的退出原因）。
const OPS_TOKEN_KEY = 'lezhi_ops_token_v1'

/**
 * 会话存放于 globalThis（而非模块级变量）。
 * 原因：模块级变量在两种情况下会丢——① 开发服务器热更新重建模块实例；
 * ② 同一模块被不同实例加载（Login 与 Layout 各持一份）导致写入互相看不见。
 * globalThis 在两者之间都稳定存在，因此登录写入的 token 一定能被后续页面读到。
 * localStorage 仍保留，用于「刷新/重开页面后恢复会话」。
 */
const g = globalThis as any
if (!g.__lezhiOpsSession) g.__lezhiOpsSession = { token: null as string | null }
const sess: { token: string | null } = g.__lezhiOpsSession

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

/** 本地存储是否可用（登录页据此提示「刷新后需重新登录」） */
export function opsStorageAvailable(): boolean {
  try {
    const k = '__lezhi_ops_probe__'
    localStorage.setItem(k, '1')
    localStorage.removeItem(k)
    return true
  } catch {
    return false
  }
}

/** 当前 ops 会话 token：globalThis 优先，为空时尝试从本地存储恢复 */
export function opsToken(): string | null {
  if (sess.token) return sess.token
  const stored = readStored()
  if (stored) {
    sess.token = stored
    note('会话已从本地存储恢复')
  }
  return sess.token
}

export function saveOpsToken(t: string): void {
  sess.token = t
  note('登录成功，会话已写入')
  try {
    localStorage.setItem(OPS_TOKEN_KEY, t)
  } catch {
    note('写入 localStorage 失败 → 刷新后需重新登录')
  }
}

export function clearOpsToken(): void {
  sess.token = null
  try {
    localStorage.removeItem(OPS_TOKEN_KEY)
  } catch { /* noop */ }
}

// 跨标签页：其他标签退出/登录时同步本标签状态
if (typeof window !== 'undefined') {
  window.addEventListener('storage', (e) => {
    if (e.key !== OPS_TOKEN_KEY) return
    if (e.newValue) {
      sess.token = e.newValue
      note('其他标签页登录 → 已同步')
    } else {
      sess.token = null
      note('其他标签页退出 → 本标签同步')
    }
  })
}

export interface OpsResult { ok: boolean; status: number; data: any }

/**
 * 拉取 CSV 并触发浏览器下载（v1.14.0 运营导出）。
 * 导出内容仅含脱敏字段，服务端已做审计。
 */
export async function opsDownloadCsv(path: string, fallbackName = 'export.csv'): Promise<{ ok: boolean; name: string; reason?: string }> {
  const r = await opsCall(path)
  if (!r.ok || !r.data?.csv) return { ok: false, name: fallbackName, reason: r.status ? `服务返回 ${r.status}` : '网络异常' }
  const blob = new Blob([r.data.csv], { type: 'text/csv;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = r.data.filename || fallbackName
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 2000)
  return { ok: true, name: r.data.filename || fallbackName }
}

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
    // 仅受保护接口的 401 判定会话失效；网络错误/5xx 不清会话（避免误登出）。
    // 401 必须属于发起该请求时的 token：旧会话的迟到响应不得清掉刚登录的新会话。
    // 登录白名单按 path 判断，method 是 GET/POST，不是路由路径。
    if (r.status === 401 && path !== '/login' && opsToken() === t) clearOpsToken()
    return { ok: r.ok, status: r.status, data }
  } catch (e: any) {
    note(`${method} ${path} → 网络失败（${e?.message || 'unknown'}），保留会话`)
    return { ok: false, status: 0, data: null }
  }
}