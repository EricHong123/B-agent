import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import { VitePWA } from 'vite-plugin-pwa'

// BUILD_TARGET=capacitor 时产出原生壳（Android/iOS WebView）版本：
// 相对路径 base + 不注入 Service Worker（原生包本身离线可用，无需 SW）
const capBuild = process.env.BUILD_TARGET === 'capacitor'

export default defineConfig({
  plugins: [
    vue(),
    VitePWA({
      registerType: 'autoUpdate',
      injectRegister: capBuild ? false : 'auto',
      includeAssets: ['icons/apple-touch-icon.png', 'icons/icon-512-maskable.png'],
      manifest: {
        name: '乐智乐学',
        short_name: '乐智乐学',
        version: '1.14.1',
        description: '3-12 岁儿童专注力训练与知识启蒙（MVP 原型）',
        lang: 'zh-CN',
        theme_color: '#FF8A3D',
        background_color: '#FFF7EC',
        display: 'standalone',
        orientation: 'portrait',
        start_url: '.',
        scope: '.',
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icons/icon-512-maskable.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' }
        ]
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,png,svg,woff2}'],
        navigateFallback: 'index.html',
        maximumFileSizeToCacheInBytes: 4 * 1024 * 1024
      },
      // 开发环境不启用 SW：dev 下模块 URL 随重启/依赖重优化变化，SW 缓存旧模块
      // 会与新 CSS 混合 → 页面「变形」。PWA 安装体验由 npm run build 产物提供。
      devOptions: { enabled: false }
    })
  ],
  // e2b 预览域名等非 localhost Host 需要放行（原型环境）
  // /api → appBackend（frontapp/appBackend，node server.mjs，默认 8787）：
  // 所有流程经后端 API 控制；浏览器只用相对路径，不直连后端端口
  server: {
    host: '0.0.0.0',
    port: 5173,
    allowedHosts: true,
    proxy: {
      '/api': { target: 'http://127.0.0.1:8787', changeOrigin: false }
    }
  },
  preview: { host: '0.0.0.0', port: 4173, strictPort: true },
  build: { chunkSizeWarningLimit: 800 }
})