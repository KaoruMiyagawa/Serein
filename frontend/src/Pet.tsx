import { useEffect, useRef, useState, type CSSProperties, type PointerEvent } from 'react'
import { PixelCatSvg } from './components/PixelCatSvg'
import { mailboxSound, readSoundEnabled } from './mailboxSound'
import type { PetAccessory, PetCoat, PetExpression } from './types'
import './Pet.css'

type PetAction = 'idle' | 'walk' | 'zoomies' | 'stretch' | 'hop' | 'roll' | 'groom' | 'nap'
type CatVoice = 'meow' | 'chirp' | 'purr' | 'shortMew' | 'yawn'

const TAP_REACTIONS: {
  voice: CatVoice
  action: PetAction
  expression: PetExpression
  note: string
  line: string
}[] = [
  {
    voice: 'meow',
    action: 'hop',
    expression: 'happy',
    note: '♪',
    line: '喵～今天也要好好抱抱对方',
  },
  {
    voice: 'chirp',
    action: 'hop',
    expression: 'happy',
    note: '♫',
    line: '咪噜～小猫跑来贴贴啦！',
  },
  {
    voice: 'purr',
    action: 'stretch',
    expression: 'happy',
    note: '♥',
    line: '呼噜呼噜…摸得太舒服啦',
  },
  {
    voice: 'shortMew',
    action: 'roll',
    expression: 'happy',
    note: '✨',
    line: '喵呜！喵呜！打个滚给你看～',
  },
  {
    voice: 'yawn',
    action: 'groom',
    expression: 'sleep',
    note: '~',
    line: '啊呜～洗完脸陪你发会儿呆',
  },
]

type PetProps = {
  isNight: boolean
  hasUnread: boolean
  signalText: string
  signalExpression: PetExpression
  signalId: number
  coat?: PetCoat
  accessory?: PetAccessory
}

function getStageBounds() {
  if (typeof window === 'undefined') {
    return { minX: 16, maxX: 340 }
  }
  const vw = window.innerWidth
  const stageWidth = Math.min(vw, 440)
  const stageLeft = Math.max(10, (vw - stageWidth) / 2 + 12)
  const stageRight = Math.min(vw - 74, stageLeft + stageWidth - 84)
  return { minX: stageLeft, maxX: Math.max(stageLeft + 40, stageRight) }
}

function playCatVoice(voice: CatVoice) {
  const enabled = readSoundEnabled()
  if (voice === 'meow') {
    mailboxSound.catMeow(enabled, 0.94 + Math.random() * 0.18)
  } else if (voice === 'chirp') {
    mailboxSound.catChirp(enabled)
  } else if (voice === 'purr') {
    mailboxSound.catPurr(enabled)
  } else if (voice === 'shortMew') {
    mailboxSound.catShortMew(enabled)
  } else {
    mailboxSound.catYawn(enabled)
  }
}

