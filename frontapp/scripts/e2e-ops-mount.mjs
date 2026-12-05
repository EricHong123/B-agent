// e2e-ops-mount.mjs — 运营后台真实 DOM 挂载测试（v1.15.1：真实登录表单 + 页面渲染）
// 用 jsdom + 真实 Vue 运行时挂载 /admin 全套页面，fetch 直连真后端，
// 断言渲染后的 DOM 中确实出现内容（而非空白）。这是「页面白屏」类缺陷的回归网。
//
// 运行：cd frontapp && node scripts/e2e-ops-mount.mjs   （需后端 8787 在跑）
// jsdom 为可选依赖（不写入 package.json）；缺失时本脚本自动跳过。
import { createRequire } from 'node:module'
import { readFileSync, writeFileSync, mkdirSync, rmSync, existsSync } from 'node:fs'

const require = createRequire(import.meta.url)
let JSDOM = null
for (const from of ['jsdom', '../../.tmp-e2e/node_modules/jsdom']) {
  try { JSDOM = require(from).JSDOM; break } catch { /* 尝试下一个位置 */ }
}
if (!JSDOM) {
  console.log('SKIP: 未安装 jsdom（可选依赖，不写入 package.json）。')
  console.log('  安装：mkdir -p ../.tmp-e2e && cd ../.tmp-e2e && npm i jsdom')
  process.exit(0)
}

const BASE = process.env.OPS_BASE || 'http://localhost:8787'
const nodeFetch = globalThis.fetch

// ---------- jsdom 环境 ----------
const dom = new JSDOM('<!doctype html><html><body></body></html>', {
  url: 'http://localhost/admin/dashboard',
  pretendToBeVisual: true
})
const { window } = dom
globalThis.window = window
globalThis.document = window.document
Object.defineProperty(globalThis, 'navigator', { value: window.navigator, configurable: true, writable: true })
globalThis.localStorage = window.localStorage
globalThis.sessionStorage = window.sessionStorage
globalThis.HTMLElement = window.HTMLElement
globalThis.Element = window.Element
globalThis.Node = window.Node
globalThis.SVGElement = window.SVGElement
globalThis.CustomEvent = window.CustomEvent
globalThis.Event = window.Event
globalThis.getComputedStyle = window.getComputedStyle.bind(window)
globalThis.history = window.history
globalThis.location = window.location
globalThis.addEventListener = window.addEventListener.bind(window)
globalThis.removeEventListener = window.removeEventListener.bind(window)
globalThis.matchMedia = window.matchMedia?.bind(window) || (() => ({ matches: false, addEventListener() {}, removeEventListener() {} }))
globalThis.requestAnimationFrame = (cb) => setTimeout(() => cb(Date.now()), 0)
globalThis.cancelAnimationFrame = (id) => clearTimeout(id)
// 相对路径请求打到真后端（等价于 vite 的 /api 代理）
window.fetch = (input, init) => nodeFetch(typeof input === 'string' && input.startsWith('/') ? BASE + input : input, init)
globalThis.fetch = window.fetch

const vue = await import('vue')
const { createRouter, createMemoryHistory, RouterView } = await import('vue-router')
const { parse, compileScript } = await import('@vue/compiler-sfc')
const { transform } = await import('esbuild')

let pass = 0, fail = 0
const ok = (name, cond, extra = '') => {
  if (cond) { pass += 1; console.log(`  ✓ ${name}`) }
  else { fail += 1; console.log(`  ✗ ${name} ${extra}`) }
}

// ---------- SFC/TS 编译为可 import 的 ESM ----------
// 产物放在 node_modules/.cache 下，保证 vue / vue-router 能被解析
const OUTDIR = new URL('../node_modules/.cache/ops-e2e/', import.meta.url)
mkdirSync(OUTDIR, { pathname: OUTDIR.pathname, recursive: true })
let seq = 0
const bare = (spec) => {
  if (spec.endsWith('.css') || spec.endsWith('.vue.css')) return 'data:text/javascript,export default {}'
  if (/^vue-router$/.test(spec) || spec.includes('vue-router')) return 'vue-router'
  if (/^vue$/.test(spec) || spec.endsWith('/vue')) return 'vue'
  return spec
}

