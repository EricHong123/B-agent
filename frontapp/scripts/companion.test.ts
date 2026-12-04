// companion.test.ts — 学习伙伴纯函数推导单测（v2.1 P4-01 DoD：成长事件可单测）
// 运行：cd frontapp && node --experimental-strip-types scripts/companion.test.ts
import assert from 'node:assert'
import { computeCompanion, lessonXp, stageOf, activeDaysOf, STAGES, XP_RULES } from '../src/companion.ts'

// ① 空记录 → 神秘蛋（xp 0）
const e0 = computeCompanion({}, [])
assert.equal(e0.xp, 0)
assert.equal(e0.stage, 0)
assert.equal(e0.stageName, '神秘蛋')
assert.equal(e0.next?.xp, STAGES[1].xp)

// ② 单课普通完课 → +10（仍是蛋，<20）
const e1 = computeCompanion({
  u1l1: { stars: 1, accuracy: 0.5, hints: 1, attempts: 2, completedAt: '2026-12-04T10:00:00.000Z' }
} as any, [])
assert.equal(e1.xp, XP_RULES.lesson)
assert.equal(e1.stage, 0)

// ③ 三星全对 + 普通课 + 1 学习日 → 20+10+2=32 → 幼狐
const e2 = computeCompanion({
  a: { stars: 3, accuracy: 1, hints: 0, attempts: 1, completedAt: '2026-12-04T10:00:00.000Z' },
  b: { stars: 2, accuracy: 0.8, hints: 0, attempts: 1, completedAt: '2026-12-04T11:00:00.000Z' }
} as any, ['2026-12-04'])
assert.equal(e2.xp, 20 + 10 + 2)
assert.equal(e2.stage, 1)
assert.equal(e2.stageName, '幼狐乐乐')
assert.equal(e2.breakdown.find((b) => b.kind === 'studyDay')?.xp, 2)

// ④ lessonXp 与结算页同源口径
assert.equal(lessonXp({ stars: 3, accuracy: 1, hints: 0, attempts: 1 }), 20) // 10+5+5
assert.equal(lessonXp({ stars: 3, accuracy: 0.9, hints: 0, attempts: 1 }), 15) // 10+5（非全对）
assert.equal(lessonXp({ stars: 2, accuracy: 0.8, hints: 1, attempts: 2 }), 10) // 仅完课

// ⑤ stageOf 边界（阈值可解释：20/60/140/240）
assert.equal(stageOf(0), 0)
assert.equal(stageOf(19), 0)
assert.equal(stageOf(20), 1)
assert.equal(stageOf(59), 1)
assert.equal(stageOf(60), 2)
assert.equal(stageOf(139), 2)
assert.equal(stageOf(140), 3)
assert.equal(stageOf(239), 3)
assert.equal(stageOf(240), 4)
assert.equal(stageOf(9999), 4)

// ⑥ 满级：12 课三星全对 = 240 → 大师 + pct 100 + 无下一阶段
const many: Record<string, any> = {}
for (let i = 0; i < 12; i++) many['l' + i] = { stars: 3, accuracy: 1, hints: 0, attempts: 1, completedAt: '' }
const e4 = computeCompanion(many, [])
assert.equal(e4.xp, 240)
assert.equal(e4.stage, 4)
assert.equal(e4.pct, 100)
assert.equal(e4.next, null)

// ⑦ activeDaysOf：去重 + 无活动日过滤
const days = activeDaysOf({
  history: [
    { date: '2026-12-01', lessons: 1, trains: 0 },
    { date: '2026-12-02', lessons: 0, trains: 0 } // 无活动 → 不计
  ],
  daily: { date: '2026-12-04', lessonsDone: 1, trainsDone: 0 },
  lessonRecords: { q: { completedAt: '2026-12-04T09:00:00.000Z' } } // 与 daily 同日 → 去重
} as any)
assert.equal(new Set(days).size, 2)
assert.ok(days.includes('2026-12-01') && days.includes('2026-12-04'))

// ⑧ 白名单红线：XP 规则中不存在任何时间/屏幕类条目
const ruleKeys = Object.keys(XP_RULES)
assert.deepEqual(ruleKeys.sort(), ['lesson', 'perfect', 'studyDay', 'threeStar'])
assert.ok(!ruleKeys.some((k) => /sec|min|time|screen|duration/i.test(k)))

console.log('companion.test: 8 组断言全部通过 ✓')