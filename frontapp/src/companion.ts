// v2.1 P4-01 学习伙伴「乐乐」（小狐狸）：成长值全部来自学习行为白名单的纯推导。
// 红线（代码评审项）：
//   ① 绝不绑定使用时长/屏幕时间——XP_RULES 中不存在任何时间类条目；
//   ② 无购买成长值/属性/进化的任何入口；
//   ③ 推导自服务端权威的学习记录（lessonRecords/history/daily 均为 /state 镜像），
//      客户端无法直接加分——篡改本地存储会在下次同步后被覆盖。
// 单测：frontapp/scripts/companion.test.ts（node --experimental-strip-types 直跑）

export interface LessonRecordLite {
  stars: number
  accuracy: number
  hints: number
  attempts: number
  completedAt: string
}

export interface CompanionStage {
  xp: number
  emoji: string
  accessory: string
  name: string
}

/** 进化阶段（阈值可解释：完课 10 / 三星 +5 / 首答全对 +5 / 学习日 +2） */
export const STAGES: CompanionStage[] = [
  { xp: 0, emoji: '🥚', accessory: '', name: '神秘蛋' },
  { xp: 20, emoji: '🦊', accessory: '🎀', name: '幼狐乐乐' },
  { xp: 60, emoji: '🦊', accessory: '🎒', name: '小学员乐乐' },
  { xp: 140, emoji: '🦊', accessory: '🎓', name: '行家乐乐' },
  { xp: 240, emoji: '🦊', accessory: '👑', name: '学习大师乐乐' }
]

/** 成长值事件白名单（唯一来源——禁止新增任何时长/屏幕类条目） */
export const XP_RULES = { lesson: 10, threeStar: 5, perfect: 5, studyDay: 2 } as const

/** 单课成长值（纯函数；结算页展示与地图卡同源，避免口径漂移） */
export function lessonXp(r: { stars: number; accuracy: number; hints: number; attempts: number }): number {
  let xp = XP_RULES.lesson
  if ((r.stars ?? 0) >= 3) xp += XP_RULES.threeStar
  if ((r.hints ?? 0) === 0 && (r.attempts ?? 1) <= 1 && (r.accuracy ?? 0) >= 1) xp += XP_RULES.perfect
  return xp
}

export function stageOf(xp: number): number {
  let s = 0
  for (let i = 0; i < STAGES.length; i++) if (xp >= STAGES[i].xp) s = i
  return s
}

export interface CompanionState {
  xp: number
  stage: number
  stageName: string
  emoji: string
  accessory: string
  next: { name: string; accessory: string; xp: number } | null
  pct: number // 距下一阶段进度 0-100
  breakdown: { kind: string; label: string; count: number; xp: number }[]
}

/** 完整推导：学习记录 + 活跃学习日 → 伙伴状态（纯函数，可单测） */
export function computeCompanion(
  records: Record<string, LessonRecordLite>,
  activeDays: string[]
): CompanionState {
  const list = Object.values(records || {})
  let three = 0
  let perfect = 0
  for (const r of list) {
    if ((r.stars ?? 0) >= 3) three += 1
    if ((r.hints ?? 0) === 0 && (r.attempts ?? 1) <= 1 && (r.accuracy ?? 0) >= 1) perfect += 1
  }
  const perKind: { kind: string; label: string; count: number; xp: number }[] = []
  const add = (kind: string, label: string, n: number, each: number) => {
    if (n > 0) perKind.push({ kind, label, count: n, xp: n * each })
  }
  add('lesson', '完成课程', list.length, XP_RULES.lesson)
  add('threeStar', '获得三星', three, XP_RULES.threeStar)
  add('perfect', '首答全对', perfect, XP_RULES.perfect)
  add('studyDay', '学习日', new Set((activeDays || []).filter(Boolean)).size, XP_RULES.studyDay)
  const xp = perKind.reduce((s, b) => s + b.xp, 0)
  const stage = stageOf(xp)
  const cur = STAGES[stage]
  const nxt = STAGES[stage + 1] || null
  const pct = nxt ? Math.min(100, Math.round(((xp - cur.xp) / (nxt.xp - cur.xp)) * 100)) : 100
  return {
    xp, stage, stageName: cur.name, emoji: cur.emoji, accessory: cur.accessory,
    next: nxt ? { name: nxt.name, accessory: nxt.accessory, xp: nxt.xp } : null,
    pct,
    breakdown: perKind
  }
}

/** 活跃学习日收集（history + 当日 daily + 课程记录日期，去重；与服务器 streak 口径同源） */
export function activeDaysOf(storeLike: {
  history: { date: string; lessons: number; trains: number }[]
  daily: { date: string; lessonsDone: number; trainsDone: number }
  lessonRecords: Record<string, { completedAt: string }>
}): string[] {
  const days = new Set<string>()
  for (const h of storeLike.history || []) if ((h.lessons || 0) + (h.trains || 0) > 0) days.add(h.date)
  const d = storeLike.daily
  if (d && (d.lessonsDone || 0) + (d.trainsDone || 0) > 0 && d.date) days.add(d.date)
  for (const r of Object.values(storeLike.lessonRecords || {})) {
    if (r?.completedAt) days.add(String(r.completedAt).slice(0, 10))
  }
  return [...days]
}