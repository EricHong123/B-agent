export interface BadgeDef { id: string; name: string; series: 'knowledge' | 'focus'; emoji: string; desc: string }

// PRD §6.4：首批 12 枚（知识 6 + 专注 6），触发条件配置化、服务端（mock）裁决
export const BADGES: BadgeDef[] = [
  { id: 'kb_first_lesson', name: '首课完成', series: 'knowledge', emoji: '🎓', desc: '完成第一节微课' },
  { id: 'kb_u1_clear', name: '数感通关', series: 'knowledge', emoji: '🔢', desc: 'U1 全部课程获得至少 1 星' },
  { id: 'kb_u1_3star', name: '三星小学者', series: 'knowledge', emoji: '👑', desc: 'U1 全部课程获得三星' },
  { id: 'kb_unit_challenge', name: '挑战小勇士', series: 'knowledge', emoji: '🏅', desc: '通过 U1 单元挑战课' },
  { id: 'kb_no_hint', name: '独立思考星', series: 'knowledge', emoji: '🦉', desc: '不用提示拿到一次三星' },
  { id: 'kb_streak5', name: '坚持五天', series: 'knowledge', emoji: '🔥', desc: '连续 5 天学习' },
  { id: 'fb_assessment', name: '专注小探险家', series: 'focus', emoji: '🧭', desc: '完成专注力基线测评' },
  { id: 'fb_first_55', name: '首次 5×5 挑战', series: 'focus', emoji: '🎯', desc: '第一次完成 5×5 舒尔特方格' },
  { id: 'fb_train10', name: '专注小学徒', series: 'focus', emoji: '🌱', desc: '累计专注训练 10 次' },
  { id: 'fb_train30', name: '专注小达人', series: 'focus', emoji: '🧠', desc: '累计专注训练 30 次' },
  { id: 'fb_dual_game', name: '双项训练', series: 'focus', emoji: '🤹', desc: '同一天完成两种不同训练' },
  { id: 'fb_zero_hint_spot', name: '火眼金睛', series: 'focus', emoji: '🦅', desc: '找不同不用提示找齐全部不同' }
]
