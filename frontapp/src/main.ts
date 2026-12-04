import { createApp } from 'vue'
import App from './App.vue'
import { router } from './router'
import { startGuard } from './guard'
import { store } from './store'
import { track, EV } from './track'
import { installMonitor } from './monitor'
import './styles.css'

startGuard()

// 开发环境自愈：注销历史残留的 dev Service Worker 并清空 CacheStorage。
// 旧 SW 会缓存过期模块与 CSS，与新资源混合导致页面视觉错乱（「UI 变形」）；
// 生产构建的 SW（registerType: autoUpdate）不受影响。
if (import.meta.env.DEV && 'serviceWorker' in navigator) {
  navigator.serviceWorker.getRegistrations().then((rs) => rs.forEach((r) => r.unregister())).catch(() => {})
  if (window.caches) caches.keys().then((ks) => ks.forEach((k) => caches.delete(k))).catch(() => {})
}
// PRD §7.1：启动事件（无 PII：仅时段状态与配置标志）
track(EV.appLaunch, {
  demoMode: store.controls.demoMode,
  hasGuardian: !!store.guardian,
  hasChild: !!store.child,
  cold: !sessionStorage.getItem('lezhi_warm')
})
sessionStorage.setItem('lezhi_warm', '1')
const app = createApp(App).use(router)
installMonitor(app) // v1.12.0 错误监控（M1 脚手架；Sentry DSN 就位后在 monitor.ts 内切换）
app.mount('#app')
