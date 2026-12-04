import { createApp } from 'vue'
import App from './App.vue'
import { router } from './router'
import { startGuard } from './guard'
import { store } from './store'
import { track, EV } from './track'
import './styles.css'

startGuard()
// PRD §7.1：启动事件（无 PII：仅时段状态与配置标志）
track(EV.appLaunch, {
  demoMode: store.controls.demoMode,
  hasGuardian: !!store.guardian,
  hasChild: !!store.child,
  cold: !sessionStorage.getItem('lezhi_warm')
})
sessionStorage.setItem('lezhi_warm', '1')
createApp(App).use(router).mount('#app')
