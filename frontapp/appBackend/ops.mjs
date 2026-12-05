// ops.mjs — 运营管理平台领域逻辑（v1.13.0；独立入口，与用户 App 完全分离）
// 合规红线：
//   ① 手机号全程脱敏返回（138****0001）；检索支持完整号码但永不回显；
//   ② 管理员密码 scrypt 加盐哈希；登录失败 5 次/10 分钟锁定；
//   ③ 所有写操作留审计（auditLog 环形 500，不含 PII）；
//   ④ 角色权限白名单（owner/finance/ops/support），越权 403。
import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { getDb, saveDb, saveNow, uid, nowIso, todayStr } from './db.mjs'
import { hashSecret, verifySecret, IS_PROD, normalizeCode } from './domain.mjs'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const CODES_FILE = path.join(__dirname, 'data', 'codes.json')
const TOKEN_TTL = 8 * 3600 * 1000

/* ---- 管理员 bootstrap（正式环境 fail-closed：无 env 凭据则跳过并告警） ---- */
export function seedOpsAdmins() {
  const db = getDb()
  if (db.ops.admins.length) return
  if (IS_PROD && !process.env.LEZHI_OPS_PASS) {
    console.warn('[ops] 正式环境未设置 LEZHI_OPS_USER/LEZHI_OPS_PASS，跳过管理员引导（fail-closed）')
    return
  }
  const username = process.env.LEZHI_OPS_USER || 'admin'
  const password = process.env.LEZHI_OPS_PASS || 'lezhi-ops-2026'
  const { salt, hash } = hashSecret(password)
  db.ops.admins.push({
    id: uid(), username, name: '超级管理员', role: 'owner', salt, hash,
    status: 'active', createdAt: nowIso(), lastLoginAt: null, mustChangePass: true
  })
  saveDb()
  console.log(`[ops] 管理员已引导: ${username}（首次登录后请立即修改密码）`)
}

/* ---- 角色权限（能力白名单） ---- */
const ROLES = {
  owner: ['*'],
  finance: ['overview', 'orders', 'revenue', 'reports'],
  ops: ['overview', 'users', 'codes', 'reports'],
  support: ['overview', 'users', 'orders']
}
export function can(admin, cap) {
  const r = ROLES[admin?.role] || []
  return r.includes('*') || r.includes(cap)
}

/* ---- 审计 ---- */
export function audit(actor, action, detail = {}) {
  const db = getDb()
  db.ops.auditLog.unshift({ ts: nowIso(), actor: actor?.username || '?', action, detail })
  if (db.ops.auditLog.length > 500) db.ops.auditLog.length = 500
}

function publicAdmin(a) {
  return { id: a.id, username: a.username, name: a.name, role: a.role, status: a.status, mustChangePass: !!a.mustChangePass, lastLoginAt: a.lastLoginAt }
}

/* ---- 登录 / 会话 ---- */
export function opsLogin(username, password) {
  const db = getDb()
  const now = Date.now()
  const key = String(username || '')
  const f = db.ops.loginFails[key] || { n: 0, until: 0 }
  if (f.until > now) return { ok: false, reason: 'locked', retryInSec: Math.ceil((f.until - now) / 1000) }
  const admin = db.ops.admins.find((a) => a.username === key && a.status === 'active')
  if (!admin || !verifySecret(String(password || ''), admin.salt, admin.hash)) {
    f.n += 1
    if (f.n >= 5) { f.until = now + 10 * 60 * 1000; f.n = 0 }
    db.ops.loginFails[key] = f
    saveDb()
    return { ok: false, reason: 'bad_credentials' }
  }
  delete db.ops.loginFails[key]
  const token = crypto.randomBytes(24).toString('hex')
  db.ops.tokens[token] = { adminId: admin.id, expiresAt: now + TOKEN_TTL }
  admin.lastLoginAt = nowIso()
  audit(admin, 'login', {})
  saveNow() // token 立即落盘：消除 saveDb 防抖窗口内重启丢会话
  return { ok: true, token, admin: publicAdmin(admin) }
}

export function opsLogout(token) {
  const db = getDb()
  const t = db.ops.tokens[token]
  if (!t) return { ok: true }
  const a = db.ops.admins.find((x) => x.id === t.adminId)
  if (a) audit(a, 'logout', {})
  delete db.ops.tokens[token]
  saveNow()
  return { ok: true }
}

