import { useEffect, useRef, useState } from 'react'
import type { PetExpression } from './types'
import './Pet.css'

const AWAKE_LINES = [
  '喵～今天也要好好抱抱对方',
  '看到你打开沉沦啦',
  '摸摸头，一切都会顺顺利利',
  '今天也要记得温柔一点呀',
]

type PetProps = {
  isNight: boolean
  signalText: string
  signalExpression: PetExpression
  signalId: number
}

export default function Pet({ isNight, signalText, signalExpression, signalId }: PetProps) {
  const [tapBubble, setTapBubble] = useState('')
  const [tapExpression, setTapExpression] = useState<PetExpression | null>(null)
  const [dismissedSignalId, setDismissedSignalId] = useState(0)
  const tapTimerRef = useRef<number | null>(null)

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
  const isJumping = Boolean((tapBubble && tapExpression === 'happy') || (signalActive && signalExpression === 'happy'))

  function handleClick() {
    if (tapTimerRef.current) window.clearTimeout(tapTimerRef.current)
    if (isNight) {
      setTapBubble('呼噜噜…晚安呀 🌙')
      setTapExpression('sleep')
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

  return (
    <div className="pet-wrap">
      {bubble && <div className="pet-bubble">{bubble}</div>}
      <button
        className={`pet-button ${isJumping ? 'is-jumping' : ''}`}
        type="button"
        onClick={handleClick}
        aria-label="点击橘猫互动"
      >
        <svg viewBox="0 0 80 80" className="pet-svg" aria-hidden="true">
          <path d="M18 33 L15 14 L32 23 Z" fill="#f1a661" stroke="#6c452d" strokeWidth="2.2" strokeLinejoin="round" />
          <path d="M20 29 L19 19 L28 24 Z" fill="#f7c8b6" />
          <path d="M62 33 L65 14 L48 23 Z" fill="#f1a661" stroke="#6c452d" strokeWidth="2.2" strokeLinejoin="round" />
          <path d="M60 29 L61 19 L52 24 Z" fill="#f7c8b6" />
          <ellipse cx="40" cy="46" rx="26" ry="23" fill="#f5b372" stroke="#6c452d" strokeWidth="2.2" />
          <path d="M36 25 L36 31 M40 24 L40 32 M44 25 L44 31" stroke="#d47b3a" strokeWidth="2.5" strokeLinecap="round" />
          <ellipse cx="40" cy="55" rx="14" ry="10" fill="#fff6eb" />
          <ellipse cx="24" cy="49" rx="4.5" ry="2.6" fill="#e99a8c" opacity="0.6" />
          <ellipse cx="56" cy="49" rx="4.5" ry="2.6" fill="#e99a8c" opacity="0.6" />

          {expression === 'awake' && (
            <g>
              <circle cx="30" cy="44" r="3" fill="#4a3122" />
              <circle cx="29" cy="43" r="1" fill="#fff" />
              <circle cx="50" cy="44" r="3" fill="#4a3122" />
              <circle cx="49" cy="43" r="1" fill="#fff" />
            </g>
          )}
          {expression === 'happy' && (
            <g>
              <path d="M26 45 Q30 40 34 45" fill="none" stroke="#4a3122" strokeWidth="2.4" strokeLinecap="round" />
              <path d="M46 45 Q50 40 54 45" fill="none" stroke="#4a3122" strokeWidth="2.4" strokeLinecap="round" />
            </g>
          )}
          {expression === 'sleep' && (
            <g>
              <path d="M26 45 Q30 48 34 45" fill="none" stroke="#4a3122" strokeWidth="2.2" strokeLinecap="round" />
              <path d="M46 45 Q50 48 54 45" fill="none" stroke="#4a3122" strokeWidth="2.2" strokeLinecap="round" />
              <text x="58" y="20" fontSize="11" fill="#c47664" fontWeight="600" className="pet-zzz">zZ</text>
            </g>
          )}

          <polygon points="38,48 42,48 40,50.5" fill="#d97b6c" />
          <path d="M36 52 Q38 54.5 40 52 Q42 54.5 44 52" fill="none" stroke="#6c452d" strokeWidth="1.8" strokeLinecap="round" />
        </svg>
      </button>
    </div>
  )
}
