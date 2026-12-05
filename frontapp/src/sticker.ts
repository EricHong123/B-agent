// v2.1 P4-02 贴纸册：U1 六课各一枚贴纸，完课即点亮（纯推导自服务端权威学习记录，
// 零新增存储、零上传）。单测：frontapp/scripts/sticker.test.ts
export interface Sticker {
  id: string
  lessonId: string
  emoji: string
  name: string
  praise: string
}

export const STICKERS: Sticker[] = [
  { id: 'counter', lessonId: 'u1l1', emoji: '🍎', name: '数数高手', praise: '苹果都被你数对啦，数数高手！' },
  { id: 'add', lessonId: 'u1l2', emoji: '➕', name: '加法小达人', praise: '小鸟越聚越多，加法小达人！' },
  { id: 'share', lessonId: 'u1l3', emoji: '🍪', name: '分享小天使', praise: '点心和朋友一起分享，分享小天使！' },
  { id: 'magic', lessonId: 'u1l4', emoji: '✋', name: '手指魔术师', praise: '数字就藏在手指里，手指魔术师真棒！' },
  { id: 'judge', lessonId: 'u1l5', emoji: '⚖️', name: '比较小裁判', praise: '谁多谁少，你判得又对又公平！' },
  { id: 'owner', lessonId: 'u1l6', emoji: '🏅', name: '点心店店长', praise: '庆祝大会大成功，恭喜点心店店长！' }
]

/** 已收集贴纸 id（完课 stars≥1 即点亮；推导自 lessonRecords，无独立存储） */
export function earnedStickerIds(records: Record<string, { stars?: number } | undefined>): string[] {
  const out: string[] = []
  for (const s of STICKERS) if ((records?.[s.lessonId]?.stars ?? 0) >= 1) out.push(s.id)
  return out
}