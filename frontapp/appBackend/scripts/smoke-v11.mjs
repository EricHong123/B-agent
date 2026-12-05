// smoke-v11.mjs — v1.1.0 逐题判分 + PIN 找回 全链路冒烟（沙箱 8787 / 正式 8788）
// 运行：node --experimental-strip-types scripts/smoke-v11.mjs
import { LESSONS } from '../../src/data/lessons.ts'

const B = 'http://localhost:8787/api'
const BP = 'http://localhost:8788/api'
let pass = 0, fail = 0
const { randomInt } = await import('node:crypto')
// 每轮唯一 8 位数字后缀：绕开「同一手机号每日 1 课」门禁，且始终满足 /^1\d{10}$/（138 前缀 + 8 位 = 11 位）
const S = String(randomInt(1e8)).padStart(8, '0')
const ok = (name, cond, extra = '') => {
  if (cond) { pass++; console.log(`  ✓ ${name}`) }
  else { fail++; console.log(`  ✗ ${name} ${extra}`) }
}
const j = async (url, opts = {}) => {
  try {
    const r = await fetch(url, { ...opts, headers: { 'Content-Type': 'application/json', ...(opts.headers || {}) } })
    let data = null
    try { data = await r.json() } catch { /* noop */ }
    return { status: r.status, data }
  } catch (e) {
    return { status: 0, data: null, err: String(e && e.cause ? e.cause.code : e) } // 网络不可达（如 8788 未启动）
  }
}
const auth = (t) => ({ Authorization: `Bearer ${t}` })

const u1l1 = LESSONS.find((l) => l.id === 'u1l1')
const answers = (phase) => u1l1[phase].map((q) => (q.type === 'pickAll'
  ? { tapped: q.scene.map((e, i) => (e === q.target ? i : -1)).filter((i) => i >= 0) }
  : { index: q.correct }))

async function register(phone, pin) {
  if (!/^1\d{10}$/.test(phone)) throw new Error(`register: 手机号不合法 ${JSON.stringify(phone)} len=${phone.length}`)
  const s = await j(`${B}/auth/send-code`, { method: 'POST', body: JSON.stringify({ phone }) })
  const v = await j(`${B}/auth/verify`, { method: 'POST', body: JSON.stringify({ phone, code: '123456' }) })
  if (!v.data?.token) { throw new Error(`register(${phone}) send=${JSON.stringify(s.data)} verify=${JSON.stringify(v.data)}`) }
  const t = v.data.token
  const g = await j(`${B}/auth/guardian`, { method: 'POST', headers: auth(t), body: JSON.stringify({ pin }) })
  if (!g.data?.ok) console.log(`  (guardian ${phone}: ${JSON.stringify(g.data)})`)
  // 固定冒烟用户的学习日配置，避免周末/本地时区把结算误判为 not_a_study_day。
  const controls = await j(`${B}/controls`, { method: 'PUT', headers: auth(t), body: JSON.stringify({ controls: { curfewEnabled: false, weeklyDays: [0, 1, 2, 3, 4, 5, 6] } }) })
  if (!controls.data?.ok) throw new Error(`register(${phone}) controls=${JSON.stringify(controls.data)}`)
  return t
}
const runId = (n) => `smoke_${n}_${Date.now().toString(36)}`
const submit = (t, rid, extra = {}) => j(`${B}/lessons/submit`, {
  method: 'POST', headers: auth(t),
  body: JSON.stringify({
    clientRunId: rid, lessonId: 'u1l1', configVersion: 1,
    startedAt: new Date(Date.now() - 120000).toISOString(), finishedAt: new Date().toISOString(),
    durationSec: 120,
    practiceFirstTryCorrect: extra.pft ?? 3, practiceTotal: 3,
    testCorrect: extra.tc ?? 2, testTotal: 2, hints: extra.hints ?? 0,
    warmupDoneAtSubmit: false
  })
})
const check = (t, rid, phase, qi, selection, hintUsed = false) => j(`${B}/lessons/check`, {
  method: 'POST', headers: auth(t),
  body: JSON.stringify({ clientRunId: rid, lessonId: 'u1l1', phase, qIndex: qi, selection, hintUsed })
})
const wrong = (t, rid, phase, qi) => j(`${B}/lessons/check`, {
  method: 'POST', headers: auth(t),
  body: JSON.stringify({ clientRunId: rid, lessonId: 'u1l1', phase, qIndex: qi, wrong: true })
})