export function opsMe(token) {
  const db = getDb()
  const t = token ? db.ops.tokens[token] : null
  if (!t || t.expiresAt < Date.now()) return null
  if (t.expiresAt - Date.now() < 3600 * 1000) t.expiresAt = Date.now() + TOKEN_TTL // 滑动续期
  const a = db.ops.admins.find((x) => x.id === t.adminId && x.status === 'active')
  return a ? { admin: publicAdmin(a), caps: ROLES[a.role] || [] } : null
}

/* ---- 脱敏 ---- */
export function maskPhone(p) {
  const s = String(p || '')
  return s.length >= 7 ? s.slice(0, 3) + '****' + s.slice(-4) : '***'
}

const isPaid = (o) => String(o.status || '').includes('成功') || String(o.status || '').includes('支付')

/* ---- 概览 ---- */
export function opsOverview() {
  const db = getDb()
  const users = Object.values(db.users)
  const today = todayStr()
  const now = Date.now()
  let newToday = 0, activeToday = 0, members = 0, orders = 0, revenue = 0, guardToday = 0
  for (const u of users) {
    if (String(u.createdAt || '').slice(0, 10) === today) newToday += 1
    const d = u.daily
    if ((d && d.date === today && ((d.lessonsDone || 0) + (d.trainsDone || 0)) > 0) || (u.history || []).some((h) => h.date === today)) activeToday += 1
    if (u.membership && Date.parse(u.membership.expiresAt || 0) > now) members += 1
    for (const o of (u.orders || [])) { orders += 1; if (isPaid(o)) revenue += Number(o.amount) || 0 }
    for (const g of (u.guardLog || [])) if (String(g.ts || '').slice(0, 10) === today) guardToday += 1
  }
  const codes = loadCodes()
  return {
    users: users.length, newToday, activeToday, members, orders, revenue,
    codesUnused: codes.filter((c) => !c.revoked).length, guardToday, ts: nowIso()
  }
}

/* ---- 用户列表（脱敏；检索匹配完整号码但不回显） ---- */
export function opsListUsers({ q = '', page = 1, size = 20 } = {}) {
  const db = getDb()
  const now = Date.now()
  let list = Object.entries(db.users).map(([phone, u]) => ({
    _phone: phone,
    phoneMasked: maskPhone(phone),
    createdAt: u.createdAt,
    member: !!(u.membership && Date.parse(u.membership.expiresAt || 0) > now),
    memberUntil: u.membership?.expiresAt || null,
    orders: (u.orders || []).length,
    spent: (u.orders || []).reduce((s, o) => s + (Number(o.amount) || 0), 0),
    codesUsed: (u.redeemedCodes || []).length,
    lessons: Object.keys(u.lessonRecords || {}).length
  }))
  const query = String(q || '').replace(/\D/g, '')
  if (query) list = list.filter((x) => x._phone.includes(query))
  list.sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')))
  const total = list.length
  const pg = Math.max(1, parseInt(page, 10) || 1)
  const sz = Math.max(1, Math.min(100, parseInt(size, 10) || 20))
  const items = list.slice((pg - 1) * sz, pg * sz).map(({ _phone, ...rest }) => rest)
  return { total, page: pg, size: sz, items }
}

/* ---- 订单（跨用户聚合） ---- */
export function opsListOrders({ status = '', from = '', to = '', page = 1, size = 20 } = {}) {
  const db = getDb()
  let rows = []
  for (const [phone, u] of Object.entries(db.users)) {
    for (const o of (u.orders || [])) rows.push({ ...o, phoneMasked: maskPhone(phone) })
  }
  if (status) rows = rows.filter((r) => String(r.status || '').includes(status))
  if (from) rows = rows.filter((r) => String(r.ts || '') >= from)
  if (to) rows = rows.filter((r) => String(r.ts || '') <= to + 'T99:99:99')
  rows.sort((a, b) => String(b.ts || '').localeCompare(String(a.ts || '')))
  const total = rows.length
  const pg = Math.max(1, parseInt(page, 10) || 1)
  const sz = Math.max(1, Math.min(100, parseInt(size, 10) || 20))
  return { total, page: pg, size: sz, items: rows.slice((pg - 1) * sz, pg * sz) }
}

