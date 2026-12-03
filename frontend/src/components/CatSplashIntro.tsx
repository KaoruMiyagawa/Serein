import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { mailboxSound, readSoundEnabled } from '../mailboxSound'
import type { PetAccessory, PetCoat, TimeAtmosphere } from '../types'
import { PixelCatSvg } from './PixelCatSvg'
import './CatSplashIntro.css'

type SplashPhase = 'idle' | 'hop1' | 'hop2' | 'meow' | 'reveal'

type CatSplashIntroProps = {
  atmosphere: TimeAtmosphere
  spaceName?: string | null
  coat?: PetCoat
  accessory?: PetAccessory
  onDone: () => void
}

const MEOW_NOTES = [
  { char: '♪', nx: '-48px', ny: '-36px', nr: '-14deg' },
  { char: '♥', nx: '46px', ny: '-40px', nr: '16deg' },
  { char: '✦', nx: '-28px', ny: '-62px', nr: '-8deg' },
  { char: '♫', nx: '32px', ny: '-58px', nr: '12deg' },
] as const

export function CatSplashIntro({
  atmosphere,
  spaceName,
  coat = 'ginger',
  accessory = 'none',
  onDone,
}: CatSplashIntroProps) {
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

            <PixelCatSvg
              coat={coat}
              accessory={accessory}
              expression={isMeowing ? 'happy' : 'awake'}
              isMeowing={isMeowing}
              className="cat-splash-svg"
            />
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
