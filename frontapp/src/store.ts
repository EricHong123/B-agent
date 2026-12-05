import { reactive, watch } from 'vue'
import type { TrackEvent } from './track'

export const STORAGE_KEY = 'lezhi_lelexue_v1'

export function uid(): string {
  const s = () => Math.floor(Math.random() * 16).toString(16)
  return `${s()}${s()}${s()}${s()}-${s()}${s()}${s()}${s()}-${Date.now().toString(36)}`
}
export function nowIso(): string { return new Date().toISOString() }
export function todayStr(d: Date = new Date()): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
export function clamp(v: number, a: number, b: number): number { return Math.max(a, Math.min(b, v)) }
export function dayIndex(d: Date = new Date()): number { return Math.floor(d.getTime() / 86400000) }

export type AgeBand = '5-6' | '7-8'
export type GameId = 'schulte' | 'spotdiff' | 'tracking'

export interface TrainRec {
  id: string
  game: GameId
  ts: string
  size: number
  mode: string
  warmup: boolean
  assessment: boolean
  done: boolean
  metrics: Record<string, number>
}

export interface LedgerEntry { id: string; ts: string; delta: number; reason: string }

export interface Controls {
  sessionLimitMin: number
  dailyLimitMin: number
  eyeCareMin: number
  curfewEnabled: boolean
  curfewStart: string
  curfewEnd: string
  autoUpgrade: boolean
  weeklyDays: number[]
  demoMode: boolean
}

export interface DailyState {
  date: string
  usedSec: number
  sessions: number
  lessonsDone: number
  trainsDone: number
  warmupDone: boolean
  trainCount: Record<string, number>
  firstTrainGranted: Record<string, boolean>
  gamesPlayedToday: string[]
}

export interface AppState {
  version: number
  guardian: { phone: string; nameMasked: string; idMasked: string; consent: { privacyVer: string; childVer: string; signedAt: string } | null } | null
  child: { nickname: string; ageBand: AgeBand; gender: string; createdAt: string } | null
  lessonRecords: Record<string, { stars: number; accuracy: number; hints: number; attempts: number; completedAt: string }>
  training: TrainRec[]
  coins: number
  ledger: LedgerEntry[]
  badges: Record<string, string>
  owned: string[]
  equipped: Record<string, string>
  controls: Controls
  settings: { sfx: boolean; voice: boolean; music: boolean; pushEnabled: boolean }
  pushToken: string
  assessment: { done: boolean; startSize: number; startMode: string; metrics: Record<string, number>; doneAt: string } | null
  daily: DailyState
  history: { date: string; usedSec: number; lessons: number; trains: number }[]
  membership: { plan: string; expiresAt: string; autoRenew: boolean } | null
  orders: { id: string; plan: string; amount: number; ts: string; status: string }[]
  redeemedCodes: string[]
  controlLog: { ts: string; key: string; from: unknown; to: unknown }[]
  deleteRequest: { requestedAt: string; executeAt: string; status: string } | null
  outbox: { id: string; kind: string; payload: unknown; ts: string }[]
  processedRunIds: string[]
  runResults: Record<string, unknown>
  lastSettle: Record<string, unknown> | null
  lastSyncAt: string | null
  currentSide: string
  toasts: { id: string; msg: string }[]
  assessmentProgress: string[]
  trackLog: TrackEvent[]
}

function defaultControls(): Controls {
  return {
    sessionLimitMin: 20,
    dailyLimitMin: 40,
    eyeCareMin: 20,
    curfewEnabled: true,
    curfewStart: '07:00',
    curfewEnd: '21:00',
    autoUpgrade: true,
    weeklyDays: [1, 2, 3, 4, 5],
    demoMode: false
  }
}

function defaultDaily(): DailyState {
  return { date: todayStr(), usedSec: 0, sessions: 0, lessonsDone: 0, trainsDone: 0, warmupDone: false, trainCount: {}, firstTrainGranted: {}, gamesPlayedToday: [] }
}

export function defaultState(): AppState {
  return {
    version: 1,
    guardian: null,
    child: null,
    lessonRecords: {},
    training: [],
    coins: 0,
    ledger: [],
    badges: {},
    owned: [],
    equipped: {},
    controls: defaultControls(),
    settings: { sfx: true, voice: true, music: false, pushEnabled: false },
    pushToken: '',
    assessment: null,
    daily: defaultDaily(),
    history: [],
    membership: null,
    orders: [],
    redeemedCodes: [],
    controlLog: [],
    deleteRequest: null,
    outbox: [],
    processedRunIds: [],
    runResults: {},
    lastSettle: null,
    lastSyncAt: null,
    currentSide: 'system',
    toasts: [],
    assessmentProgress: [],
    trackLog: []
  }
}

function load(): AppState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return defaultState()
    const parsed = JSON.parse(raw)
    const base = defaultState()
    const merged: AppState = { ...base, ...parsed }
    merged.settings = { ...base.settings, ...(parsed.settings || {}) }
    merged.controls = { ...base.controls, ...(parsed.controls || {}) }
    merged.daily = { ...base.daily, ...(parsed.daily || {}) }
    merged.toasts = []
    return merged
  } catch (e) {
    console.warn('[store] state load failed, reset to default', e)
    return defaultState()
  }
}

export const store = reactive<AppState>(load())

// 正式构建：演示模式强制关闭（×0.1 时长、宵禁豁免等旁路一律不成立，PRD §3.1 红线）
if (!import.meta.env.DEV && store.controls.demoMode) store.controls.demoMode = false

let saveTimer: number | null = null
watch(
  store,
  () => {
    if (saveTimer) window.clearTimeout(saveTimer)
    saveTimer = window.setTimeout(() => {
      try {
        const { toasts, currentSide, ...rest } = store as any
        localStorage.setItem(STORAGE_KEY, JSON.stringify(rest))
      } catch (e) {
        console.warn('[store] persist failed', e)
      }
    }, 250)
  },
  { deep: true }
)

export function resetPrototype(): void {
  try { localStorage.removeItem(STORAGE_KEY) } catch (e) { /* ignore */ }
  Object.assign(store, defaultState())
}

export function toast(msg: string): void {
  const id = uid()
  store.toasts.push({ id, msg })
  window.setTimeout(() => {
    const i = store.toasts.findIndex((t) => t.id === id)
    if (i >= 0) store.toasts.splice(i, 1)
  }, 2800)
}

export function ensureDailyRoll(): void {
  const t = todayStr()
  if (store.daily.date !== t) {
    store.history.push({ date: store.daily.date, usedSec: store.daily.usedSec, lessons: store.daily.lessonsDone, trains: store.daily.trainsDone })
    if (store.history.length > 90) store.history.shift()
    store.daily = defaultDaily()
  }
}

export function addLedger(delta: number, reason: string): string {
  const id = uid()
  store.ledger.push({ id, ts: nowIso(), delta, reason })
  store.coins = Math.max(0, store.coins + delta)
  store.version += 1
  return id
}

export function ownsSku(id: string): boolean {
  return id === 'sk_orchard' || store.owned.includes(id)
}
