// Mock 后端：接口形态对齐 Unity 蓝图 §7 契约（会话/结果申报/奖励领取/远程配置），
// 实现服务端权威结算、幂等键去重、合理性校验、离线 outbox（PRD §6.6）。
import { store, uid, nowIso, addLedger, ensureDailyRoll } from './store'
import { CONFIG } from './data/config'
import { applyBadges, nextLessonId, recommendGame } from './logic'
import { backendOnline, apiCall } from './backendClient'
import { applyLessonServerRes, applyTrainServerRes, flushOutboxToBackend } from './sync'

const delay = (ms: number) => new Promise((r) => setTimeout(r, ms))

export interface LessonResultPayload {
  clientRunId: string
  lessonId: string
  configVersion: number
  startedAt: string
  finishedAt: string
  durationSec: number
  practiceFirstTryCorrect: number
  practiceTotal: number
  testCorrect: number
  testTotal: number
  hints: number
  /** 提交当时的热身完成状态快照（离线补交时按提交时点结算专注加成，而非补交时点） */
  warmupDoneAtSubmit?: boolean
}

export interface TrainPayload {
  clientRunId: string
  game: string
  size: number
  mode: string
  warmup: boolean
  assessment: boolean
  done: boolean
  ts: string
  metrics: Record<string, number>
}

function dupCheck(runId: string): any {
  return store.processedRunIds.includes(runId) ? store.runResults[runId] : null
}

function dupMark(runId: string, res: any): void {
  store.processedRunIds.push(runId)
  store.runResults[runId] = res
  while (store.processedRunIds.length > 200) {
    const old = store.processedRunIds.shift()
    if (old) delete store.runResults[old]
  }
}

async function submitLessonInternal(p: LessonResultPayload, replay = false): Promise<any> {
  const dup = dupCheck(p.clientRunId)
  if (dup) return { ...dup, duplicated: true }
  // 合理性校验（模拟服务端）：时长下限，防止脚本刷课
  if (p.durationSec < CONFIG.minLessonSec) {
    return { accepted: false, code: 'result_rejected', reason: 'duration_too_short' }
  }
  const testAcc = p.testTotal > 0 ? p.testCorrect / p.testTotal : 0
  let stars = 1
  if (testAcc >= CONFIG.starThresholds.twoStar) stars = 2
  if (testAcc >= CONFIG.starThresholds.threeStarAcc && p.hints === 0) stars = 3
  // 专注加成按「提交时点」的热身状态判定（离线补交可能已跨天，不能用补交时点的当日状态）
  const warmupDone = replay ? (p.warmupDoneAtSubmit ?? false) : store.daily.warmupDone
  const warmupBonus = warmupDone ? CONFIG.coins.warmupBonus : 1
  const coins = Math.round(CONFIG.coins.lessonByStars[stars] * warmupBonus)
  const old = store.lessonRecords[p.lessonId]
  // completedAt 用原始完成时间（补交不篡改历史），无原始时间才落当前时间
  store.lessonRecords[p.lessonId] = {
    stars: Math.max(old?.stars ?? 0, stars),
    accuracy: Math.max(old?.accuracy ?? 0, testAcc),
    hints: p.hints,
    attempts: (old?.attempts ?? 0) + 1,
    completedAt: p.finishedAt || nowIso()
  }
  // 离线补交不改「今日」计数（跨天补交会把成绩算到错误的日期上）
  if (!replay) store.daily.lessonsDone += 1
  const ledgerId = addLedger(coins, `课程结算 ${p.lessonId} ${stars}星${warmupBonus > 1 ? '（专注加成）' : ''}`)
  const res: any = {
    accepted: true,
    stars,
    coins,
    warmupBonus: warmupBonus > 1,
    rewards: [{ rewardId: `coin_${stars}star`, amount: coins, ledgerId }],
    newBadges: applyBadges('lesson', p),
    profileVersion: store.version,
    serverTime: nowIso(),
    queued: false
  }
  dupMark(p.clientRunId, res)
  return res
}

