// smoke-ops.mjs — v1.13.0 运营管理平台冒烟：鉴权/角色/脱敏/授权码状态机/登录锁定（沙箱 8787）
// 运行：node --experimental-strip-types scripts/smoke-ops.mjs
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
const ops = (token, path, opts = {}) => j(`${B}/ops${path}`, { ...opts, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) } })

async function regUser(phone) {
  await j(`${B}/auth/send-code`, { method: 'POST', body: JSON.stringify({ phone }) })
  const v = await j(`${B}/auth/verify`, { method: 'POST', body: JSON.stringify({ phone, code: '123456' }) })
  return v.data?.token || ''
}

/** 模块级 token：供后续测试组复用（原为块级作用域） */
let T = ''
let FT = ''

console.log('== 1) 管理员鉴权 ==')
{
  const bad = await ops(null, '/login', { method: 'POST', body: JSON.stringify({ username: 'admin', password: 'definitely-wrong' }) })
  ok('错误密码 → 401', bad.status === 401, String(bad.status))
  const lg = await ops(null, '/login', { method: 'POST', body: JSON.stringify({ username: process.env.LEZHI_OPS_USER || 'admin', password: process.env.LEZHI_OPS_PASS || 'lezhi-ops-2026' }) })
  ok('owner 登录 → token + role', lg.status === 200 && lg.data?.token && lg.data?.admin?.role === 'owner', JSON.stringify(lg.data?.admin))
  T = lg.data.token
  const noTok = await ops(null, '/overview')
  ok('无 token → 401', noTok.status === 401, String(noTok.status))
  const userTok = await regUser(`137${S.slice(1)}1`)
  const cross = await j(`${B}/ops/overview`, { headers: { Authorization: `Bearer ${userTok}` } })
  ok('用户 token 打 ops → 401（会话体系分离）', cross.status === 401, String(cross.status))

  console.log('== 2) 数据端点 ==')
  const ov = await ops(T, '/overview')
  ok('overview 结构完整', typeof ov.data?.users === 'number' && 'revenue' in ov.data && 'members' in ov.data, JSON.stringify(ov.data))
  const us = await ops(T, `/users?q=137${S.slice(1)}1&size=5`)
  ok('用户检索命中 + 手机号脱敏', us.data?.total >= 1 && us.data?.items?.[0]?.phoneMasked?.includes('****'), JSON.stringify(us.data?.items?.[0]))
  const usAll = await ops(T, '/users?size=100')
  ok('全量响应无完整 11 位手机号形态', !/"1[0-9]{10}"/.test(JSON.stringify(usAll.data)), 'leak')
  const od = await ops(T, '/orders?size=5')
  ok('订单聚合结构', typeof od.data?.total === 'number' && Array.isArray(od.data?.items), JSON.stringify(od.data).slice(0, 80))
  const rv = await ops(T, '/revenue?range=day')
  ok('营收聚合（total/payers/arppu）', typeof rv.data?.total === 'number' && 'arppu' in rv.data, JSON.stringify(rv.data))
  const tr = await ops(T, '/trend?days=7')
  ok('趋势 7 天数组', tr.data?.trend?.length === 7, String(tr.data?.trend?.length))

  console.log('== 3) 授权码状态机 ==')
  const gen = await ops(T, '/codes/generate', { method: 'POST', body: JSON.stringify({ count: 2, days: 30, channel: 'smoke', note: '冒烟' }) })
  const codes = gen.data?.codes || []
  ok('批量生成 2 个（LEZHI- 码面）', codes.length === 2 && codes.every((c) => /^LEZHI-[A-Z2-9]{4}-[A-Z2-9]{4}$/.test(c)), JSON.stringify(codes))
  const cl = await ops(T, '/codes?status=fresh&size=50')
  ok('新码状态 fresh', cl.data?.items?.some((c) => codes.includes(c.code) && c.status === 'fresh'), '')
  const rvk = await ops(T, '/codes/revoke', { method: 'POST', body: JSON.stringify({ code: codes[0] }) })
  ok('撤销成功', rvk.data?.ok === true, JSON.stringify(rvk.data))
  const ut = await regUser(`137${S.slice(1)}2`)
  const red = await j(`${B}/membership/redeem`, { method: 'POST', headers: { Authorization: `Bearer ${ut}` }, body: JSON.stringify({ code: codes[0] }) })
  ok('已撤销码兑换 → invalid', red.data?.ok === false && red.data?.reason === 'invalid', JSON.stringify(red.data))

  console.log('== 4) 角色权限与登录锁定 ==')
  const weak = await ops(T, '/admins', { method: 'POST', body: JSON.stringify({ username: 'fin1', name: '财务', role: 'finance', password: '123' }) })
  ok('弱密码创建 → 400', weak.status === 400 && weak.data?.reason === 'weak_password', JSON.stringify(weak.data))
  const cre = await ops(T, '/admins', { method: 'POST', body: JSON.stringify({ username: 'fin_' + S.slice(1, 5), name: '财务甲', role: 'finance', password: 'finance-pass-1' }) })
  ok('owner 创建 finance 管理员', cre.data?.ok === true, JSON.stringify(cre.data))
  const fU = cre.data?.admin?.username
  const fl = await ops(null, '/login', { method: 'POST', body: JSON.stringify({ username: fU, password: 'finance-pass-1' }) })
  ok('finance 登录成功', fl.data?.ok === true && fl.data?.admin?.role === 'finance', '')
  FT = fl.data?.token
  const fUsers = await ops(FT, '/users')
  ok('finance 查用户 → 403', fUsers.status === 403, String(fUsers.status))
  const fOrders = await ops(FT, '/orders')
  ok('finance 查订单 → 200', fOrders.status === 200, String(fOrders.status))
  const fAdmins = await ops(FT, '/admins', { method: 'POST', body: JSON.stringify({ username: 'x1', role: 'ops', password: 'whatever-123' }) })
  ok('finance 建管理员 → 403', fAdmins.status === 403, String(fAdmins.status))
  for (let i = 0; i < 5; i++) await ops(null, '/login', { method: 'POST', body: JSON.stringify({ username: fU, password: 'wrong-pass' }) })
  const lock = await ops(null, '/login', { method: 'POST', body: JSON.stringify({ username: fU, password: 'finance-pass-1' }) })
  ok('连错 5 次 → 锁定 423', lock.status === 423 && lock.data?.reason === 'locked', JSON.stringify(lock.data))
}

