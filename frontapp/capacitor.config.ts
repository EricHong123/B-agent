import type { CapacitorConfig } from '@capacitor/cli'

// Capacitor = PRD §2.3 定案的「原生壳 + WebView H5」路线的官方实现：
// 原生壳（Android/iOS 工程）承载合规硬能力的挂载点，H5 = frontapp/dist 构建产物。
const config: CapacitorConfig = {
  appId: 'com.lezhi.lelexue',
  appName: '乐智乐学',
  webDir: 'dist',
  android: {
    allowMixedContent: false
  },
  ios: {
    contentInset: 'never'
  },
  plugins: {
    // WebView 内禁用文本缩放以外的系统干扰（少儿 App 体验）
    SplashScreen: {
      backgroundColor: '#FFF7EC',
      showSpinner: false
    }
  }
}

export default config