async function emit(src, tag) {
  const js = (await transform(src, { loader: 'ts', format: 'esm' })).code
  const file = new URL(`${tag}.${seq++}.mjs`, OUTDIR)
  writeFileSync(file, js)
  return import(file.href)
}

const COMPONENTS = new Map()   // 相对路径 → 组件对象
const MODULE_URL = new Map()   // 绝对路径 → 已产出模块 URL

/** 递归编译本地依赖（.ts / .vue），把说明符改写成已产出模块的 URL */
async function resolveImports(code, abs) {
  const specs = [...code.matchAll(/(from\s*|import\s*\(\s*|import\s+)(['"])(\.[^'"]+)\2/g)]
  let out = code
  for (const m of specs) {
    const spec = m[3]
    const mapped = bare(spec)
    let target
    if (mapped !== spec) target = mapped
    else {
      const absSpec = new URL(spec, abs)
      const existsTs = existsSync(new URL(spec + '.ts', abs))
      const absKey = existsTs ? new URL(spec + '.ts', abs).href : absSpec.href
      target = MODULE_URL.get(absKey) || (await ensureModule(absKey))
    }
    out = out.split(`${m[1]}${m[2]}${spec}${m[2]}`).join(`${m[1]}${m[2]}${target}${m[2]}`)
  }
  return out
}

async function ensureModule(absHref) {
  if (MODULE_URL.has(absHref)) return MODULE_URL.get(absHref)
  const abs = new URL(absHref)
  const src = readFileSync(abs, 'utf8')
  const rel = decodeURIComponent(absHref.split('/frontapp')[1] || absHref)
  let outCode
  if (absHref.endsWith('.vue')) {
    const { descriptor } = parse(src, { filename: rel })
    const script = compileScript(descriptor, { id: rel, inlineTemplate: true })
    outCode = await resolveImports(script.content, abs)
  } else {
    outCode = await resolveImports(src, abs)
  }
  const tag = rel.replace(/[^a-zA-Z0-9]/g, '_').replace(/\.(mjs|ts|vue)$/, '')
  const file = new URL(`${tag}.${seq++}.mjs`, OUTDIR)
  writeFileSync(file, (await transform(outCode, { loader: 'ts', format: 'esm' })).code)
  MODULE_URL.set(absHref, file.href)
  return file.href
}

async function loadSFC(relPath) {
  if (COMPONENTS.has(relPath)) return COMPONENTS.get(relPath)
  const abs = new URL(relPath, import.meta.url)
  const url = await ensureModule(abs.href)
  const comp = (await import(url)).default
  COMPONENTS.set(relPath, comp)
  return comp
}

async function loadTS(relPath) {
  const abs = new URL(relPath, import.meta.url)
  const url = await ensureModule(abs.href)
  return import(url)
}

console.log('== 0) 编译并加载 ops 页面组件 ==')
const comps = {}
let loadOK = true
for (const n of ['Login', 'Layout', 'Dashboard', 'Users', 'Orders', 'Revenue', 'Codes', 'Reports', 'Retention', 'Admins']) {
  try {
    comps[n] = await loadSFC(`../src/views/ops/${n}.vue`)
    ok(`${n}.vue 编译加载`, !!comps[n])
  } catch (e) {
    loadOK = false
    ok(`${n}.vue 编译加载`, false, e.message)
  }
}
if (!loadOK) { console.log('\nRESULT: 组件编译失败，终止'); process.exit(1) }

console.log('== 1) 真实登录表单 → /me 校验 → 概览 ==')
const clientMod = await loadTS('../src/opsClient.ts')
clientMod.clearOpsToken()
const loginRouter = createRouter({
  history: createMemoryHistory(),
  routes: [
    { path: '/admin/login', component: comps.Login },
    {
      path: '/admin', component: comps.Layout,
      children: [
      { path: '', redirect: '/admin/dashboard' },
      { path: 'dashboard', component: comps.Dashboard },
      { path: 'users', component: comps.Users },
      { path: 'orders', component: comps.Orders },
      { path: 'revenue', component: comps.Revenue },
      { path: 'codes', component: comps.Codes },
      { path: 'reports', component: comps.Reports },
      { path: 'retention', component: comps.Retention },
      { path: 'admins', component: comps.Admins }
      ]
    }
  ]
})
const loginHost = window.document.createElement('div')
window.document.body.appendChild(loginHost)
await loginRouter.push('/admin/login')
await loginRouter.isReady()
const loginApp = vue.createApp({ render: () => vue.h(RouterView) })
loginApp.use(loginRouter)
const loginErrors = []
loginApp.config.errorHandler = (e) => loginErrors.push(e?.message || String(e))
loginApp.mount(loginHost)
await new Promise((r) => setTimeout(r, 100))
const loginInputs = loginHost.querySelectorAll('input')
ok('登录表单含用户名/密码输入', loginInputs.length === 2, `inputs=${loginInputs.length}`)
if (loginInputs.length === 2) {
  loginInputs[0].value = 'admin'
  loginInputs[0].dispatchEvent(new window.Event('input', { bubbles: true }))
  loginInputs[1].value = 'lezhi-ops-2026'
  loginInputs[1].dispatchEvent(new window.Event('input', { bubbles: true }))
  loginHost.querySelector('button.ops-btn')?.click()
}
await new Promise((r) => setTimeout(r, 1500))
ok('登录成功后跳转 /admin/dashboard', loginRouter.currentRoute.value.path === '/admin/dashboard', loginRouter.currentRoute.value.path)
ok('登录后会话 token 保留', !!clientMod.opsToken())
ok('登录后概览 DOM 已出现', loginHost.innerHTML.includes('累计营收'), loginHost.innerHTML.slice(0, 160))
ok('登录与挂载无 Vue 异常', loginErrors.length === 0, loginErrors.join(' | '))
loginApp.unmount()
loginHost.remove()

console.log('== 1.5) 旧会话迟到 401 不得踢掉新登录 ==')
const realFetch = globalThis.fetch
let oldMeStarted = false
let releaseOldMe
const fakeResponse = (status, data = {}) => ({ status, ok: status >= 200 && status < 300, json: async () => data })
globalThis.fetch = (input, init = {}) => {
  const auth = init.headers?.Authorization || ''
  if (input === '/api/ops/me' && auth === 'Bearer old-session') {
    oldMeStarted = true
    return new Promise((resolve) => { releaseOldMe = () => resolve(fakeResponse(401, { reason: 'unauthorized' })) })
  }
  // 旧 dashboard 请求也不能抢先清掉 token；只让旧 /me 的迟到 401 触发竞态。
  if (auth === 'Bearer old-session' && input === '/api/ops/overview') return Promise.resolve(fakeResponse(200, { users: 1, revenue: 0 }))
  if (auth === 'Bearer old-session' && String(input).startsWith('/api/ops/trend')) return Promise.resolve(fakeResponse(200, { trend: [] }))
  return realFetch(input, init)
}
clientMod.saveOpsToken('old-session')
const raceRouter = createRouter({
  history: createMemoryHistory(),
  routes: [
    { path: '/admin/login', component: comps.Login },
    { path: '/admin', component: comps.Layout, children: [
      { path: '', redirect: '/admin/dashboard' },
      { path: 'dashboard', component: comps.Dashboard },
      { path: 'users', component: comps.Users },
      { path: 'orders', component: comps.Orders },
      { path: 'revenue', component: comps.Revenue },
      { path: 'codes', component: comps.Codes },
      { path: 'reports', component: comps.Reports },
      { path: 'retention', component: comps.Retention },
      { path: 'admins', component: comps.Admins }
    ] }
  ]
})
const raceHost = window.document.createElement('div')
window.document.body.appendChild(raceHost)
await raceRouter.push('/admin/dashboard')
await raceRouter.isReady()
const raceApp = vue.createApp({ render: () => vue.h(RouterView) })
raceApp.use(raceRouter)
raceApp.mount(raceHost)
await new Promise((r) => setTimeout(r, 100))
ok('旧 token 的 /me 校验保持挂起', oldMeStarted)
clientMod.clearOpsToken()
await raceRouter.push('/admin/login')
await new Promise((r) => setTimeout(r, 50))
const raceInputs = raceHost.querySelectorAll('input')
if (raceInputs.length === 2) {
  raceInputs[0].value = 'admin'
  raceInputs[0].dispatchEvent(new window.Event('input', { bubbles: true }))
  raceInputs[1].value = 'lezhi-ops-2026'
  raceInputs[1].dispatchEvent(new window.Event('input', { bubbles: true }))
  raceHost.querySelector('button.ops-btn')?.click()
}
await new Promise((r) => setTimeout(r, 1500))
const freshToken = clientMod.opsToken()
ok('旧会话挂起期间仍可完成新登录', !!freshToken && raceRouter.currentRoute.value.path === '/admin/dashboard', raceRouter.currentRoute.value.path)
if (releaseOldMe) releaseOldMe()
await new Promise((r) => setTimeout(r, 250))
ok('旧 /me 的迟到 401 不会清新 token', !!freshToken && clientMod.opsToken() === freshToken)
ok('迟到 401 不会把新页面踢回登录', raceRouter.currentRoute.value.path === '/admin/dashboard', raceRouter.currentRoute.value.path)
raceApp.unmount()
raceHost.remove()
globalThis.fetch = realFetch

console.log('== 1.6) 无会话页面发出的迟到 401 不得清新登录 ==')
const delegateFetch = globalThis.fetch
const pendingAnonymous = []
globalThis.fetch = (input, init = {}) => {
  const auth = init.headers?.Authorization || ''
  if (!auth && (input === '/api/ops/overview' || String(input).startsWith('/api/ops/trend'))) {
    return new Promise((resolve) => pendingAnonymous.push(() => resolve(fakeResponse(401, { reason: 'unauthorized' }))))
  }
  return delegateFetch(input, init)
}
clientMod.clearOpsToken()
const anonRouter = createRouter({
  history: createMemoryHistory(),
  routes: [
    { path: '/admin/login', component: comps.Login },
    { path: '/admin', component: comps.Layout, children: [
      { path: '', redirect: '/admin/dashboard' },
      { path: 'dashboard', component: comps.Dashboard },
      { path: 'users', component: comps.Users },
      { path: 'orders', component: comps.Orders },
      { path: 'revenue', component: comps.Revenue },
      { path: 'codes', component: comps.Codes },
      { path: 'reports', component: comps.Reports },
      { path: 'retention', component: comps.Retention },
      { path: 'admins', component: comps.Admins }
    ] }
  ]
})
const anonHost = window.document.createElement('div')
window.document.body.appendChild(anonHost)
await anonRouter.push('/admin/dashboard')
await anonRouter.isReady()
const anonApp = vue.createApp({ render: () => vue.h(RouterView) })
anonApp.use(anonRouter)
anonApp.mount(anonHost)
await new Promise((r) => setTimeout(r, 100))
ok('无 token 的概览/趋势请求先挂起', pendingAnonymous.length === 2, `pending=${pendingAnonymous.length}`)
ok('无会话后台入口回到登录页', anonRouter.currentRoute.value.path === '/admin/login', anonRouter.currentRoute.value.path)
const anonInputs = anonHost.querySelectorAll('input')
if (anonInputs.length === 2) {
  anonInputs[0].value = 'admin'
  anonInputs[0].dispatchEvent(new window.Event('input', { bubbles: true }))
  anonInputs[1].value = 'lezhi-ops-2026'
  anonInputs[1].dispatchEvent(new window.Event('input', { bubbles: true }))
  anonHost.querySelector('button.ops-btn')?.click()
}
await new Promise((r) => setTimeout(r, 1500))
const anonFresh = clientMod.opsToken()
ok('匿名旧请求仍挂起时新登录成功', !!anonFresh && anonRouter.currentRoute.value.path === '/admin/dashboard', anonRouter.currentRoute.value.path)
for (const finish of pendingAnonymous) finish()
await new Promise((r) => setTimeout(r, 250))
ok('匿名旧请求迟到 401 不清新 token', !!anonFresh && clientMod.opsToken() === anonFresh)
ok('匿名迟到 401 不把后台踢回登录页', anonRouter.currentRoute.value.path === '/admin/dashboard', anonRouter.currentRoute.value.path)
anonApp.unmount()
anonHost.remove()
globalThis.fetch = delegateFetch

console.log('== 2) 真实挂载各页面，断言 DOM 有内容 ==')
const router = createRouter({
  history: createMemoryHistory(),
  routes: [{
    path: '/admin', component: comps.Layout,
    children: [
      { path: '', redirect: '/admin/dashboard' },
      { path: 'dashboard', component: comps.Dashboard },
      { path: 'users', component: comps.Users },
      { path: 'orders', component: comps.Orders },
      { path: 'revenue', component: comps.Revenue },
      { path: 'codes', component: comps.Codes },
      { path: 'reports', component: comps.Reports },
      { path: 'retention', component: comps.Retention },
      { path: 'admins', component: comps.Admins }
    ]
  }]
})

const CASES = [
  ['/admin/dashboard', ['用户总数', '累计营收'], '概览指标'],
  ['/admin/users', ['****'], '用户列表脱敏手机号'],
  ['/admin/orders', ['订单管理'], '订单页'],
  ['/admin/revenue', ['营收分析'], '营收页'],
  ['/admin/codes', ['授权码'], '授权码页'],
  ['/admin/reports', ['报表'], '报表页'],
  ['/admin/retention', ['留存'], '留存页'],
  ['/admin/admins', ['管理员'], '管理员页']
]

for (const [path, needles, label] of CASES) {
  const host = window.document.createElement('div')
  window.document.body.appendChild(host)
  const errors = []
  let app = null
  try {
    await router.push(path)
    await router.isReady()
    app = vue.createApp({ render: () => vue.h(RouterView) })
    app.use(router)
    app.config.errorHandler = (e) => errors.push(e?.message || String(e))
    const warns = []
    app.config.warnHandler = (msg) => warns.push(msg)
    app.mount(host)
    await new Promise((r) => setTimeout(r, 1200)) // 等 onMounted 异步请求返回并渲染
    const html = host.innerHTML
    const hit = needles.filter((n) => html.includes(n))
    const good = errors.length === 0 && hit.length > 0 && html.length > 200
    ok(`${path} → ${label}${good ? '' : '（异常！）'}`, good,
      errors.length ? `errors=${errors.join(' | ')}` : `命中=${hit.join(',')} html长度=${html.length} warns=${warns.slice(0, 2).join(' | ')}`)
  } catch (e) {
    ok(`${path} → ${label}`, false, `挂载异常 ${e.message}`)
  } finally {
    try { app?.unmount() } catch { /* noop */ }
    host.remove()
  }
}

console.log(`\nRESULT: ${pass} passed, ${fail} failed`)
rmSync(OUTDIR, { recursive: true, force: true })
process.exit(fail ? 1 : 0)