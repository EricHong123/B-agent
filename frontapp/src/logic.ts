import { store, todayStr, dayIndex, nowIso, addLedger } from './store'
import { LESSONS } from './data/lessons'
import { BADGES } from './data/badges'
import { CONFIG } from './data/config'
import { track, EV } from './track'

export function recommendGame(): string {
  return Math.abs(dayIndex()) % 2 === 0 ? 'schulte' : 'spotdiff'
}

/** 会员有效性（PRD §6.3）：membership 存在且未过期。U2/U3 内容、不限量、高级变体都以此 gating */
export function isMember(): boolean {
  const m = store.membership
  return !!m && new Date(m.expiresAt).getTime() > Date.now()
}

export interface LessonNode { id: string; unit: number; idx: number; title: string; kp: string; locked: boolean; stars: number }

// 解锁规则（PRD C02 规则1 + §6.3 商业化）：
// - 单元门禁：U2/U3 = 会员专属（单元级，由 Map/路由守卫处理，这里只管单元内进度锁）
// - 单元内顺序解锁：前一课 ≥1 星
export function lessonNodes(): LessonNode[] {
  const nodes: LessonNode[] = []
  for (const l of LESSONS) {
    const rec = store.lessonRecords[l.id]
    const stars = rec ? rec.stars : 0
    let locked = false
    if (l.idx > 1) {
      const prev = LESSONS.find((x) => x.unit === l.unit && x.idx === l.idx - 1)
      if (prev) locked = (store.lessonRecords[prev.id]?.stars ?? 0) < 1
    }
    nodes.push({ id: l.id, unit: l.unit, idx: l.idx, title: l.title, kp: l.kp, locked, stars })
  }
  return nodes
}

export function nextLessonId(): string {
  // 免费用户只在 U1 内推荐；会员解锁后按单元顺序推进（U1 完成 → U2 → U3）
  const nodes = lessonNodes().filter((n) => n.unit === 1 || isMember())
  const next = nodes.find((n) => !n.locked && (store.lessonRecords[n.id]?.stars ?? 0) === 0)
  return next ? next.id : nodes[nodes.length - 1].id
}

export function bestSchulteTimeSec(size?: number): number | null {
  const list = store.training.filter(
    (t) => t.game === 'schulte' && t.done && !t.assessment && (!size || t.size === size)
  )
  if (!list.length) return null
  return Math.min(...list.map((t) => t.metrics.timeSec ?? 9999))
}

export function schulteTrend(days = 7): { date: string; best: number | null }[] {
  const out: { date: string; best: number | null }[] = []
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date()
    d.setDate(d.getDate() - i)
    const ds = todayStr(d)
    const list = store.training.filter((t) => t.game === 'schulte' && t.done && t.ts.slice(0, 10) === ds)
    out.push({ date: ds, best: list.length ? Math.min(...list.map((t) => t.metrics.timeSec ?? 9999)) : null })
  }
  return out
}

export function streakDays(): number {
  const active = new Set<string>()
  for (const t of store.training) active.add(t.ts.slice(0, 10))
  for (const id of Object.keys(store.lessonRecords)) active.add(store.lessonRecords[id].completedAt.slice(0, 10))
  for (const h of store.history) if (h.lessons + h.trains > 0) active.add(h.date)
  if (store.daily.lessonsDone + store.daily.trainsDone > 0) active.add(store.daily.date)
  let streak = 0
  const d = new Date()
  for (;;) {
    const ds = todayStr(d)
    if (active.has(ds)) {
      streak += 1
      d.setDate(d.getDate() - 1)
    } else break
  }
  return streak
}

