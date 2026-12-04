import { createApp } from 'vue'
import App from './App.vue'
import { router } from './router'
import { startGuard } from './guard'
import './styles.css'

startGuard()
createApp(App).use(router).mount('#app')
