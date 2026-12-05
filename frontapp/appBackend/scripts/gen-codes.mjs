#!/usr/bin/env node
// gen-codes.mjs — 运营解锁码签发（正式环境唯一码源）
// 用法：node scripts/gen-codes.mjs --count 20 --days 30 --channel 直播间A [--note 双十一活动]
// 产物：data/codes.json（追加、去重、不覆盖已签发）；兑换走 POST /api/membership/redeem
import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const FILE = path.join(__dirname, '..', 'data', 'codes.json')

// ---- 参数解析 ----
const args = process.argv.slice(2)
const opt = (name, def) => {
  const i = args.indexOf('--' + name)
  return i >= 0 && args[i + 1] ? args[i + 1] : def
}
const count = Math.max(1, Math.min(1000, parseInt(opt('count', '10'), 10)))
const days = Math.max(1, parseInt(opt('days', '30'), 10))
const channel = opt('channel', 'ops')
const note = opt('note', '')

// ---- 码面生成：LEZHI-XXXX-XXXX（去除易混淆字符 0/O/1/I）----
const CHARSET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
const existing = (() => { try { return JSON.parse(fs.readFileSync(FILE, 'utf8')) } catch { return [] } })()
const existingCodes = new Set(existing.map((c) => c.code))

const made = []
while (made.length < count) {
  const rand = (n) => Array.from(crypto.randomBytes(n), (b) => CHARSET[b % CHARSET.length]).join('')
  const code = `LEZHI-${rand(4)}-${rand(4)}`
  if (existingCodes.has(code)) continue
  existingCodes.add(code)
  made.push({ code, days, channel, note, createdAt: new Date().toISOString(), revoked: false, usedBy: [] })
}

fs.writeFileSync(FILE, JSON.stringify(existing.concat(made), null, 2))
console.log(`✓ 已签发 ${made.length} 枚解锁码（${days} 天 / 渠道：${channel}）→ data/codes.json`)
console.log(made.map((c) => '  ' + c.code).join('\n'))
console.log('\n兑换入口：家长端 P06 订阅页；服务端每码每档案限用一次（revoked 可吊销）。')