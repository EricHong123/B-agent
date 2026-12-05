export interface Sku { id: string; name: string; slot: 'frame' | 'outfit' | 'skin'; price: number; emoji: string; desc: string }

// PRD §6.3 / C09：纯虚拟装扮，无现金价值、无抽奖盲盒
export const SKUS: Sku[] = [
  { id: 'fr_star', name: '星光头像框', slot: 'frame', price: 60, emoji: '🌟', desc: '闪亮的星星头像框' },
  { id: 'fr_rainbow', name: '彩虹头像框', slot: 'frame', price: 80, emoji: '🌈', desc: '彩虹头像框' },
  { id: 'fr_crown', name: '小皇冠头像框', slot: 'frame', price: 120, emoji: '👑', desc: '皇冠头像框' },
  { id: 'fr_moon', name: '月亮头像框', slot: 'frame', price: 200, emoji: '🌙', desc: '月亮头像框' },
  { id: 'of_overall', name: '牛仔背带裤', slot: 'outfit', price: 60, emoji: '👖', desc: '活力牛仔背带裤' },
  { id: 'of_cape', name: '小英雄披风', slot: 'outfit', price: 90, emoji: '🦸', desc: '英雄披风' },
  { id: 'of_scholar', name: '小学士袍', slot: 'outfit', price: 90, emoji: '🎓', desc: '学士袍' },
  { id: 'of_robot', name: '机甲服', slot: 'outfit', price: 150, emoji: '🤖', desc: '酷酷的机甲服' },
  { id: 'sk_orchard', name: '果园主题', slot: 'skin', price: 0, emoji: '🍎', desc: '找不同场景：果园（默认拥有）' },
  { id: 'sk_space', name: '太空主题', slot: 'skin', price: 150, emoji: '🚀', desc: '找不同场景：太空' },
  { id: 'sk_sea', name: '海底主题', slot: 'skin', price: 150, emoji: '🐠', desc: '找不同场景：海底世界' },
  { id: 'sk_jungle', name: '丛林主题', slot: 'skin', price: 180, emoji: '🦁', desc: '找不同场景：丛林' }
]

export const SLOT_NAMES: Record<string, string> = { frame: '头像框', outfit: '服饰', skin: '场景主题' }

export const SKIN_THEME: Record<string, string> = {
  sk_orchard: 'orchard',
  sk_space: 'space',
  sk_sea: 'sea',
  sk_jungle: 'jungle'
}