console.log('== 1) 内容接口答案剥离 ==')
{
  const t = await register('13811110001', '8899')
  const c = await j(`${B}/content/lessons/u1l1`, { headers: auth(t) })
  ok('200 返回', c.status === 200)
  ok('全量无 correct 字段', !JSON.stringify(c.data).includes('"correct"'))
}

console.log('== 2) 全对首答 → 3 星（服务端独立判定）==')
{
  const t = await register(`138${S.slice(1)}2`, '1234')
  const rid = runId('a')
  for (let i = 0; i < 3; i++) await check(t, rid, 'practice', i, answers('practice')[i])
  for (let i = 0; i < 2; i++) await check(t, rid, 'test', i, answers('test')[i])
  // 故意虚报低分——服务端应以 run-log 为准给 3 星
  const r = await submit(t, rid, { pft: 0, tc: 0, hints: 9 })
  ok('accepted 且 3 星', r.data?.accepted && r.data?.stars === 3, JSON.stringify(r.data).slice(0, 120))
}

console.log('== 3) 测试题错一次再对 → 1 星（firstTry 语义）==')
{
  const t = await register(`138${S.slice(1)}3`, '4321')
  const rid = runId('b')
  for (let i = 0; i < 3; i++) await check(t, rid, 'practice', i, answers('practice')[i])
  await wrong(t, rid, 'test', 0)
  await check(t, rid, 'test', 0, answers('test')[0])
  await check(t, rid, 'test', 1, answers('test')[1])
  const r = await submit(t, rid)
  ok('accepted 且 1 星', r.data?.accepted && r.data?.stars === 1, JSON.stringify(r.data).slice(0, 120))
}

console.log('== 4) run-log 不完整 → 拒收；补全后重交 → 成功 ==')
{
  const t = await register(`138${S.slice(1)}4`, '7788')
  const rid = runId('c')
  await check(t, rid, 'practice', 0, answers('practice')[0])
  const r1 = await submit(t, rid)
  ok('不完整拒收 run_log_incomplete', r1.data?.accepted === false && r1.data?.reason === 'run_log_incomplete', JSON.stringify(r1.data))
  await check(t, rid, 'practice', 1, answers('practice')[1])
  await check(t, rid, 'practice', 2, answers('practice')[2])
  await check(t, rid, 'test', 0, answers('test')[0])
  await check(t, rid, 'test', 1, answers('test')[1])
  const r2 = await submit(t, rid)
  ok('补全后 accepted', r2.data?.accepted === true, JSON.stringify(r2.data).slice(0, 120))
}

console.log('== 5) 错误作答选择被服务端判错（防伪造 selection）==')
{
  const t = await register(`138${S.slice(1)}5`, '9900')
  const rid = runId('d')
  const bad = { index: (answers('practice')[0].index + 1) % u1l1.practice[0].options.length }
  const c = await check(t, rid, 'practice', 0, bad)
  ok('错误 selection 判 correct=false', c.data?.correct === false, JSON.stringify(c.data))
}

console.log('== 6) 正式模式：无 run-log 直接结算 → 拒收 ==')
{
  await j(`${BP}/auth/send-code`, { method: 'POST', body: JSON.stringify({ phone: '13811110006' }) })
  // 正式模式验证码只在服务端日志——冒烟从日志取码
  const { execSync } = await import('node:child_process')
  let code = ''
  try { code = execSync(`tail -5 ${process.env.PROD_LOG || '/tmp/prod-backend.log'} | grep -oP '(?<=验证码：)\\d{6}' | tail -1`).toString().trim() } catch { /* noop */ }
  if (!code) { console.log('  （跳过：正式后端未运行或取码失败）') }
  else {
    const v = await j(`${BP}/auth/verify`, { method: 'POST', body: JSON.stringify({ phone: '13811110006', code }) })
    const t = v.data?.token
    if (!t) { console.log('  （跳过：正式后端 verify 失败）') }
    else {
      const rid = runId('e')
      const r = await j(`${BP}/lessons/submit`, {
        method: 'POST', headers: auth(t),
        body: JSON.stringify({
          clientRunId: rid, lessonId: 'u1l1', configVersion: 1,
          startedAt: new Date(Date.now() - 120000).toISOString(), finishedAt: new Date().toISOString(),
          durationSec: 120, practiceFirstTryCorrect: 3, practiceTotal: 3, testCorrect: 2, testTotal: 2, hints: 0
        })
      })
      ok('正式模式 run_log_required', r.data?.accepted === false && r.data?.reason === 'run_log_required', JSON.stringify(r.data))
    }
  }
}

