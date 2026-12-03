import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { mailboxSound, readSoundEnabled } from '../mailboxSound'
import type { TimeAtmosphere } from '../types'
import './CatSplashIntro.css'

type SplashPhase = 'idle' | 'hop1' | 'hop2' | 'meow' | 'reveal'

type CatSplashIntroProps = {
  atmosphere: TimeAtmosphere
  spaceName?: string | null
  onDone: () => void
}

const MEOW_NOTES = [
  { char: '♪', nx: '-48px', ny: '-36px', nr: '-14deg' },
  { char: '♥', nx: '46px', ny: '-40px', nr: '16deg' },
  { char: '✦', nx: '-28px', ny: '-62px', nr: '-8deg' },
  { char: '♫', nx: '32px', ny: '-58px', nr: '12deg' },
] as const

export function CatSplashIntro({ atmosphere, spaceName, onDone }: CatSplashIntroProps) {
  const [phase, setPhase] = useState<SplashPhase>('idle')
  const meowPlayedRef = useRef(false)
  const doneCalledRef = useRef(false)

  const finishNow = () => {
    if (doneCalledRef.current) return
    doneCalledRef.current = true
    onDone()
  }

  useEffect(() => {
    const soundOn = readSoundEnabled()
    const t1 = window.setTimeout(() => {
      setPhase('hop1')
      mailboxSound.catHop(soundOn, 1)
    }, 110)

    const t2 = window.setTimeout(() => {
      setPhase('hop2')
      mailboxSound.catHop(soundOn, 1.15)
    }, 590)

    const t3 = window.setTimeout(() => {
      setPhase('meow')
      if (!meowPlayedRef.current) {
        meowPlayedRef.current = true
        mailboxSound.catMeow(soundOn)
      }
    }, 1090)

    const t4 = window.setTimeout(() => {
      setPhase('reveal')
    }, 1780)

    const t5 = window.setTimeout(() => {
      finishNow()
    }, 2300)

    return () => {
      window.clearTimeout(t1)
      window.clearTimeout(t2)
      window.clearTimeout(t3)
      window.clearTimeout(t4)
      window.clearTimeout(t5)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  function handleOverlayTap() {
    // 轻触屏幕时立刻解锁浏览器音频并补播软萌猫叫
    const soundOn = readSoundEnabled()
    if (!meowPlayedRef.current) {
      meowPlayedRef.current = true
      mailboxSound.catMeow(soundOn)
    }
  }

  const isMeowing = phase === 'meow' || phase === 'reveal'
  const isLight = atmosphere !== 'night'

  return (
    <div
      className={`cat-splash-overlay ${isLight ? 'is-light-atmo' : ''} ${phase === 'reveal' ? 'is-revealing' : ''}`}
      onClick={handleOverlayTap}
      role="presentation"
    >
      <button
        type="button"
        className="cat-splash-skip"
        onClick={(e) => {
          e.stopPropagation()
          finishNow()
        }}
      >
        跳过
      </button>

      <div className="cat-splash-stage">
        <div className={`cat-splash-halo ${isMeowing ? 'bloom' : ''}`} aria-hidden="true" />

        <div className="cat-splash-track">
          <div className="cat-splash-floor" aria-hidden="true" />
          <span className={`cat-paw-print paw-1 ${phase !== 'idle' ? 'visible' : ''}`} aria-hidden="true">
            🐾
          </span>
          <span
            className={`cat-paw-print paw-2 ${phase === 'hop2' || isMeowing ? 'visible' : ''}`}
            aria-hidden="true"
          >
            🐾
          </span>

          <div
            className={`cat-splash-actor ${
              phase === 'hop1'
                ? 'step-hop1'
                : phase === 'hop2'
                  ? 'step-hop2'
                  : isMeowing
                    ? 'step-meow'
                    : ''
            }`}
          >
            {isMeowing && (
              <>
                <div className="cat-meow-bubble">喵～ ♪</div>
                <div className="cat-note-burst" aria-hidden="true">
                  {MEOW_NOTES.map((note, idx) => (
                    <span
                      key={idx}
                      className="cat-note"
                      style={
                        {
                          '--nx': note.nx,
                          '--ny': note.ny,
                          '--nr': note.nr,
                        } as CSSProperties
                      }
                    >
                      {note.char}
                    </span>
                  ))}
                </div>
              </>
            )}

            <svg viewBox="0 0 20 20" className="cat-splash-svg" aria-hidden="true">
              {/* 摇动尾巴 */}
              <g fill="#b8654e">
                <rect x="14" y="14" width="2" height="1" />
                <rect x="15" y="13" width="2" height="1" />
                <rect x="16" y="11" width="1" height="2" />
              </g>
              {/* 尖耳朵 */}
              <rect x="5" y="4" width="2" height="2" fill="#c9745d" />
              <rect x="6" y="5" width="1" height="1" fill="#f3c4b6" />
              <rect x="12" y="4" width="2" height="2" fill="#c9745d" />
              <rect x="12" y="5" width="1" height="1" fill="#f3c4b6" />
              {/* 脑袋与条纹 */}
              <rect x="5" y="6" width="9" height="5" fill="#d9876c" />
              <rect x="4" y="7" width="11" height="3" fill="#d9876c" />
              <rect x="8" y="6" width="1" height="1" fill="#b35f48" />
              <rect x="10" y="6" width="1" height="1" fill="#b35f48" />
              {/* 身体与奶油胸毛 */}
              <rect x="5" y="11" width="9" height="5" fill="#d9876c" />
              <rect x="6" y="12" width="7" height="4" fill="#d9876c" />
              <rect x="8" y="12" width="3" height="3" fill="#fff4e8" />
              {/* 小白爪 */}
              <rect x="6" y="16" width="2" height="1" fill="#fff4e8" />
              <rect x="11" y="16" width="2" height="1" fill="#fff4e8" />

              {/* 眼睛：跳跃时睁眼，喵一声时开心弯眼 */}
              {isMeowing ? (
                <g fill="#2b211c">
                  <rect x="6" y="8" width="2" height="1" />
                  <rect x="11" y="8" width="2" height="1" />
                </g>
              ) : (
                <g fill="#2b211c">
                  <rect x="6" y="8" width="1" height="2" />
                  <rect x="12" y="8" width="1" height="2" />
                </g>
              )}

              {/* 腮红与小鼻 / 喵叫张嘴 */}
              <rect x="5" y="9" width="1" height="1" fill="#f3b6a6" />
              <rect x="13" y="9" width="1" height="1" fill="#f3b6a6" />
              <rect x="9" y="9" width="1" height="1" fill="#b85b4c" />
              {isMeowing && <rect x="9" y="10" width="1" height="1" fill="#f29a8f" />}
            </svg>
          </div>
        </div>

        <div className="cat-splash-brand">
          <div className="cat-splash-logo">SEREIN · 沉沦</div>
          <p className="cat-splash-sub">
            {spaceName ? `欢迎回到「${spaceName}」` : '把每天的小事，慢慢攒成我们的故事'}
          </p>
        </div>
      </div>
    </div>
  )
}
