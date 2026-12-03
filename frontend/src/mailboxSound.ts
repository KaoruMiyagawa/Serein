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

  /** 2. 猫咪颤音打招呼「咪噜～ / Brrr-meow」 */
  catChirp(enabled: boolean) {
    if (!enabled) return
    const ctx = getAudioContext()
    if (!ctx) return
    if (ctx.state === 'suspended') ctx.resume().catch(() => {})
    if (ctx.state !== 'running') return

    const now = ctx.currentTime
    const osc = ctx.createOscillator()
    const lfo = ctx.createOscillator()
    const lfoGain = ctx.createGain()
    const filter = ctx.createBiquadFilter()
    const gain = ctx.createGain()

    osc.type = 'triangle'
    osc.frequency.setValueAtTime(480, now)
    osc.frequency.exponentialRampToValueAtTime(860, now + 0.28)
    osc.frequency.exponentialRampToValueAtTime(740, now + 0.36)

    // 28Hz 喉咙颤音
    lfo.type = 'sine'
    lfo.frequency.value = 28
    lfoGain.gain.value = 46
    lfo.connect(lfoGain)
    lfoGain.connect(osc.frequency)

    filter.type = 'bandpass'
    filter.Q.value = 1.5
    filter.frequency.setValueAtTime(1250, now)

    gain.gain.setValueAtTime(0.0001, now)
    gain.gain.linearRampToValueAtTime(0.14, now + 0.04)
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.38)

    osc.connect(filter)
    filter.connect(gain)
    gain.connect(ctx.destination)

    lfo.start(now)
    osc.start(now)
    lfo.stop(now + 0.4)
    osc.stop(now + 0.4)
  },

  /** 3. 超治愈呼噜噜「呼噜呼噜～」 */
  catPurr(enabled: boolean) {
    if (!enabled) return
    const ctx = getAudioContext()
    if (!ctx) return
    if (ctx.state === 'suspended') ctx.resume().catch(() => {})
    if (ctx.state !== 'running') return

    const now = ctx.currentTime
    const duration = 0.78
    const osc = ctx.createOscillator()
    const sub = ctx.createOscillator()
    const lfo = ctx.createOscillator()
    const lfoGain = ctx.createGain()
    const masterGain = ctx.createGain()

    osc.type = 'sawtooth'
    osc.frequency.value = 82
    sub.type = 'sine'
    sub.frequency.value = 54

    const filter = ctx.createBiquadFilter()
    filter.type = 'lowpass'
    filter.frequency.value = 240

    // 24Hz 呼噜脉冲调制
    lfo.type = 'sine'
    lfo.frequency.value = 24
    lfoGain.gain.value = 0.065

    masterGain.gain.setValueAtTime(0.0001, now)
    masterGain.gain.linearRampToValueAtTime(0.11, now + 0.14)
    masterGain.gain.setValueAtTime(0.11, now + duration - 0.18)
    masterGain.gain.exponentialRampToValueAtTime(0.0001, now + duration)

    lfo.connect(lfoGain)
    lfoGain.connect(masterGain.gain)
    osc.connect(filter)
    sub.connect(filter)
    filter.connect(masterGain)
    masterGain.connect(ctx.destination)

    lfo.start(now)
    osc.start(now)
    sub.start(now)
    lfo.stop(now + duration + 0.02)
    osc.stop(now + duration + 0.02)
    sub.stop(now + duration + 0.02)
  },

  /** 4. 撒娇双连短叫「喵呜！喵呜！」 */
  catShortMew(enabled: boolean) {
    if (!enabled) return
    const ctx = getAudioContext()
    if (!ctx) return
    if (ctx.state === 'suspended') ctx.resume().catch(() => {})
    if (ctx.state !== 'running') return

    const playSingle = (delay: number, base: number) => {
      const t = ctx.currentTime + delay
      const osc = ctx.createOscillator()
      const filter = ctx.createBiquadFilter()
      const gain = ctx.createGain()
      osc.type = 'triangle'
      osc.frequency.setValueAtTime(base, t)
      osc.frequency.exponentialRampToValueAtTime(base * 1.48, t + 0.08)
      osc.frequency.exponentialRampToValueAtTime(base * 1.15, t + 0.17)

      filter.type = 'bandpass'
      filter.Q.value = 1.7
      filter.frequency.setValueAtTime(base * 2.1, t)

      gain.gain.setValueAtTime(0.0001, t)
      gain.gain.linearRampToValueAtTime(0.14, t + 0.025)
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.19)

      osc.connect(filter)
      filter.connect(gain)
      gain.connect(ctx.destination)
      osc.start(t)
      osc.stop(t + 0.21)
    }

    playSingle(0, 660)
    playSingle(0.2, 740)
  },

  /** 5. 软绵绵小哈欠「啊呜～」 */
  catYawn(enabled: boolean) {
    if (!enabled) return
    const ctx = getAudioContext()
    if (!ctx) return
    if (ctx.state === 'suspended') ctx.resume().catch(() => {})
    if (ctx.state !== 'running') return

    const now = ctx.currentTime
    const osc = ctx.createOscillator()
    const filter = ctx.createBiquadFilter()
    const gain = ctx.createGain()

    osc.type = 'sine'
    osc.frequency.setValueAtTime(760, now)
    osc.frequency.exponentialRampToValueAtTime(590, now + 0.18)
    osc.frequency.exponentialRampToValueAtTime(340, now + 0.52)

    filter.type = 'bandpass'
    filter.Q.value = 1.2
    filter.frequency.setValueAtTime(1100, now)
    filter.frequency.exponentialRampToValueAtTime(560, now + 0.52)

    gain.gain.setValueAtTime(0.0001, now)
    gain.gain.linearRampToValueAtTime(0.11, now + 0.08)
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.54)

    osc.connect(filter)
    filter.connect(gain)
    gain.connect(ctx.destination)
    osc.start(now)
    osc.stop(now + 0.56)
  },
}