// ---- 徽章（PRD §6.4）：条件配置化，服务端（mock）裁决发放 ----
export function evaluateBadges(): string[] {
  const got: string[] = []
  const recs = store.lessonRecords
  const u1 = LESSONS.filter((l) => l.unit === 1)
  const nonAssess = store.training.filter((t) => !t.assessment && t.done)
  for (const b of BADGES) {
    if (store.badges[b.id]) continue
    let ok = false
    switch (b.id) {
      case 'kb_first_lesson': ok = Object.keys(recs).length >= 1; break
      case 'kb_u1_clear': ok = u1.every((l) => (recs[l.id]?.stars ?? 0) >= 1); break
      case 'kb_u1_3star': ok = u1.every((l) => (recs[l.id]?.stars ?? 0) >= 3); break
      case 'kb_unit_challenge': ok = (recs['u1l6']?.stars ?? 0) >= 1; break
      case 'kb_no_hint': ok = Object.values(recs).some((r) => r.hints === 0 && r.stars === 3); break
      case 'kb_streak5': ok = streakDays() >= 5; break
      case 'fb_assessment': ok = !!store.assessment && store.assessment.done; break
      case 'fb_first_55': ok = store.training.some((t) => t.game === 'schulte' && t.done && t.size >= 5); break
      case 'fb_train10': ok = nonAssess.length >= 10; break
      case 'fb_train30': ok = nonAssess.length >= 30; break
      case 'fb_dual_game': ok = store.daily.gamesPlayedToday.length >= 2; break
      case 'fb_zero_hint_spot':
        ok = store.training.some((t) => t.game === 'spotdiff' && t.done && (t.metrics.hints ?? 9) === 0 && (t.metrics.found ?? 0) >= 3)
        break
    }
    if (ok) got.push(b.id)
  }
  return got
}

export function applyBadges(_kind: string, _payload: any): { id: string; name: string; series: string; emoji: string }[] {
  const newly = evaluateBadges()
  const out: { id: string; name: string; series: string; emoji: string }[] = []
  for (const id of newly) {
    store.badges[id] = nowIso()
    const def = BADGES.find((b) => b.id === id)
    addLedger(CONFIG.coins.badge, `徽章解锁：${def ? def.name : id}`)
    track(EV.badgeUnlock, { id, series: def ? def.series : 'unknown' })
    if (def) out.push({ id: def.id, name: def.name, series: def.series, emoji: def.emoji })
  }
  return out
}

// ---- 家长周报（PRD P04）：模板化文案，禁功效承诺（调研 §2.3 红线） ----
export interface WeekStats {
  rangeLabel: string
  studyDays: number
  totalMin: number
  lessonsDone: number
  starsTotal: number
  trainsDone: number
  unitMastery: { unit: number; title: string; pct: number; open: boolean }[]
  weakKps: string[]
  trend: { date: string; best: number | null }[]
  bestThisWeek: number | null
  bestPrevWeek: number | null
  focusAvgSec: number | null
  lossAvg: number | null
  message: string
  suggestions: string[]
}

function rangeBest(dates: string[], shiftWeeks: number): number | null {
  const shifted = dates.map((d) => {
    const dt = new Date(d + 'T00:00:00')
    dt.setDate(dt.getDate() - shiftWeeks * 7)
    return todayStr(dt)
  })
  const list = store.training.filter((t) => t.game === 'schulte' && t.done && shifted.includes(t.ts.slice(0, 10)))
  return list.length ? Math.min(...list.map((t) => t.metrics.timeSec ?? 9999)) : null
}

