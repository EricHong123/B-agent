import { store } from './store'

// 音效：WebAudio 合成音（无外部资源）；语音引导：speechSynthesis zh-CN（PRD §3.2）
let ctx: AudioContext | null = null

function ac(): AudioContext | null {
  try {
    if (!ctx) ctx = new (window.AudioContext || (window as any).webkitAudioContext)()
    return ctx
  } catch (e) {
    return null
  }
}

const TONES: Record<string, [number, number]> = {
  click: [620, 0.06],
  ok: [880, 0.14],
  err: [220, 0.16],
  star: [1046, 0.2],
  coin: [1318, 0.12]
}

export function sfx(kind: keyof typeof TONES | string): void {
  if (!store.settings.sfx) return
  const c = ac()
  if (!c) return
  try {
    const [freq, dur] = TONES[kind] || TONES.click
    const o = c.createOscillator()
    const g = c.createGain()
    o.connect(g)
    g.connect(c.destination)
    o.type = kind === 'err' ? 'square' : 'sine'
    o.frequency.value = freq
    g.gain.value = 0.07
    o.start()
    g.gain.exponentialRampToValueAtTime(0.001, c.currentTime + dur)
    o.stop(c.currentTime + dur + 0.02)
  } catch (e) {
    /* ignore */
  }
}

export function speak(text: string): void {
  if (!store.settings.voice || !text) return
  try {
    const synth = window.speechSynthesis
    if (!synth) return
    const u = new SpeechSynthesisUtterance(text)
    u.lang = 'zh-CN'
    u.rate = 0.95
    u.pitch = 1.1
    synth.cancel()
    synth.speak(u)
  } catch (e) {
    /* ignore */
  }
}
