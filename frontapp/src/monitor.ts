// monitor.ts — 客户端错误监控（v1.12.0，M1 上线阻塞项的代码侧脚手架）。
// 现状：全局错误（JS 异常 / Promise 拒绝 / Vue 渲染错误）→ 自建通道 POST /api/client-errors
//       （服务端白名单裁剪技术字段，PII 红线：不带手机号/姓名/账号标识；离线静默丢弃）。
// Sentry 接入点：注册 Sentry 项目拿到 DSN 后，在 CONFIG.monitor.sentryDsn 填入，
//       并安装 @sentry/vue 替换本模块 installMonitor 内部实现（main.ts 调用点保持不变）。
import { CONFIG } from './data/config'
import { apiCall, backendOnline } from './backendClient'

const INFLIGHT_MAX = 5
let inFlight = 0
const seen = new Set<string>() // 同 message 去重（同一崩溃刷屏保护）

export function installMonitor(app?: { config?: { errorHandler?: (err: unknown, vm: unknown, info: string) => void } }): void {
  // Sentry 分支占位：CONFIG.monitor.sentryDsn 非空时优先走 Sentry（@sentry/vue init 在此接入）
  if (app?.config) {
    app.config.errorHandler = (err, _vm, info) => { report('vue', err, info) }
  }
  window.addEventListener('error', (e) => { report('js', e.error ?? e.message, e.filename) })
  window.addEventListener('unhandledrejection', (e) => { report('promise', e.reason) })
}

export function report(kind: string, err: unknown, where?: string): void {
  const msg = err instanceof Error ? err.message : String(err ?? '')
  if (!msg || seen.has(msg)) return
  seen.add(msg)
  if (seen.size > 50) seen.clear()
  if (inFlight >= INFLIGHT_MAX || !backendOnline()) return // 离线/积压：静默丢弃（错误监控不阻塞、不重试堆积）
  const payload = {
    kind,
    message: msg.slice(0, 300),
    stack: (err instanceof Error ? err.stack || '' : '').split('\n').slice(0, 3).join(' | ').slice(0, 400),
    route: location.pathname.slice(0, 120),
    version: CONFIG.version,
    where: String(where || '').slice(0, 80)
  }
  inFlight += 1
  void apiCall('/client-errors', { method: 'POST', body: payload }).finally(() => { inFlight -= 1 })
}