// domain.mjs — 业务域：服务端权威裁决（镜像前端 logic.ts / api.ts / config.ts 规则，前端仅为展示层）
// 原则：星级/乐智币/徽章/配额/门禁/会员/解锁码全部由服务端计算与发放；客户端离线时本地模拟兜底（PRD §6.6）。
import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'
import { fileURLToPath } from 'node:url'
import { uid, nowIso, todayStr, defaultDaily, saveDb } from './db.mjs'

const __dirname = path.dirname(fileURLToPath(import.meta.url))

/* ---- 环境分层 ----
   LEZHI_ENV=production → 正式模式：随机验证码（不回传）/ 无内置演示码 / 拒绝模拟支付；
   缺省（sandbox）→ 联调模式：固定验证码 123456 + 内置演示解锁码 + 模拟支付。 */
export const IS_PROD = process.env.LEZHI_ENV === 'production'

/* ---- 秘密哈希（验证码/监护密码共用：scrypt + 随机盐 + 恒时比较） ---- */
export function hashSecret(text, salt) {
  const s = salt || crypto.randomBytes(16).toString('hex')
  const hash = crypto.scryptSync(String(text), s, 32, { N: 16384, r: 8, p: 1 }).toString('hex')
  return { salt: s, hash }
}
export function verifySecret(text, salt, hash) {
  if (!salt || !hash) return false
  const a = Buffer.from(hashSecret(String(text ?? ''), salt).hash, 'hex')
  const b = Buffer.from(String(hash), 'hex')
  return a.length === b.length && crypto.timingSafeEqual(a, b)
}

/* ---- 内容源（export-content.mjs 导出） ---- */
const content = JSON.parse(fs.readFileSync(path.join(__dirname, 'data', 'content.json'), 'utf8'))
export const UNITS = content.units
export const LESSONS = content.lessons
export const SKUS = content.skus
export const lessonById = (id) => LESSONS.find((l) => l.id === id) || null

/* ---- 运营配置镜像（前端 data/config.ts；生产由运营后台下发并版本化） ---- */
export const CONFIG = {
  configVersion: 1,
  starThresholds: { twoStar: 0.8, threeStarAcc: 1.0 },
  minLessonSec: 30,
  coins: { lessonByStars: [0, 5, 8, 12], trainFirstOfDay: 3, badge: 10, warmupBonus: 1.2 },
  caps: { schulte: 6, spotdiff: 3, tracking: 3 },
  freeTier: { lessonsPerDay: 1, trainsPerDay: 1 },
  prices: { monthly: 45, quarterly: 128, yearly: 398 },
  planNames: { monthly: '月卡', quarterly: '季卡', yearly: '年卡' },
  planDays: { monthly: 30, quarterly: 90, yearly: 365 },
  // 沙箱模式固定验证码（联调用）；生产模式为 null——send-code 生成随机码且绝不回传
  demoSmsCode: IS_PROD ? null : '123456',
  // 内置演示解锁码仅沙箱模式存在；生产环境的码一律由 scripts/gen-codes.mjs 运营签发（data/codes.json）
  redeemCodes: IS_PROD ? [] : [
    { code: 'LEZHI-VIP-7D', days: 7 },
    { code: 'LEZHI-VIP-30D', days: 30 },
    { code: 'LEZHI-VIP-365D', days: 365 }
  ],
  // 管控安全默认值与上限（PRD：单次/日累计不可调高于安全默认值的 125%）
  safety: { sessionDefaultMin: 20, dailyDefaultMin: 40, ceilingFactor: 1.25 }
}

/* ---- 徽章定义（镜像 data/badges.ts，PRD §6.4 首批 12 枚） ---- */
const BADGES = [
  { id: 'kb_first_lesson', name: '首课完成', series: 'knowledge', emoji: '🎓' },
  { id: 'kb_u1_clear', name: '数感通关', series: 'knowledge', emoji: '🔢' },
  { id: 'kb_u1_3star', name: '三星小学者', series: 'knowledge', emoji: '👑' },
  { id: 'kb_unit_challenge', name: '挑战小勇士', series: 'knowledge', emoji: '🏅' },
  { id: 'kb_no_hint', name: '独立思考星', series: 'knowledge', emoji: '🦉' },
  { id: 'kb_streak5', name: '坚持五天', series: 'knowledge', emoji: '🔥' },
  { id: 'fb_assessment', name: '专注小探险家', series: 'focus', emoji: '🧭' },
  { id: 'fb_first_55', name: '首次 5×5 挑战', series: 'focus', emoji: '🎯' },
  { id: 'fb_train10', name: '专注小学徒', series: 'focus', emoji: '🌱' },
  { id: 'fb_train30', name: '专注小达人', series: 'focus', emoji: '🧠' },
  { id: 'fb_dual_game', name: '双项训练', series: 'focus', emoji: '🤹' },
  { id: 'fb_zero_hint_spot', name: '火眼金睛', series: 'focus', emoji: '🦅' }
]

/* ---- 基础镜像 ---- */
export function ensureDailyRoll(doc) {
  const t = todayStr()
  if (doc.daily.date !== t) {
    doc.history.push({ date: doc.daily.date, usedSec: doc.daily.usedSec, lessons: doc.daily.lessonsDone, trains: doc.daily.trainsDone })
    if (doc.history.length > 90) doc.history.shift()
    doc.daily = defaultDaily(t)
  }
}

export function isMemberDoc(doc, now = new Date()) {
  const m = doc.membership
  return !!m && new Date(m.expiresAt).getTime() > now.getTime()
}

export function addLedger(doc, delta, reason) {
  const id = uid()
  doc.ledger.push({ id, ts: nowIso(), delta, reason })
  if (doc.ledger.length > 200) doc.ledger.shift()
  doc.coins = Math.max(0, doc.coins + delta)
  doc.version += 1
  return id
}

export function streakDaysServer(doc) {
  const active = new Set()
  for (const t of doc.training) active.add(t.ts.slice(0, 10))
  for (const id of Object.keys(doc.lessonRecords)) active.add(doc.lessonRecords[id].completedAt.slice(0, 10))
  for (const h of doc.history) if (h.lessons + h.trains > 0) active.add(h.date)
  if (doc.daily.lessonsDone + doc.daily.trainsDone > 0) active.add(doc.daily.date)
  let streak = 0
  const d = new Date()
  for (;;) {
    const ds = todayStr(d)
    if (active.has(ds)) { streak += 1; d.setDate(d.getDate() - 1) } else break
  }
  return streak
}

/* ---- 徽章裁决（镜像 logic.ts evaluateBadges；服务端权威发放） ---- */
export function evaluateBadgesServer(doc) {
  const got = []
  const recs = doc.lessonRecords
  const u1 = LESSONS.filter((l) => l.unit === 1)
  const nonAssess = doc.training.filter((t) => !t.assessment && t.done)
  for (const b of BADGES) {
    if (doc.badges[b.id]) continue
    let ok = false
    switch (b.id) {
      case 'kb_first_lesson': ok = Object.keys(recs).length >= 1; break
      case 'kb_u1_clear': ok = u1.every((l) => (recs[l.id]?.stars ?? 0) >= 1); break
      case 'kb_u1_3star': ok = u1.every((l) => (recs[l.id]?.stars ?? 0) >= 3); break
      case 'kb_unit_challenge': ok = (recs['u1l6']?.stars ?? 0) >= 1; break
      case 'kb_no_hint': ok = Object.values(recs).some((r) => r.hints === 0 && r.stars === 3); break
      case 'kb_streak5': ok = streakDaysServer(doc) >= 5; break
      case 'fb_assessment': ok = !!doc.assessment && doc.assessment.done; break
      case 'fb_first_55': ok = doc.training.some((t) => t.game === 'schulte' && t.done && t.size >= 5); break
      case 'fb_train10': ok = nonAssess.length >= 10; break
      case 'fb_train30': ok = nonAssess.length >= 30; break
      case 'fb_dual_game': ok = doc.daily.gamesPlayedToday.length >= 2; break
      case 'fb_zero_hint_spot': ok = doc.training.some((t) => t.game === 'spotdiff' && t.done && (t.metrics.hints ?? 9) === 0 && (t.metrics.found ?? 0) >= 3); break
    }
    if (ok) got.push(b.id)
  }
  return got
}

