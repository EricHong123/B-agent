// smoke-v2p1.mjs — v1.2.0 自适应学习冒烟：动态题序 / 训练参数推荐 / 答案剥离回归（沙箱 8787）
// 运行：node --experimental-strip-types scripts/smoke-v2p1.mjs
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
  // 确定性测试夹具：全年每天开放，避免周末/运行时区阻断训练与课题结算。
  const controls = await j(`${B}/controls`, { method: 'PUT', headers: auth(t), body: JSON.stringify({ controls: { curfewEnabled: false, weeklyDays: [0, 1, 2, 3, 4, 5, 6] } }) })
  if (!controls.data?.ok) throw new Error(`register(${phone}) controls=${JSON.stringify(controls.data)}`)
  return t
}
const lessonOrder = async (t) => (await j(`${B}/content/lessons/u1l1`, { headers: auth(t) })).data
const wrongCheck = (t, rid, phase, qi) => j(`${B}/lessons/check`, {
  method: 'POST', headers: auth(t),
  body: JSON.stringify({ clientRunId: rid, lessonId: 'u1l1', phase, qIndex: qi, wrong: true })
})

console.log('== 1) 新用户：恒等题序 + 答案剥离 ==')
{
  const t = await register(`138${S.slice(1)}1`, '1111')
  const d = await lessonOrder(t)
  ok('practiceOrder 恒等 [0,1,2]', JSON.stringify(d.practiceOrder) === '[0,1,2]', JSON.stringify(d.practiceOrder))
  ok('lesson 无 correct 字段', !JSON.stringify(d.lesson).includes('"correct"'))
}

console.log('== 2) choice 题型弱项 → choice 前置（u1l1 practice 类型: countPick/pickAll/choice）==')
{
  const t = await register(`138${S.slice(1)}2`, '2222')
  const rid = `smoke_p2_${Date.now().toString(36)}`
  await wrongCheck(t, rid, 'practice', 2)
  await wrongCheck(t, rid, 'practice', 2)
  const d = await lessonOrder(t)
  ok('弱项 choice(下标2) 前置 → [2,0,1]', JSON.stringify(d.practiceOrder) === '[2,0,1]', JSON.stringify(d.practiceOrder))
}

console.log('== 3) 训练参数：测评基线 → 会员上限 → 近绩升档 ==')
{
  const t = await register(`138${S.slice(1)}3`, '3333')
  let p = (await j(`${B}/training/params`, { headers: auth(t) })).data
  ok('未测评：推荐 3×3', p?.schulte?.recommendedSize === 3 && p?.schulte?.capSize === 3, JSON.stringify(p?.schulte))
  await j(`${B}/assessment`, { method: 'POST', headers: auth(t), body: JSON.stringify({ startSize: 5, startMode: 'pattern', metrics: {} }) })
  p = (await j(`${B}/training/params`, { headers: auth(t) })).data
  ok('测评 startSize=5：推荐 5、上限 5', p.schulte.recommendedSize === 5 && p.schulte.capSize === 5, JSON.stringify(p.schulte))
  const rd = await j(`${B}/membership/redeem`, { method: 'POST', headers: auth(t), body: JSON.stringify({ code: 'LEZHI-VIP-7D' }) })
  ok('兑换会员成功', rd.data?.ok === true, JSON.stringify(rd.data))
  p = (await j(`${B}/training/params`, { headers: auth(t) })).data
  ok('会员：上限 6、推荐仍 5（未达升档条件）', p.schulte.recommendedSize === 5 && p.schulte.capSize === 6, JSON.stringify(p.schulte))
  for (let i = 0; i < 3; i++) {
    await j(`${B}/training/submit`, {
      method: 'POST', headers: auth(t),
      body: JSON.stringify({
        clientRunId: `smoke_p3_${i}_${Date.now().toString(36)}`, game: 'schulte', size: 5, mode: 'pattern',
        task: 'free', done: true, ts: new Date().toISOString(), metrics: { timeSec: 20, errors: 0, distractions: 0 }
      })
    })
  }
  p = (await j(`${B}/training/params`, { headers: auth(t) })).data
  ok('近 7 天 3 次达标（20s ≤ 150s）→ 升档推荐 6', p.schulte.recommendedSize === 6, JSON.stringify(p.schulte))
}

