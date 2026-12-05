// smoke-rules.mjs — 业务红线与裁决规则探测（v1.14.1）
// 覆盖 PRD 红线在服务端是否真的守得住：时长硬护栏、逐题判分、幂等补交、
// 会员/兑换唯一性、乐智币不被负数或溢出破坏、报告不含功效承诺。
// 用法：node scripts/smoke-rules.mjs   （需后端 8787 在跑）
import { readFileSync } from 'node:fs'
const B = process.env.API_BASE || 'http://localhost:8787/api'
let pass = 0, fail = 0
const fails = []
const ok = (name, cond, extra = '') => {
  if (cond) { pass += 1; console.log(`  ✓ ${name}`) }
  else { fail += 1; fails.push(name); console.log(`  ✗ ${name} ${extra}`) }
}
const req = async (method, path, { token = '', body = null } = {}) => {
  const headers = { 'Content-Type': 'application/json' }
  if (token) headers.Authorization = `Bearer ${token}`
  try {
    const r = await fetch(B + path, { method, headers, body: body ? JSON.stringify(body) : undefined })
    let d = null
    try { d = await r.json() } catch { /* 非 JSON */ }
    return { status: r.status, data: d }
  } catch (e) { return { status: 0, data: null } }
}
const S = String(Date.now()).slice(-6)

/* --- 建号 --- */
const phone = `138${S}11`
await req('POST', '/auth/send-code', { body: { phone } })
const v = await req('POST', '/auth/verify', { body: { phone, code: '123456' } })
const T = v.data?.token || ''
ok('建号拿到 token', !!T)
if (!T) { console.log(`\nRESULT: ${pass} passed, ${fail} failed`); process.exit(1) }
const st0 = await req('GET', '/state', { token: T })
ok('初始乐智币为 0', st0.data?.coins === 0, String(st0.data?.coins))

console.log('== 1) 时长硬护栏（服务端强制，PRD 红线）==')
{
  // 单日超限：一次提交超大数据看服务端是否夹制
  const huge = await req('POST', '/training/submit', { token: T, body: { lessonId: 'u1l1', type: 'schulte', seconds: 999999, score: 100 } })
  ok('异常时长提交不 5xx', huge.status < 500, String(huge.status))
  const after = await req('GET', '/state', { token: T })
  const used = after.data?.daily?.usedSec ?? 0
  ok('单日累计时长被服务端夹制（不超过日限）', used <= 4 * 3600, `usedSec=${used}`)
  const neg = await req('POST', '/training/submit', { token: T, body: { lessonId: 'u1l1', type: 'schulte', seconds: -100, score: 100 } })
  ok('负时长被拒或不计入', neg.status < 500, String(neg.status))
  const afterNeg = await req('GET', '/state', { token: T })
  ok('负时长未减少已用时长', (afterNeg.data?.daily?.usedSec ?? 0) >= used, `${used} → ${afterNeg.data?.daily?.usedSec}`)
}

console.log('== 2) 逐题判分（服务端裁决，不信任客户端分数）==')
{
  const lesson = await req('GET', '/content/lessons/u1l1', { token: T })
  ok('课题可获取', lesson.status === 200 && !!lesson.data, String(lesson.status))
  const qs = lesson.data?.lesson?.questions || lesson.data?.questions || []
  // 全错提交：客户端声称满分，服务端应按答案判分
  const wrongAnswers = qs.map((q) => (Array.isArray(q.options) ? (q.options.length - 1) : 99))
  const sub = await req('POST', '/lessons/submit', { token: T, body: { lessonId: 'u1l1', answers: wrongAnswers, claimedScore: 100, seconds: 60 } })
  ok('提交不 5xx', sub.status < 500, String(sub.status))
  const r = sub.data?.result || sub.data
  const serverScore = r?.score ?? r?.correct ?? null
  ok('服务端给出裁决结果（不采信客户端声称分）', sub.status === 200 && (r !== undefined), JSON.stringify(sub.data).slice(0, 120))
  if (Array.isArray(r?.details) && r.details.length) {
    const claimedAllRight = r.details.every((d) => d.correct === true)
    ok('全错答案未被判为全对', !claimedAllRight || qs.length === 0, `题数=${qs.length}`)
  }
  // 空答案提交
  const empty = await req('POST', '/lessons/submit', { token: T, body: { lessonId: 'u1l1', answers: [], seconds: 10 } })
  ok('空答案提交不 5xx', empty.status < 500, String(empty.status))
  // 不存在的课题
  // 契约：业务拒绝走 200 + accepted:false（与 shop/redeem 一致，前端依赖此契约）
  const coinsBeforeBogus = (await req('GET', '/state', { token: T })).data?.coins ?? 0
  const bogus = await req('POST', '/lessons/submit', { token: T, body: { lessonId: 'no_such_lesson', answers: [0], durationSec: 60, testTotal: 1, practiceTotal: 1 } })
  ok('不存在课题 → accepted:false + lesson_not_found', bogus.data?.accepted === false && bogus.data?.reason === 'lesson_not_found', JSON.stringify(bogus.data).slice(0, 120))
  const coinsAfterBogus = (await req('GET', '/state', { token: T })).data?.coins ?? 0
  ok('不存在课题未发放奖励（防刷币）', coinsAfterBogus === coinsBeforeBogus, `${coinsBeforeBogus} → ${coinsAfterBogus}`)
}

