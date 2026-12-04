// sync.ts — 前端 ↔ appBackend 状态同步：启动建档/拉取权威状态/结算结果回填/埋点增量上报。
// 合并原则：学习记录·会员·管控·乐智币以服务端为权威；前端 guard 实计的 usedSec/sessions 取 max（防倒退）。
import { store, nowIso, addLedger } from './store'
import { CONFIG } from './data/config'
import { track, EV } from './track'
import { probeBackend, ensureAccount, apiCall, backendOnline, getBackendToken, getBackendTokenPhone } from './backendClient'

/** 启动同步：探测 → 建档 → 拉状态 → 报埋点（App.vue onMounted 调用；后端离线时静默跳过） */
export async function bootSync(): Promise<void> {
  if (!(await probeBackend())) return
  const phone = store.guardian?.phone
  if (phone) await ensureAccount(phone)
  await pullState()
  await pushEvents()
}

/** 拉取服务端权威状态并合并进 store */
export async function pullState(): Promise<boolean> {
  if (!getBackendToken()) return false
  const r = await apiCall('/state')
  if (!r.ok || !r.data) return false
  const s = r.data
  store.version = Math.max(store.version, s.version || 1)
  // v1.11.0 账号档案恢复（登录）：本地缺失时用服务端脱敏档案回填（guardian 需含 consent 留痕）
  if (!store.guardian && s.guardian?.consent?.signedAt) {
    store.guardian = {
      phone: getBackendTokenPhone() || '',
      nameMasked: String(s.guardian.nameMasked || ''),
      idMasked: String(s.guardian.idMasked || ''),
      consent: {
        privacyVer: String(s.guardian.consent.privacyVer || ''),
        childVer: String(s.guardian.consent.childVer || ''),
        signedAt: String(s.guardian.consent.signedAt)
      }
    }
  }
  if (!store.child && s.child?.nickname) {
    store.child = {
      nickname: String(s.child.nickname),
      ageBand: String(s.child.ageBand || '5-6'),
      gender: String(s.child.gender || ''),
      createdAt: String(s.child.createdAt || '')
    }
  }
  store.coins = s.coins ?? store.coins
  store.membership = s.membership ?? null
  store.owned = s.owned ?? store.owned
  store.redeemedCodes = s.redeemedCodes ?? store.redeemedCodes
  store.orders = s.orders ?? store.orders
  store.controls = s.controls ?? store.controls
  store.ledger = s.ledger ?? store.ledger
  store.training = s.training ?? store.training
  store.history = s.history ?? store.history
  if (s.assessment && (!store.assessment || (s.assessment.doneAt || '') > (store.assessment.doneAt || ''))) {
    store.assessment = s.assessment
  }
  // lessonRecords：服务端权威；本地已有记录取 max（离线兜底数据不被抹掉）
  for (const [id, rec] of Object.entries<any>(s.lessonRecords || {})) {
    const old = store.lessonRecords[id]
    store.lessonRecords[id] = old
      ? { ...old, stars: Math.max(old.stars, rec.stars), accuracy: Math.max(old.accuracy, rec.accuracy), attempts: Math.max(old.attempts, rec.attempts || 0), hints: rec.hints ?? old.hints, completedAt: old.completedAt || rec.completedAt }
      : rec
  }
  // badges：并集（保留更早的解锁时间）
  for (const [id, ts] of Object.entries<any>(s.badges || {})) {
    if (!store.badges[id]) store.badges[id] = ts
  }
  // daily：计数取 max（服务端权威 + 本地离线增量不丢）；usedSec 以 guard 实计为准取 max
  const sd = s.daily
  if (sd) {
    store.daily.date = sd.date || store.daily.date
    store.daily.lessonsDone = Math.max(store.daily.lessonsDone, sd.lessonsDone || 0)
    store.daily.trainsDone = Math.max(store.daily.trainsDone, sd.trainsDone || 0)
    store.daily.warmupDone = store.daily.warmupDone || !!sd.warmupDone
    for (const [g, n] of Object.entries<any>(sd.trainCount || {})) {
      store.daily.trainCount[g] = Math.max(store.daily.trainCount[g] || 0, n as number)
    }
    for (const [g, v] of Object.entries<any>(sd.firstTrainGranted || {})) {
      if (v) store.daily.firstTrainGranted[g] = true
    }
    for (const g of sd.gamesPlayedToday || []) {
      if (!store.daily.gamesPlayedToday.includes(g)) store.daily.gamesPlayedToday.push(g)
    }
    store.daily.usedSec = Math.max(store.daily.usedSec, sd.usedSec || 0)
  }
  store.lastSyncAt = nowIso()
  return true
}

