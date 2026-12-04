import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'

export default defineConfig({
  plugins: [vue()],
  // e2b 预览域名等非 localhost Host 需要放行（原型环境）
  server: { host: '0.0.0.0', port: 5173, allowedHosts: true },
  preview: { host: '0.0.0.0', port: 4173, strictPort: true },
  build: { chunkSizeWarningLimit: 800 }
})
