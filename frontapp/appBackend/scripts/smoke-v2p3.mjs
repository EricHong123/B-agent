// smoke-v2p3.mjs — v1.3.0 专注力报告 2.0 冒烟：掌握地图 / 14 天曲线 / 坚持度 / 月粒度 / 向后兼容（沙箱 8787）
// 运行：node --experimental-strip-types scripts/smoke-v2p3.mjs
const B = 'http://localhost:8787/api'
const { randomInt } = await import('node:crypto')
const S = String(randomInt(1e8)).padStart(8, '0')
let pass = 0, fail = 0
const ok = (name, cond, extra = '') => {
  if (cond) { pass++; console.log(`  ✓ ${name}`) }
  else { fail++; console.log(`  ✗ ${name} ${extra}`) }
}
const j = async (url, opts = {}) => {
  const r = await fetch(url, { ...opts, headers: { 'Content-Type': 'application/json', ...(opts.headers || {}) } })
  let data = null
  try { data = await r.json() } catch { /* noop */ }
  return { status: r.status, data }
}
const auth = (t) => ({ Authorization: `Bearer ${t}` })
async function register(phone, pin) {
  await j(`${B}/auth/send-code`, { method: 'POST', body: JSON.stringify({ phone }) })
  const v = await j(`${B}/auth/verify`, { method: 'POST', body: JSON.stringify({ phone, code: '123456' }) })
  if (!v.data?.token) throw new Error(`register(${phone}) 失败: ${JSON.stringify(v.data)}`)
  const t = v.data.token
  await j(`${B}/auth/guardian`, { method: 'POST', headers: auth(t), body: JSON.stringify({ pin }) })
  return t
}

const LESSONS = (await import('../../src/data/lessons.ts')).LESSONS
const u1l1 = LESSONS.find((l) => l.id === 'u1l1')
const answers = (phase) => u1l1[phase].map((q) => (q.type === 'pickAll'
  ? { tapped: q.scene.map((e, i) => (e === q.target ? i : -1)).filter((i) => i >= 0) }
  : { index: q.correct }))

console.log('== 1) 新用户：增补字段结构完整、值为空 ==')
{
  const t = await register(`138${S.slice(1)}1`, '1357')
  const r = await j(`${B}/report?range=week&offset=0`, { headers: auth(t) })
  const d = r.data
  ok('range/rangeLabel 返回', d?.range === 'week' && !!d.rangeLabel, JSON.stringify(d?.rangeLabel))
  ok('mastery 为空数组（无记录）', Array.isArray(d?.mastery) && d.mastery.length === 0, JSON.stringify(d?.mastery))
  ok('focusDaily 恒 14 天', d?.focusDaily?.length === 14)
  ok('focusCompare 双期结构', d?.focusCompare?.recent?.errors === 0 && d?.focusCompare?.prev?.distractions === 0)
  ok('streak 全 0', d?.streak?.current === 0 && d?.streak?.best === 0 && d?.streak?.daysGoalMet7 === 0 && d.streak.goalMin === 15)
}