console.log('== 7) 监护密码找回（验证码 → 重置 → 新密码可验旧密码失效）==')
{
  const phone = `138${S.slice(1)}1`
  const t = await register(phone, '8899')
  const s = await j(`${B}/auth/send-code`, { method: 'POST', body: JSON.stringify({ phone }) })
  ok('send-code 成功', s.data?.ok === true, JSON.stringify(s.data))
  const hintCode = (s.data?.hint || '').match(/(\d{6})/)?.[1] || '123456'
  const r = await j(`${B}/auth/reset-pin`, { method: 'POST', body: JSON.stringify({ phone, code: hintCode, newPin: '5566' }) })
  ok('reset-pin 成功', r.data?.ok === true, JSON.stringify(r.data))
  const v1 = await j(`${B}/parent/verify-pin`, { method: 'POST', headers: auth(t), body: JSON.stringify({ pin: '5566' }) })
  ok('新密码可验证', v1.data?.ok === true, JSON.stringify(v1.data))
  const v2 = await j(`${B}/parent/verify-pin`, { method: 'POST', headers: auth(t), body: JSON.stringify({ pin: '8899' }) })
  ok('旧密码失效', v2.data?.ok === false, JSON.stringify(v2.data))
  // 重放被拒：先让频控过期不现实，直接验证 reset-pin 再调用 → 应因验证码已删除而 401
  const s2 = await j(`${B}/auth/send-code`, { method: 'POST', body: JSON.stringify({ phone }) })
  if (s2.status === 200) {
    const c2 = (s2.data?.hint || '').match(/(\d{6})/)?.[1]
    const r2 = await j(`${B}/auth/reset-pin`, { method: 'POST', body: JSON.stringify({ phone, code: c2, newPin: '1122' }) })
    ok('重发新码后可再次重置', r2.data?.ok === true, JSON.stringify(r2.data))
  }
}

console.log('== v1.11.0 账号档案（登录恢复）：脱敏存储 + /state 回读 ==')
{
  const t = await register(`138${S.slice(1)}8`, '7788')
  const p = await j(`${B}/auth/profile`, {
    method: 'POST', headers: auth(t),
    body: JSON.stringify({
      guardian: { nameMasked: '张**', idMasked: '**********3456', consent: { privacyVer: 'p1', childVer: 'c1', signedAt: new Date().toISOString() } },
      child: { nickname: '小乐', ageBand: '5-6', gender: '', createdAt: new Date().toISOString() }
    })
  })
  ok('profile 写入成功', p.data?.ok === true, JSON.stringify(p.data))
  const st = (await j(`${B}/state`, { headers: auth(t) })).data
  ok('/state 回读：脱敏格式 + 昵称一致', st?.guardian?.nameMasked === '张**' && /[*]{2,}/.test(String(st?.guardian?.idMasked)) && st?.child?.nickname === '小乐', JSON.stringify({ g: st?.guardian, c: st?.child }))
  // 明文不入档：整份 state 不得出现完整 18 位证件号形态
  ok('无明文证件号形态（正则扫描 state）', !/"[0-9]{17}[0-9Xx]"/.test(JSON.stringify(st)))
}

console.log('== v1.12.0 客户端错误监控：白名单上报 + 频控 ==')
{
  const t = await register(`138${S.slice(1)}9`, '6677')
  const r1 = await j(`${B}/client-errors`, {
    method: 'POST', headers: auth(t),
    body: JSON.stringify({ kind: 'js', message: 'smoke test error', stack: 'Error: x\n  at y', route: '/parent/login', version: '1.12.0', where: 'test' })
  })
  ok('错误上报成功（200）', r1.status === 200 && r1.data?.ok === true, JSON.stringify(r1.data))
  let limited = false
  for (let i = 0; i < 12; i++) {
    const r = await j(`${B}/client-errors`, { method: 'POST', headers: auth(t), body: JSON.stringify({ kind: 'js', message: `flood_${i}_${Date.now()}` }) })
    if (r.status === 429) { limited = true; break }
  }
  ok('频控：10 分钟窗口超 10 条 → 429', limited, 'no 429 within 12')
}

console.log(`\nRESULT: ${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)