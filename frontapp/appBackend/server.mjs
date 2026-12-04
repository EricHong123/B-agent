// server.mjs — 乐智乐学 appBackend 入口（零依赖 node:http；生产应换 Fastify/Express + 真实 DB + 渠道验签）
// 启动：cd frontapp/appBackend && node server.mjs   （PORT 环境变量可改端口，默认 8787）
// 前端经 vite 代理 /api → 本服务（见 frontapp/vite.config.ts），浏览器不直连本端口。
import http from 'node:http'
import crypto from 'node:crypto'
import { loadDb, getDb, saveDb, saveNow, getUser, uid, nowIso } from './db.mjs'
import * as D from './domain.mjs'
import * as OPS from './ops.mjs' // v1.13.0 运营管理平台

const PORT = Number(process.env.PORT || 8787)

/* ---- HTTP 工具 ---- */
function json(res, code, obj) {
  const body = JSON.stringify(obj)
  res.writeHead(code, {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    'Access-Control-Allow-Methods': 'GET, POST, PUT, OPTIONS',
    'Cache-Control': 'no-store'
  })
  res.end(body)
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0
    const chunks = []
    req.on('data', (c) => {
      size += c.length
      if (size > 1024 * 1024) { reject(new Error('body_too_large')); req.destroy(); return }
      chunks.push(c)
    })
    req.on('end', () => {
      if (!chunks.length) return resolve({})
      try { resolve(JSON.parse(Buffer.concat(chunks).toString('utf8'))) } catch { reject(new Error('invalid_json')) }
    })
    req.on('error', reject)
  })
}

function bearer(req) {
  const h = req.headers.authorization || ''
  return h.startsWith('Bearer ') ? h.slice(7) : null
}

function auth(req, res) {
  const token = bearer(req)
  const sess = token && getDb().sessions[token]
  if (!sess) { json(res, 401, { ok: false, reason: 'unauthorized' }); return null }
  return getUser(sess.phone)
}

/* ---- 路由表 ---- */
const routes = []
function route(method, pattern, handler, { needAuth = true } = {}) {
  const keys = []
  const rx = new RegExp('^' + pattern.replace(/:[^/]+/g, (m) => { keys.push(m.slice(1)); return '([^/]+)' }) + '$')
  routes.push({ method, rx, keys, handler, needAuth })
}

/* ==== 公开 ==== */
route('GET', '/api/healthz', (q, res) => json(res, 200, { ok: true, service: 'lezhi-appBackend', version: D.CONFIG.configVersion, serverTime: nowIso() }), { needAuth: false })

route('POST', '/api/auth/send-code', (q, res, body) => {
  const phone = String(body.phone || '')
  if (!/^1\d{10}$/.test(phone)) return json(res, 400, { ok: false, reason: 'invalid_phone' })
  const db = getDb()
  // 基础频控：同一手机号 60 秒内至多 1 条（生产再叠加图形验证码/IP 限流，见 README 加固清单）
  const prev = db.codes[phone]
  if (prev && prev.sentAt && Date.now() - prev.sentAt < 60 * 1000) {
    return json(res, 429, { ok: false, reason: 'send_too_frequent' })
  }
  // 沙箱：固定验证码联调；正式：随机 6 位码——只存 scrypt 哈希，响应绝不携带验证码
  const code = D.IS_PROD ? String(crypto.randomInt(100000, 1000000)) : D.CONFIG.demoSmsCode
  const { salt, hash } = D.hashSecret(code)
  db.codes[phone] = { salt, hash, expiresAt: Date.now() + 10 * 60 * 1000, sentAt: Date.now(), tries: 0 }
  saveDb()
  if (D.IS_PROD) {
    // TODO(上线前)：接短信服务商（阿里云/腾讯云 SMS）真实下发 + 防轰炸。
    // 通道未接入期间验证码仅落服务端日志（绝不回传客户端），供运维联调核对。
    console.log(`[sms] ${phone} 验证码：${code}（10 分钟内有效；接入短信通道后此日志移除）`)
    return json(res, 200, { ok: true, ttlSec: 600 })
  }
  json(res, 200, { ok: true, demo: true, hint: '沙箱环境验证码：' + code })
}, { needAuth: false })