export default function Pet({
  isNight,
  hasUnread,
  signalText,
  signalExpression,
  signalId,
  coat = 'ginger',
  accessory = 'none',
}: PetProps) {
  const [tapBubble, setTapBubble] = useState('')
  const [tapExpression, setTapExpression] = useState<PetExpression | null>(null)
  const [isMeowing, setIsMeowing] = useState(false)
  const [meowNote, setMeowNote] = useState('♪')
  const [meowTick, setMeowTick] = useState(0)
  const [squishKey, setSquishKey] = useState(0)
  const [dismissedSignalId, setDismissedSignalId] = useState(0)

  // 实时自主活动状态：水平位置、朝向、7 种日常动作
  const [posX, setPosX] = useState<number>(() => getStageBounds().maxX)
  const [bottomOffset, setBottomOffset] = useState(96)
  const [facing, setFacing] = useState<'left' | 'right'>('left')
  const [action, setAction] = useState<PetAction>('idle')
  const [walkMs, setWalkMs] = useState(1800)
  const [dragPos, setDragPos] = useState<{ x: number; y: number } | null>(null)

  const tapTimerRef = useRef<number | null>(null)
  const meowTimerRef = useRef<number | null>(null)
  const reactionIdxRef = useRef(0)
  const posXRef = useRef(posX)
  const dragActiveRef = useRef(false)
  const dragRef = useRef<{
    pointerId: number
    startX: number
    startY: number
    originX: number
    originY: number
    moved: boolean
  } | null>(null)

  useEffect(() => {
    posXRef.current = posX
  }, [posX])

  useEffect(() => {
    const onResize = () => {
      const { minX, maxX } = getStageBounds()
      setPosX((curr) => Math.max(minX, Math.min(maxX, curr)))
    }
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [])

  // 实时自主行为循环：漫步 / 跑酷冲刺 / 打滚 / 伸懒腰 / 洗脸舔爪 / 小跳 / 小憩
  useEffect(() => {
    let disposed = false
    let loopTimer: number | null = null
    let settleTimer: number | null = null

    const moveCat = (isZoomie: boolean) => {
      const { minX, maxX } = getStageBounds()
      const safeMin = minX + 96
      const range = Math.max(40, maxX - safeMin)
      const current = posXRef.current
      let target = safeMin + Math.random() * range
      if (Math.abs(target - current) < 56) {
        target = current > (safeMin + maxX) / 2 ? safeMin + 10 : maxX - 8
      }
      const distance = Math.abs(target - current)
      const duration = isZoomie
        ? Math.round(Math.max(520, Math.min(980, distance * 4.5)))
        : Math.round(Math.max(1100, Math.min(2500, distance * 11)))

      setFacing(target < current ? 'left' : 'right')
      setWalkMs(duration)
      setAction(isZoomie ? 'zoomies' : 'walk')
      setPosX(target)

      settleTimer = window.setTimeout(() => {
        if (!disposed) setAction('idle')
      }, duration + 60)
      return duration
    }

    const scheduleNext = (delayMs: number) => {
      loopTimer = window.setTimeout(() => {
        if (disposed) return
        if (dragActiveRef.current) {
          scheduleNext(2600)
          return
        }

        if (isNight) {
          // 深夜偶尔伸个懒腰或打盹
          const next = Math.random() < 0.7 ? 'nap' : 'stretch'
          setAction(next)
          if (next === 'stretch') {
            settleTimer = window.setTimeout(() => {
              if (!disposed) setAction('nap')
            }, 1400)
          }
          scheduleNext(7000 + Math.random() * 4000)
          return
        }

        const roll = Math.random()
        if (roll < 0.34) {
          const dur = moveCat(false)
          scheduleNext(dur + 3000 + Math.random() * 2800)
        } else if (roll < 0.46) {
          // 突发猫猫跑酷！
          const dur = moveCat(true)
          scheduleNext(dur + 3400 + Math.random() * 2800)
        } else if (roll < 0.58) {
          // 原地打滚撒娇
          setAction('roll')
          settleTimer = window.setTimeout(() => {
            if (!disposed) setAction('idle')
          }, 920)
          scheduleNext(3800 + Math.random() * 2800)
        } else if (roll < 0.72) {
          // 舔爪洗脸
          setAction('groom')
          settleTimer = window.setTimeout(() => {
            if (!disposed) setAction('idle')
          }, 1560)
          scheduleNext(4200 + Math.random() * 2800)
        } else if (roll < 0.84) {
          // 伸个大懒腰
          setAction('stretch')
          settleTimer = window.setTimeout(() => {
            if (!disposed) setAction('idle')
          }, 1420)
          scheduleNext(4000 + Math.random() * 2800)
        } else if (roll < 0.93) {
          // 开心小跳
          setAction('hop')
          settleTimer = window.setTimeout(() => {
            if (!disposed) setAction('idle')
          }, 1360)
          scheduleNext(3800 + Math.random() * 2600)
        } else {
          // 趴下打个小盹
          setAction('nap')
          settleTimer = window.setTimeout(() => {
            if (!disposed) setAction('idle')
          }, 4200)
          scheduleNext(5200 + Math.random() * 2600)
        }
      }, delayMs)
    }

    scheduleNext(2200)

    return () => {
      disposed = true
      if (loopTimer) window.clearTimeout(loopTimer)
      if (settleTimer) window.clearTimeout(settleTimer)
    }
  }, [isNight])

  useEffect(() => {
    if (!signalId || !signalText) return
    const timer = window.setTimeout(() => {
      setDismissedSignalId(signalId)
    }, 3200)
    return () => window.clearTimeout(timer)
  }, [signalId, signalText])

  useEffect(() => {
    return () => {
      if (tapTimerRef.current) window.clearTimeout(tapTimerRef.current)
      if (meowTimerRef.current) window.clearTimeout(meowTimerRef.current)
    }
  }, [])

  const signalActive = Boolean(signalId && signalText && signalId !== dismissedSignalId)
  const bubble = tapBubble || (signalActive ? signalText : '')
  const expression: PetExpression =
    tapExpression ??
    (signalActive
      ? signalExpression
      : isNight || action === 'nap'
        ? 'sleep'
        : action === 'hop' || action === 'roll'
          ? 'happy'
          : 'awake')
  const isHappy = expression === 'happy' || isMeowing
  const showMail = hasUnread && !isHappy && expression !== 'sleep'

  function triggerTapReaction() {
    if (tapTimerRef.current) window.clearTimeout(tapTimerRef.current)
    if (meowTimerRef.current) window.clearTimeout(meowTimerRef.current)

    // 轮播 5 种不同猫叫（喵～ / 咪噜颤音 / 呼噜噜 / 喵呜双连叫 / 小哈欠）+ 对应动作
    const reaction = TAP_REACTIONS[reactionIdxRef.current % TAP_REACTIONS.length]
    reactionIdxRef.current += 1

    playCatVoice(reaction.voice)

    setAction(reaction.action)
    setSquishKey((k) => k + 1)
    setIsMeowing(true)
    setMeowNote(reaction.note)
    setMeowTick((k) => k + 1)

    if (isNight) {
      setTapBubble('啊呜…夜深啦，早点睡哦 🌙')
      setTapExpression('sleep')
    } else if (hasUnread) {
      setTapBubble('咪噜～有你的新悄悄话或信件 💌')
      setTapExpression('happy')
    } else {
      setTapBubble(reaction.line)
      setTapExpression(reaction.expression)
    }

    meowTimerRef.current = window.setTimeout(() => {
      setIsMeowing(false)
      setAction('idle')
    }, 1050)

    tapTimerRef.current = window.setTimeout(() => {
      setTapBubble('')
      setTapExpression(null)
    }, 2800)
  }

  function handlePointerDown(event: PointerEvent<HTMLButtonElement>) {
    const rect = event.currentTarget.getBoundingClientRect()
    dragActiveRef.current = true
    dragRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      originX: rect.left,
      originY: rect.top,
      moved: false,
    }
    event.currentTarget.setPointerCapture(event.pointerId)
  }

  function handlePointerMove(event: PointerEvent<HTMLButtonElement>) {
    const drag = dragRef.current
    if (!drag || drag.pointerId !== event.pointerId) return
    const dx = event.clientX - drag.startX
    const dy = event.clientY - drag.startY
    if (!drag.moved && Math.hypot(dx, dy) > 6) {
      drag.moved = true
      setAction('idle')
    }
    if (drag.moved) {
      const nextX = Math.max(8, Math.min(window.innerWidth - 72, drag.originX + dx))
      const nextY = Math.max(64, Math.min(window.innerHeight - 150, drag.originY + dy))
      setDragPos({ x: nextX, y: nextY })
    }
  }

  function handlePointerUp(event: PointerEvent<HTMLButtonElement>) {
    const drag = dragRef.current
    if (!drag || drag.pointerId !== event.pointerId) return
    event.currentTarget.releasePointerCapture(event.pointerId)
    dragRef.current = null
    dragActiveRef.current = false

    if (drag.moved && dragPos) {
      const { minX, maxX } = getStageBounds()
      const clampedX = Math.max(minX, Math.min(maxX, dragPos.x))
      const nextBottom = Math.max(92, Math.min(window.innerHeight - 140, window.innerHeight - dragPos.y - 64))
      setPosX(clampedX)
      setBottomOffset(nextBottom)
      setDragPos(null)
    } else {
      setDragPos(null)
      triggerTapReaction()
    }
  }

  const wrapStyle: CSSProperties = dragPos
    ? { left: `${dragPos.x}px`, top: `${dragPos.y}px`, bottom: 'auto' }
    : ({
        left: `${posX}px`,
        bottom: `${bottomOffset}px`,
        '--pet-walk-ms': `${walkMs}ms`,
      } as CSSProperties)

  const buttonMotionClass =
    action === 'walk'
      ? 'is-walking'
      : action === 'zoomies'
        ? 'is-zoomies'
        : action === 'stretch'
          ? 'is-stretching'
          : action === 'roll'
            ? 'is-rolling'
            : action === 'groom'
              ? 'is-grooming'
              : action === 'nap'
                ? 'is-napping'
                : isHappy
                  ? 'is-happy'
                  : 'is-idle'

  return (
    <div
      className={`pet-wrap ${dragPos ? 'is-dragging' : ''}`}
      style={wrapStyle}
    >
      {bubble && <div className="pet-bubble">{bubble}</div>}
      <button
        key={squishKey}
        className={`pet-button ${buttonMotionClass} ${squishKey > 0 && action !== 'roll' ? 'is-squish' : ''}`}
        type="button"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        aria-label="点击听像素小猫不同叫声和动作，或拖动它"
      >
        {isMeowing && (
          <span key={meowTick} className="pet-meow-note" aria-hidden="true">
            {meowNote}
          </span>
        )}
        <div className={`pet-sprite-flip ${facing === 'left' ? 'face-left' : ''}`}>
          <PixelCatSvg
            coat={coat}
            accessory={accessory}
            expression={expression}
            isMeowing={isMeowing}
            showHeart={isHappy}
            showMail={showMail}
            className="pet-pixel-svg"
          />
        </div>
      </button>
    </div>
  )
}
