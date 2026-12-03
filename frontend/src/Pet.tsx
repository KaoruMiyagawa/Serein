import { useEffect, useRef, useState, type PointerEvent } from 'react'
import { PixelCatSvg } from './components/PixelCatSvg'
import type { PetAccessory, PetCoat, PetExpression } from './types'
import './Pet.css'

const AWAKE_LINES = [
  '喵～今天也要好好抱抱对方',
  '呼噜噜…摸得很舒服',
  '看到你打开沉沦啦',
  '今天也要记得温柔一点呀',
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
  const [squishKey, setSquishKey] = useState(0)
  const [dismissedSignalId, setDismissedSignalId] = useState(0)
  const [dockSide, setDockSide] = useState<'right' | 'left'>('right')
  const [bottomOffset, setBottomOffset] = useState(96)
  const [dragPos, setDragPos] = useState<{ x: number; y: number } | null>(null)

  const tapTimerRef = useRef<number | null>(null)
  const dragRef = useRef<{
    pointerId: number
    startX: number
    startY: number
    originX: number
    originY: number
    moved: boolean
  } | null>(null)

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
    }
  }, [])

  const signalActive = Boolean(signalId && signalText && signalId !== dismissedSignalId)
  const bubble = tapBubble || (signalActive ? signalText : '')
  const expression: PetExpression =
    tapExpression ?? (signalActive ? signalExpression : isNight ? 'sleep' : 'awake')
  const isHappy = expression === 'happy'
  const showMail = hasUnread && !isHappy && expression !== 'sleep'

  function triggerTapReaction() {
    if (tapTimerRef.current) window.clearTimeout(tapTimerRef.current)
    setSquishKey((k) => k + 1)
    if (isNight) {
      setTapBubble('呼噜噜…晚安呀 🌙')
      setTapExpression('sleep')
    } else if (hasUnread) {
      setTapBubble('有你的新悄悄话，快去聊天看看 💌')
      setTapExpression('happy')
    } else {
      const nextLine = AWAKE_LINES[Math.floor(Math.random() * AWAKE_LINES.length)]
      setTapBubble(nextLine)
      setTapExpression('happy')
    }
    tapTimerRef.current = window.setTimeout(() => {
      setTapBubble('')
      setTapExpression(null)
    }, 2800)
  }

  function handlePointerDown(event: PointerEvent<HTMLButtonElement>) {
    const rect = event.currentTarget.getBoundingClientRect()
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

    if (drag.moved && dragPos) {
      const side = dragPos.x + 32 < window.innerWidth / 2 ? 'left' : 'right'
      const nextBottom = Math.max(92, Math.min(window.innerHeight - 140, window.innerHeight - dragPos.y - 64))
      setDockSide(side)
      setBottomOffset(nextBottom)
      setDragPos(null)
    } else {
      setDragPos(null)
      triggerTapReaction()
    }
  }

  const wrapStyle = dragPos
    ? { left: `${dragPos.x}px`, top: `${dragPos.y}px`, right: 'auto', bottom: 'auto' }
    : { bottom: `${bottomOffset}px` }

  return (
    <div
      className={`pet-wrap ${dockSide === 'left' ? 'dock-left' : 'dock-right'} ${dragPos ? 'is-dragging' : ''}`}
      style={wrapStyle}
    >
      {bubble && <div className="pet-bubble">{bubble}</div>}
      <button
        key={squishKey}
        className={`pet-button ${isHappy ? 'is-happy' : 'is-idle'} ${squishKey > 0 ? 'is-squish' : ''}`}
        type="button"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        aria-label="点击或拖动像素小猫互动"
      >
        <PixelCatSvg
          coat={coat}
          accessory={accessory}
          expression={expression}
          showHeart={isHappy}
          showMail={showMail}
          className="pet-pixel-svg"
        />
      </button>
    </div>
  )
}