route('POST', '/api/auth/verify', (q, res, body) => {
  const phone = String(body.phone || '')
  const code = String(body.code || '')
  if (!/^1\d{10}$/.test(phone)) return json(res, 400, { ok: false, reason: 'invalid_phone' })
  const db = getDb()
  const sent = db.codes[phone]
  const isNew = !db.users[phone]
  if (!sent || sent.expiresAt < Date.now() || (sent.tries || 0) >= 5) {
    return json(res, 401, { ok: false, reason: 'code_expired_or_locked' })
  }
  // 兼容旧版明文码条目（升级平滑）；新条目一律哈希恒时比较
  const ok = sent.code ? sent.code === code : D.verifySecret(code, sent.salt, sent.hash)
  if (!ok) {
    sent.tries = (sent.tries || 0) + 1
    saveDb()
    return json(res, 401, { ok: false, reason: 'bad_code' })
  }
  delete db.codes[phone] // 一次性：验证通过即作废
  const user = getUser(phone)
  const token = crypto.randomBytes(24).toString('hex')
  db.sessions[token] = { phone, createdAt: nowIso() }
  saveDb()
  json(res, 200, { ok: true, token, phone, isNew })
}, { needAuth: false })

/* ==== 状态 / 配置 / 内容 ==== */
route('GET', '/api/state', (q, res, body, doc) => json(res, 200, D.assembleState(doc)))

route('GET', '/api/configs', (q, res, body, doc) => json(res, 200, {
  configVersion: D.CONFIG.configVersion,
  starThresholds: D.CONFIG.starThresholds,
  minLessonSec: D.CONFIG.minLessonSec,
  coins: D.CONFIG.coins,
  caps: D.CONFIG.caps,
  freeTier: D.CONFIG.freeTier,
  prices: D.CONFIG.prices,
  isMember: D.isMemberDoc(doc),
  serverTime: nowIso()
}))

route('GET', '/api/content/units', (q, res, body, doc) => {
  const member = D.isMemberDoc(doc)
  json(res, 200, {
    units: D.UNITS.map((u) => ({ ...u, open: u.unit === 1 || member })),
    lessons: D.LESSONS.map((l) => ({
      id: l.id, unit: l.unit, idx: l.idx, title: l.title, kp: l.kp,
      locked: l.idx > 1 && (doc.lessonRecords[D.LESSONS.find((x) => x.unit === l.unit && x.idx === l.idx - 1)?.id]?.stars ?? 0) < 1,
      stars: doc.lessonRecords[l.id]?.stars ?? 0
    })),
    serverTime: nowIso()
  })
})

// 答案剥离：内容接口永不下发显式答案字段（correct）；作答判定走 POST /api/lessons/check。
// （派生答案的数据形态混淆——排序题乱序下发/分类 bin 外置——属内容管线任务，见 production-readiness M2）
function stripAnswers(o) {
  if (Array.isArray(o)) return o.map(stripAnswers)
  if (o && typeof o === 'object') {
    const c = {}
    for (const [k, v] of Object.entries(o)) if (k !== 'correct') c[k] = stripAnswers(v)
    return c
  }
  return o
}

route('GET', '/api/content/lessons/:id', (q, res, body, doc, params) => {
  const l = D.lessonById(params.id)
  if (!l) return json(res, 404, { ok: false, reason: 'not_found' })
  if (l.unit > 1 && !D.isMemberDoc(doc)) return json(res, 403, { ok: false, code: 'member_required' })
  // v1.2.0 自适应：练一练段按题型弱项动态排序（弱项前置）；测一测段恒原序（星级可比性）
  json(res, 200, { ok: true, lesson: stripAnswers(l), practiceOrder: D.adaptivePracticeOrder(doc, l) })
})

