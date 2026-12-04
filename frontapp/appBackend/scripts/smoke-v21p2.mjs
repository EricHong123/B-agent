// smoke-v21p2.mjs — v2.1 P2 冒烟：P2-01 护栏执行记录 guardLog + P2-02 离线延伸卡内容下发（沙箱 8787）
// 运行：node --experimental-strip-types scripts/smoke-v21p2.mjs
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
let seq = 0
const submit = (t, durationSec, extra = {}) => j(`${B}/lessons/submit`, {
  method: 'POST', headers: auth(t),
  body: JSON.stringify({
    clientRunId: `smoke_p2_${Date.now().toString(36)}_${seq++}`, lessonId: 'u1l1', configVersion: 1,
    startedAt: new Date(Date.now() - 400000).toISOString(), finishedAt: new Date().toISOString(),
    durationSec,
    practiceFirstTryCorrect: extra.pft ?? 3, practiceTotal: 3,
    testCorrect: extra.tc ?? 2, testTotal: 2, hints: 0
  })
})

console.log('== 1) 新档案：state 含空 guardLog（结构就位）==')
{
  const t = await register(`138${S.slice(1)}1`, '1122')
  const s = await j(`${B}/state`, { headers: auth(t) })
  ok('guardLog 为空数组', Array.isArray(s.data?.guardLog) && s.data.guardLog.length === 0, JSON.stringify(s.data?.guardLog))
}

console.log('== 2) 防刷拒绝 + 日上限拦截 → 留痕（无 PII 字段）==')
{
  const t = await register(`138${S.slice(1)}2`, '3344')
  // 确定性前置：关 demo、关宵禁、学习日全开、日上限压到 5min
  await j(`${B}/controls`, { method: 'PUT', headers: auth(t), body: JSON.stringify({ controls: { demoMode: false, curfewEnabled: false, weeklyDays: [0, 1, 2, 3, 4, 5, 6], dailyLimitMin: 5 } }) })
  const r1 = await submit(t, 10)
  ok('过短结算被拒', r1.data?.accepted === false && r1.data?.reason === 'duration_too_short', JSON.stringify(r1.data).slice(0, 80))
  const r2 = await submit(t, 300)
  ok('正常结算被接受（5min）', r2.data?.accepted === true, JSON.stringify(r2.data).slice(0, 80))
  const r3 = await submit(t, 60)
  ok('超日上限被拦（daily_limit）', r3.data?.accepted === false && r3.data?.code === 'daily_limit', JSON.stringify(r3.data).slice(0, 80))
  const s = await j(`${B}/state`, { headers: auth(t) })
  const gl = s.data?.guardLog || []
  ok('guardLog 两条留痕', gl.length === 2, JSON.stringify(gl))
  ok('kind 正确', gl.some((g) => g.kind === 'duration_too_short') && gl.some((g) => g.kind === 'daily_limit'), JSON.stringify(gl.map((g) => g.kind)))
  ok('每条含 ts、无 PII 字段（仅 ts/kind/lessonId）', gl.every((g) => g.ts && Object.keys(g).every((k) => ['ts', 'kind', 'lessonId', 'game'].includes(k))), JSON.stringify(gl[0]))
}

console.log('== 3) 训练超限拦截也留痕 + 上限 50 条淘汰 ==')
{
  const t = await register(`138${S.slice(1)}3`, '5566')
  await j(`${B}/controls`, { method: 'PUT', headers: auth(t), body: JSON.stringify({ controls: { demoMode: false, curfewEnabled: false, weeklyDays: [0, 1, 2, 3, 4, 5, 6], dailyLimitMin: 5 } }) })
  await submit(t, 300) // 用满 5min 预算
  const tr = await j(`${B}/training/submit`, { method: 'POST', headers: auth(t), body: JSON.stringify({ clientRunId: `smoke_p2tr_${Date.now().toString(36)}`, game: 'schulte', size: 3, mode: 'pattern', task: 'free', done: true, ts: new Date().toISOString(), metrics: { timeSec: 30 } }) })
  ok('训练被日上限拦截', tr.data?.accepted === false && tr.data?.code === 'daily_limit', JSON.stringify(tr.data).slice(0, 80))
  for (let i = 0; i < 50; i++) await submit(t, 10) // 50 次防刷拒绝 → 触发淘汰
  const s = await j(`${B}/state`, { headers: auth(t) })
  const gl = s.data?.guardLog || []
  ok('guardLog 封顶 50 条', gl.length === 50, String(gl.length))
  ok('淘汰最旧一条（训练 daily_limit 被挤出，首条为防刷拒绝）', gl[0].kind === 'duration_too_short' && !gl.some((g) => g.game === 'schulte'), JSON.stringify(gl[0]))
}

console.log('== 4) 离线延伸卡内容下发（V21-P2-02）==')
{
  const t = await register(`138${S.slice(1)}4`, '7788')
  const ids = ['u1l1', 'u1l2', 'u1l3', 'u1l4', 'u1l5', 'u1l6']
  let all = true
  for (const id of ids) {
    const c = await j(`${B}/content/lessons/${id}`, { headers: auth(t) })
    const oc = c.data?.lesson?.offlineCard
    if (!oc || !oc.title || !Array.isArray(oc.steps) || !oc.steps.length || typeof oc.minutes !== 'number') {
      all = false
      console.log('   ✗', id, JSON.stringify(oc))
    }
  }
  ok('U1 全 6 课含离线延伸卡（title/steps/minutes 完整）', all)
  const c1 = await j(`${B}/content/lessons/u1l1`, { headers: auth(t) })
  ok('答案剥离回归（无 correct 字段）', !JSON.stringify(c1.data?.lesson).includes('"correct"'))
}

console.log('== 5) U2 自我调节 SEL 课进内容管线（V22-P5-03）==')
{
  const t = await register(`138${S.slice(1)}9`, '9999')
  const anon = await j(`${B}/content/lessons/u2l7`, { headers: auth(t) })
  ok('非会员 U2 SEL 课 → 403（会员门禁不变）', anon.status === 403, String(anon.status))
  await j(`${B}/membership/redeem`, { method: 'POST', headers: auth(t), body: JSON.stringify({ code: 'LEZHI-VIP-7D' }) })
  const d = (await j(`${B}/content/lessons/u2l7`, { headers: auth(t) })).data
  const l7 = d?.lesson
  ok('会员下发 u2l7：selPick 题型 + offlineCard + 答案剥离',
    l7?.introQ?.type === 'selPick' && l7?.practice?.length === 3 && l7?.test?.length === 2 &&
    !!l7?.offlineCard && !JSON.stringify(d).includes('"correct"'), JSON.stringify(l7 && { i: l7.introQ?.type, p: l7.practice?.length, t: l7.test?.length }))
  const d8 = (await j(`${B}/content/lessons/u2l8`, { headers: auth(t) })).data
  ok('u2l8 下发完整（求助表达课）', d8?.lesson?.id === 'u2l8' && d8?.lesson?.practice?.length === 3, JSON.stringify(d8?.lesson?.id))
}

console.log(`\nRESULT: ${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)