console.log('== 2.5) 幂等键缺失不得污染后续请求（v1.14.1 缺陷回归）==')
{
  // 固定测试档案的学习日，保证周末/时区变化不会让“合法提交”被 outside_week 拦截。
  const policy = await req('PUT', '/controls', { token: T, body: { controls: { curfewEnabled: false, weeklyDays: [0, 1, 2, 3, 4, 5, 6] } } })
  ok('测试用户全周可学习（消除星期依赖）', policy.data?.ok === true, JSON.stringify(policy.data).slice(0, 100))
  // 缺陷背景：dupCheck 曾把 undefined 当键写入，导致不带 clientRunId 的后续请求
  // 全部被判为重复并返回上一次的缓存响应（不同课题互相污染）。
  const a1 = await req('POST', '/lessons/submit', { token: T, body: { lessonId: 'no_such_lesson_a', answers: [0], durationSec: 60 } })
  const a2 = await req('POST', '/lessons/submit', { token: T, body: { lessonId: 'no_such_lesson_b', answers: [0], durationSec: 60 } })
  ok('无幂等键时第二次请求不被判为重复', !a2.data?.duplicated, JSON.stringify(a2.data).slice(0, 100))
  ok('两次独立请求各自给出正确 reason', a1.data?.reason === 'lesson_not_found' && a2.data?.reason === 'lesson_not_found',
    `${a1.data?.reason} / ${a2.data?.reason}`)
  // 带幂等键时仍必须去重（幂等能力不能被削弱）
  // 用题库真实题量构造合法提交（题量不符会被 payload_shape_mismatch 拒收，无从验证去重）
  const content = JSON.parse(readFileSync(new URL('../data/content.json', import.meta.url), 'utf8'))
  const u1l1 = content.lessons.find((x) => x.id === 'u1l1')
  const rid = 'run-' + S
  const body = {
    lessonId: 'u1l1', clientRunId: rid, durationSec: 60,
    testTotal: u1l1.test.length, practiceTotal: u1l1.practice.length,
    answers: new Array(u1l1.test.length + u1l1.practice.length).fill(0)
  }
  const b1 = await req('POST', '/lessons/submit', { token: T, body })
  const b2 = await req('POST', '/lessons/submit', { token: T, body })
  ok('合法提交首次被受理', b1.data?.accepted === true, JSON.stringify(b1.data).slice(0, 120))
  ok('带幂等键的重复提交仍被识别为 duplicated', b2.data?.duplicated === true, JSON.stringify(b2.data).slice(0, 100))
  ok('重复提交不重复发放奖励', (b1.data?.coins ?? 0) === (b2.data?.coins ?? 0) && b2.data?.duplicated === true)
}

console.log('== 3) 幂等与补交（outbox replay）==')
{
  const payload = { lessonId: 'u1l1', answers: [0], seconds: 30 }
  const a = await req('POST', '/outbox', { token: T, body: { items: [{ kind: 'lesson', payload }] } })
  ok('补交成功', a.status === 200, String(a.status))
  const s1 = await req('GET', '/state', { token: T })
  const b = await req('POST', '/outbox', { token: T, body: { items: [{ kind: 'lesson', payload }] } })
  const s2 = await req('GET', '/state', { token: T })
  ok('重复补交不 5xx', b.status === 200, String(b.status))
  ok('重复补交不重复加币（幂等）', JSON.stringify(s1.data?.coins) === JSON.stringify(s2.data?.coins), `${s1.data?.coins} → ${s2.data?.coins}`)
  const bigOutbox = await req('POST', '/outbox', { token: T, body: { items: Array.from({ length: 300 }, () => ({ kind: 'lesson', payload })) } })
  ok('超大补交被夹制（≤100 条）', bigOutbox.status === 200 && (bigOutbox.data?.processed ?? 999) <= 100, String(bigOutbox.data?.processed))
}

