// smoke-hardening.mjs — 边界与安全探测（v1.14.1）
// 目标：用代码主动找缺陷（非法入参、越权、注入形态、边界值、幂等性），
// 而不是只测正常路径。发现的问题直接修复后，本脚本转为长期回归网。
// 用法：node scripts/smoke-hardening.mjs   （需后端 8787 在跑）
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
  } catch (e) { return { status: 0, data: null, err: e.message } }
}
const S = String(Date.now()).slice(-6)

/* ============ 1) 运营平台：非法入参与边界 ============ */
console.log('== 1) ops 入参边界 ==')
const lg = await req('POST', '/ops/login', { body: { username: process.env.LEZHI_OPS_USER || 'admin', password: process.env.LEZHI_OPS_PASS || 'lezhi-ops-2026' } })
ok('owner 登录成功', lg.status === 200 && !!lg.data?.token, String(lg.status))
const T = lg.data?.token || ''

// 分页与 size 边界
const p0 = await req('GET', '/ops/users?page=0&size=5', { token: T })
ok('page=0 归一为第 1 页', p0.status === 200 && p0.data?.page === 1, JSON.stringify(p0.data?.page))
const pNeg = await req('GET', '/ops/users?page=-3&size=5', { token: T })
ok('page=-3 不返回 5xx', pNeg.status === 200 && pNeg.data?.page === 1, String(pNeg.status))
const pHuge = await req('GET', '/ops/users?page=99999&size=20', { token: T })
ok('超大页码返回空列表而非报错', pHuge.status === 200 && Array.isArray(pHuge.data?.items) && pHuge.data.items.length === 0, String(pHuge.status))
const sBig = await req('GET', '/ops/users?size=99999', { token: T })
ok('size 超限被夹到 100', sBig.status === 200 && sBig.data?.size <= 100, String(sBig.data?.size))
const sNaN = await req('GET', '/ops/users?page=abc&size=xyz', { token: T })
ok('非数字分页参数不崩', sNaN.status === 200, String(sNaN.status))

