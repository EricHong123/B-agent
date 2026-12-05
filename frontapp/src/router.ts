import { createRouter, createWebHistory } from 'vue-router'
import { store } from './store'
import { getBackendToken } from './backendClient'

// meta.title 供 App 级统一顶栏（App.vue <AppHead/>）显示；
// noBack: 隐藏返回键（引导流程 / 结算页）；bare: 不渲染顶栏（启动页）。
// /kid/lesson/:id 的标题由 AppHead 按课题数据动态替换。
const routes = [
  { path: '/', name: 'launch', component: () => import('./views/kid/Launch.vue'), meta: { side: 'system', bare: true } },
  { path: '/kid/map', component: () => import('./views/kid/Map.vue'), meta: { side: 'kid', title: '乐智乐学' } },
  { path: '/kid/focus', component: () => import('./views/kid/FocusHub.vue'), meta: { side: 'kid', title: '🎯 专注力训练馆' } },
  { path: '/kid/schulte', component: () => import('./views/kid/Schulte.vue'), meta: { side: 'kid', title: '🔢 舒尔特方格' } },
  { path: '/kid/visual', component: () => import('./views/kid/Visual.vue'), meta: { side: 'kid', title: '👀 视觉训练' } },
  { path: '/kid/assessment', component: () => import('./views/kid/Assessment.vue'), meta: { side: 'kid', title: '🧭 专注力基线测评' } },
  { path: '/kid/lesson/:id', component: () => import('./views/kid/Lesson.vue'), meta: { side: 'kid', title: '课程学习' } },
  { path: '/kid/settle', component: () => import('./views/kid/Settle.vue'), meta: { side: 'kid', title: '课程完成', noBack: true } },
  { path: '/kid/badges', component: () => import('./views/kid/Badges.vue'), meta: { side: 'kid', title: '🏅 徽章与图鉴' } },
  { path: '/kid/shop', component: () => import('./views/kid/Shop.vue'), meta: { side: 'kid', title: '🛍️ 乐智币商店' } },
  { path: '/kid/settings', component: () => import('./views/kid/Settings.vue'), meta: { side: 'kid', title: '⚙️ 设置' } },
  { path: '/parent/signup', component: () => import('./views/parent/Signup.vue'), meta: { side: 'parent', title: '👨‍👩‍👧 注册与监护人同意（P01）', noBack: true } },
  { path: '/parent/login', component: () => import('./views/parent/Login.vue'), meta: { side: 'parent', title: '🔑 家长登录', noBack: true } },
  // v1.13.0 运营管理平台（独立入口，与用户 App 完全分离；bare 不走 App 顶栏/守卫）
  { path: '/admin/login', component: () => import('./views/ops/Login.vue'), meta: { side: 'ops', title: '运营管理平台登录', bare: true } },
  {
    path: '/admin', component: () => import('./views/ops/Layout.vue'), meta: { side: 'ops', title: '运营管理平台', bare: true },
    children: [
      { path: '', redirect: '/admin/dashboard' },
      { path: 'dashboard', component: () => import('./views/ops/Dashboard.vue') },
      { path: 'users', component: () => import('./views/ops/Users.vue') },
      { path: 'orders', component: () => import('./views/ops/Orders.vue') },
      { path: 'revenue', component: () => import('./views/ops/Revenue.vue') },
      { path: 'codes', component: () => import('./views/ops/Codes.vue') },
      { path: 'reports', component: () => import('./views/ops/Reports.vue') },
      { path: 'retention', component: () => import('./views/ops/Retention.vue') },
      { path: 'admins', component: () => import('./views/ops/Admins.vue') }
    ]
  },
  { path: '/parent/profile', component: () => import('./views/parent/Profile.vue'), meta: { side: 'parent', title: '🧒 创建儿童档案（P02）', noBack: true } },
  { path: '/parent/home', component: () => import('./views/parent/Home.vue'), meta: { side: 'parent', title: '👋 家长专区' } },
  { path: '/parent/report', component: () => import('./views/parent/Report.vue'), meta: { side: 'parent', title: '📊 学习报告（P04）' } },
  { path: '/parent/controls', component: () => import('./views/parent/Controls.vue'), meta: { side: 'parent', title: '⏱️ 管控设置（P05）' } },
  { path: '/parent/wellness', component: () => import('./views/parent/Wellness.vue'), meta: { side: 'parent', title: '🛡️ 健康学习（P05·护栏）' } },
  { path: '/parent/subscription', component: () => import('./views/parent/Subscription.vue'), meta: { side: 'parent', title: '💳 订阅与账单（P06）' } },
  { path: '/parent/privacy', component: () => import('./views/parent/Privacy.vue'), meta: { side: 'parent', title: '🔒 数据与隐私中心（P07）' } },
  { path: '/parent/about', component: () => import('./views/parent/About.vue'), meta: { side: 'parent', title: 'ℹ️ 关于与合规公示（P08）' } },
  { path: '/:pathMatch(.*)*', redirect: '/' }
]

export const router = createRouter({ history: createWebHistory(), routes })

router.beforeEach((to) => {
  if (to.path.startsWith('/kid')) {
    if (!store.guardian || !store.guardian.consent) return { path: '/parent/signup' }
    if (!store.child) return { path: '/parent/profile' }
  }
  // v1.11.0 家长端（登录/注册除外）：需监护人同意留痕；有会话 → 登录页恢复档案，无会话 → 注册页
  if (to.path.startsWith('/parent') && to.path !== '/parent/login' && to.path !== '/parent/signup') {
    if (!store.guardian?.consent) return { path: getBackendToken() ? '/parent/login' : '/parent/signup' }
  }
  return true
})

router.afterEach((to) => {
  store.currentSide = (to.meta && (to.meta.side as string)) || 'system'
  // 离开页面时停止未播完的语音引导（避免跨页面语音串扰）
  try { window.speechSynthesis?.cancel() } catch { /* noop */ }
})