async function submitTrainInternal(p: TrainPayload, replay = false): Promise<any> {
  const dup = dupCheck(p.clientRunId)
  if (dup) return { ...dup, duplicated: true }
  store.training.push({
    id: uid(),
    game: p.game as any,
    ts: p.ts,
    size: p.size,
    mode: p.mode,
    warmup: p.warmup,
    assessment: p.assessment,
    done: p.done,
    metrics: p.metrics
  })
  if (store.training.length > 500) store.training.splice(0, store.training.length - 500)
  ensureDailyRoll()
  const res: any = { accepted: p.done, coins: 0, newBadges: [] as any[], profileVersion: 0, serverTime: nowIso(), queued: false }
  if (p.done) {
    // 离线补交不修改「今日」状态（跨天补交时当日计数/首局奖励/热身标记都属于原日期，不能错记）
    if (!replay) {
      store.daily.trainsDone += 1
      store.daily.trainCount[p.game] = (store.daily.trainCount[p.game] || 0) + 1
      if (!store.daily.gamesPlayedToday.includes(p.game)) store.daily.gamesPlayedToday.push(p.game)
      if (p.warmup) store.daily.warmupDone = true
      if (!p.assessment && !store.daily.firstTrainGranted[p.game]) {
        store.daily.firstTrainGranted[p.game] = true
        res.coins = CONFIG.coins.trainFirstOfDay
        addLedger(res.coins, `专注训练当日首局（${p.game}）`)
      }
    }
    res.newBadges = applyBadges('train', p)
  }
  res.profileVersion = store.version
  dupMark(p.clientRunId, res)
  return res
}

export async function createSession(phone: string) {
  await delay(300)
  store.version += 1
  return { token: uid(), sessionKey: uid(), profileVersion: store.version, phone }
}

export async function getProfile() {
  await delay(120)
  return { coins: store.coins, version: store.version, membership: store.membership, badges: Object.keys(store.badges) }
}

export async function submitLessonResult(p: LessonResultPayload) {
  await delay(160)
  if (!navigator.onLine) {
    store.outbox.push({ id: uid(), kind: 'lesson', payload: p, ts: nowIso() })
    return { queued: true }
  }
  // 后端在线：服务端权威结算（星级重算/乐智币/徽章/配额门禁全部服务端裁决）
  if (backendOnline()) {
    const r = await apiCall('/lessons/submit', { method: 'POST', body: p })
    if (r.ok && r.data) {
      applyLessonServerRes(p, r.data, false)
      return r.data
    }
    // 后端异常 → 降级本地模拟，保证原型可用性
  }
  return submitLessonInternal(p)
}

export async function submitTrainingResult(p: TrainPayload) {
  await delay(120)
  if (!navigator.onLine) {
    store.outbox.push({ id: uid(), kind: 'train', payload: p, ts: nowIso() })
    return { queued: true }
  }
  if (backendOnline()) {
    const r = await apiCall('/training/submit', { method: 'POST', body: p })
    if (r.ok && r.data) {
      applyTrainServerRes(p, r.data, false)
      return r.data
    }
  }
  return submitTrainInternal(p)
}

export async function flushOutbox(): Promise<number> {
  if (!store.outbox.length) return 0
  // 后端在线：优先服务端 replay（补交语义一致），结果本地回填后清队列
  const items = [...store.outbox]
  if (await flushOutboxToBackend(items)) {
    store.outbox.length = 0
    store.lastSyncAt = nowIso()
    return items.length
  }
  // 本地兜底：replay=true 按提交时点结算，不触碰「今日」计数（详见各 internal 函数注释）
  for (const it of items) {
    if (it.kind === 'lesson') await submitLessonInternal(it.payload as LessonResultPayload, true)
    else await submitTrainInternal(it.payload as TrainPayload, true)
    const i = store.outbox.indexOf(it)
    if (i >= 0) store.outbox.splice(i, 1)
  }
  if (items.length) store.lastSyncAt = nowIso()
  return items.length
}

export async function redeem(skuId: string, price: number, name: string, claimKey: string) {
  await delay(160)
  // 后端在线：乐智币余额服务端权威（防改本地存储刷币）
  if (backendOnline()) {
    const r = await apiCall('/shop/redeem', { method: 'POST', body: { skuId, claimKey } })
    if (r.ok && r.data) {
      const res = r.data
      if (res.accepted) {
        addLedger(-price, `商店兑换：${name}`)
        if (!store.owned.includes(skuId)) store.owned.push(skuId)
      }
      return res
    }
  }
  const dup = dupCheck(claimKey)
  if (dup) return { ...(dup as any), duplicated: true }
  if (store.coins < price) return { accepted: false, code: 'insufficient_coins' }
  if (store.owned.includes(skuId)) return { accepted: false, code: 'already_owned' }
  const ledgerId = addLedger(-price, `商店兑换：${name}`)
  store.owned.push(skuId)
  const res = { accepted: true, ledgerId, profileVersion: store.version }
  dupMark(claimKey, res)
  return res
}

export function getDailyPlan() {
  ensureDailyRoll()
  return {
    lessonId: nextLessonId(),
    game: recommendGame(),
    warmupDone: store.daily.warmupDone
  }
}

if (typeof window !== 'undefined') {
  window.addEventListener('online', () => {
    flushOutbox().then((n) => {
      if (n) console.log(`[outbox] 已补交 ${n} 条离线结果`)
    })
  })
}
