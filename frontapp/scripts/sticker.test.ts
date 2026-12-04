// sticker.test.ts — 贴纸册纯推导单测（v2.1 P4-02 DoD：六课故事可收集）
// 运行：cd frontapp && node --experimental-strip-types scripts/sticker.test.ts
import assert from 'node:assert'
import { STICKERS, earnedStickerIds } from '../src/sticker.ts'
import { LESSONS, UNITS } from '../src/data/lessons.ts'

// ① 六枚贴纸与 U1 六课一一对应（lessonId 覆盖、无重复、无 U1 之外课程）
assert.equal(STICKERS.length, 6)
const u1Ids = LESSONS.filter((l) => l.unit === 1).map((l) => l.id).sort()
assert.deepEqual(STICKERS.map((s) => s.lessonId).sort(), u1Ids)
assert.equal(new Set(STICKERS.map((s) => s.id)).size, 6)
for (const s of STICKERS) assert.ok(s.praise.length > 4 && s.emoji && s.name, s.id)

// ② 空记录 → 0 枚
assert.deepEqual(earnedStickerIds({}), [])

// ③ 部分收集：完课两课（含乱序/含 stars=0 记录不计）
const got = earnedStickerIds({
  u1l3: { stars: 2 },
  u1l1: { stars: 1 },
  u1l6: { stars: 0 } // 未达标不点亮
})
assert.deepEqual(got.sort(), ['counter', 'share'])

// ④ 全收集：6 课 stars≥1 → 6 枚全亮
const all: Record<string, { stars: number }> = {}
for (const l of LESSONS.filter((x) => x.unit === 1)) all[l.id] = { stars: 3 }
assert.equal(earnedStickerIds(all).length, 6)

// ⑤ 非 U1 记录不产生贴纸（u2l1 完成也不计）
assert.deepEqual(earnedStickerIds({ u2l1: { stars: 3 }, u9l9: { stars: 3 } }), [])

// ⑥ U1 故事线契约：UNITS[0].journey 存在，U1 六课 stop 全部就位且互不相同
const u1 = UNITS.find((u) => u.unit === 1)
assert.ok(u1?.journey?.title && u1?.journey?.logline)
const stops = LESSONS.filter((l) => l.unit === 1).map((l) => l.stop)
assert.ok(stops.every((s) => !!s))
assert.equal(new Set(stops).size, 6)
assert.ok(stops.every((s) => s.startsWith('第')))

console.log('sticker.test: 6 组断言全部通过 ✓')