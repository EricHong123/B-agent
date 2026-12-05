// grading.ts — 课程逐题作答上报（v1.1.0 结算复核链路的前端半环）。
// 设计：非阻塞（fire-and-forget）——儿童答题零网络感知、离线路径零破坏；
// 服务端依内容答案独立判定并留痕（run-log），结算时以服务端判定为权威重算，
// 篡改结算 payload 中的申报统计不再有效。
//
// 作答序列协议（与 appBackend domain.gradeSelection 一一对应）：
// choice/countPick/gridTap/patternFill → { index }
// pickAll → { tapped }；snapBuild/classify → { placed }；ordering → { order }
import { apiCall, backendOnline } from './backendClient'

type Phase = 'practice' | 'test'

let ctx: { clientRunId: string; lessonId: string } | null = null
const pending = new Set<Promise<unknown>>()

/** 开课建立 run 上下文（clientRunId 贯穿上报与结算，幂等键一致）；返回 runId 供结算复用 */
export function beginLessonRun(lessonId: string): string {
  const clientRunId = `run_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`
  ctx = { clientRunId, lessonId }
  return clientRunId
}

export function endLessonRun(): void {
  ctx = null
}

function fire(p: Promise<unknown>): void {
  pending.add(p)
  p.catch(() => undefined).finally(() => pending.delete(p))
}

/** 答对上报（含提示使用标记）；后端离线/未开课 → 静默跳过（结算走离线 outbox 遗留路径） */
export function reportAnswer(phase: Phase, qIndex: number, selection: unknown, hintUsed = false): void {
  if (!ctx || !backendOnline()) return
  fire(apiCall('/lessons/check', {
    method: 'POST',
    body: { clientRunId: ctx.clientRunId, lessonId: ctx.lessonId, phase, qIndex, selection, hintUsed }
  }))
}

/** 答错上报（只记失误次数，不传作答——用于服务端推导 firstTryCorrect） */
export function reportWrong(phase: Phase, qIndex: number): void {
  if (!ctx || !backendOnline()) return
  fire(apiCall('/lessons/check', {
    method: 'POST',
    body: { clientRunId: ctx.clientRunId, lessonId: ctx.lessonId, phase, qIndex, wrong: true }
  }))
}

/** 结算前冲刷在途上报（Lesson.finish 调用）：等待全部落账，超时放行由服务端拒收兜底 */
export async function flushChecks(timeoutMs = 2500): Promise<void> {
  const deadline = Date.now() + timeoutMs
  while (pending.size && Date.now() < deadline) {
    await Promise.race([...pending])
  }
}