export function grantBadges(doc) {
  const newly = evaluateBadgesServer(doc)
  const out = []
  for (const id of newly) {
    doc.badges[id] = nowIso()
    const def = BADGES.find((b) => b.id === id)
    addLedger(doc, CONFIG.coins.badge, `徽章解锁：${def ? def.name : id}`)
    if (def) out.push({ id: def.id, name: def.name, series: def.series, emoji: def.emoji })
  }
  return out
}

/* ---- 幂等（镜像前端 dupCheck/dupMark，服务端权威版） ---- */
// 幂等键缺失（undefined/空串）时必须跳过去重：
// 原实现会把 undefined 本身当作键写入 processedRunIds，导致「所有不带幂等键的后续请求」
// 都被判为重复并返回上一次调用的缓存响应——不同课题/商品的请求互相污染，
// 客户端可能拿到别的请求的 accepted:true 结果。
function dupCheck(doc, runId) {
  const k = String(runId ?? '').trim()
  if (!k) return null
  return doc.processedRunIds.includes(k) ? doc.runResults[k] : null
}
function dupMark(doc, runId, res) {
  const k = String(runId ?? '').trim()
  if (!k) return
  doc.processedRunIds.push(k)
  doc.runResults[k] = res
  while (doc.processedRunIds.length > 200) {
    const old = doc.processedRunIds.shift()
    delete doc.runResults[old]
  }
}