console.log('== 2) 活跃用户：完课+训练后字段生效 ==')
{
  const t = await register(`138${S.slice(1)}2`, '2468')
  // 沙箱联调前置：关 demoMode（默认开 → 日预算 ×0.1=4min 会拦长时长结算）、关宵禁、学习日全开
  // —— 保证冒烟在任何运行时刻/星期都确定通过
  await j(`${B}/controls`, { method: 'PUT', headers: auth(t), body: JSON.stringify({ controls: { demoMode: false, curfewEnabled: false, weeklyDays: [0, 1, 2, 3, 4, 5, 6] } }) })
  const rid = `smoke_p3a_${Date.now().toString(36)}`
  for (let i = 0; i < 3; i++) await j(`${B}/lessons/check`, { method: 'POST', headers: auth(t), body: JSON.stringify({ clientRunId: rid, lessonId: 'u1l1', phase: 'practice', qIndex: i, selection: answers('practice')[i] }) })
  for (let i = 0; i < 2; i++) await j(`${B}/lessons/check`, { method: 'POST', headers: auth(t), body: JSON.stringify({ clientRunId: rid, lessonId: 'u1l1', phase: 'test', qIndex: i, selection: answers('test')[i] }) })
  // durationSec 960s = 16min ≥ 每日小目标 15min（护栏 40min 内）
  const s = await j(`${B}/lessons/submit`, { method: 'POST', headers: auth(t), body: JSON.stringify({ clientRunId: rid, lessonId: 'u1l1', configVersion: 1, startedAt: new Date(Date.now() - 960000).toISOString(), finishedAt: new Date().toISOString(), durationSec: 960, practiceFirstTryCorrect: 3, practiceTotal: 3, testCorrect: 2, testTotal: 2, hints: 0 }) })
  ok('完课 accepted 3★', s.data?.accepted === true && s.data?.stars === 3, JSON.stringify(s.data).slice(0, 100))
  await j(`${B}/training/submit`, { method: 'POST', headers: auth(t), body: JSON.stringify({ clientRunId: `smoke_p3b_${Date.now().toString(36)}`, game: 'schulte', size: 3, mode: 'pattern', task: 'free', done: true, ts: new Date().toISOString(), metrics: { timeSec: 33, errors: 1, distractions: 2 } }) })
  const d = (await j(`${B}/report?range=week&offset=0`, { headers: auth(t) })).data
  ok('mastery 含数感维度（learning/mastered）', d.mastery.some((m) => m.dim === 'numberSense' && ['learning', 'mastered'].includes(m.mastery)), JSON.stringify(d.mastery))
  ok('mastery 含专注维度（有训练记录）', d.mastery.some((m) => m.dim === 'attention'), JSON.stringify(d.mastery.map((m) => m.dim)))
  ok('streak.current = 1（今天有活动）', d.streak.current === 1, JSON.stringify(d.streak))
  ok('daysGoalMet7 = 1（16min ≥ 15min）', d.streak.daysGoalMet7 === 1, JSON.stringify(d.streak))
  ok('focusDaily 今日桶含训练（trains≥1, best≤33s）', d.focusDaily[13].trains >= 1 && d.focusDaily[13].best <= 33, JSON.stringify(d.focusDaily[13]))
  ok('focusDaily 今日 errors=1 distractions=2', d.focusDaily[13].errors === 1 && d.focusDaily[13].distractions === 2)
  ok('focusCompare.recent 同步', d.focusCompare.recent.errors === 1 && d.focusCompare.recent.distractions === 2)
  ok('lessonsDone=1（本周窗口）', d.lessonsDone === 1)
}

console.log('== 3) 月粒度 + 向后兼容 ==')
{
  const t = await register(`138${S.slice(1)}3`, '3579')
  const m = (await j(`${B}/report?range=month&offset=0`, { headers: auth(t) })).data
  const ym = new Date().toISOString().slice(0, 7)
  ok('月报 rangeLabel = 当月', m?.range === 'month' && m.rangeLabel.startsWith(ym), JSON.stringify(m?.rangeLabel))
  ok('月报含增补字段', Array.isArray(m?.mastery) && m?.focusDaily?.length === 14 && !!m?.streak)
  const legacy = (await j(`${B}/report?weekOffset=0`, { headers: auth(t) })).data
  ok('旧参数 weekOffset 兼容（=week 粒度）', legacy?.range === 'week' && !!legacy.rangeLabel && Array.isArray(legacy.mastery))
  const lastMonth = (await j(`${B}/report?range=month&offset=1`, { headers: auth(t) })).data
  ok('上月月报可查（offset=1）', lastMonth?.range === 'month' && lastMonth.rangeLabel !== m.rangeLabel, JSON.stringify(lastMonth?.rangeLabel))
}

console.log(`\nRESULT: ${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)