// 逐题作答上报（v1.1.0 结算复核）：客户端非阻塞上报作答序列/失误，服务端依 content 答案独立判定并留痕；
// 结算时 gradeLesson 以 run-log 为权威重算统计（申报值忽略），杜绝篡改结算 payload 刷星。
route('POST', '/api/lessons/check', (q, res, body, doc) => {
  const r = D.recordCheck(doc, {
    clientRunId: String(body.clientRunId || ''),
    lessonId: String(body.lessonId || ''),
    phase: String(body.phase || ''),
    qIndex: Number(body.qIndex),
    selection: body.selection,
    wrong: !!body.wrong,
    hintUsed: !!body.hintUsed
  })
  json(res, r.ok ? 200 : 400, r)
})

/* ==== 学习流程（服务端权威结算） ==== */
route('POST', '/api/lessons/submit', (q, res, body, doc) => {
  json(res, 200, D.gradeLesson(doc, body || {}, { replay: false }))
})

route('POST', '/api/training/submit', (q, res, body, doc) => {
  json(res, 200, D.gradeTraining(doc, body || {}, { replay: false }))
})

// v1.2.0 训练参数自适应（舒尔特格数推荐：测评基线 + 会员上限 + 近 7 天表现升档；
// v2.1 P1-01 扩展 spotdiff 差异数 / tracking 速度倍率——规则见 domain.trainingParams）
route('GET', '/api/training/params', (q, res, body, doc) => json(res, 200, D.trainingParams(doc)))
// v2.1 P1-01 画像驱动推荐位：复习建议（弱题型→已完课）+ 主线下一课 + 全清庆祝（无 PII）
route('GET', '/api/advice', (q, res, body, doc) => json(res, 200, D.nextLessonAdvice(doc)))

route('POST', '/api/assessment', (q, res, body, doc) => {
  json(res, 200, D.enrollAssessment(doc, body || {}))
})

/* ==== 监护密码找回（短信验证码验证后重置；无需登录态） ==== */
route('POST', '/api/auth/reset-pin', (q, res, body) => {
  const phone = String(body.phone || '')
  if (!/^1\d{10}$/.test(phone)) return json(res, 400, { ok: false, reason: 'invalid_phone' })
  const db = getDb()
  const user = db.users[phone]
  if (!user) return json(res, 404, { ok: false, reason: 'user_not_found' })
  const sent = db.codes[phone]
  if (!sent || sent.expiresAt < Date.now() || (sent.tries || 0) >= 5) {
    return json(res, 401, { ok: false, reason: 'code_expired_or_locked' })
  }
  if (!D.verifySecret(String(body.code || ''), sent.salt, sent.hash)) {
    sent.tries = (sent.tries || 0) + 1
    saveDb()
    return json(res, 401, { ok: false, reason: 'bad_code' })
  }
  const pin = String(body.newPin || '')
  if (!/^\d{4,6}$/.test(pin)) return json(res, 400, { ok: false, reason: 'invalid_pin' })
  delete db.codes[phone] // 一次性
  const { salt, hash } = D.hashSecret(pin)
  user.pin = { salt, hash, fails: 0, lockedUntil: 0, updatedAt: nowIso() }
  user.version += 1
  saveDb()
  json(res, 200, { ok: true })
}, { needAuth: false })

/* ==== 监护密码（服务端裁决；连续错 5 次锁 10 分钟） ==== */
route('POST', '/api/auth/guardian', (q, res, body, doc) => {
  const r = D.setGuardianPin(doc, body.pin)
  if (!r.ok) return json(res, r.reason === 'pin_already_set' ? 409 : 400, r)
  json(res, 200, r)
})

/* ==== 账号档案（v1.11.0 登录恢复）：监护人脱敏信息 + 儿童档案；只收白名单字段，绝不存明文 PII ==== */
route('POST', '/api/auth/profile', (q, res, body, doc) => {
  const r = D.saveAccountProfile(doc, body || {})
  json(res, r.ok ? 200 : 400, r)
})

/* ==== 客户端错误监控（v1.12.0 M1 脚手架）：白名单技术字段 + 频控；Sentry DSN 就位前走自建通道 ==== */
route('POST', '/api/client-errors', (q, res, body, doc) => {
  const r = D.saveClientError(doc, body || {})
  if (!r.ok) return json(res, 429, r)
  json(res, 200, r)
})

route('POST', '/api/parent/verify-pin', (q, res, body, doc) => {
  const r = D.verifyGuardianPin(doc, body.pin)
  if (r.ok) return json(res, 200, { ok: true })
  json(res, r.reason === 'locked' ? 423 : r.reason === 'pin_not_set' ? 409 : 401, r)
})

