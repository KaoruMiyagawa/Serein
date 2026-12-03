/**
 * Serein 信箱轻量拟真微音效引擎（纯 Web Audio API 合成，零外部音频资源依赖）
 */

const SOUND_PREF_KEY = 'serein_mailbox_sound_enabled'

let sharedAudioCtx: AudioContext | null = null

export function readSoundEnabled(): boolean {
  const saved = localStorage.getItem(SOUND_PREF_KEY)
  return saved !== 'false'
}

export function writeSoundEnabled(enabled: boolean): void {
  localStorage.setItem(SOUND_PREF_KEY, enabled ? 'true' : 'false')
}

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null
  const Ctor =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
  if (!Ctor) return null
  if (!sharedAudioCtx) {
    sharedAudioCtx = new Ctor()
  }
  if (sharedAudioCtx.state === 'suspended') {
    sharedAudioCtx.resume().catch(() => {})
  }
  return sharedAudioCtx
}

function playFilteredNoise(
  ctx: AudioContext,
  duration: number,
  startFreq: number,
  endFreq: number,
  peakGain: number,
  q = 1.4,
) {
  const sampleRate = ctx.sampleRate
  const length = Math.max(1, Math.floor(sampleRate * duration))
  const buffer = ctx.createBuffer(1, length, sampleRate)
  const data = buffer.getChannelData(0)
  for (let i = 0; i < length; i += 1) {
    data[i] = Math.random() * 2 - 1
  }

  const source = ctx.createBufferSource()
  source.buffer = buffer

  const filter = ctx.createBiquadFilter()
  filter.type = 'bandpass'
  filter.Q.value = q
  const now = ctx.currentTime
  filter.frequency.setValueAtTime(startFreq, now)
  filter.frequency.exponentialRampToValueAtTime(Math.max(80, endFreq), now + duration)

  const gain = ctx.createGain()
  gain.gain.setValueAtTime(0.0001, now)
  gain.gain.linearRampToValueAtTime(peakGain, now + duration * 0.22)
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration)

  source.connect(filter)
  filter.connect(gain)
  gain.connect(ctx.destination)
  source.start(now)
  source.stop(now + duration + 0.02)
}

function playTone(
  ctx: AudioContext,
  startFreq: number,
  endFreq: number,
  duration: number,
  peakGain: number,
  type: OscillatorType = 'sine',
  delay = 0,
) {
  const now = ctx.currentTime + delay
  const osc = ctx.createOscillator()
  osc.type = type
  osc.frequency.setValueAtTime(startFreq, now)
  if (endFreq !== startFreq) {
    osc.frequency.exponentialRampToValueAtTime(Math.max(30, endFreq), now + duration)
  }

  const gain = ctx.createGain()
  gain.gain.setValueAtTime(0.0001, now)
  gain.gain.linearRampToValueAtTime(peakGain, now + Math.min(0.02, duration * 0.25))
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration)

  osc.connect(gain)
  gain.connect(ctx.destination)
  osc.start(now)
  osc.stop(now + duration + 0.02)
}