console.log('== 5) v1.14.0 导出与渠道效果 ==')
{
  const eu = await ops(T, '/export/users')
  ok('用户导出 200 + CSV 头', eu.status === 200 && typeof eu.data?.csv === 'string' && eu.data.csv.startsWith('\uFEFF'), String(eu.status))
  ok('用户导出仅脱敏号码（无完整 11 位）', !/(^|[^\d])1[3-9]\d{9}([^\d]|$)/.test((eu.data?.csv || '').replace(/"/g, '')))
  ok('用户导出含表头与数据行', (eu.data?.csv || '').split('\r\n').length >= 2)
  const eum = await ops(T, '/export/users?member=member')
  ok('按会员筛选导出可用', eum.status === 200, String(eum.status))
  const eo = await ops(T, '/export/orders')
  ok('订单导出 200 + 表头', eo.status === 200 && (eo.data?.csv || '').includes('订单号'), String(eo.status))
  const st = await ops(T, '/codes/stats')
  ok('渠道效果 200 + 结构完整', st.status === 200 && Array.isArray(st.data?.channels) && !!st.data?.totals, String(st.status))
  const tot = st.data?.totals || {}
  ok('汇总口径自洽（发放=核销+撤销+未用）', tot.issued === (tot.used || 0) + (tot.revoked || 0) + (tot.unused || 0), JSON.stringify(tot))
  // 权限：finance 无 users 权限 → 用户导出 403
  const fe = await ops(FT, '/export/users')
  ok('finance 导出用户 → 403', fe.status === 403, String(fe.status))
  const feo = await ops(FT, '/export/orders')
  ok('finance 导出订单 → 200', feo.status === 200, String(feo.status))
  // 无 token
  const an = await ops(null, '/export/users')
  ok('无 token 导出 → 401', an.status === 401, String(an.status))
}

console.log('== 6) v1.15.0 留存漏斗 ==')
{
  const r = await ops(T, '/retention')
  ok('留存接口 200 + 结构完整', r.status === 200 && !!r.data?.totals && Array.isArray(r.data?.cohorts), String(r.status))
  const t = r.data?.totals || {}
  ok('留存率口径自洽（0 ≤ Dn ≤ 100）', [t.d1Rate, t.d7Rate, t.d30Rate].every((x) => typeof x === 'number' && x >= 0 && x <= 100), JSON.stringify(t))
  ok('D1 人数不超过注册数', (t.d1 || 0) <= (t.registered || 0), `${t.d1} > ${t.registered}`)
  const c = (r.data?.cohorts || [])[0]
  ok('批次行含注册日与计数', !!c && !!c.date && typeof c.reg === 'number', JSON.stringify(c))
  const noTok = await ops(null, '/retention')
  ok('无 token 留存 → 401', noTok.status === 401, String(noTok.status))
  const fin = await ops(FT, '/retention')
  ok('finance 可看留存（reports 权限）', fin.status === 200, String(fin.status))
  const sup = await ops(T, '/retention')
  ok('owner 可看留存', sup.status === 200, String(sup.status))
}

console.log(`\nRESULT: ${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)