// 注入形态：不应引发 5xx 或数据泄漏
const inj = await req('GET', "/ops/users?q=' OR 1=1--", { token: T })
ok('SQL 注入形态字符串安全（200 且无泄漏）', inj.status === 200 && !/' OR 1=1/.test(JSON.stringify(inj.data)), String(inj.status))
const inj2 = await req('GET', '/ops/users?q=<script>alert(1)</script>', { token: T })
ok('XSS 形态查询安全', inj2.status === 200, String(inj2.status))

// 营收 range 非法值
const rBad = await req('GET', '/ops/revenue?range=yearly', { token: T })
ok('非法 range 回退默认而非 5xx', rBad.status === 200 && Array.isArray(rBad.data?.series), String(rBad.status))
const tBad = await req('GET', '/ops/trend?days=99999', { token: T })
ok('trend days 超限被夹制', tBad.status === 200 && (tBad.data?.trend?.length ?? 0) <= 90, String(tBad.data?.trend?.length))
const tZero = await req('GET', '/ops/trend?days=0', { token: T })
ok('trend days=0 不崩', tZero.status === 200, String(tZero.status))

/* ============ 2) 授权码：幂等与非法操作 ============ */
console.log('== 2) 授权码边界 ==')
const g0 = await req('POST', '/ops/codes/generate', { token: T, body: { count: 0, days: 30 } })
ok('生成 0 个 → 400 而非静默成功', g0.status === 400, String(g0.status))
const gNeg = await req('POST', '/ops/codes/generate', { token: T, body: { count: -5, days: 30 } })
ok('生成负数 → 400', gNeg.status === 400, String(gNeg.status))
const gBig = await req('POST', '/ops/codes/generate', { token: T, body: { count: 9999, days: 30 } })
ok('生成超 500 → 400（防误操作刷码）', gBig.status === 400, String(gBig.status))
const gNoDays = await req('POST', '/ops/codes/generate', { token: T, body: { count: 2 } })
ok('缺省天数有合理默认值', gNoDays.status === 200 && (gNoDays.data?.days ?? 0) > 0, JSON.stringify(gNoDays.data?.days))
const gen = await req('POST', '/ops/codes/generate', { token: T, body: { count: 2, days: 7, channel: 'harden' } })
const newCodes = gen.data?.codes || []
ok('正常生成 2 个', gen.status === 200 && newCodes.length === 2, String(newCodes.length))
const rv = await req('POST', '/ops/codes/revoke', { token: T, body: { code: newCodes[0] } })
ok('撤销成功', rv.status === 200, String(rv.status))
const rv2 = await req('POST', '/ops/codes/revoke', { token: T, body: { code: newCodes[0] } })
ok('重复撤销幂等（不报错）', rv2.status === 200 || rv2.status === 400, String(rv2.status))
const rvX = await req('POST', '/ops/codes/revoke', { token: T, body: { code: 'LEZHI-XXXX-XXXX' } })
ok('撤销不存在的码不 5xx', rvX.status !== 500 && rvX.status !== 0, String(rvX.status))
const rvEmpty = await req('POST', '/ops/codes/revoke', { token: T, body: {} })
ok('空码撤销被拒', rvEmpty.status === 400, String(rvEmpty.status))

/* ============ 3) 管理员：唯一性与自禁用保护 ============ */
console.log('== 3) 管理员边界 ==')
const me0 = await req('GET', '/ops/me', { token: T })
const selfId = me0.data?.admin?.id
const dupU = 'dup_' + S
const a1 = await req('POST', '/ops/admins', { token: T, body: { username: dupU, role: 'ops', password: 'strong-pass-1' } })
ok('创建管理员成功', a1.status === 200, String(a1.status))
const a2 = await req('POST', '/ops/admins', { token: T, body: { username: dupU, role: 'ops', password: 'strong-pass-2' } })
ok('重复用户名被拒（唯一性）', a2.status === 400 || a2.status === 409, String(a2.status))
const aBadRole = await req('POST', '/ops/admins', { token: T, body: { username: 'r' + S, role: 'superuser', password: 'strong-pass-1' } })
ok('非法角色被拒', aBadRole.status === 400, String(aBadRole.status))
const aShort = await req('POST', '/ops/admins', { token: T, body: { username: 's' + S, role: 'ops', password: '123' } })
ok('弱密码被拒', aShort.status === 400, String(aShort.status))
const aNoUser = await req('POST', '/ops/admins', { token: T, body: { role: 'ops', password: 'strong-pass-1' } })
ok('缺用户名被拒', aNoUser.status === 400, String(aNoUser.status))
const selfDis = await req('POST', '/ops/admins/status', { token: T, body: { id: selfId, status: 'disabled' } })
ok('禁止禁用自己', selfDis.status === 400 || selfDis.status === 403, String(selfDis.status))
const disOther = await req('POST', '/ops/admins/status', { token: T, body: { id: a1.data?.admin?.id, status: 'disabled' } })
ok('禁用他人成功', disOther.status === 200, String(disOther.status))
const loginDis = await req('POST', '/ops/login', { body: { username: dupU, password: 'strong-pass-2' } })
ok('被禁用管理员无法登录', loginDis.status === 401, String(loginDis.status))

/* ============ 4) 会话安全 ============ */
console.log('== 4) 会话安全 ==')
const forged = await req('GET', '/ops/overview', { token: 'f'.repeat(48) })
ok('伪造 token → 401', forged.status === 401, String(forged.status))
const shortTok = await req('GET', '/ops/overview', { token: 'abc' })
ok('畸形 token → 401', shortTok.status === 401, String(shortTok.status))
const noScheme = await req('GET', '/ops/overview', { token: T })
// 用非 Bearer 形态（直接放 query）应无效
const queryTok = await req('GET', `/ops/overview?token=${T}`)
ok('token 放 query 无效（仅认 Authorization 头）', queryTok.status === 401, String(queryTok.status))
const cp1 = await req('POST', '/ops/change-password', { token: T, body: { oldPassword: 'wrong-old', newPassword: 'newstrong-1' } })
ok('原密码错误 → 拒绝改密', cp1.status === 400 || cp1.status === 401, String(cp1.status))
const cp2 = await req('POST', '/ops/change-password', { token: T, body: { oldPassword: 'x', newPassword: 'y' } })
ok('弱新密码 → 拒绝', cp2.status === 400, String(cp2.status))

/* ============ 5) 用户端 API：越权与非法入参 ============ */
console.log('== 5) 用户端 API 边界 ==')
// 无 token 访问受保护端点
for (const p of ['/state', '/orders', '/report']) {
  const r = await req('GET', p)
  ok(`无 token ${p} → 401`, r.status === 401, String(r.status))
}
// 注册一个用户用于后续
const phone = `139${S}00`.slice(0, 11)
const code = await req('POST', '/auth/send-code', { body: { phone } })
ok('发送验证码', code.status === 200 || code.status === 201, String(code.status))
const v = await req('POST', '/auth/verify', { body: { phone, code: '123456' } })
ok('校验验证码（沙箱码 123456）', v.status === 200 && !!v.data?.token, JSON.stringify(v.data).slice(0, 80))
const UT = v.data?.token || ''
if (UT) {
  const st = await req('GET', '/state', { token: UT })
  ok('新用户 state 可读', st.status === 200, String(st.status))
  const badRedeem = await req('POST', '/membership/redeem', { token: UT, body: { code: 'LEZHI-NOPE-0000' } })
  ok('兑换无效码 → 拒绝且不 5xx', badRedeem.status >= 400 && badRedeem.status < 500, String(badRedeem.status))
  const buyBad = await req('POST', '/membership/purchase', { token: UT, body: { plan: 'lifetime' } })
  ok('非法套餐被拒', buyBad.status >= 400 && buyBad.status < 500, String(buyBad.status))
  // 契约说明：业务拒绝走 200 + accepted:false（前端依赖该契约做离线回落，
  // 改成 4xx 会让前端落到本地乐观逻辑，反而危险）。因此断言重点是「确实没发放」。
  const before = await req('GET', '/state', { token: UT })
  const coinsBefore = before.data?.coins
  const shopBad = await req('POST', '/shop/redeem', { token: UT, body: { skuId: 'sk_not_exist' } })
  ok('非法商品 → accepted:false + code:not_found', shopBad.status === 200 && shopBad.data?.accepted === false && shopBad.data?.code === 'not_found', JSON.stringify(shopBad.data))
  const after = await req('GET', '/state', { token: UT })
  ok('非法商品未扣币未发放', after.data?.coins === coinsBefore && JSON.stringify(after.data?.owned) === JSON.stringify(before.data?.owned), `币 ${coinsBefore}→${after.data?.coins}`)
  const shopNoId = await req('POST', '/shop/redeem', { token: UT, body: {} })
  ok('缺 skuId 不发放', shopNoId.data?.accepted !== true, JSON.stringify(shopNoId.data))
  const bigEvt = await req('POST', '/events', { token: UT, body: { events: Array.from({ length: 500 }, (_, i) => ({ name: 'e' + i, ts: Date.now() })) } })
  ok('批量埋点有上限保护（不 5xx）', bigEvt.status < 500, String(bigEvt.status))
  // 运营平台脱敏：新用户不应在导出中出现完整号码
  const exp = await req('GET', '/ops/export/users', { token: T })
  ok('导出仍无完整手机号（含新用户）', !/(^|[^\d])1[3-9]\d{9}([^\d]|$)/.test((exp.data?.csv || '').replace(/"/g, '')))
}

/* ============ 6) 服务端健壮性 ============ */
console.log('== 6) 健壮性 ==')
const nf = await req('GET', '/ops/nonexistent')
ok('未知 ops 路径 → 404', nf.status === 404, String(nf.status))
const badJson = await fetch(B + '/ops/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{not json' }).catch(() => null)
ok('畸形 JSON 请求体不 5xx', badJson ? badJson.status < 500 : true, badJson ? String(badJson.status) : 'n/a')
const noBody = await req('POST', '/ops/login', {})
ok('空请求体登录 → 明确拒绝/锁定（401/423），非 5xx', noBody.status === 401 || noBody.status === 423, String(noBody.status))
const hz = await req('GET', '/healthz')
ok('healthz 可用', hz.status === 200, String(hz.status))

console.log(`\nRESULT: ${pass} passed, ${fail} failed`)
if (fails.length) console.log('失败项:\n  - ' + fails.join('\n  - '))
process.exit(fail ? 1 : 0)