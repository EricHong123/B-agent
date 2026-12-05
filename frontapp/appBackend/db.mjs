// db.mjs — JSON 文件持久化（原型级：内存态 + 防抖原子写；生产应替换为 PostgreSQL/Mongo）
// 数据文件：data/db.json（运行时产物，已 gitignore；content.json 为导出内容源，入库）
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const DB_FILE = path.join(__dirname, 'data', 'db.json')
// 与 domain.mjs 同源的本地常量（避免循环依赖）：正式环境 demoMode 一律 fail-closed
const IS_PROD = process.env.LEZHI_ENV === 'production'

let db = { users: {}, sessions: {}, codes: {}, ops: defaultOps() }
let saveTimer = null

// v1.13.0 运营管理平台顶层集合（与用户 App 数据完全分离）：
// admins 管理员（scrypt 哈希密码）/ auditLog 操作审计（环形 500）/ tokens 会话 / loginFails 登录频控
function defaultOps() { return { admins: [], auditLog: [], tokens: {}, loginFails: {} } }

export function loadDb() {
  try {
    if (fs.existsSync(DB_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(DB_FILE, 'utf8'))
      db = { users: parsed.users || {}, sessions: parsed.sessions || {}, codes: parsed.codes || {} }
      const o = parsed.ops && typeof parsed.ops === 'object' ? parsed.ops : {}
      db.ops = { admins: o.admins || [], auditLog: o.auditLog || [], tokens: o.tokens || {}, loginFails: o.loginFails || {} }
      console.log(`[db] loaded ${Object.keys(db.users).length} user(s)`)
    }
  } catch (e) {
    console.warn('[db] load failed, starting fresh:', e.message)
    db = { users: {}, sessions: {}, codes: {}, ops: defaultOps() }
  }
}

export function getDb() { return db }

export function saveDb() {
  if (saveTimer) return
  saveTimer = setTimeout(() => { saveTimer = null; saveNow() }, 250)
}

export function saveNow() {
  try {
    const tmp = DB_FILE + '.tmp'
    fs.writeFileSync(tmp, JSON.stringify(db))
    fs.renameSync(tmp, DB_FILE)
  } catch (e) {
    console.warn('[db] save failed:', e.message)
  }
}

/* ---- 基础工具（与前端 store.ts 同构） ---- */
export function uid() {
  return Math.random().toString(36).slice(2, 10) + Date.now().toString(36)
}
export function nowIso(d = new Date()) { return d.toISOString() }
export function todayStr(d = new Date()) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

/* ---- 用户文档 ---- */
export function defaultControls() {
  return {
    sessionLimitMin: 20, dailyLimitMin: 40, eyeCareMin: 20,
    curfewEnabled: true, curfewStart: '07:00', curfewEnd: '21:00',
    autoUpgrade: true, weeklyDays: [1, 2, 3, 4, 5],
    // v1.3.0 修复：正式环境新档案 demoMode 一律 false（fail-closed）——demo 态会关宵禁且日预算 ×0.1，
    // 生产默认开启等于宵禁红线失效；沙箱保留 true 供联调
    demoMode: !IS_PROD
  }
}
export function defaultDaily(date = todayStr()) {
  return { date, usedSec: 0, sessions: 0, lessonsDone: 0, trainsDone: 0, warmupDone: false, trainCount: {}, firstTrainGranted: {}, gamesPlayedToday: [] }
}

export function newUserDoc(phone) {
  return {
    phone, createdAt: nowIso(),
    guardian: null, child: null,
    coins: 0, version: 1,
    lessonRecords: {},
    runLogs: {},
    // v1.2.0 自适应：按题型累计的作答统计（recordCheck 增量维护；弱项探测 → 动态排题）
    kpStats: {},
    // v2.1 P2 护栏执行记录：保护性拒绝留痕（无 PII：仅时间戳+类别；上限 50 条）
    guardLog: [],
    training: [],
    badges: {},
    owned: [],
    membership: null,
    orders: [],
    redeemedCodes: [],
    controls: defaultControls(),
    daily: defaultDaily(),
    history: [],
    assessment: null,
    ledger: [],
    events: [],
    // 幂等去重（服务端权威）
    processedRunIds: [],
    runResults: {}
  }
}

export function getUser(phone) {
  if (!db.users[phone]) {
    db.users[phone] = newUserDoc(phone)
    saveDb()
  }
  return db.users[phone]
}