export const mailboxSound = {
  /** 折信纸 / 滑入信封：柔和纸张沙沙声 */
  paperFold(enabled: boolean) {
    if (!enabled) return
    const ctx = getAudioContext()
    if (!ctx) return
    playFilteredNoise(ctx, 0.28, 1650, 920, 0.075, 1.3)
  },

  /** 合上信封盖：短促温润纸板轻合声 */
  envelopeClose(enabled: boolean) {
    if (!enabled) return
    const ctx = getAudioContext()
    if (!ctx) return
    playFilteredNoise(ctx, 0.18, 900, 480, 0.08, 1.1)
  },

  /** 盖火漆印章：沉稳“咚”低频按压 + 柔和星光泛音 */
  waxStamp(enabled: boolean) {
    if (!enabled) return
    const ctx = getAudioContext()
    if (!ctx) return
    playTone(ctx, 155, 56, 0.22, 0.19, 'sine')
    playTone(ctx, 780, 780, 0.28, 0.032, 'triangle', 0.05)
    playTone(ctx, 1170, 1170, 0.34, 0.024, 'sine', 0.1)
  },

  /** 信封飞向邮箱：轻盈气流声 */
  envelopeFly(enabled: boolean) {
    if (!enabled) return
    const ctx = getAudioContext()
    if (!ctx) return
    playFilteredNoise(ctx, 0.34, 520, 1900, 0.055, 1.8)
  },

  /** 投入邮箱、小红旗弹起：清脆双音叮咚 */
  mailboxFlag(enabled: boolean) {
    if (!enabled) return
    const ctx = getAudioContext()
    if (!ctx) return
    playTone(ctx, 587.3, 587.3, 0.24, 0.075, 'triangle', 0)
    playTone(ctx, 880, 880, 0.36, 0.085, 'sine', 0.09)
    playTone(ctx, 1318.5, 1318.5, 0.3, 0.035, 'sine', 0.14)
  },

  /** 拆开火漆印章：清脆破封 + 温暖绽放音 */
  sealBreak(enabled: boolean) {
    if (!enabled) return
    const ctx = getAudioContext()
    if (!ctx) return
    playFilteredNoise(ctx, 0.12, 2600, 1100, 0.11, 2.2)
    playTone(ctx, 523.25, 659.25, 0.28, 0.06, 'sine', 0.04)
    playTone(ctx, 1046.5, 1046.5, 0.36, 0.04, 'triangle', 0.09)
  },

  /** 抽出信纸：丝滑向上纸张摩擦声 */
  paperSlide(enabled: boolean) {
    if (!enabled) return
    const ctx = getAudioContext()
    if (!ctx) return
    playFilteredNoise(ctx, 0.36, 1100, 2300, 0.068, 1.5)
  },

  /** 点击未到期的时光胶囊时间锁：轻柔钟表轻叩 */
  lockedTap(enabled: boolean) {
    if (!enabled) return
    const ctx = getAudioContext()
    if (!ctx) return
    playTone(ctx, 320, 240, 0.1, 0.07, 'triangle', 0)
    playTone(ctx, 270, 210, 0.12, 0.05, 'triangle', 0.11)
  },

  /** 一键轻拍 / 心跳传意：温柔双拍心跳声 */
  heartbeat(enabled: boolean) {
    if (!enabled) return
    const ctx = getAudioContext()
    if (!ctx) return
    playTone(ctx, 138, 62, 0.14, 0.16, 'sine', 0)
    playTone(ctx, 118, 54, 0.16, 0.12, 'sine', 0.17)
    playTone(ctx, 698.5, 880, 0.24, 0.032, 'triangle', 0.08)
  },

  /** 吉祥物小猫轻盈跳步：软乎乎肉垫落地的啵声 */
  catHop(enabled: boolean, pitchBoost = 1) {
    if (!enabled) return
    const ctx = getAudioContext()
    if (!ctx || ctx.state !== 'running') return
    playTone(ctx, 230 * pitchBoost, 370 * pitchBoost, 0.11, 0.07, 'sine', 0)
  },

  /** 吉祥物小猫软萌「喵～」：柔和共振峰滑音（支持自然音高微调，每次点都像真小猫） */
  catMeow(enabled: boolean, pitchScale = 1) {
    if (!enabled) return
    const ctx = getAudioContext()
    if (!ctx) return
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {})
    }
    if (ctx.state !== 'running') return

    const now = ctx.currentTime
    const p = Math.max(0.85, Math.min(1.22, pitchScale))
    const osc = ctx.createOscillator()
    const overtone = ctx.createOscillator()
    const filter = ctx.createBiquadFilter()
    const gain = ctx.createGain()

    // 小奶猫「m-i-a-o~」音高曲线
    osc.type = 'triangle'
    osc.frequency.setValueAtTime(540 * p, now)
    osc.frequency.exponentialRampToValueAtTime(920 * p, now + 0.13)
    osc.frequency.exponentialRampToValueAtTime(760 * p, now + 0.28)
    osc.frequency.exponentialRampToValueAtTime(520 * p, now + 0.44)

    overtone.type = 'sine'
    overtone.frequency.setValueAtTime(1080 * p, now)
    overtone.frequency.exponentialRampToValueAtTime(1780 * p, now + 0.13)
    overtone.frequency.exponentialRampToValueAtTime(1320 * p, now + 0.32)
    overtone.frequency.exponentialRampToValueAtTime(960 * p, now + 0.44)

    filter.type = 'bandpass'
    filter.Q.value = 1.6
    filter.frequency.setValueAtTime(1150 * p, now)
    filter.frequency.exponentialRampToValueAtTime(1850 * p, now + 0.14)
    filter.frequency.exponentialRampToValueAtTime(1020 * p, now + 0.44)

    gain.gain.setValueAtTime(0.0001, now)
    gain.gain.linearRampToValueAtTime(0.14, now + 0.05)
    gain.gain.exponentialRampToValueAtTime(0.095, now + 0.24)
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.46)

    const overtoneGain = ctx.createGain()
    overtoneGain.gain.value = 0.28

    osc.connect(filter)
    overtone.connect(overtoneGain)
    overtoneGain.connect(filter)
    filter.connect(gain)
    gain.connect(ctx.destination)

    osc.start(now)
    overtone.start(now)
    osc.stop(now + 0.48)
    overtone.stop(now + 0.48)
  },
}
