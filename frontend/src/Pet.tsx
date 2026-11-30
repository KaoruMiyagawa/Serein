import { useEffect, useRef, useState, type PointerEvent } from 'react'
import type { PetExpression } from './types'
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
}

export default function Pet({ isNight, hasUnread, signalText, signalExpression, signalId }: PetProps) {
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
        <svg viewBox="0 0 20 20" className="pet-pixel-svg" aria-hidden="true">
          {/* 开心像素爱心 */}
          {isHappy && (
            <g className="pet-px-heart" fill="#e06d5c">
              <rect x="8" y="1" width="1" height="1" />
              <rect x="10" y="1" width="1" height="1" />
              <rect x="7" y="2" width="5" height="1" />
              <rect x="8" y="3" width="3" height="1" />
              <rect x="9" y="4" width="1" height="1" />
            </g>
          )}

          {/* 睡觉 zZ */}
          {expression === 'sleep' && (
            <g className="pet-px-zzz" fill="#c47664">
              <rect x="15" y="2" width="3" height="1" />
              <rect x="16" y="3" width="1" height="1" />
              <rect x="15" y="4" width="3" height="1" />
            </g>
          )}

          {/* 摇动的像素尾巴 */}
          <g className="pet-px-tail" fill="#b8654e">
            <rect x="14" y="14" width="2" height="1" />
            <rect x="15" y="13" width="2" height="1" />
            <rect x="16" y="11" width="1" height="2" />
          </g>

          {/* 尖耳朵 */}
          <rect x="5" y="4" width="2" height="2" fill="#c9745d" />
          <rect x="6" y="5" width="1" height="1" fill="#f3c4b6" />
          <rect x="12" y="4" width="2" height="2" fill="#c9745d" />
          <rect x="12" y="5" width="1" height="1" fill="#f3c4b6" />

          {/* 脑袋与额头条纹 */}
          <rect x="5" y="6" width="9" height="5" fill="#d9876c" />
          <rect x="4" y="7" width="11" height="3" fill="#d9876c" />
          <rect x="8" y="6" width="1" height="1" fill="#b35f48" />
          <rect x="10" y="6" width="1" height="1" fill="#b35f48" />

          {/* 坐姿身体与奶油小胸毛 */}
          <rect x="5" y="11" width="9" height="5" fill="#d9876c" />
          <rect x="6" y="12" width="7" height="4" fill="#d9876c" />
          <rect x="8" y="12" width="3" height="3" fill="#fff4e8" />

          {/* 小白爪 */}
          <rect x="6" y="16" width="2" height="1" fill="#fff4e8" />
          <rect x="11" y="16" width="2" height="1" fill="#fff4e8" />

          {/* 眼睛表情 */}
          {expression === 'awake' && (
            <g className="pet-px-blink" fill="#2b211c">
              <rect x="6" y="8" width="1" height="2" />
              <rect x="12" y="8" width="1" height="2" />
            </g>
          )}
          {expression === 'happy' && (
            <g fill="#2b211c">
              <rect x="6" y="8" width="2" height="1" />
              <rect x="11" y="8" width="2" height="1" />
            </g>
          )}
          {expression === 'sleep' && (
            <g fill="#2b211c">
              <rect x="6" y="9" width="2" height="1" />
              <rect x="11" y="9" width="2" height="1" />
            </g>
          )}

          {/* 腮红与小鼻 */}
          <rect x="5" y="9" width="1" height="1" fill="#f3b6a6" />
          <rect x="13" y="9" width="1" height="1" fill="#f3b6a6" />
          <rect x="9" y="9" width="1" height="1" fill="#b85b4c" />

          {/* 未读消息像素小信封 */}
          {showMail && (
            <g className="pet-px-mail">
              <rect x="14" y="6" width="5" height="4" fill="#fffdf9" />
              <rect x="14" y="6" width="5" height="1" fill="#c47664" />
              <rect x="15" y="7" width="1" height="1" fill="#c47664" />
              <rect x="17" y="7" width="1" height="1" fill="#c47664" />
              <rect x="16" y="8" width="1" height="1" fill="#c47664" />
            </g>
          )}
        </svg>
      </button>
    </div>
  )
}