/* ==== 商业化 ==== */
route('POST', '/api/membership/purchase', (q, res, body, doc) => {
  const r = D.purchase(doc, String(body.plan || ''))
  if (!r.ok && r.reason === 'payment_not_configured') return json(res, 503, r)
  json(res, r.ok ? 200 : 400, r)
})

route('POST', '/api/membership/redeem', (q, res, body, doc) => {
  const r = D.redeemCode(doc, body.code)
  json(res, r.ok ? 200 : (r.reason === 'invalid' || r.reason === 'used' ? 422 : 400), r)
})

route('POST', '/api/membership/cancel-renew', (q, res, body, doc) => json(res, 200, D.cancelRenew(doc)))

route('GET', '/api/orders', (q, res, body, doc) => json(res, 200, { orders: doc.orders }))

route('POST', '/api/shop/redeem', (q, res, body, doc) => {
  json(res, 200, D.shopRedeem(doc, body || {}))
})

/* ==== 管控 / 报告 / 埋点 / 离线补交 ==== */
route('PUT', '/api/controls', (q, res, body, doc) => {
  json(res, 200, D.putControls(doc, body.controls || body))
})

route('GET', '/api/report', (q, res, body, doc) => {
  // v1.3.0：range=week|month & offset=N；向后兼容 weekOffset=N（≙ range=week&offset=N）
  const range = q.get('range') === 'month' ? 'month' : 'week'
  const offset = Number(q.get('offset') ?? (range === 'week' ? q.get('weekOffset') : null) ?? 0) || 0
  json(res, 200, D.buildReportServer(doc, offset, new Date(), range))
})

route('POST', '/api/events', (q, res, body, doc) => json(res, 200, D.pushEvents(doc, body.events || [])))

route('POST', '/api/outbox', (q, res, body, doc) => {
  const items = Array.isArray(body.items) ? body.items.slice(0, 100) : []
  const results = []
  for (const it of items) {
    if (it.kind === 'lesson') results.push({ kind: 'lesson', result: D.gradeLesson(doc, it.payload || {}, { replay: true }) })
    else if (it.kind === 'train') results.push({ kind: 'train', result: D.gradeTraining(doc, it.payload || {}, { replay: true }) })
  }
  saveDb()
  json(res, 200, { ok: true, processed: results.length, results })
})