/* ---- 营收聚合（日/月序列 + 总额 + 付费用户 + ARPPU） ---- */
export function opsRevenue({ range = 'day' } = {}) {
  const db = getDb()
  const buckets = {}
  const payers = new Set()
  for (const [phone, u] of Object.entries(db.users)) {
    for (const o of (u.orders || [])) {
      if (!isPaid(o)) continue
      const amount = Number(o.amount) || 0
      if (!amount) continue
      const key = range === 'month' ? String(o.ts || '').slice(0, 7) : String(o.ts || '').slice(0, 10)
      if (!key) continue
      buckets[key] = (buckets[key] || 0) + amount
      payers.add(phone)
    }
  }
  const series = Object.entries(buckets)
    .sort((a, b) => a[0].localeCompare(b[0]))
    .slice(range === 'month' ? -12 : -30)
    .map(([date, amount]) => ({ date, amount }))
  const total = series.reduce((s, x) => s + x.amount, 0)
  return { range, series, total, payers: payers.size, arppu: payers.size ? Math.round((total / payers.size) * 100) / 100 : 0 }
}

/* ---- 趋势（注册/订单/营收按日） ---- */
export function opsTrend({ days = 30 } = {}) {
  const db = getDb()
  const n = Math.max(7, Math.min(90, parseInt(days, 10) || 30))
  const out = []
  const users = Object.values(db.users)
  for (let i = n - 1; i >= 0; i--) {
    const ds = todayStr(new Date(Date.now() - i * 86400 * 1000))
    let reg = 0, orders = 0, revenue = 0
    for (const u of users) {
      if (String(u.createdAt || '').slice(0, 10) === ds) reg += 1
      for (const o of (u.orders || [])) {
        if (String(o.ts || '').slice(0, 10) === ds) { orders += 1; if (isPaid(o)) revenue += Number(o.amount) || 0 }
      }
    }
    out.push({ date: ds, reg, orders, revenue })
  }
  return out
}

/* ---- 授权码（与 gen-codes.mjs 同码源 codes.json；生成/列表/撤销） ---- */
function loadCodes() {
  try { return JSON.parse(fs.readFileSync(CODES_FILE, 'utf8')) } catch { return [] }
}
function saveCodes(list) { fs.writeFileSync(CODES_FILE, JSON.stringify(list, null, 1)) }
const CODE_CHARSET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789' // 去易混淆字符 0/O/1/I
function genCodeStr(existing) {
  for (;;) {
    let s = ''
    for (let i = 0; i < 8; i++) s += CODE_CHARSET[crypto.randomInt(CODE_CHARSET.length)]
    const code = `LEZHI-${s.slice(0, 4)}-${s.slice(4)}`
    if (!existing.has(code)) return code
  }
}
export const CODE_BATCH_MAX = 500
export const CODE_DAYS_MAX = 3650

/**
 * 签发参数校验：显式拒绝而非静默替换。
 * 原实现用 `parseInt(count) || 10` 会把 0 / 负数当成「未填」而签发默认 10 个——
 * 运营填 0 反而凭空发码，属于会造成实际损失的缺陷，必须报错。
 */
export function validateCodeBatch({ count, days } = {}) {
  const c = Number(count)
  if (!Number.isInteger(c) || c < 1 || c > CODE_BATCH_MAX) {
    return { ok: false, reason: 'invalid_count', message: `数量需为 1–${CODE_BATCH_MAX} 的整数` }
  }
  const d = days === undefined || days === null || days === '' ? 30 : Number(days)
  if (!Number.isInteger(d) || d < 1 || d > CODE_DAYS_MAX) {
    return { ok: false, reason: 'invalid_days', message: `有效天数需为 1–${CODE_DAYS_MAX} 的整数` }
  }
  return { ok: true, count: c, days: d }
}

