import { useEffect, useRef, useState, type CSSProperties, type PointerEvent } from 'react'
import { PixelCatSvg } from './components/PixelCatSvg'
import { mailboxSound, readSoundEnabled } from './mailboxSound'
import type { PetAccessory, PetCoat, PetExpression } from './types'
import './Pet.css'

const AWAKE_LINES = [
  '喵～今天也要好好抱抱对方',
  '喵呜…摸得很舒服呀',
  '喵！看到你打开沉沦啦',
  '呼噜噜～今天也要温柔一点哦',
  '喵～小猫正在巡逻小屋呢',
]

type PetAction = 'idle' | 'walk' | 'stretch' | 'hop'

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
  const [meowTick, setMeowTick] = useState(0)
  const [squishKey, setSquishKey] = useState(0)
  const [dismissedSignalId, setDismissedSignalId] = useState(0)

  // 实时自主活动状态：水平位置、朝向、当前动作（漫步/伸懒腰/小跳/坐着）
  const [posX, setPosX] = useState<number>(() => getStageBounds().maxX)
  const [bottomOffset, setBottomOffset] = useState(96)
  const [facing, setFacing] = useState<'left' | 'right'>('left')
  const [action, setAction] = useState<PetAction>('idle')
  const [walkMs, setWalkMs] = useState(1800)
  const [dragPos, setDragPos] = useState<{ x: number; y: number } | null>(null)

  const tapTimerRef = useRef<number | null>(null)
  const meowTimerRef = useRef<number | null>(null)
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

  // 窗口缩放时保持小猫在舞台范围内
  useEffect(() => {
    const onResize = () => {
      const { minX, maxX } = getStageBounds()
      setPosX((curr) => Math.max(minX, Math.min(maxX, curr)))
    }
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [])

  // 实时自主行为循环：每隔几秒散步巡逻、伸懒腰或开心小跳
  useEffect(() => {
    if (isNight) return

    let disposed = false
    let loopTimer: number | null = null
    let settleTimer: number | null = null

    const scheduleNext = (delayMs: number) => {
      loopTimer = window.setTimeout(() => {
        if (disposed) return
        if (dragActiveRef.current) {
          scheduleNext(2600)
          return
        }

        const roll = Math.random()
        if (roll < 0.6) {
          // 自主漫步到舞台另一处（避开最左下角「+ 记一笔」区域）
          const { minX, maxX } = getStageBounds()
          const safeMin = minX + 96
          const range = Math.max(40, maxX - safeMin)
          const current = posXRef.current
          let target = safeMin + Math.random() * range
          if (Math.abs(target - current) < 52) {
            target = current > (safeMin + maxX) / 2 ? safeMin + 12 : maxX - 8
          }
          const distance = Math.abs(target - current)
          const duration = Math.round(Math.max(1100, Math.min(2600, distance * 11)))

          setFacing(target < current ? 'left' : 'right')
          setWalkMs(duration)
          setAction('walk')
          setPosX(target)

          settleTimer = window.setTimeout(() => {
            if (!disposed) setAction('idle')
          }, duration + 60)
          scheduleNext(duration + 3600 + Math.random() * 3400)
        } else if (roll < 0.82) {
          // 伸个懒腰
          setAction('stretch')
          settleTimer = window.setTimeout(() => {
            if (!disposed) setAction('idle')
          }, 1400)
          scheduleNext(4600 + Math.random() * 3200)
        } else {
          // 开心小跳两下
          setAction('hop')
          settleTimer = window.setTimeout(() => {
            if (!disposed) setAction('idle')
          }, 1360)
          scheduleNext(4200 + Math.random() * 3200)
        }
      }, delayMs)
    }

    scheduleNext(2600)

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
    tapExpression ?? (signalActive ? signalExpression : isNight ? 'sleep' : action === 'hop' ? 'happy' : 'awake')
  const isHappy = expression === 'happy' || isMeowing
  const showMail = hasUnread && !isHappy && expression !== 'sleep'

  function triggerTapReaction() {
    if (tapTimerRef.current) window.clearTimeout(tapTimerRef.current)
    if (meowTimerRef.current) window.clearTimeout(meowTimerRef.current)

    // 每次点击发出自然音高微调的软萌猫叫
    const naturalPitch = 0.94 + Math.random() * 0.2
    mailboxSound.catMeow(readSoundEnabled(), naturalPitch)

    setAction('idle')
    setSquishKey((k) => k + 1)
    setIsMeowing(true)
    setMeowTick((k) => k + 1)

    if (isNight) {
      setTapBubble('喵呜…夜深啦，早点睡哦 🌙')
      setTapExpression('happy')
    } else if (hasUnread) {
      setTapBubble('喵～有你的新悄悄话或信件 💌')
      setTapExpression('happy')
    } else {
      const nextLine = AWAKE_LINES[Math.floor(Math.random() * AWAKE_LINES.length)]
      setTapBubble(nextLine)
      setTapExpression('happy')
    }

    meowTimerRef.current = window.setTimeout(() => {
      setIsMeowing(false)
    }, 880)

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
      : action === 'stretch'
        ? 'is-stretching'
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
        className={`pet-button ${buttonMotionClass} ${squishKey > 0 ? 'is-squish' : ''}`}
        type="button"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        aria-label="点击听像素小猫喵一声，或拖动它"
      >
        {isMeowing && (
          <span key={meowTick} className="pet-meow-note" aria-hidden="true">
            ♪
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