/** 服务端徽章发放回填（镜像 logic.ts applyBadges 的本地副作用：入库 + 乐智币 + 埋点） */
export function applyBadgesFromServer(newBadges: any[]): void {
  for (const b of newBadges || []) {
    if (!b || !b.id || store.badges[b.id]) continue
    store.badges[b.id] = nowIso()
    addLedger(CONFIG.coins.badge, `徽章解锁：${b.name || b.id}`)
    track(EV.badgeUnlock, { id: b.id, series: b.series || 'unknown' })
  }
}

/** 课程结算结果回填（stars/coins/record 全部采信服务端；replay=离线补交语义，不动当日计数） */
export function applyLessonServerRes(p: any, res: any, replay = false): void {
  if (!res || res.accepted !== true) return
  if (res.record) store.lessonRecords[p.lessonId] = res.record
  if (typeof res.coins === 'number' && res.coins > 0) {
    addLedger(res.coins, `课程结算 ${p.lessonId} ${res.stars}星${res.warmupBonus ? '（专注加成）' : ''}`)
  }
  if (!replay) store.daily.lessonsDone += 1
  applyBadgesFromServer(res.newBadges)
  store.version = Math.max(store.version, res.profileVersion || 0)
}

/** 训练结算结果回填（镜像 api.ts submitTrainInternal 的本地副作用） */
export function applyTrainServerRes(p: any, res: any, replay = false): void {
  if (!res || res.accepted !== true) return
  if (res.record && !store.training.some((t) => t.id === res.record.id)) store.training.push(res.record)
  if (!replay) {
    store.daily.trainsDone += 1
    store.daily.trainCount[p.game] = (store.daily.trainCount[p.game] || 0) + 1
    if (!store.daily.gamesPlayedToday.includes(p.game)) store.daily.gamesPlayedToday.push(p.game)
    if (p.warmup) store.daily.warmupDone = true
    if (!p.assessment && (res.coins || 0) > 0 && !store.daily.firstTrainGranted[p.game]) {
      store.daily.firstTrainGranted[p.game] = true
      addLedger(res.coins, `专注训练当日首局（${p.game}）`)
    }
  }
  applyBadgesFromServer(res.newBadges)
  store.version = Math.max(store.version, res.profileVersion || 0)
}

/** 埋点增量上报（只发上次上报时间之后的事件；无 PII，PRD §7.1） */
const MARK_KEY = 'lezhi_events_mark'
export async function pushEvents(): Promise<void> {
  if (!getBackendToken() || !backendOnline()) return
  let mark = ''
  try { mark = localStorage.getItem(MARK_KEY) || '' } catch { /* noop */ }
  const events = store.trackLog.filter((e) => e.ts > mark).slice(0, 500)
  if (!events.length) return
  const r = await apiCall('/events', { method: 'POST', body: { events } })
  if (r.ok) {
    try { localStorage.setItem(MARK_KEY, nowIso()) } catch { /* noop */ }
  }
}

/**
 * 离线补交 → 服务端 replay（不触碰当日计数，徽章仍裁决；镜像客户端 flushOutbox 语义）。
 * 返回 false 表示后端不可用，调用方（api.flushOutbox）应走本地补交兜底。
 */
export async function flushOutboxToBackend(items: { id: string; kind: string; payload: any }[]): Promise<boolean> {
  if (!getBackendToken()) return false
  const r = await apiCall('/outbox', {
    method: 'POST',
    body: { items: items.map((it) => ({ kind: it.kind, payload: it.payload })) }
  })
  if (!r.ok || !Array.isArray(r.data?.results)) return false
  // 服务端按提交顺序处理 → results 与 items 一一对应
  r.data.results.forEach((entry: any, i: number) => {
    const it = items[i]
    if (!it || !entry) return
    if (it.kind === 'lesson') applyLessonServerRes(it.payload, entry.result, true)
    else applyTrainServerRes(it.payload, entry.result, true)
  })
  return true
}