import { createRouter, createWebHistory } from 'vue-router'
import { store } from './store'

const routes = [
  { path: '/', name: 'launch', component: () => import('./views/kid/Launch.vue'), meta: { side: 'system' } },
  { path: '/kid/map', component: () => import('./views/kid/Map.vue'), meta: { side: 'kid' } },
  { path: '/kid/focus', component: () => import('./views/kid/FocusHub.vue'), meta: { side: 'kid' } },
  { path: '/kid/schulte', component: () => import('./views/kid/Schulte.vue'), meta: { side: 'kid' } },
  { path: '/kid/visual', component: () => import('./views/kid/Visual.vue'), meta: { side: 'kid' } },
  { path: '/kid/assessment', component: () => import('./views/kid/Assessment.vue'), meta: { side: 'kid' } },
  { path: '/kid/lesson/:id', component: () => import('./views/kid/Lesson.vue'), meta: { side: 'kid' } },
  { path: '/kid/settle', component: () => import('./views/kid/Settle.vue'), meta: { side: 'kid' } },
  { path: '/kid/badges', component: () => import('./views/kid/Badges.vue'), meta: { side: 'kid' } },
  { path: '/kid/shop', component: () => import('./views/kid/Shop.vue'), meta: { side: 'kid' } },
  { path: '/kid/settings', component: () => import('./views/kid/Settings.vue'), meta: { side: 'kid' } },
  { path: '/parent/signup', component: () => import('./views/parent/Signup.vue'), meta: { side: 'parent' } },
  { path: '/parent/profile', component: () => import('./views/parent/Profile.vue'), meta: { side: 'parent' } },
  { path: '/parent/home', component: () => import('./views/parent/Home.vue'), meta: { side: 'parent' } },
  { path: '/parent/report', component: () => import('./views/parent/Report.vue'), meta: { side: 'parent' } },
  { path: '/parent/controls', component: () => import('./views/parent/Controls.vue'), meta: { side: 'parent' } },
  { path: '/parent/subscription', component: () => import('./views/parent/Subscription.vue'), meta: { side: 'parent' } },
  { path: '/parent/privacy', component: () => import('./views/parent/Privacy.vue'), meta: { side: 'parent' } },
  { path: '/parent/about', component: () => import('./views/parent/About.vue'), meta: { side: 'parent' } },
  { path: '/:pathMatch(.*)*', redirect: '/' }
]

export const router = createRouter({ history: createWebHistory(), routes })

router.beforeEach((to) => {
  if (to.path.startsWith('/kid')) {
    if (!store.guardian || !store.guardian.consent) return { path: '/parent/signup' }
    if (!store.child) return { path: '/parent/profile' }
  }
  return true
})

router.afterEach((to) => {
  store.currentSide = (to.meta && (to.meta.side as string)) || 'system'
  // 离开页面时停止未播完的语音引导（避免跨页面语音串扰）
  try { window.speechSynthesis?.cancel() } catch { /* noop */ }
})