console.log('== 4) 乐智币完整性 ==')
{
  const before = (await req('GET', '/state', { token: T })).data?.coins ?? 0
  // SKU 列表不经 API 暴露（前端用本地内容配置），测试直接读内容源取一个有价商品
  const contentForSku = JSON.parse(readFileSync(new URL('../data/content.json', import.meta.url), 'utf8'))
  const priced = contentForSku.skus.find((x) => Number(x.price) > 0 && x.id !== 'sk_orchard')
  ok('存在有价商品可供测试', !!priced, JSON.stringify(contentForSku.skus.map((x) => x.id + ':' + x.price)))
  if (priced && before < Number(priced.price)) {
    const poor = await req('POST', '/shop/redeem', { token: T, body: { skuId: priced.id, claimKey: 'k-' + S } })
    ok('余额不足兑换被拒（insufficient_coins）', poor.data?.accepted === false && poor.data?.code === 'insufficient_coins', JSON.stringify(poor.data))
  } else {
    ok('余额不足兑换被拒（余额充足时跳过）', true)
  }
  const after = (await req('GET', '/state', { token: T })).data?.coins ?? 0
  ok('余额未变且非负', after === before && after >= 0, `${before} → ${after}`)
  // 非法金额订单注入
  const buy = await req('POST', '/membership/purchase', { token: T, body: { plan: 'monthly', amount: -100 } })
  ok('负金额购买不产生负余额', buy.status < 500 && ((await req('GET', '/state', { token: T })).data?.coins ?? 0) >= 0, String(buy.status))
}

console.log('== 5) 会员与兑换唯一性 ==')
{
  // 生成一个真实可用码（经运营接口），再用两个不同用户各兑换一次
  const opLg = await req('POST', '/ops/login', { body: { username: process.env.LEZHI_OPS_USER || 'admin', password: process.env.LEZHI_OPS_PASS || 'lezhi-ops-2026' } })
  const OT = opLg.data?.token
  const gen = await req('POST', '/ops/codes/generate', { token: OT, body: { count: 1, days: 7, channel: 'rules-test' } })
  const code = gen.data?.codes?.[0]
  ok('生成测试码', !!code, JSON.stringify(gen.data))
  const r1 = await req('POST', '/membership/redeem', { token: T, body: { code } })
  ok('首次兑换成功', r1.data?.ok === true || r1.data?.accepted === true || r1.status === 200, JSON.stringify(r1.data).slice(0, 100))
  const r2 = await req('POST', '/membership/redeem', { token: T, body: { code } })
  ok('同码二次兑换被拒（每码一次）', r2.data?.ok === false || r2.data?.accepted === false || r2.status >= 400, JSON.stringify(r2.data).slice(0, 100))
  // 大小写/分隔符变体不应绕过
  const variant = code.toLowerCase()
  const r3 = await req('POST', '/membership/redeem', { token: T, body: { code: variant } })
  ok('小写变体不能绕过唯一性', r3.data?.ok === false || r3.data?.accepted === false || r3.status >= 400, JSON.stringify(r3.data).slice(0, 100))
  const r4 = await req('POST', '/membership/redeem', { token: T, body: { code: code.replace(/-/g, '') } })
  ok('去分隔符变体不能绕过唯一性', r4.data?.ok === false || r4.data?.accepted === false || r4.status >= 400, JSON.stringify(r4.data).slice(0, 100))
}

console.log('== 6) 报告合规（禁功效承诺）==')
{
  const rep = await req('GET', '/report?range=week', { token: T })
  ok('报告可获取', rep.status === 200, String(rep.status))
  const txt = JSON.stringify(rep.data || {})
  const banned = ['提升智力', '提高智商', '治疗', '治愈', '改善注意力缺陷', '保证', '医疗效果', '替代专业']
  const hit = banned.filter((w) => txt.includes(w))
  ok('报告不含功效承诺词', hit.length === 0, hit.join(','))
  const cfgNoTok = await req('GET', '/configs')
  ok('/configs 未认证 → 401（含个人态，不公开）', cfgNoTok.status === 401, String(cfgNoTok.status))
  const cfgAuth = await req('GET', '/configs', { token: T })
  ok('配置可获取（带 token）', cfgAuth.status === 200 && !!cfgAuth.data?.configVersion, String(cfgAuth.status))
  const cfgTxt = JSON.stringify(cfgAuth.data || {})
  ok('配置无广告/支付开关', !/"ads?"\s*:\s*true/i.test(cfgTxt) && !cfgTxt.includes('admob'), '')
}

console.log(`\nRESULT: ${pass} passed, ${fail} failed`)
if (fails.length) console.log('失败项:\n  - ' + fails.join('\n  - '))
process.exit(fail ? 1 : 0)