export function opsGenCodes(actor, { count = 10, days = 30, channel = 'ops', note = '' } = {}) {
  const v = validateCodeBatch({ count, days })
  if (!v.ok) return v
  const n = v.count
  const d = v.days
  const list = loadCodes()
  const existing = new Set(list.map((c) => c.code))
  const made = []
  for (let i = 0; i < n; i++) {
    const code = genCodeStr(existing)
    existing.add(code)
    made.push({
      code, days: d,
      channel: String(channel || 'ops').slice(0, 24),
      note: String(note || '').slice(0, 60),
      issuedAt: nowIso(), revoked: false
    })
  }
  saveCodes([...list, ...made])
  audit(actor, 'codes.generate', { count: n, days: d, channel })
  return { ok: true, codes: made.map((c) => c.code), days: d }
}
export function opsListCodes({ status = '', page = 1, size = 20 } = {}) {
  const db = getDb()
  // 核销状态：扫描用户 redeemedCodes（原型规模可行；生产应换独立核销台账表）
  const usedMap = {}
  for (const [phone, u] of Object.entries(db.users)) {
    for (const c of (u.redeemedCodes || [])) {
      const key = normalizeCode(c)
      ;(usedMap[key] = usedMap[key] || []).push(maskPhone(phone))
    }
  }
  let rows = loadCodes().map((c) => {
    const used = usedMap[normalizeCode(c.code)] || []
    return {
      code: c.code, days: c.days, channel: c.channel || '', note: c.note || '', issuedAt: c.issuedAt || null,
      revoked: !!c.revoked, usedCount: used.length, usedBy: used.slice(0, 3),
      status: c.revoked ? 'revoked' : (used.length ? 'used' : 'fresh')
    }
  })
  if (status) rows = rows.filter((r) => r.status === status)
  rows.sort((a, b) => String(b.issuedAt || '').localeCompare(String(a.issuedAt || '')))
  const total = rows.length
  const pg = Math.max(1, parseInt(page, 10) || 1)
  const sz = Math.max(1, Math.min(100, parseInt(size, 10) || 20))
  return { total, page: pg, size: sz, items: rows.slice((pg - 1) * sz, pg * sz) }
}
export function opsRevokeCode(actor, codeRaw) {
  const code = normalizeCode(codeRaw)
  if (!code) return { ok: false, reason: 'bad_request', message: '缺少授权码' }
  const list = loadCodes()
  const hit = list.find((c) => normalizeCode(c.code) === code)
  if (!hit) return { ok: false, reason: 'not_found' }
  hit.revoked = true
  saveCodes(list)
  audit(actor, 'codes.revoke', { code: code.slice(0, 4) + '****' + code.slice(-4) })
  return { ok: true }
}

/* ---- 管理员管理（仅 owner） ---- */
export function opsListAdmins() {
  const db = getDb()
  return { items: db.ops.admins.map(publicAdmin) }
}
export function opsCreateAdmin(actor, { username, password, name, role } = {}) {
  if (actor.role !== 'owner') return { ok: false, reason: 'forbidden' }
  const u = String(username || '').trim()
  if (!/^[a-zA-Z0-9_]{3,20}$/.test(u)) return { ok: false, reason: 'bad_username' }
  if (!/^\S{8,64}$/.test(String(password || ''))) return { ok: false, reason: 'weak_password' }
  if (!['owner', 'ops', 'finance', 'support'].includes(role)) return { ok: false, reason: 'bad_role' }
  const db = getDb()
  if (db.ops.admins.some((a) => a.username === u)) return { ok: false, reason: 'exists' }
  const { salt, hash } = hashSecret(password)
  const admin = {
    id: uid(), username: u, name: String(name || u).slice(0, 20), role, salt, hash,
    status: 'active', createdAt: nowIso(), lastLoginAt: null, mustChangePass: true
  }
  db.ops.admins.push(admin)
  audit(actor, 'admin.create', { target: u, role })
  saveDb()
  return { ok: true, admin: publicAdmin(admin) }
}
export function opsSetAdminStatus(actor, id, status) {
  if (actor.role !== 'owner') return { ok: false, reason: 'forbidden' }
  const db = getDb()
  const a = db.ops.admins.find((x) => x.id === id)
  if (!a) return { ok: false, reason: 'not_found' }
  if (a.username === actor.username && status !== 'active') return { ok: false, reason: 'self_disable_forbidden' }
  a.status = status === 'active' ? 'active' : 'disabled'
  audit(actor, 'admin.status', { target: a.username, status: a.status })
  saveDb()
  return { ok: true }
}
export function opsChangePassword(actor, oldPass, newPass) {
  const db = getDb()
  const a = db.ops.admins.find((x) => x.id === actor.id)
  if (!a || !verifySecret(String(oldPass || ''), a.salt, a.hash)) return { ok: false, reason: 'bad_credentials' }
  if (!/^\S{8,64}$/.test(String(newPass || ''))) return { ok: false, reason: 'weak_password' }
  const { salt, hash } = hashSecret(newPass)
  a.salt = salt
  a.hash = hash
  a.mustChangePass = false
  audit(actor, 'admin.changePassword', {})
  saveDb()
  return { ok: true }
}
/* ==== v1.14.0 E5-02：运营导出与渠道效果分析 ==== */

