/**
 * 解锁码（兑换码 / CDK）— PRD §6.3 商业化补充（v0.9.3）
 *
 * 原型版：内置演示码，每码每档案限用一次，兑换后发放会员天数（与现有会员叠加）。
 * 正式版：改为服务端签发与验证的一次性 CDK（营销活动 / 实体卡 / 渠道合作发放），
 *         客户端只做输入与展示，不得以本文件作为生产校验依据。
 */

export interface RedeemCodeDef {
  /** 码面（输入不区分大小写、自动去空白） */
  code: string
  /** 兑换成功后发放的会员天数 */
  days: number
  /** 演示说明 */
  note: string
}

export const REDEEM_CODES: RedeemCodeDef[] = [
  { code: 'LEZHI-VIP-7D', days: 7, note: '7 天会员体验' },
  { code: 'LEZHI-VIP-30D', days: 30, note: '30 天会员' },
  { code: 'LEZHI-VIP-365D', days: 365, note: '365 天年度会员' }
]

/**
 * 归一化：只保留字母与数字并转大写（忽略空格/连字符/全角字符）。
 * 宽容匹配，适配实体卡抄写与手输场景：'lezhi vip 365d' ≡ 'LEZHI-VIP-365D'。
 * 码面与用户输入必须经同一函数归一化后再比较。
 */
export function normalizeCode(raw: string): string {
  return (raw || '').replace(/[^a-zA-Z0-9]/g, '').toUpperCase()
}