console.log('== 4) 未登录 401 / 会员内容门禁不受题序影响 ==')
{
  const r = await j(`${B}/content/lessons/u1l1`)
  ok('无 token → 401', r.status === 401, String(r.status))
  const t = await register(`138${S.slice(1)}4`, '4444')
  const u2 = await j(`${B}/content/lessons/u2l1`, { headers: auth(t) })
  ok('非会员 U2 → 403', u2.status === 403, String(u2.status))
}

console.log('== 5) v2.1 P1-01 训练参数化：spotdiff 差异数 / tracking 速度倍率 ==')
{
  const t = await register(`138${S.slice(1)}5`, '5555')
  let p = (await j(`${B}/training/params`, { headers: auth(t) })).data
  ok('非会员基线：spotdiff 3 处/上限 3，tracking 1.0/上限 1.0',
    p.spotdiff?.recommendedDiffs === 3 && p.spotdiff?.capDiffs === 3 &&
    p.tracking?.recommendedSpeed === 1 && p.tracking?.capSpeed === 1, JSON.stringify(p))
  await j(`${B}/membership/redeem`, { method: 'POST', headers: auth(t), body: JSON.stringify({ code: 'LEZHI-VIP-7D' }) })
  for (let i = 0; i < 3; i++) {
    await j(`${B}/training/submit`, {
      method: 'POST', headers: auth(t),
      body: JSON.stringify({
        clientRunId: `smoke_p5a_${i}_${Date.now().toString(36)}`, game: 'spotdiff', size: 0, mode: 'orchard',
        task: 'free', done: true, ts: new Date().toISOString(), metrics: { found: 3, timeSec: 60, hints: 0, mistakes: 0 }
      })
    })
    await j(`${B}/training/submit`, {
      method: 'POST', headers: auth(t),
      body: JSON.stringify({
        clientRunId: `smoke_p5b_${i}_${Date.now().toString(36)}`, game: 'tracking', size: 0, mode: 'lissajous',
        task: 'free', done: true, ts: new Date().toISOString(), metrics: { followRate: 90, losses: 1, avgDev: 4, timeSec: 20 }
      })
    })
  }
  p = (await j(`${B}/training/params`, { headers: auth(t) })).data
  ok('会员近绩达标：spotdiff 升 4 处、tracking 升 1.25×',
    p.spotdiff.recommendedDiffs === 4 && p.spotdiff.capDiffs === 4 && p.tracking.recommendedSpeed === 1.25, JSON.stringify(p))
}

console.log('== 6) v2.1 P1-01 画像驱动推荐位 /api/advice ==')
{
  const t = await register(`138${S.slice(1)}6`, '6666')
  let a = (await j(`${B}/advice`, { headers: auth(t) })).data
  ok('新用户 → continue u1l1（会员单元不出现）',
    a?.advice?.length === 1 && a.advice[0].kind === 'continue' && a.advice[0].lessonId === 'u1l1', JSON.stringify(a?.advice))
  // 完课 u1l1（正常成绩，解锁 u1l2）
  await j(`${B}/lessons/submit`, {
    method: 'POST', headers: auth(t),
    body: JSON.stringify({
      clientRunId: `smoke_p6_done_${Date.now().toString(36)}`, lessonId: 'u1l1', configVersion: 1,
      startedAt: new Date(Date.now() - 400000).toISOString(), finishedAt: new Date().toISOString(),
      durationSec: 400, practiceFirstTryCorrect: 3, practiceTotal: 3,
      testCorrect: 2, testTotal: 2, hints: 0
    })
  })
  const rid = `smoke_p6_${Date.now().toString(36)}`
  await wrongCheck(t, rid, 'practice', 0)
  await wrongCheck(t, rid, 'practice', 0)
  a = (await j(`${B}/advice`, { headers: auth(t) })).data
  ok('弱题型（countPick×2 错）→ review u1l1 + continue u1l2',
    a?.advice?.some((x) => x.kind === 'review' && x.lessonId === 'u1l1' && x.types?.some((y) => y.type === 'countPick')) &&
    a?.advice?.some((x) => x.kind === 'continue' && x.lessonId === 'u1l2'), JSON.stringify(a?.advice))
}

console.log(`\nRESULT: ${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)