export function buildReport(weekOffset = 0): WeekStats {
  const now = new Date()
  const dow = (now.getDay() + 6) % 7 // Monday = 0
  const monday = new Date(now)
  monday.setDate(now.getDate() - dow - weekOffset * 7)
  const dates: string[] = []
  for (let i = 0; i < 7; i++) {
    const d = new Date(monday)
    d.setDate(monday.getDate() + i)
    dates.push(todayStr(d))
  }
  const inRange = (ts: string) => dates.includes(ts.slice(0, 10))

  const dayAct: Record<string, { lessons: number; trains: number; sec: number }> = {}
  for (const h of store.history) dayAct[h.date] = { lessons: h.lessons, trains: h.trains, sec: h.usedSec }
  dayAct[store.daily.date] = { lessons: store.daily.lessonsDone, trains: store.daily.trainsDone, sec: store.daily.usedSec }

  let studyDays = 0
  let totalMin = 0
  let lessonsDone = 0
  let trainsDone = 0
  for (const ds of dates) {
    const a = dayAct[ds]
    if (!a) continue
    if (a.lessons + a.trains > 0) studyDays += 1
    totalMin += Math.round(a.sec / 60)
    lessonsDone += a.lessons
    trainsDone += a.trains
  }

  let starsTotal = 0
  for (const id of Object.keys(store.lessonRecords)) {
    if (inRange(store.lessonRecords[id].completedAt)) starsTotal += store.lessonRecords[id].stars
  }

  const member = isMember()
  const unitMastery = [
    { unit: 1, title: '数感与运算' },
    { unit: 2, title: '图形与空间' },
    { unit: 3, title: '逻辑与推理' }
  ].map((u) => {
    const open = u.unit === 1 || member
    const ls = LESSONS.filter((l) => l.unit === u.unit)
    const starSum = open ? ls.reduce((s, l) => s + (store.lessonRecords[l.id]?.stars ?? 0), 0) : 0
    return { unit: u.unit, title: u.title, pct: open ? Math.round((starSum / (ls.length * 3)) * 100) : 0, open }
  })
  const weakKps = LESSONS
    .filter((l) => (l.unit === 1 || member) && (store.lessonRecords[l.id]?.stars ?? 0) > 0 && (store.lessonRecords[l.id]?.accuracy ?? 1) < 0.8)
    .map((l) => l.kp)

  const trains = store.training.filter((t) => t.done && inRange(t.ts))
  const schultes = trains.filter((t) => t.game === 'schulte')
  const focusAvgSec = schultes.length
    ? Math.round(schultes.reduce((s, t) => s + (t.metrics.timeSec ?? 0), 0) / schultes.length)
    : null
  const trackings = trains.filter((t) => t.game === 'tracking')
  const lossAvg = trackings.length
    ? Math.round((trackings.reduce((s, t) => s + (t.metrics.losses ?? 0), 0) / trackings.length) * 10) / 10
    : null

  const bestThisWeek = rangeBest(dates, 0)
  const bestPrevWeek = rangeBest(dates, 1)

  const parts: string[] = [`本周学习 ${studyDays} 天，共 ${totalMin} 分钟`]
  if (lessonsDone > 0) parts.push(`完成课程 ${lessonsDone} 节`)
  if (trainsDone > 0) parts.push(`专注训练 ${trainsDone} 次`)
  if (bestThisWeek != null && bestPrevWeek != null && bestThisWeek < bestPrevWeek) {
    parts.push(`舒尔特最佳用时比上一周期快了 ${Math.round((bestPrevWeek - bestThisWeek) * 10) / 10} 秒`)
  } else if (bestThisWeek != null) {
    parts.push(`舒尔特最佳用时 ${Math.round(bestThisWeek)} 秒，坚持练习会看到更多进步`)
  }
  const message = parts.join('、') + '。（仅描述客观趋势，不构成任何能力评估结论）'

  const suggestions: string[] = []
  if (weakKps.length) suggestions.push(`「${weakKps[0]}」相关内容可再巩固，App 会自动安排降档练习`)
  if (studyDays < store.controls.weeklyDays.length) suggestions.push('试着固定每天放学后学习 15–20 分钟，规律节奏更养专注')
  if (focusAvgSec != null && focusAvgSec < 60) suggestions.push('状态不错，可以尝试更大的方格或限时挑战')
  if (!suggestions.length) suggestions.push('保持当前节奏，下周试着完成单元挑战课')

  return {
    rangeLabel: `${dates[0].slice(5)} ~ ${dates[6].slice(5)}`,
    studyDays, totalMin, lessonsDone, starsTotal, trainsDone,
    unitMastery, weakKps,
    trend: schulteTrend(7),
    bestThisWeek, bestPrevWeek, focusAvgSec, lossAvg,
    message, suggestions
  }
}