/** CSV 字段转义（RFC 4180）：含逗号/引号/换行则加引号并双写引号 */
function csvCell(v) {
  const s = v === null || v === undefined ? '' : String(v)
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}
/** 组装 CSV（带 UTF-8 BOM，Excel 直接双击不乱码） */
export function toCsv(headers, rows) {
  const lines = [headers.map(csvCell).join(',')]
  for (const r of rows) lines.push(r.map(csvCell).join(','))
  return '\uFEFF' + lines.join('\r\n')
}

const EXPORT_MAX = 5000 // 单次导出上限：防误操作拖垮进程

/**
 * 用户导出（对账/分析用）。合规红线：仅输出脱敏手机号，完整号码永不进 CSV。
 * @param {{q?:string, member?:string}} opts member: all|member|free
 */
export function opsExportUsers(actor, { q = '', member = 'all' } = {}) {
  const db = getDb()
  const now = Date.now()
  const query = String(q || '').replace(/\D/g, '')
  let rows = Object.entries(db.users).map(([phone, u]) => ({
    phoneMasked: maskPhone(phone),
    createdAt: u.createdAt || '',
    member: !!(u.membership && Date.parse(u.membership.expiresAt || 0) > now),
    memberUntil: u.membership?.expiresAt || '',
    orders: (u.orders || []).length,
    spent: (u.orders || []).reduce((s, o) => s + (Number(o.amount) || 0), 0),
    codesUsed: (u.redeemedCodes || []).length,
    lessons: Object.keys(u.lessonRecords || {}).length
  }))
  if (query) rows = rows.filter((r) => r.phoneMasked.includes(query))
  if (member === 'member') rows = rows.filter((r) => r.member)
  if (member === 'free') rows = rows.filter((r) => !r.member)
  rows.sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)))
  const truncated = rows.length > EXPORT_MAX
  const out = rows.slice(0, EXPORT_MAX)
  audit(actor, 'export.users', { rows: out.length, truncated })
  return {
    filename: `lezhi-users-${todayStr()}.csv`,
    truncated,
    csv: toCsv(
      ['手机号(脱敏)', '注册时间', '是否会员', '会员到期', '订单数', '累计消费', '用码数', '完课数'],
      out.map((r) => [r.phoneMasked, r.createdAt, r.member ? '会员' : '免费', r.memberUntil, r.orders, r.spent, r.codesUsed, r.lessons])
    )
  }
}

/** 订单导出（财务对账）：仅脱敏手机号 + 订单要素 */
export function opsExportOrders(actor, { status = '', from = '', to = '' } = {}) {
  const base = opsListOrders({ status, from, to, page: 1, size: EXPORT_MAX })
  audit(actor, 'export.orders', { rows: base.items.length, total: base.total })
  return {
    filename: `lezhi-orders-${todayStr()}.csv`,
    truncated: base.total > base.items.length,
    csv: toCsv(
      ['订单号', '时间', '用户(脱敏)', '项目', '金额', '状态'],
      base.items.map((o) => [o.id, o.ts || '', o.phoneMasked, o.plan || '', o.amount ?? 0, o.status || ''])
    )
  }
}

/**
 * 渠道码效果分析：按 channel 聚合生成量与核销率，用于判断投放渠道质量。
 * 口径：核销 = 该码出现在任一用户档案的 redeemedCodes 中。
 */
