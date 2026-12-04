// 运营/合规配置（PRD §3.3、§6.3、§8.3；正式版由远端配置下发，见 Unity 蓝图 §7.3 GET /configs）
export const CONFIG = {
  productName: '乐智乐学',
  version: '0.9.0-prototype',
  ageTip: '适龄提示：本原型面向 5–8 岁儿童设计，家长请在陪同下使用',
  filing: {
    icp: '京ICP备2026000000号-1（占位，正式上线前替换）',
    eduRecord: '教育App备案编号：1100000000000（占位，正式上线前替换）',
    levelProtection: '网络安全等级保护：三级（占位）'
  },
  agreements: { privacyVer: 'privacy-v1.0', childVer: 'child-rules-v1.0' },
  starThresholds: { twoStar: 0.8, threeStarAcc: 1.0 },
  minLessonSec: 30,
  coins: { lessonByStars: [0, 5, 8, 12], trainFirstOfDay: 3, badge: 10, warmupBonus: 1.2 },
  caps: { schulte: 6, spotdiff: 3, tracking: 3 },
  // 免费体验额度（PRD §6.3 权益：免费 = U1 全单元 + 每日 1 课 1 练；会员不限量）
  freeTier: { lessonsPerDay: 1, trainsPerDay: 1 },
  prices: { monthly: 45, quarterly: 128, yearly: 398 },
  demoPin: '1234',
  demoSmsCode: '123456',
  sdkList: [
    { name: '支付 SDK（示例）', purpose: '会员订阅支付（家长端）', vendor: '原型模拟，未接入' },
    { name: '推送 SDK（示例）', purpose: '周报提醒', vendor: '原型模拟，未接入' },
    { name: '崩溃监控（示例）', purpose: '质量保障', vendor: '原型模拟，未接入' }
  ],
  zeroAds: '儿童端承诺：零广告、零外链游戏、零诱导分享、零现金价值道具（PRD §3.3 / 调研 §2.2）。'
}
