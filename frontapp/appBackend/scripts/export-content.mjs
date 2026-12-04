// 内容库导出：把前端 src/data 的课题/单元/商店 SKU 导出为服务端权威数据源。
// 用法：cd frontapp/appBackend && node --experimental-strip-types scripts/export-content.mjs
// 说明：服务端以此对课程提交做星级重算、门禁与报告聚合（生产环境应改为运营后台下发 + 版本化）。
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { LESSONS, UNITS } from '../../src/data/lessons.ts'
import { SKUS } from '../../src/data/shop.ts'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const out = path.join(__dirname, '..', 'data', 'content.json')
fs.mkdirSync(path.dirname(out), { recursive: true })
fs.writeFileSync(
  out,
  JSON.stringify({
    exportedAt: new Date().toISOString(),
    units: UNITS,
    lessons: LESSONS,
    skus: SKUS
  })
)
console.log(`content.json exported: ${UNITS.length} units / ${LESSONS.length} lessons / ${SKUS.length} skus`)