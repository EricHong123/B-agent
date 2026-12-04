// e2e-ops-mount.mjs — 运营后台真实 DOM 挂载测试（v1.13.5）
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
for (const n of ['Layout', 'Dashboard', 'Users', 'Orders', 'Revenue', 'Codes', 'Reports', 'Retention', 'Admins']) {
  try {
    comps[n] = await loadSFC(`../src/views/ops/${n}.vue`)
    ok(`${n}.vue 编译加载`, !!comps[n])
  } catch (e) {
    loadOK = false
    ok(`${n}.vue 编译加载`, false, e.message)
  }
}
if (!loadOK) { console.log('\nRESULT: 组件编译失败，终止'); process.exit(1) }

console.log('== 1) 登录并写入会话 ==')
const lg = await nodeFetch(`${BASE}/api/ops/login`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ username: 'admin', password: 'lezhi-ops-2026' })
}).then((r) => r.json())
ok('登录拿到 token', !!lg?.token)
if (!lg?.token) { console.log(`\nRESULT: ${pass} passed, ${fail} failed`); process.exit(1) }
const clientMod = await loadTS('../src/opsClient.ts')
clientMod.saveOpsToken(lg.token)
ok('会话写入后可读回', clientMod.opsToken() === lg.token)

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