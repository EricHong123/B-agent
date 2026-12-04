// 运营/合规配置（PRD §3.3、§6.3、§8.3；正式版由远端配置下发，见 Unity 蓝图 §7.3 GET /configs）
// 环境分层：正式构建（npm run build）自动剔除演示凭证与模拟通道；开发环境保留联调便利。
export const IS_DEV = import.meta.env.DEV

export const CONFIG = {
  productName: '乐智乐学',
  version: '1.15.0',
  // M1 错误监控：Sentry DSN 就位前为空 → 走自建 /api/client-errors 通道（src/monitor.ts）；
  // 拿到 DSN 后填入并切 @sentry/vue（见 monitor.ts 顶部接入点说明）
  monitor: { sentryDsn: '' },
  ageTip: '适龄提示：本产品面向 5–8 岁儿童设计，建议家长陪同使用并合理管控时长',
  // 备案信息：正式上架前须取得真实编号并替换（上线前置条件，见 plans/lezhi-lelexue-production-readiness.md）
  filing: {
    icp: 'ICP备案号：待完成备案后展示',
    eduRecord: '教育App备案编号：待完成备案后展示',
    levelProtection: '网络安全等级保护三级：测评进行中'
  },
  agreements: { privacyVer: 'privacy-v1.0', childVer: 'child-rules-v1.0' },
  starThresholds: { twoStar: 0.8, threeStarAcc: 1.0 },
  minLessonSec: 30,
  coins: { lessonByStars: [0, 5, 8, 12], trainFirstOfDay: 3, badge: 10, warmupBonus: 1.2 },
  caps: { schulte: 6, spotdiff: 3, tracking: 3 },
  // 免费体验额度（PRD §6.3 权益：免费 = U1 全单元 + 每日 1 课 1 练；会员不限量）
  freeTier: { lessonsPerDay: 1, trainsPerDay: 1 },
  prices: { monthly: 45, quarterly: 128, yearly: 398 },
  // 演示凭证仅开发环境存在；正式构建为空串（任何绕过校验的代码路径都不成立）
  demoPin: IS_DEV ? '1234' : '',
  demoSmsCode: IS_DEV ? '123456' : '',
  // 第三方 SDK 清单：正式构建只列真实接入项（隐私合规：未接入不得公示）
  sdkList: IS_DEV
    ? [
        { name: '支付 SDK（示例）', purpose: '会员订阅支付（家长端）', vendor: '沙箱模拟，未接入' },
        { name: '推送 SDK（示例）', purpose: '周报提醒', vendor: '沙箱模拟，未接入' },
        { name: '崩溃监控（示例）', purpose: '质量保障', vendor: '沙箱模拟，未接入' }
      ]
    : [],
  zeroAds: '儿童端承诺：零广告、零外链游戏、零诱导分享、零现金价值道具（PRD §3.3 / 调研 §2.2）。'
}
