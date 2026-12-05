// 数据埋点模块（PRD §7.1 核心事件表）
// 原则：全部事件无 PII（不含昵称/手机号/姓名），属性用 id 不用内容。
// 原型实现：本地环形缓冲（上限 500 条，随 store 持久化），家长端 P07 可导出。
// 生产实现：替换为监控/数数 SDK 上报（crash/anr 类事件接宿主监控，非自建——PRD §7.1 备注）。
import { store, nowIso } from './store'

export interface TrackEvent {
  ts: string
  event: string
  props: Record<string, unknown>
}

const CAP = 500

export function track(event: string, props: Record<string, unknown> = {}): void {
  store.trackLog.push({ ts: nowIso(), event, props })
  if (store.trackLog.length > CAP) store.trackLog.splice(0, store.trackLog.length - CAP)
}

/** 事件名常量（与 PRD §7.1 表一一对应；新增事件先补 PRD 表再写代码） */
export const EV = {
  appLaunch: 'app_launch',
  onboardStep: 'onboard_step',
  assessmentComplete: 'assessment_complete',
  focusHubView: 'focus_hub_view',
  focusGameStart: 'focus_game_start',
  focusGameComplete: 'focus_game_complete',
  trainCapHit: 'train_cap_hit',
  lessonStart: 'lesson_start',
  lessonComplete: 'lesson_complete',
  settleView: 'settle_view',
  badgeUnlock: 'badge_unlock',
  redeemResult: 'redeem_result',
  timeLimitHit: 'time_limit_hit',
  reportView: 'report_view',
  wellnessView: 'wellness_page_view', // v2.1 P2 健康学习页曝光（无 PII，仅 online 布尔）
  offlineCardView: 'offline_card_view', // v2.1 P2-02 结算页延伸卡曝光（lessonId 非 PII；打卡不上云）
  companionStageUp: 'companion_stage_up', // v2.1 P4-01 伙伴进化时刻（stage 序号，无 PII）
  breathAnchorShow: 'breath_anchor_show', // v2.2 P5-01 呼吸锚曝光（lessonId；跳过率=skip/show 运营指标）
  breathAnchorSkip: 'breath_anchor_skip', // v2.2 P5-01 呼吸锚跳过
  moodCardView: 'mood_card_view', // v2.2 P5-02 心情卡曝光（仅曝光；心情值零上报，纯本地）
  controlUpdate: 'control_update',
  subscribeClick: 'subscribe_click',
  payResult: 'pay_result',
  renewCancel: 'renew_cancel',
  // 商业化门禁（PRD §6.3/P06）：定价页曝光 / 儿童端会员门曝光 / 监护密码结果 / 解锁码兑换（无 PII）
  pricingView: 'pricing_view',
  paywallView: 'paywall_view',
  gatePin: 'gate_pin',
  redeemCode: 'redeem_code'
} as const