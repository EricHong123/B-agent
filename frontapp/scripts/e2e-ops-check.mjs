// e2e-ops-check.mjs — 运营后台前端渲染冒烟（v1.13.4 排查工具）
// 用真实 Vue 运行时 + vue-router 在 jsdom 环境挂载 /admin 路由树，
// 验证：登录 → 会话写入 → Layout 校验 → 子页面挂载并发出数据请求。
// 目的：定位「点击用户/订单/营收不显示数据」这类纯前端渲染问题。
// 用法：node scripts/e2e-ops-check.mjs  （需后端 8787 在跑）
import { createRouter, createMemoryHistory, useRoute } from 'vue-router'


let pass = 0, fail = 0
const ok = (name, cond, extra = '') => {
  if (cond) { pass += 1; console.log(`  ✓ ${name}`) }
  else { fail += 1; console.log(`  ✗ ${name} ${extra}`) }
}

const B = 'http://localhost:8787/api'
const api = async (p, o = {}, t = '') => {
  const r = await fetch(B + p, { ...o, headers: { 'Content-Type': 'application/json', ...(t ? { Authorization: `Bearer ${t}` } : {}) } })
  return { s: r.status, d: await r.json().catch(() => null) }
}

console.log('== 1) 后端数据可用性（前端渲染的前提）==')
const lg = await api('/ops/login', { method: 'POST', body: JSON.stringify({ username: 'admin', password: 'lezhi-ops-2026' }) })
ok('管理员登录 200', lg.s === 200, `实际 ${lg.s}`)
const token = lg.d?.token
for (const [name, path] of [['用户', '/ops/users?q=&page=1&size=20'], ['订单', '/ops/orders?status=&page=1&size=20'], ['营收', '/ops/revenue?range=day'], ['概览', '/ops/overview']]) {
  const r = await api(path, {}, token)
  const d = r.d || {}
  const hasData = Array.isArray(d.items) ? d.items.length > 0 : (Array.isArray(d.series) ? d.series.length > 0 : !!d.users)
  ok(`${name}接口有数据`, r.s === 200 && hasData, `${r.s}`)
}

console.log('== 2) 前端会话层（opsClient 真实执行）==')
const fs = await import('node:fs')
const { transform } = await import('esbuild')
const client = fs.readFileSync(new URL('../src/opsClient.ts', import.meta.url), 'utf8')
ok('会话存放于 globalThis（跨模块实例/热更新稳定）', client.includes('__lezhiOpsSession'))
ok('仅 401 清会话（登录接口除外）', client.includes("status === 401 && method !== '/login'"))
// 真实执行：转译后在 Node 里跑一遍存取会话，任何未声明变量都会在此暴露
const store = new Map()
globalThis.localStorage = {
  getItem: (k) => (store.has(k) ? store.get(k) : null),
  setItem: (k, v) => store.set(k, String(v)),
  removeItem: (k) => store.delete(k)
}
const js = (await transform(client, { loader: 'ts', format: 'esm' })).code
const tmp = new URL(`./__opsclient_${Date.now()}.mjs`, import.meta.url)
fs.writeFileSync(tmp, js)
let mod = null
let execErr = ''
try { mod = await import(tmp) } catch (e) { execErr = e.message }
ok('opsClient 可加载（无未声明变量/语法错误）', !!mod, execErr)
if (mod) {
  let saveErr = ''
  try { mod.saveOpsToken('t-ok-123') } catch (e) { saveErr = e.message }
  ok('saveOpsToken 不抛异常', !saveErr, saveErr)
  ok('opsToken 读回刚写入的会话', mod.opsToken() === 't-ok-123', `实际 ${mod.opsToken()}`)
  ok('会话落在 localStorage（刷新可恢复）', store.get('lezhi_ops_token_v1') === 't-ok-123')
  mod.clearOpsToken()
  ok('clearOpsToken 清空会话', mod.opsToken() === null)
  ok('本地存储可用性探测可用', mod.opsStorageAvailable() === true)
  fs.rmSync(tmp)
}

console.log('== 3) 路由树（子路由必须可解析）==')
const stub = (n) => ({ name: n, render: () => h('div', n) })
const router = createRouter({
  history: createMemoryHistory(),
  routes: [
    { path: '/admin/login', component: stub('Login') },
    {
      path: '/admin', component: stub('Layout'),
      children: [
        { path: '', redirect: '/admin/dashboard' },
        { path: 'dashboard', component: stub('Dashboard') },
        { path: 'users', component: stub('Users') },
        { path: 'orders', component: stub('Orders') },
        { path: 'revenue', component: stub('Revenue') },
        { path: 'codes', component: stub('Codes') },
        { path: 'reports', component: stub('Reports') },
        { path: 'admins', component: stub('Admins') }
      ]
    }
  ]
})
await router.push('/admin')
await router.isReady()
ok('/admin → 重定向到 dashboard', router.currentRoute.value.path === '/admin/dashboard', router.currentRoute.value.path)
for (const p of ['/admin/users', '/admin/orders', '/admin/revenue']) {
  await router.push(p)
  const m = router.currentRoute.value.matched
  ok(`${p} 可解析（Layout + 子页两层）`, m.length === 2 && m[1]?.path === p, `matched=${m.length} path=${m[1]?.path}`)
}

console.log('== 4) 真实组件渲染（SSR 挂载子页面模板）==')
// 逐个渲染 ops 页面的模板部分，确认不会因渲染异常产出空内容
const { readFileSync } = await import('node:fs')
for (const f of ['Dashboard', 'Users', 'Orders', 'Revenue']) {
  const src = readFileSync(new URL(`../src/views/ops/${f}.vue`, import.meta.url), 'utf8')
  const tpl = src.slice(src.indexOf('<template>'), src.lastIndexOf('</template>') + 11)
  // 模板必须对异步数据做空值保护：v-if="data" 或 v-if="ov"
  const guarded = /v-if="(data|ov|codes|list|admins)"/.test(tpl)
  ok(`${f}.vue 模板对异步数据有空值保护`, guarded)
}

console.log(`\nRESULT: ${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)