/* ---- 服务器 ---- */
const server = http.createServer(async (req, res) => {
  if (req.method === 'OPTIONS') { res.writeHead(204); return res.end() }
  const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`)
  for (const r of routes) {
    if (r.method !== req.method) continue
    const m = url.pathname.match(r.rx)
    if (!m) continue
    let body = {}
    if (req.method !== 'GET') {
      try { body = await readBody(req) } catch (e) { return json(res, 413, { ok: false, reason: e.message }) }
    }
    if (r.needAuth) {
      const doc = auth(req, res)
      if (!doc) return
      const params = {}
      r.keys.forEach((k, i) => { params[k] = decodeURIComponent(m[i + 1]) })
      try { return r.handler(url.searchParams, res, body, doc, params, req) } catch (e) {
        console.error('[api] error:', req.method, url.pathname, e)
        return json(res, 500, { ok: false, reason: 'internal_error' })
      }
    }
    try { return r.handler(url.searchParams, res, body, null, {}, req) } catch (e) {
      console.error('[api] error:', req.method, url.pathname, e)
      return json(res, 500, { ok: false, reason: 'internal_error' })
    }
  }
  json(res, 404, { ok: false, reason: 'not_found', path: url.pathname })
})

loadDb()

/* ==== v1.13.0 运营管理平台 /api/ops/*（独立入口：ops token 鉴权，与用户 App 会话完全分离） ==== */

/** ops 请求审计日志（不含密码/完整 token，仅指纹）：便于定位会话问题 */
function opsLog(req, url, token, extra = '') {
  const fp = token ? `${token.slice(0, 6)}…(len ${token.length})` : 'MISSING'
  console.log(`[ops] ${req.method} ${url.pathname} token=${fp}${extra ? ' ' + extra : ''}`)
}

/** ops 鉴权：Bearer → 管理员 + 能力位；cap 非空时校验角色白名单 */
function opsAuth(req, res, cap = '') {
  const h = req.headers.authorization || ''
  const token = h.startsWith('Bearer ') ? h.slice(7) : ''
  const me = OPS.opsMe(token)
  if (!me) {
    // 诊断：记录鉴权失败时的 token 形态（只记长度/前 6 位，不落敏感值）
    console.warn(`[ops] 401 ${req.method} ${cap || '(no-cap)'} token=${token ? `${token.slice(0, 6)}…(len ${token.length})` : 'MISSING'}`)
    json(res, 401, { ok: false, reason: 'unauthorized' }); return null
  }
  if (cap && !OPS.can(me.admin, cap)) {
    console.warn(`[ops] 403 ${req.method} cap=${cap} actor=${me.admin.username}`)
    json(res, 403, { ok: false, reason: 'forbidden' }); return null
  }
  opsLog(req, new URL(req.url, 'http://x'), token, `actor=${me.admin.username}`)
  return me
}

route('POST', '/api/ops/login', (q, res, body, doc, params, req) => {
  const r = OPS.opsLogin(body?.username, body?.password)
  if (!r.ok) {
    console.warn(`[ops] 登录失败 ${body?.username || '?'} → ${r.reason}`)
    return json(res, r.reason === 'locked' ? 423 : 401, r)
  }
  console.log(`[ops] 登录成功 ${r.admin.username}（${r.admin.role}）`)
  json(res, 200, r)
}, { needAuth: false })

route('POST', '/api/ops/logout', (q, res, body, doc, params, req) => json(res, 200, OPS.opsLogout(body?.token)), { needAuth: false })
route('GET', '/api/ops/me', (q, res, body, doc, params, req) => {
  const me = opsAuth(req, res)
  if (me) json(res, 200, { ok: true, admin: me.admin, caps: me.caps })
}, { needAuth: false })
route('GET', '/api/ops/overview', (q, res, body, doc, params, req) => {
  const me = opsAuth(req, res, 'overview')
  if (me) json(res, 200, OPS.opsOverview())
}, { needAuth: false })
route('GET', '/api/ops/users', (q, res, body, doc, params, req) => {
  const me = opsAuth(req, res, 'users')
  if (me) json(res, 200, OPS.opsListUsers({ q: q.get('q') || '', page: q.get('page'), size: q.get('size') }))
}, { needAuth: false })
route('GET', '/api/ops/orders', (q, res, body, doc, params, req) => {
  const me = opsAuth(req, res, 'orders')
  if (me) json(res, 200, OPS.opsListOrders({ status: q.get('status') || '', from: q.get('from') || '', to: q.get('to') || '', page: q.get('page'), size: q.get('size') }))
}, { needAuth: false })
route('GET', '/api/ops/revenue', (q, res, body, doc, params, req) => {
  const me = opsAuth(req, res, 'revenue')
  if (me) json(res, 200, OPS.opsRevenue({ range: q.get('range') === 'month' ? 'month' : 'day' }))
}, { needAuth: false })
route('GET', '/api/ops/trend', (q, res, body, doc, params, req) => {
  const me = opsAuth(req, res, 'reports')
  if (me) json(res, 200, { trend: OPS.opsTrend({ days: q.get('days') || 30 }) })
}, { needAuth: false })
route('GET', '/api/ops/codes', (q, res, body, doc, params, req) => {
  const me = opsAuth(req, res, 'codes')
  if (me) json(res, 200, OPS.opsListCodes({ status: q.get('status') || '', page: q.get('page'), size: q.get('size') }))
}, { needAuth: false })
route('POST', '/api/ops/codes/generate', (q, res, body, doc, params, req) => {
  const me = opsAuth(req, res, 'codes')
  if (!me) return
  const r = OPS.opsGenCodes(me.admin, body || {})
  // 参数非法 → 400（绝不静默替换为默认值：避免运营填 0 反而签发码）
  json(res, r.ok ? 200 : 400, r)
}, { needAuth: false })
route('POST', '/api/ops/codes/revoke', (q, res, body, doc, params, req) => {
  const me = opsAuth(req, res, 'codes')
  if (!me) return
  const r = OPS.opsRevokeCode(me.admin, body?.code)
  // 缺参/空码 → 400（客户端错误）；码不存在 → 404（资源不存在）
  json(res, r.ok ? 200 : r.reason === 'bad_request' ? 400 : 404, r)
}, { needAuth: false })
route('GET', '/api/ops/admins', (q, res, body, doc, params, req) => {
  const me = opsAuth(req, res)
  if (me) json(res, 200, OPS.opsListAdmins())
}, { needAuth: false })
route('POST', '/api/ops/admins', (q, res, body, doc, params, req) => {
  const me = opsAuth(req, res)
  if (!me) return
  const r = OPS.opsCreateAdmin(me.admin, body || {})
  json(res, r.ok ? 200 : r.reason === 'forbidden' ? 403 : 400, r)
}, { needAuth: false })
route('POST', '/api/ops/admins/status', (q, res, body, doc, params, req) => {
  const me = opsAuth(req, res)
  if (!me) return
  const r = OPS.opsSetAdminStatus(me.admin, body?.id, body?.status)
  json(res, r.ok ? 200 : r.reason === 'forbidden' ? 403 : 400, r)
}, { needAuth: false })
/* ---- v1.14.0 E5-02：导出与渠道效果 ---- */
route('GET', '/api/ops/export/users', (q, res, body, doc, params, req) => {
  const me = opsAuth(req, res, 'users')
  if (!me) return
  const r = OPS.opsExportUsers(me.admin, { q: q.get('q') || '', member: q.get('member') || 'all' })
  res.setHeader('Content-Type', 'text/csv; charset=utf-8')
  res.setHeader('Content-Disposition', `attachment; filename="${r.filename}"`)
  json(res, 200, { ok: true, filename: r.filename, truncated: r.truncated, csv: r.csv })
}, { needAuth: false })

route('GET', '/api/ops/export/orders', (q, res, body, doc, params, req) => {
  const me = opsAuth(req, res, 'orders')
  if (!me) return
  const r = OPS.opsExportOrders(me.admin, { status: q.get('status') || '', from: q.get('from') || '', to: q.get('to') || '' })
  res.setHeader('Content-Type', 'text/csv; charset=utf-8')
  res.setHeader('Content-Disposition', `attachment; filename="${r.filename}"`)
  json(res, 200, { ok: true, filename: r.filename, truncated: r.truncated, csv: r.csv })
}, { needAuth: false })

route('GET', '/api/ops/retention', (q, res, body, doc, params, req) => {
  const me = opsAuth(req, res, 'reports')
  if (!me) return
  json(res, 200, { ok: true, ...OPS.opsRetention() })
}, { needAuth: false })

route('GET', '/api/ops/codes/stats', (q, res, body, doc, params, req) => {
  const me = opsAuth(req, res, 'codes')
  if (!me) return
  json(res, 200, { ok: true, ...OPS.opsCodeStats() })
}, { needAuth: false })

route('POST', '/api/ops/change-password', (q, res, body, doc, params, req) => {
  const me = opsAuth(req, res)
  if (!me) return
  const r = OPS.opsChangePassword(me.admin, body?.oldPassword, body?.newPassword)
  json(res, r.ok ? 200 : 400, r)
}, { needAuth: false })

OPS.seedOpsAdmins()

server.listen(PORT, '0.0.0.0', () => {
  console.log(`[appBackend] 乐智乐学后端 API 已启动: http://0.0.0.0:${PORT}`)
  console.log(`[appBackend] 内容源: ${D.LESSONS.length} 课 / ${D.UNITS.length} 单元 / ${D.SKUS.length} SKU · 健康检查 GET /api/healthz`)
  console.log(`[appBackend] 运营管理平台: /api/ops/*（独立鉴权；管理后台前端 /admin）`)
})

for (const sig of ['SIGINT', 'SIGTERM']) {
  process.on(sig, () => { saveNow(); console.log(`\n[appBackend] ${sig} → 数据已落盘，退出`); process.exit(0) })
}