export function opsCodeStats() {
  const db = getDb()
  const usedSet = new Set()
  for (const u of Object.values(db.users)) {
    for (const c of (u.redeemedCodes || [])) usedSet.add(normalizeCode(c))
  }
  const byChannel = new Map()
  for (const c of loadCodes()) {
    const ch = c.channel || '(未标注)'
    const g = byChannel.get(ch) || { channel: ch, issued: 0, used: 0, revoked: 0, days: 0 }
    g.issued += 1
    if (c.revoked) g.revoked += 1
    else if (usedSet.has(normalizeCode(c.code))) g.used += 1
    g.days += Number(c.days) || 0
    byChannel.set(ch, g)
  }
  const channels = [...byChannel.values()].map((g) => ({
    ...g,
    // 核销率分母排除已撤销码（撤销码不可能被核销）
    redeemRate: g.issued - g.revoked > 0 ? Math.round((g.used / (g.issued - g.revoked)) * 1000) / 10 : 0
  })).sort((a, b) => b.issued - a.issued)
  const totals = channels.reduce((a, g) => ({
    issued: a.issued + g.issued, used: a.used + g.used, revoked: a.revoked + g.revoked
  }), { issued: 0, used: 0, revoked: 0 })
  return {
    channels,
    totals: { ...totals, unused: totals.issued - totals.used - totals.revoked, redeemRate: totals.issued - totals.revoked > 0 ? Math.round((totals.used / (totals.issued - totals.revoked)) * 1000) / 10 : 0 }
  }
}

/* ==== v1.15.0 E5-03：留存漏斗与对账台账 ==== */

/**
 * 留存漏斗（D0/D1/D7/D30 + 活跃分层）。
 * 口径（PRD §7.1：埋点无 PII，留存只用聚合计数）：
 * - 注册日 = 用户 createdAt 的日期
 * - 活跃 = 当日有完课/训练记录，或 history 中有当日条目
 * - D1/D7/D30 = 注册后第 N 天（按自然日差）仍活跃的用户占比
 * 沙箱数据多为同日注册，D1+ 天然偏低，属正常现象（页面已注明）。
 */
export function opsRetention() {
  const db = getDb()
  const dayKey = (iso) => String(iso || '').slice(0, 10)
  const diffDays = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 86400000)

  const buckets = new Map() // 注册日 → { reg, d1, d7, d30 }
  let activesToday = 0
  const today = todayStr()

  for (const u of Object.values(db.users)) {
    const reg = dayKey(u.createdAt)
    if (!reg) continue
    const g = buckets.get(reg) || { date: reg, reg: 0, d1: 0, d7: 0, d30: 0 }
    g.reg += 1

    // 收集该用户的活跃日集合
    const activeDays = new Set()
    const d = u.daily
    if (d && d.date && ((d.lessonsDone || 0) + (d.trainsDone || 0)) > 0) activeDays.add(d.date)
    for (const h of (u.history || [])) if (h.date) activeDays.add(h.date)
    for (const r of Object.values(u.lessonRecords || {})) if (r?.completedAt) activeDays.add(dayKey(r.completedAt))
    for (const t of (u.training || [])) if (t?.ts) activeDays.add(dayKey(t.ts))
    if (activeDays.has(today)) activesToday += 1

    const age = diffDays(u.createdAt + 'T00:00:00Z', today + 'T00:00:00Z')
    for (const [k, n] of [['d1', 1], ['d7', 7], ['d30', 30]]) {
      // 仅统计「已经过了那一天」的注册用户，否则分母被未来用户稀释
      if (age >= n) {
        for (let i = 1; i <= n; i += 1) {
          const day = new Date(Date.parse(u.createdAt) + i * 86400000).toISOString().slice(0, 10)
          if (activeDays.has(day)) { g[k] += 1; break }
        }
      }
    }
    buckets.set(reg, g)
  }

  const rows = [...buckets.values()].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 30)
  const tot = rows.reduce((a, r) => ({ reg: a.reg + r.reg, d1: a.d1 + r.d1, d7: a.d7 + r.d7, d30: a.d30 + r.d30 }), { reg: 0, d1: 0, d7: 0, d30: 0 })
  const rate = (n, d) => (d > 0 ? Math.round((n / d) * 1000) / 10 : 0)
  return {
    today,
    activesToday,
    cohorts: rows,
    totals: {
      registered: tot.reg,
      d1: tot.d1, d7: tot.d7, d30: tot.d30,
      d1Rate: rate(tot.d1, tot.reg), d7Rate: rate(tot.d7, tot.reg), d30Rate: rate(tot.d30, tot.reg)
    }
  }
}