/* ---- 时段/宵禁/学习日策略（PRD 管控；demoMode 关闭宵禁、时长 ×0.1 与前端一致） ---- */
export function checkTimePolicy(doc, now = new Date()) {
  const c = doc.controls
  // v1.3.0 fail-closed：正式环境无视 demoMode（宵禁红线不可被配置绕过）；沙箱保留 demo 语义
  const demo = IS_PROD ? false : !!c.demoMode
  if (c.curfewEnabled && !demo) {
    const hm = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`
    const inside = c.curfewStart <= c.curfewEnd
      ? hm >= c.curfewStart && hm <= c.curfewEnd
      : hm >= c.curfewStart || hm <= c.curfewEnd
    if (!inside) return { code: 'curfew', reason: 'outside_curfew_window' }
  }
  if (Array.isArray(c.weeklyDays) && c.weeklyDays.length && !c.weeklyDays.includes(now.getDay())) {
    return { code: 'outside_week', reason: 'not_a_study_day' }
  }
  // 日累计分钟：服务端可观测部分（课程 durationSec 累加）；会话级限制由前端 guard 执行
  const effDaily = demo ? c.dailyLimitMin * 0.1 : c.dailyLimitMin
  if (doc.daily.usedSec / 60 >= effDaily) return { code: 'daily_limit', reason: 'daily_minutes_exceeded' }
  return null
}

/* ---- 课程门禁（U2/U3 会员 + 免费额度 + 单元内顺序解锁） ---- */
export function checkLessonGate(doc, lesson, now = new Date()) {
  if (!lesson) return { code: 'not_found', reason: 'lesson_not_found' }
  const member = isMemberDoc(doc, now)
  if (lesson.unit > 1 && !member) return { code: 'member_required', reason: 'unit_is_member_only' }
  if (!member && doc.daily.lessonsDone >= CONFIG.freeTier.lessonsPerDay) {
    return { code: 'free_quota', reason: 'daily_free_lesson_used' }
  }
  if (lesson.idx > 1) {
    const prev = LESSONS.find((x) => x.unit === lesson.unit && x.idx === lesson.idx - 1)
    if (prev && (doc.lessonRecords[prev.id]?.stars ?? 0) < 1) return { code: 'lesson_locked', reason: 'previous_lesson_incomplete' }
  }
  return null
}

/* ---- 课程结算（镜像 api.ts submitLessonInternal：星级服务端重算，不信任客户端申报） ---- */
/* ---- 逐题判分（v1.1.0）：答案只存在服务端，客户端上报作答序列，服务端独立判定 ----
   8 种题型的作答序列（selection）协议：
   choice/countPick/gridTap/patternFill → { index }
   pickAll → { tapped: number[] }
   snapBuild → { placed: { slotId: pieceId } }（完成态快照；只校验形状匹配，同形状槽位可互换）
   classify  → { placed: { itemId: binId } }（完成态快照）
   ordering  → { order: number[] }（点选的数据序下标；期望 = 数据序或逆序，由 by 决定） */
export function gradeSelection(q, selection) {
  if (!q || !selection || typeof selection !== 'object') return false
  switch (q.type) {
    case 'choice':
    case 'countPick':
    case 'gridTap':
    case 'patternFill':
    case 'selPick': // v2.2 P5-03 SEL 情境题（选项语义同 choice）
      return Number(selection.index) === q.correct
    case 'pickAll': {
      const target = []
      ;(q.scene || []).forEach((e, i) => { if (e === q.target) target.push(i) })
      const t = [...(selection.tapped || [])].map(Number).sort((a, b) => a - b)
      return t.length === target.length && t.every((v, i) => v === target[i])
    }
    case 'snapBuild': {
      const placed = selection.placed || {}
      const slotIds = (q.slots || []).map((s) => s.id)
      if (!slotIds.length || !slotIds.every((sid) => placed[sid])) return false
      return q.slots.every((slot) => {
        const piece = (q.pieces || []).find((pc) => pc.id === placed[slot.id])
        return !!piece && piece.shape === slot.shape
      })
    }
    case 'classify': {
      const placed = selection.placed || {}
      return (q.items || []).every((it) => placed[it.id] === it.bin)
    }
    case 'ordering': {
      const order = (selection.order || []).map(Number)
      const n = (q.items || []).length
      if (order.length !== n || new Set(order).size !== n) return false
      const expected = q.by === 'asc' ? order.map((_, i) => i) : order.map((_, i) => i).reverse()
      return order.every((v, i) => v === expected[i])
    }
    default:
      return false
  }
}

/* ---- 课程 run-log：逐题作答留痕（服务端裁决依据；每档案最多保留 20 个 run） ----
   verdicts['practice:0'] = { attempts, wrongAttempts, hintUsed, finalCorrect }
   firstTryCorrect := finalCorrect && wrongAttempts === 0（与客户端 firstTry 语义一致） */
export function recordCheck(doc, { clientRunId, lessonId, phase, qIndex, selection, wrong = false, hintUsed = false }) {
  if (!doc.runLogs) doc.runLogs = {}
  const lesson = lessonById(lessonId)
  if (!lesson) return { ok: false, reason: 'lesson_not_found' }
  if (phase !== 'practice' && phase !== 'test') return { ok: false, reason: 'bad_phase' }
  const arr = phase === 'practice' ? lesson.practice : lesson.test
  const q = arr[qIndex]
  if (!q) return { ok: false, reason: 'bad_qindex' }
  if (!/^[a-zA-Z0-9_-]{6,64}$/.test(String(clientRunId || ''))) return { ok: false, reason: 'bad_run_id' }

  let run = doc.runLogs[clientRunId]
  if (!run || run.lessonId !== lessonId) {
    run = doc.runLogs[clientRunId] = { lessonId, startedAt: nowIso(), verdicts: {} }
    const keys = Object.keys(doc.runLogs)
    if (keys.length > 20) {
      keys.sort((a, b) => String(doc.runLogs[a].startedAt || '').localeCompare(String(doc.runLogs[b].startedAt || '')))
      for (const k of keys.slice(0, keys.length - 20)) delete doc.runLogs[k]
    }
  }
  const key = `${phase}:${qIndex}`
  const v = run.verdicts[key] || { attempts: 0, wrongAttempts: 0, hintUsed: false, finalCorrect: false }
  v.attempts += 1
  let correct = false
  if (wrong) {
    v.wrongAttempts += 1
  } else {
    correct = gradeSelection(q, selection)
    if (correct) v.finalCorrect = true
    else v.wrongAttempts += 1
  }
  if (hintUsed) v.hintUsed = true
  run.verdicts[key] = v
  run.updatedAt = nowIso()
  // v1.2.0 画像数据源：按题型累计作答统计（weak = 尝试≥2 且错误率≥40%）
  if (!doc.kpStats) doc.kpStats = {}
  const ks = doc.kpStats[q.type] || (doc.kpStats[q.type] = { attempts: 0, wrong: 0, hints: 0 })
  ks.attempts += 1
  if (!correct) ks.wrong += 1
  if (hintUsed) ks.hints += 1
  saveDb()
  return { ok: true, correct }
}

/* run-log → 权威统计（结算复核用）；任一题缺最终判定视为不完整 */
function recomputeFromRunLog(run, lesson) {
  const count = (phase) => {
    const arr = phase === 'practice' ? lesson.practice : lesson.test
    let firstTry = 0
    let hints = 0
    for (let i = 0; i < arr.length; i++) {
      const v = run.verdicts[`${phase}:${i}`]
      if (!v || !v.finalCorrect) return { complete: false }
      if (v.wrongAttempts === 0) firstTry += 1
      if (v.hintUsed) hints += 1
    }
    return { complete: true, firstTry, hints }
  }
  const pr = count('practice')
  if (!pr.complete) return { complete: false }
  const te = count('test')
  if (!te.complete) return { complete: false }
  return { complete: true, testCorrect: te.firstTry, hints: pr.hints + te.hints }
}

/* ---- v1.2.0 自适应学习（v2.0 P1 首个增量，PRD §6.10）----
   规则全部可解释（无黑盒模型）：单元→知识维度映射 + EMA 能力值 + 题型弱项统计。
   若算法备案评估认定需备案，本规则表可直接公示（production-readiness 风险缓解口径）。 */
const DIM_OF_UNIT = { 1: 'numberSense', 2: 'spatial', 3: 'logic' }
const DIM_LABEL = { numberSense: '数感与运算', spatial: '图形与空间', logic: '逻辑与推理', attention: '专注与观察' }
const clamp01 = (x) => Math.max(0, Math.min(1, x))

/** 能力画像：单元维度 EMA（按 completedAt 时序）+ 题型弱项（kpStats）+ 专注训练近 14 天统计 */
export function buildProfile(doc, now = new Date()) {
  const dims = {}
  const recs = Object.entries(doc.lessonRecords || {})
    .map(([id, r]) => ({ r, unit: lessonById(id)?.unit, t: String(r.completedAt || '') }))
    .filter((x) => x.unit && DIM_OF_UNIT[x.unit])
    .sort((a, b) => a.t.localeCompare(b.t))
  for (const { r, unit } of recs) {
    const dim = DIM_OF_UNIT[unit]
    const score = clamp01(
      0.6 * (r.accuracy ?? 0) +
      0.25 * ((r.stars ?? 0) / 3) +
      0.15 * ((r.attempts ?? 1) <= 1 ? 1 : 0.6) -
      Math.min(0.2, (r.hints ?? 0) * 0.05)
    )
    const prev = dims[dim]?.ability
    dims[dim] = {
      dim, label: DIM_LABEL[dim],
      ability: +(prev == null ? score : 0.55 * prev + 0.45 * score).toFixed(3),
      last: +score.toFixed(3),
      lessons: (dims[dim]?.lessons ?? 0) + 1
    }
  }
  for (const d of Object.values(dims)) {
    d.trend = +(d.last - d.ability).toFixed(3)
    d.mastery = d.ability >= 0.8 ? 'mastered' : d.ability >= 0.55 ? 'learning' : 'weak'
  }
  const types = {}
  for (const [t, s] of Object.entries(doc.kpStats || {})) {
    if (!s.attempts) continue
    types[t] = {
      attempts: s.attempts, wrong: s.wrong, hints: s.hints,
      accuracy: +(1 - s.wrong / s.attempts).toFixed(3),
      weak: s.attempts >= 2 && s.wrong / s.attempts >= 0.4
    }
  }
  const week = now.getTime() - 14 * 86400 * 1000
  const trains = (doc.training || []).filter((t) => Date.parse(t.ts || 0) >= week)
  const doneN = trains.filter((t) => t.done).length
  const att = trains.length ? clamp01(0.5 * (doneN / trains.length) + 0.5 * Math.min(1, doneN / 10)) : null
  const attention = att == null ? null : {
    dim: 'attention', label: DIM_LABEL.attention, ability: +att.toFixed(3),
    sessions: doneN, mastery: att >= 0.8 ? 'mastered' : att >= 0.5 ? 'learning' : 'weak'
  }
  return { dims, types, attention, builtAt: nowIso(now) }
}

/** 动态排题：弱题型（尝试≥2 且错误率≥40%）前置，组内保持原序；测一测段恒固定（星级可比性）。纯函数可单测。 */
export function adaptivePracticeOrder(doc, lesson) {
  const base = Array.from({ length: lesson.practice.length }, (_, i) => i)
  if (!doc?.kpStats) return base
  const weak = new Set(
    Object.entries(doc.kpStats)
      .filter(([, s]) => s.attempts >= 2 && s.wrong / s.attempts >= 0.4)
      .map(([t]) => t)
  )
  if (!weak.size) return base
  const rank = (i) => (weak.has(lesson.practice[i].type) ? 0 : 1)
  return base.slice().sort((a, b) => rank(a) - rank(b) || a - b)
}

/** 训练参数自适应（v1.2.0 舒尔特格数；v2.1 P1-01 扩展 spotdiff/tracking 参数化）。
    规则统一：基线 → 会员上限 → 近 7 天 ≥3 次完成且达标 → 升一档；达标线为产品调参常量，可解释可调。
    spotdiff：差异数 3→4（升档线：找全 3 处 + 失误≤1 + 90s 内；非会员 cap 恒 3）
    tracking：目标速度倍率 1.0→1.25（升档线：跟随率≥80% + 丢失≤2 次；非会员 cap 恒 1.0，高速变体是会员权益） */
const SCHULTE_PAR_SEC = { 3: 45, 4: 90, 5: 150, 6: 240 }
const SPOTDIFF_PAR_SEC = 90
const TRACKING_PAR = { followRate: 80, losses: 2, fastSpeed: 1.25 }
export function trainingParams(doc, now = new Date()) {
  const member = isMemberDoc(doc, now)
  const a = doc.assessment
  let rec = 3
  let cap = 3
  if (a && a.done) {
    cap = (a.startSize ?? 5) >= 5 ? 5 : 4
    rec = cap
    if (member) cap = 6
  }
  const week = now.getTime() - 7 * 86400 * 1000
  const recentOf = (game) => (doc.training || []).filter((t) => t.game === game && t.done && Date.parse(t.ts || 0) >= week)
  const recent = recentOf('schulte')
  if (recent.length >= 3) {
    const best = Math.min(...recent.map((t) => t.metrics?.timeSec ?? Infinity))
    if (best <= (SCHULTE_PAR_SEC[rec] ?? Infinity)) rec = Math.min(rec + 1, cap)
  }
  // spotdiff：非会员 cap 恒 3；会员 cap 4，近绩达标升档
  let sdRec = 3
  const sdCap = member ? 4 : 3
  const sdRecent = recentOf('spotdiff')
  if (sdRecent.length >= 3 && member) {
    const okRun = sdRecent.some((t) => (t.metrics?.found ?? 0) >= 3 && (t.metrics?.mistakes ?? 9) <= 1 && (t.metrics?.timeSec ?? Infinity) <= SPOTDIFF_PAR_SEC)
    if (okRun) sdRec = sdCap
  }
  // tracking：非会员 cap 恒 1.0；会员 cap 1.25（高速变体），近绩达标升档
  let trRec = 1
  const trCap = member ? TRACKING_PAR.fastSpeed : 1
  const trRecent = recentOf('tracking')
  if (trRecent.length >= 3 && member) {
    const okRun = trRecent.some((t) => (t.metrics?.followRate ?? 0) >= TRACKING_PAR.followRate && (t.metrics?.losses ?? 99) <= TRACKING_PAR.losses)
    if (okRun) trRec = trCap
  }
  return {
    schulte: { recommendedSize: rec, capSize: cap },
    spotdiff: { recommendedDiffs: sdRec, capDiffs: sdCap },
    tracking: { recommendedSpeed: trRec, capSpeed: trCap },
    parSec: SCHULTE_PAR_SEC,
    spotParSec: SPOTDIFF_PAR_SEC,
    trackingPar: TRACKING_PAR
  }
}

/** v2.1 P1-01 画像驱动「下一课推荐」（推荐位数据源）：
    ① review——画像弱题型（buildProfile 同口径：尝试≥2 且错误率≥40%）映射到含该题型且已完课的课；
    ② continue——主线下一课（顺序解锁 + 会员门禁，与前端 lessonNodes 口径一致）；
    ③ celebrate——全部完课且无弱型。纯推导，无 PII。 */
export function nextLessonAdvice(doc, now = new Date()) {
  const profile = buildProfile(doc, now)
  const weakTypes = Object.entries(profile.types)
    .filter(([, s]) => s.weak && s.attempts >= 2)
    .sort((a, b) => a[1].accuracy - b[1].accuracy)
  const recs = doc.lessonRecords || {}
  const member = isMemberDoc(doc, now)
  const advice = []
  // ① 复习建议：弱题型 → 命中弱型最多的一节已完课（并列取完成时间较新者）
  if (weakTypes.length) {
    let best = null
    for (const [id, r] of Object.entries(recs)) {
      const lesson = lessonById(id)
      if (!lesson) continue
      const tset = new Set([lesson.introQ, ...lesson.practice, ...lesson.test].map((q) => q?.type).filter(Boolean))
      const hits = weakTypes.filter(([t]) => tset.has(t))
      if (!hits.length) continue
      const key = hits.length * 1e13 + Date.parse(r.completedAt || 0)
      if (!best || key > best.key) best = { key, lessonId: id, types: hits.map(([t, s]) => ({ type: t, accuracy: s.accuracy })) }
    }
    if (best) advice.push({ kind: 'review', lessonId: best.lessonId, types: best.types })
  }
  // ② 主线下一课：单元会员门禁 + 顺序解锁（前一课 stars≥1，与前端 lessonNodes 同口径）
  const lessons = LESSONS.slice().sort((a, b) => a.unit - b.unit || a.idx - b.idx)
  for (const l of lessons) {
    if (l.unit > 1 && !member) continue // 非会员不可见会员单元（儿童端不出现价格）
    if ((recs[l.id]?.stars ?? 0) >= 1) continue
    if (l.idx > 1) {
      const prev = lessons.find((x) => x.unit === l.unit && x.idx === l.idx - 1)
      if (prev && (recs[prev.id]?.stars ?? 0) < 1) continue // 前置未过 → 锁定跳过
    }
    advice.push({ kind: 'continue', lessonId: l.id })
    break
  }
  // ③ 全清且无建议 → 庆祝；否则无内容时返回空（前端不显示推荐位）
  const allDone = lessons.filter((l) => l.unit === 1 || member).every((l) => (recs[l.id]?.stars ?? 0) >= 1)
  if (!advice.length && allDone) advice.push({ kind: 'celebrate' })
  return { advice, builtAt: nowIso(now) }
}

/* ---- v1.12.0 客户端错误监控（M1 Sentry 脚手架）：全局 JS/Promise/Vue 错误上报留痕。
   PII 红线：白名单裁剪技术字段（kind/message/stack/route/version/where），手机号/姓名/账号标识一律不接收；
   频控：10 分钟窗口最多 10 条（429）；环形上限 30 条淘汰最旧。 ---- */
const CLIENT_ERR_WINDOW_MS = 10 * 60 * 1000
const CLIENT_ERR_MAX = 10
export function saveClientError(doc, p) {
  const nowT = Date.now()
  const keep = (doc.errLogs || []).filter((e) => nowT - Date.parse(e.ts || 0) < CLIENT_ERR_WINDOW_MS)
  if (keep.length >= CLIENT_ERR_MAX) { doc.errLogs = keep; return { ok: false, reason: 'rate_limited' } }
  doc.errLogs = keep
  doc.errLogs.push({
    ts: nowIso(),
    kind: String(p.kind || 'js').slice(0, 16),
    message: String(p.message || '').slice(0, 300),
    stack: String(p.stack || '').slice(0, 400),
    route: String(p.route || '').slice(0, 120),
    version: String(p.version || '').slice(0, 16),
    where: String(p.where || '').slice(0, 80)
  })
  if (doc.errLogs.length > 30) doc.errLogs.splice(0, doc.errLogs.length - 30)
  saveDb()
  return { ok: true }
}

/* ---- v2.1 P2 护栏执行记录：保护性拒绝（时段/上限/防刷）在服务端留痕，家长端「健康学习」页可查。
   无 PII（仅时间戳+类别+课/玩法 id）；每档案上限 50 条；常规产品门禁（免费额度/会员）不属拦截，不留痕。 ---- */
function logGuard(doc, kind, detail = {}) {
  if (!doc.guardLog) doc.guardLog = []
  doc.guardLog.push({ ts: nowIso(), kind, ...detail })
  if (doc.guardLog.length > 50) doc.guardLog.splice(0, doc.guardLog.length - 50)
  saveDb()
}

export function gradeLesson(doc, p, { replay = false, now = new Date() } = {}) {
  ensureDailyRoll(doc)
  const dup = dupCheck(doc, p.clientRunId)
  if (dup) return { ...dup, duplicated: true }

  if (typeof p.durationSec !== 'number' || p.durationSec < CONFIG.minLessonSec) {
    logGuard(doc, 'duration_too_short', { lessonId: p.lessonId })
    return { accepted: false, code: 'result_rejected', reason: 'duration_too_short' }
  }
  const lesson = lessonById(p.lessonId)
  if (!lesson) return { accepted: false, code: 'not_found', reason: 'lesson_not_found' }

  if (!replay) {
    const policy = checkTimePolicy(doc, now)
    if (policy) {
      logGuard(doc, policy.code, { lessonId: p.lessonId })
      return { accepted: false, ...policy }
    }
    const gate = checkLessonGate(doc, lesson, now)
    if (gate) return { accepted: false, ...gate }
  }

  const testTotal = lesson.test.length
  const practiceTotal = lesson.practice.length

  // v1.1.0 结算复核：存在本 run 的逐题留痕 → 统计以服务端判定为权威，忽略申报值；
  // 留痕不完整（网络丢失上报）→ 拒收，客户端可补传后重交。无留痕 → 走遗留申报路径（离线 outbox 补交兼容）。
  const run = doc.runLogs && doc.runLogs[p.clientRunId]
  let testCorrectRaw
  let hintsRaw
  if (run && run.lessonId === p.lessonId) {
    const rc = recomputeFromRunLog(run, lesson)
    if (!rc.complete) return { accepted: false, code: 'result_rejected', reason: 'run_log_incomplete' }
    testCorrectRaw = rc.testCorrect
    hintsRaw = rc.hints
  } else if (IS_PROD) {
    // 正式模式：无逐题留痕一律拒收——结算统计只能来自服务端独立判定，
    // 直接伪造结算 payload（不带 run-log）的脚本路径彻底封死。
    logGuard(doc, 'run_log_required', { lessonId: p.lessonId })
    return { accepted: false, code: 'result_rejected', reason: 'run_log_required' }
  } else {
    // 沙箱/开发：合理性校验（申报正确数必须在 [0, total] 且 total 与题库一致）；离线 outbox 补交走此路径
    if (p.testTotal !== testTotal || p.practiceTotal !== practiceTotal) {
      return { accepted: false, code: 'result_rejected', reason: 'payload_shape_mismatch' }
    }
    testCorrectRaw = p.testCorrect
    hintsRaw = p.hints
  }
  const testCorrect = Math.max(0, Math.min(testCorrectRaw, testTotal))
  const hints = Math.max(0, Number(hintsRaw) || 0)
  const testAcc = testTotal > 0 ? testCorrect / testTotal : 0

  let stars = 1
  if (testAcc >= CONFIG.starThresholds.twoStar) stars = 2
  if (testAcc >= CONFIG.starThresholds.threeStarAcc && hints === 0) stars = 3

  const warmupDone = replay ? !!(p.warmupDoneAtSubmit) : !!doc.daily.warmupDone
  const warmupBonus = warmupDone ? CONFIG.coins.warmupBonus : 1
  const coins = Math.round(CONFIG.coins.lessonByStars[stars] * warmupBonus)

  const old = doc.lessonRecords[p.lessonId]
  doc.lessonRecords[p.lessonId] = {
    stars: Math.max(old?.stars ?? 0, stars),
    accuracy: Math.max(old?.accuracy ?? 0, testAcc),
    hints,
    attempts: (old?.attempts ?? 0) + 1,
    completedAt: p.finishedAt || nowIso(now)
  }
  // 结算完成后释放 run-log（幂等由 dupCheck 保障；离线 outbox 补交走遗留申报路径不受影响）
  if (doc.runLogs && doc.runLogs[p.clientRunId]) delete doc.runLogs[p.clientRunId]
  if (!replay) {
    doc.daily.lessonsDone += 1
    doc.daily.usedSec += Math.round(p.durationSec)
  }
  const ledgerId = addLedger(doc, coins, `课程结算 ${p.lessonId} ${stars}星${warmupBonus > 1 ? '（专注加成）' : ''}`)
  const newBadges = grantBadges(doc)
  doc.version += 1
  saveDb()

  const res = {
    accepted: true, stars, coins,
    warmupBonus: warmupBonus > 1,
    rewards: [{ rewardId: `coin_${stars}star`, amount: coins, ledgerId }],
    newBadges,
    // 服务端合并后的记录（客户端直接采信，避免双端合并规则漂移）
    record: doc.lessonRecords[p.lessonId],
    profileVersion: doc.version,
    serverTime: nowIso(now),
    queued: false
  }
  dupMark(doc, p.clientRunId, res)
  return res
}

/* ---- 训练门禁（免费额度 + 每日上限 + 高级变体会员专属） ---- */
export function checkTrainGate(doc, p, now = new Date()) {
  const member = isMemberDoc(doc, now)
  const hardVariant = (p.game === 'schulte' && Number(p.size) >= 6) || p.mode === 'lissajous-hard'
  if (hardVariant && !member) return { code: 'member_required', reason: 'advanced_variant_member_only' }
  if (!member && doc.daily.trainsDone >= CONFIG.freeTier.trainsPerDay) {
    return { code: 'free_quota', reason: 'daily_free_train_used' }
  }
  const cap = CONFIG.caps[p.game]
  if (cap != null && (doc.daily.trainCount[p.game] || 0) >= cap) {
    return { code: 'daily_cap', reason: `game_cap_reached_${p.game}` }
  }
  return null
}

/* ---- 训练结算（镜像 api.ts submitTrainInternal） ---- */
export function gradeTraining(doc, p, { replay = false, now = new Date() } = {}) {
  const dup = dupCheck(doc, p.clientRunId)
  if (dup) return { ...dup, duplicated: true }
  ensureDailyRoll(doc)

  if (!replay) {
    const policy = checkTimePolicy(doc, now)
    if (policy) {
      logGuard(doc, policy.code, { game: p.game })
      return { accepted: false, ...policy }
    }
    const gate = checkTrainGate(doc, p, now)
    if (gate) return { accepted: false, ...gate }
  }

  doc.training.push({
    id: uid(), game: p.game, ts: p.ts || nowIso(now), size: p.size, mode: p.mode || '',
    warmup: !!p.warmup, assessment: !!p.assessment, done: !!p.done, metrics: p.metrics || {}
  })
  if (doc.training.length > 500) doc.training.splice(0, doc.training.length - 500)

  const res = { accepted: !!p.done, coins: 0, newBadges: [], profileVersion: doc.version, serverTime: nowIso(now), queued: false }
  if (p.done) {
    if (!replay) {
      doc.daily.trainsDone += 1
      doc.daily.trainCount[p.game] = (doc.daily.trainCount[p.game] || 0) + 1
      if (!doc.daily.gamesPlayedToday.includes(p.game)) doc.daily.gamesPlayedToday.push(p.game)
      if (p.warmup) doc.daily.warmupDone = true
      if (!p.assessment && !doc.daily.firstTrainGranted[p.game]) {
        doc.daily.firstTrainGranted[p.game] = true
        res.coins = CONFIG.coins.trainFirstOfDay
        addLedger(doc, res.coins, `专注训练当日首局（${p.game}）`)
      }
    }
    // 镜像客户端语义：补交（replay）不触碰当日计数，但仍做徽章裁决（累积状态可能新达标）
    res.newBadges = grantBadges(doc)
    res.record = doc.training[doc.training.length - 1]
  }
  doc.version += 1
  saveDb()
  dupMark(doc, p.clientRunId, res)
  return res
}

/* ---- 基线测评登记（fb_assessment 徽章依赖） ---- */
export function enrollAssessment(doc, assessment) {
  doc.assessment = { done: true, startSize: assessment?.startSize ?? 5, startMode: assessment?.startMode ?? '', metrics: assessment?.metrics || {}, doneAt: nowIso() }
  doc.version += 1
  saveDb()
  return { ok: true, newBadges: grantBadges(doc) }
}

/* ---- 监护密码（家长门服务端裁决；PRD §3.1 儿童端零绕过红线） ----
   scrypt 加盐哈希存储；连续错 5 次锁 10 分钟；正式构建不提供任何本地旁路。 */
/** v1.11.0 账号档案（登录恢复）：存监护人脱敏信息 + 儿童档案，供换设备登录恢复。
    合规（数据最小化）：只收脱敏/派生字段（姓+**、证件后 4 位、昵称/年龄段），绝不接收或存储明文姓名/证件号；
    字段逐一白名单裁剪，多余键丢弃；「数据与隐私中心」删除请求会连带清除（replay/删除 SLA 同口径）。 */
export function saveAccountProfile(doc, p) {
  if (!p || (!p.guardian && !p.child)) return { ok: false, reason: 'nothing_to_save' }
  if (p.guardian && typeof p.guardian === 'object') {
    const g = p.guardian
    const nameMasked = String(g.nameMasked || '').slice(0, 8)
    if (!nameMasked) return { ok: false, reason: 'name_masked_required' }
    doc.guardian = {
      nameMasked,
      idMasked: String(g.idMasked || '').slice(0, 20),
      consent: {
        privacyVer: String(g.consent?.privacyVer || ''),
        childVer: String(g.consent?.childVer || ''),
        signedAt: String(g.consent?.signedAt || nowIso())
      }
    }
  }
  if (p.child && typeof p.child === 'object') {
    const c = p.child
    const nickname = String(c.nickname || '').slice(0, 12)
    if (!nickname) return { ok: false, reason: 'nickname_required' }
    doc.child = {
      nickname,
      ageBand: String(c.ageBand || '').slice(0, 8),
      gender: String(c.gender || '').slice(0, 4),
      createdAt: String(c.createdAt || nowIso())
    }
  }
  doc.version += 1
  saveDb()
  return { ok: true }
}

export function setGuardianPin(doc, pinRaw) {
  const pin = String(pinRaw || '')
  if (!/^\d{4,6}$/.test(pin)) return { ok: false, reason: 'invalid_pin' }
  if (doc.pin) return { ok: false, reason: 'pin_already_set' }
  const { salt, hash } = hashSecret(pin)
  doc.pin = { salt, hash, fails: 0, lockedUntil: 0, updatedAt: nowIso() }
  doc.version += 1
  saveDb()
  return { ok: true }
}
export function verifyGuardianPin(doc, pinRaw) {
  if (!doc.pin) return { ok: false, reason: 'pin_not_set' }
  if (doc.pin.lockedUntil && Date.now() < doc.pin.lockedUntil) {
    return { ok: false, reason: 'locked', retryInSec: Math.ceil((doc.pin.lockedUntil - Date.now()) / 1000) }
  }
  if (!verifySecret(String(pinRaw || ''), doc.pin.salt, doc.pin.hash)) {
    doc.pin.fails = (doc.pin.fails || 0) + 1
    if (doc.pin.fails >= 5) { doc.pin.lockedUntil = Date.now() + 10 * 60 * 1000; doc.pin.fails = 0 }
    saveDb()
    return { ok: false, reason: 'bad_pin' }
  }
  doc.pin.fails = 0
  doc.pin.lockedUntil = 0
  saveDb()
  return { ok: true }
}

/* ---- 会员购买 ----
   沙箱模式：模拟支付；正式模式：拒绝发放（payment_not_configured），
   接入真实支付（IAP/渠道回执服务端验签）后才可开通——绝不卖假会员。 */
export function purchase(doc, planId) {
  if (IS_PROD) return { ok: false, reason: 'payment_not_configured' }
  const days = CONFIG.planDays[planId]
  if (!days) return { ok: false, reason: 'unknown_plan' }
  const base = isMemberDoc(doc) ? new Date(doc.membership.expiresAt) : new Date()
  base.setDate(base.getDate() + days)
  doc.membership = { plan: planId, expiresAt: base.toISOString(), autoRenew: true }
  const order = { id: uid(), plan: CONFIG.planNames[planId], amount: CONFIG.prices[planId], ts: nowIso(), status: '支付成功（服务端模拟）' }
  doc.orders.unshift(order)
  if (doc.orders.length > 50) doc.orders.pop()
  doc.version += 1
  saveDb()
  return { ok: true, membership: doc.membership, order }
}

/* ---- 解锁码兑换（服务端唯一权威：每码每档案限用一次，时长叠加） ----
   码源 = 沙箱内置演示码 + 运营签发码（data/codes.json，scripts/gen-codes.mjs 生成）。
   正式环境只有运营码；每码全局可核销次数由 usesLeft 控制（默认 1 次/档案，运营可配多档案）。 */
export function normalizeCode(raw) {
  return String(raw || '').replace(/[^a-zA-Z0-9]/g, '').toUpperCase()
}
function loadOpCodes() {
  try {
    return JSON.parse(fs.readFileSync(path.join(__dirname, 'data', 'codes.json'), 'utf8'))
  } catch { return [] }
}
export function redeemCode(doc, codeRaw) {
  const code = normalizeCode(codeRaw)
  if (!code) return { ok: false, reason: 'empty' }
  // 码面与输入必须经同一归一化函数比较（宽容匹配：忽略分隔符/大小写）
  const def = [...CONFIG.redeemCodes, ...loadOpCodes()]
    .filter((c) => !c.revoked)
    .find((c) => normalizeCode(c.code) === code)
  if (!def) return { ok: false, reason: 'invalid' }
  if (doc.redeemedCodes.includes(code)) return { ok: false, reason: 'used' }
  const wasMember = isMemberDoc(doc)
  const base = wasMember ? new Date(doc.membership.expiresAt) : new Date()
  base.setDate(base.getDate() + def.days)
  doc.redeemedCodes.push(code)
  doc.membership = {
    plan: wasMember ? doc.membership.plan : `redeem-${def.days}d`,
    expiresAt: base.toISOString(),
    autoRenew: wasMember ? doc.membership.autoRenew : false
  }
  const order = { id: uid(), plan: `解锁码兑换 +${def.days} 天`, amount: 0, ts: nowIso(), status: '兑换成功' }
  doc.orders.unshift(order)
  if (doc.orders.length > 50) doc.orders.pop()
  doc.version += 1
  saveDb()
  return { ok: true, days: def.days, membership: doc.membership, order }
}

export function cancelRenew(doc) {
  if (doc.membership) doc.membership.autoRenew = false
  doc.version += 1
  saveDb()
  return { ok: true, membership: doc.membership }
}

/* ---- 商店兑换（乐智币，服务端余额权威） ---- */
export function shopRedeem(doc, { skuId, claimKey }) {
  const dup = dupCheck(doc, claimKey)
  if (dup) return { ...dup, duplicated: true }
  const sku = SKUS.find((s) => s.id === skuId)
  if (!sku) return { accepted: false, code: 'not_found' }
  if (doc.coins < sku.price) return { accepted: false, code: 'insufficient_coins' }
  if (skuId !== 'sk_orchard' && doc.owned.includes(skuId)) return { accepted: false, code: 'already_owned' }
  const ledgerId = addLedger(doc, -sku.price, `商店兑换：${sku.name}`)
  if (skuId !== 'sk_orchard') doc.owned.push(skuId)
  doc.version += 1
  saveDb()
  const res = { accepted: true, ledgerId, profileVersion: doc.version }
  dupMark(doc, claimKey, res)
  return res
}

/* ---- 管控设置（PRD P05：变更留痕 + 125% 上限保护 + 参数校验） ---- */
const TIME_RE = /^\d{2}:\d{2}$/
export function putControls(doc, raw) {
  if (!raw || typeof raw !== 'object') return { ok: false, reason: 'invalid_body' }
  const c = doc.controls
  const next = { ...c }
  const ceil = { session: Math.round(CONFIG.safety.sessionDefaultMin * CONFIG.safety.ceilingFactor), daily: Math.round(CONFIG.safety.dailyDefaultMin * CONFIG.safety.ceilingFactor) }
  const num = (v, lo, hi) => (typeof v === 'number' && isFinite(v) ? Math.max(lo, Math.min(hi, Math.round(v))) : null)
  const changes = []
  const set = (key, val) => {
    if (val !== null && next[key] !== val) { changes.push({ ts: nowIso(), key, from: next[key], to: val }); next[key] = val }
  }
  set('sessionLimitMin', num(raw.sessionLimitMin, 5, ceil.session))
  set('dailyLimitMin', num(raw.dailyLimitMin, 5, ceil.daily))
  set('eyeCareMin', num(raw.eyeCareMin, 5, 120))
  set('curfewEnabled', typeof raw.curfewEnabled === 'boolean' ? raw.curfewEnabled : null)
  if (typeof raw.curfewStart === 'string' && TIME_RE.test(raw.curfewStart)) set('curfewStart', raw.curfewStart)
  if (typeof raw.curfewEnd === 'string' && TIME_RE.test(raw.curfewEnd)) set('curfewEnd', raw.curfewEnd)
  set('autoUpgrade', typeof raw.autoUpgrade === 'boolean' ? raw.autoUpgrade : null)
  if (Array.isArray(raw.weeklyDays)) {
    const wd = [...new Set(raw.weeklyDays.filter((d) => Number.isInteger(d) && d >= 0 && d <= 6))].sort()
    if (wd.length) set('weeklyDays', wd)
  }
  set('demoMode', !IS_PROD && typeof raw.demoMode === 'boolean' ? raw.demoMode : null) // v1.3.0：正式环境不可切换
  doc.controls = next
  doc.controlLog = doc.controlLog || []
  doc.controlLog.push(...changes)
  if (doc.controlLog.length > 50) doc.controlLog.splice(0, doc.controlLog.length - 50)
  doc.version += 1
  saveDb()
  return { ok: true, controls: doc.controls, changes }
}

/* ---- 埋点接收（无 PII；每档案上限 1000 条环形） ---- */
export function pushEvents(doc, events) {
  if (!Array.isArray(events)) return { ok: false, reason: 'invalid_body' }
  let n = 0
  for (const e of events.slice(0, 200)) {
    if (!e || typeof e.event !== 'string' || e.event.length > 64) continue
    doc.events.push({ ts: typeof e.ts === 'string' ? e.ts : nowIso(), event: e.event, props: e.props && typeof e.props === 'object' ? e.props : {} })
    n += 1
  }
  if (doc.events.length > 1000) doc.events.splice(0, doc.events.length - 1000)
  saveDb()
  return { ok: true, received: n }
}

/* ---- 家长周报（镜像 logic.ts buildReport；模板化文案，禁功效承诺） ---- */
function rangeBestServer(doc, dates, shiftWeeks) {
  const shifted = dates.map((d) => {
    const dt = new Date(d + 'T00:00:00')
    dt.setDate(dt.getDate() - shiftWeeks * 7)
    return todayStr(dt)
  })
  const list = doc.training.filter((t) => t.game === 'schulte' && t.done && shifted.includes(t.ts.slice(0, 10)))
  return list.length ? Math.min(...list.map((t) => t.metrics.timeSec ?? 9999)) : null
}

function schulteTrendServer(doc, days = 7) {
  const out = []
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date()
    d.setDate(d.getDate() - i)
    const ds = todayStr(d)
    const list = doc.training.filter((t) => t.game === 'schulte' && t.done && t.ts.slice(0, 10) === ds)
    out.push({ date: ds, best: list.length ? Math.min(...list.map((t) => t.metrics.timeSec ?? 9999)) : null })
  }
  return out
}

export function buildReportServer(doc, weekOffset = 0, now = new Date(), range = 'week') {
  ensureDailyRoll(doc)
  const dates = []
  if (range === 'month') {
    // v1.3.0 月粒度：当月（weekOffset 复用为月偏移）自然月全量日期
    const first = new Date(now.getFullYear(), now.getMonth() - weekOffset, 1)
    const daysInMonth = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate()
    for (let i = 0; i < daysInMonth; i++) {
      const d = new Date(first)
      d.setDate(first.getDate() + i)
      dates.push(todayStr(d))
    }
  } else {
    const dow = (now.getDay() + 6) % 7
    const monday = new Date(now)
    monday.setDate(now.getDate() - dow - weekOffset * 7)
    for (let i = 0; i < 7; i++) {
      const d = new Date(monday)
      d.setDate(monday.getDate() + i)
      dates.push(todayStr(d))
    }
  }
  const inRange = (ts) => dates.includes(ts.slice(0, 10))

  const dayAct = {}
  for (const h of doc.history) dayAct[h.date] = { lessons: h.lessons, trains: h.trains, sec: h.usedSec }
  dayAct[doc.daily.date] = { lessons: doc.daily.lessonsDone, trains: doc.daily.trainsDone, sec: doc.daily.usedSec }

  let studyDays = 0, totalMin = 0, lessonsDone = 0, trainsDone = 0
  for (const ds of dates) {
    const a = dayAct[ds]
    if (!a) continue
    if (a.lessons + a.trains > 0) studyDays += 1
    totalMin += Math.round(a.sec / 60)
    lessonsDone += a.lessons
    trainsDone += a.trains
  }

  let starsTotal = 0
  for (const id of Object.keys(doc.lessonRecords)) {
    if (inRange(doc.lessonRecords[id].completedAt)) starsTotal += doc.lessonRecords[id].stars
  }

  const member = isMemberDoc(doc, now)
  const unitMastery = UNITS.map((u) => {
    const open = u.unit === 1 || member
    const ls = LESSONS.filter((l) => l.unit === u.unit)
    const starSum = open ? ls.reduce((s, l) => s + (doc.lessonRecords[l.id]?.stars ?? 0), 0) : 0
    return { unit: u.unit, title: u.title, pct: open ? Math.round((starSum / (ls.length * 3)) * 100) : 0, open }
  })
  const weakKps = LESSONS
    .filter((l) => (l.unit === 1 || member) && (doc.lessonRecords[l.id]?.stars ?? 0) > 0 && (doc.lessonRecords[l.id]?.accuracy ?? 1) < 0.8)
    .map((l) => l.kp)

  const trains = doc.training.filter((t) => t.done && inRange(t.ts))
  const schultes = trains.filter((t) => t.game === 'schulte')
  const focusAvgSec = schultes.length ? Math.round(schultes.reduce((s, t) => s + (t.metrics.timeSec ?? 0), 0) / schultes.length) : null
  const trackings = trains.filter((t) => t.game === 'tracking')
  const lossAvg = trackings.length ? Math.round((trackings.reduce((s, t) => s + (t.metrics.losses ?? 0), 0) / trackings.length) * 10) / 10 : null

  const bestThisWeek = rangeBestServer(doc, dates, 0)
  const bestPrevWeek = rangeBestServer(doc, dates, 1)

  const parts = [`本周学习 ${studyDays} 天，共 ${totalMin} 分钟`]
  if (lessonsDone > 0) parts.push(`完成课程 ${lessonsDone} 节`)
  if (trainsDone > 0) parts.push(`专注训练 ${trainsDone} 次`)
  if (bestThisWeek != null && bestPrevWeek != null && bestThisWeek < bestPrevWeek) {
    parts.push(`舒尔特最佳用时比上一周期快了 ${Math.round((bestPrevWeek - bestThisWeek) * 10) / 10} 秒`)
  } else if (bestThisWeek != null) {
    parts.push(`舒尔特最佳用时 ${Math.round(bestThisWeek)} 秒，坚持练习会看到更多进步`)
  }
  const message = parts.join('、') + '。（仅描述客观趋势，不构成任何能力评估结论）'

  const suggestions = []
  if (weakKps.length) suggestions.push(`「${weakKps[0]}」相关内容可再巩固，App 会自动安排降档练习`)
  if (studyDays < (doc.controls.weeklyDays || []).length) suggestions.push('试着固定每天放学后学习 15–20 分钟，规律节奏更养专注')
  if (focusAvgSec != null && focusAvgSec < 60) suggestions.push('状态不错，可以尝试更大的方格或限时挑战')
  if (!suggestions.length) suggestions.push('保持当前节奏，下周试着完成单元挑战课')

  /* ---- v1.3.0 P3 专注力报告 2.0（全部增补字段，向后兼容；口径=仅与自身历史对比） ---- */
  // ① 知识点掌握地图：复用 P1 能力画像（三态 + 趋势），规则可解释、不构成评估结论
  const profile = buildProfile(doc, now)
  const mastery = [...Object.values(profile.dims), ...(profile.attention ? [profile.attention] : [])]
    .map((d) => ({
      dim: d.dim, label: d.label, mastery: d.mastery, ability: d.ability,
      trend: d.trend ?? 0, lessons: d.lessons ?? 0, sessions: d.sessions ?? 0
    }))
  // ② 近 14 天专注曲线明细：时长/最佳用时/错误数/分心数/跟丢数（源自孩子本人训练记录）
  const focusDaily = []
  for (let i = 13; i >= 0; i--) {
    const d = new Date(now)
    d.setDate(d.getDate() - i)
    const ds = todayStr(d)
    const tr = doc.training.filter((t) => t.done && String(t.ts).slice(0, 10) === ds)
    const sch = tr.filter((t) => t.game === 'schulte')
    focusDaily.push({
      date: ds, trains: tr.length,
      min: Math.round(tr.reduce((s, t) => s + (t.metrics?.timeSec ?? 0), 0) / 60),
      best: sch.length ? Math.min(...sch.map((t) => t.metrics?.timeSec ?? 9999)) : null,
      errors: sch.reduce((s, t) => s + (t.metrics?.errors ?? 0), 0)
        + tr.filter((t) => t.game === 'spotdiff').reduce((s, t) => s + (t.metrics?.mistakes ?? 0), 0),
      distractions: sch.reduce((s, t) => s + (t.metrics?.distractions ?? 0), 0),
      losses: tr.filter((t) => t.game === 'tracking').reduce((s, t) => s + (t.metrics?.losses ?? 0), 0)
    })
  }
  const fSum = (k, arr) => arr.reduce((s, t) => s + (t[k] ?? 0), 0)
  const focusCompare = {
    recent: { errors: fSum('errors', focusDaily.slice(7)), distractions: fSum('distractions', focusDaily.slice(7)) },
    prev: { errors: fSum('errors', focusDaily.slice(0, 7)), distractions: fSum('distractions', focusDaily.slice(0, 7)) }
  }
  // ③ 坚持度：连续学习天数（当日无学习则从昨天起算）+ 历史最长 + 每日小目标达成（正向框架）
  const activeDates = new Set()
  for (const h of doc.history) if (h.lessons + h.trains > 0) activeDates.add(h.date)
  for (const t of doc.training) if (t.done) activeDates.add(String(t.ts).slice(0, 10))
  for (const id of Object.keys(doc.lessonRecords)) activeDates.add(String(doc.lessonRecords[id].completedAt || '').slice(0, 10))
  if (doc.daily.lessonsDone + doc.daily.trainsDone > 0) activeDates.add(doc.daily.date)
  const dayBefore = (ds) => { const d = new Date(ds + 'T00:00:00'); d.setDate(d.getDate() - 1); return todayStr(d) }
  const today = todayStr(now)
  let cursor = activeDates.has(today) ? today : dayBefore(today)
  let streak = 0
  while (activeDates.has(cursor)) { streak += 1; cursor = dayBefore(cursor) }
  let bestStreak = 0, run = 0, prevDs = null
  for (const ds of [...activeDates].sort()) {
    run = prevDs && dayBefore(ds) === prevDs ? run + 1 : 1
    if (run > bestStreak) bestStreak = run
    prevDs = ds
  }
  const goalMin = 15
  const daysGoalMet7 = dates.slice(-7).filter((ds) => dayAct[ds] && dayAct[ds].sec >= goalMin * 60).length

  return {
    rangeLabel: range === 'month' ? `${dates[0].slice(0, 7)} 月` : `${dates[0].slice(5)} ~ ${dates[6].slice(5)}`,
    range,
    studyDays, totalMin, lessonsDone, starsTotal, trainsDone,
    unitMastery, weakKps,
    trend: schulteTrendServer(doc, 7),
    bestThisWeek, bestPrevWeek, focusAvgSec, lossAvg,
    message, suggestions,
    mastery, focusDaily, focusCompare,
    streak: { current: streak, best: bestStreak, daysGoalMet7, goalMin }
  }
}

/* ---- 状态装配（GET /api/state 响应；剔除内部字段） ---- */
export function assembleState(doc) {
  ensureDailyRoll(doc)
  return {
    phone: doc.phone,
    version: doc.version,
    coins: doc.coins,
    lessonRecords: doc.lessonRecords,
    training: doc.training,
    badges: doc.badges,
    owned: doc.owned,
    membership: doc.membership,
    orders: doc.orders,
    redeemedCodes: doc.redeemedCodes,
    controls: doc.controls,
    controlLog: doc.controlLog || [],
    guardLog: doc.guardLog || [],
    daily: doc.daily,
    history: doc.history,
    assessment: doc.assessment,
    ledger: doc.ledger,
    guardian: doc.guardian,
    child: doc.child,
    serverTime: nowIso(),
    configVersion: CONFIG.configVersion
  }
}