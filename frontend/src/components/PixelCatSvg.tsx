import type { PetAccessory, PetCoat, PetExpression } from '../types'

type PixelCatSvgProps = {
  coat?: PetCoat
  accessory?: PetAccessory
  expression?: PetExpression
  isMeowing?: boolean
  showHeart?: boolean
  showMail?: boolean
  className?: string
}

const COAT_PALETTES: Record<
  PetCoat,
  {
    body: string
    ear: string
    earInner: string
    stripe: string
    tail: string
    belly: string
    patch?: string
  }
> = {
  ginger: {
    body: '#d9876c',
    ear: '#c9745d',
    earInner: '#f3c4b6',
    stripe: '#b35f48',
    tail: '#b8654e',
    belly: '#fff4e8',
  },
  calico: {
    body: '#f7efe6',
    ear: '#d4825a',
    earInner: '#f4c5bc',
    stripe: '#4a3a35',
    tail: '#4a3a35',
    belly: '#ffffff',
    patch: '#d98a5f',
  },
  tuxedo: {
    body: '#353138',
    ear: '#262329',
    earInner: '#e7b2b0',
    stripe: '#1f1c22',
    tail: '#262329',
    belly: '#f8f5f2',
  },
  silver: {
    body: '#bcc4ce',
    ear: '#9ba5b2',
    earInner: '#f0cad0',
    stripe: '#7d8896',
    tail: '#8f9aa8',
    belly: '#f7f9fc',
  },
}

export function PixelCatSvg({
  coat = 'ginger',
  accessory = 'none',
  expression = 'awake',
  isMeowing = false,
  showHeart = false,
  showMail = false,
  className,
}: PixelCatSvgProps) {
  const palette = COAT_PALETTES[coat] ?? COAT_PALETTES.ginger
  const isHappy = expression === 'happy' || isMeowing

  return (
    <svg viewBox="0 0 20 20" className={className} aria-hidden="true">
      {/* 开心像素爱心 */}
      {showHeart && (
        <g className="pet-px-heart" fill="#e06d5c">
          <rect x="8" y="0" width="1" height="1" />
          <rect x="10" y="0" width="1" height="1" />
          <rect x="7" y="1" width="5" height="1" />
          <rect x="8" y="2" width="3" height="1" />
          <rect x="9" y="3" width="1" height="1" />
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
      <g className="pet-px-tail" fill={palette.tail}>
        <rect x="14" y="14" width="2" height="1" />
        <rect x="15" y="13" width="2" height="1" />
        <rect x="16" y="11" width="1" height="2" />
      </g>

      {/* 尖耳朵 */}
      <rect x="5" y="4" width="2" height="2" fill={palette.ear} />
      <rect x="6" y="5" width="1" height="1" fill={palette.earInner} />
      <rect x="12" y="4" width="2" height="2" fill={palette.ear} />
      <rect x="12" y="5" width="1" height="1" fill={palette.earInner} />

      {/* 脑袋与花色斑纹 */}
      <rect x="5" y="6" width="9" height="5" fill={palette.body} />
      <rect x="4" y="7" width="11" height="3" fill={palette.body} />
      <rect x="8" y="6" width="1" height="1" fill={palette.stripe} />
      <rect x="10" y="6" width="1" height="1" fill={palette.stripe} />
      {palette.patch && (
        <>
          <rect x="5" y="6" width="3" height="2" fill={palette.patch} />
          <rect x="12" y="6" width="2" height="2" fill={palette.stripe} />
        </>
      )}

      {/* 坐姿身体与奶油小胸毛 */}
      <rect x="5" y="11" width="9" height="5" fill={palette.body} />
      <rect x="6" y="12" width="7" height="4" fill={palette.body} />
      {palette.patch && <rect x="11" y="12" width="3" height="3" fill={palette.patch} />}
      <rect x="8" y="12" width="3" height="3" fill={palette.belly} />

      {/* 小白爪 */}
      <rect x="6" y="16" width="2" height="1" fill={palette.belly} />
      <rect x="11" y="16" width="2" height="1" fill={palette.belly} />

      {/* 配饰：小金冠 */}
      {accessory === 'crown' && (
        <g>
          <rect x="7" y="4" width="5" height="2" fill="#f3c452" />
          <rect x="7" y="3" width="1" height="1" fill="#f3c452" />
          <rect x="9" y="3" width="1" height="1" fill="#f3c452" />
          <rect x="11" y="3" width="1" height="1" fill="#f3c452" />
          <rect x="9" y="5" width="1" height="1" fill="#e05650" />
        </g>
      )}

      {/* 配饰：奶油蝴蝶结 */}
      {accessory === 'bow' && (
        <g>
          <rect x="11" y="4" width="1" height="2" fill="#f0848a" />
          <rect x="13" y="4" width="1" height="2" fill="#f0848a" />
          <rect x="12" y="5" width="1" height="1" fill="#ffe9ec" />
        </g>
      )}

      {/* 眼睛表情（或小墨镜） */}
      {accessory === 'glasses' ? (
        <g>
          <rect x="5" y="8" width="3" height="2" fill="#231f24" />
          <rect x="11" y="8" width="3" height="2" fill="#231f24" />
          <rect x="8" y="8" width="3" height="1" fill="#231f24" />
          <rect x="6" y="8" width="1" height="1" fill="#6b7280" />
          <rect x="12" y="8" width="1" height="1" fill="#6b7280" />
        </g>
      ) : isHappy ? (
        <g fill="#2b211c">
          <rect x="6" y="8" width="2" height="1" />
          <rect x="11" y="8" width="2" height="1" />
        </g>
      ) : expression === 'sleep' ? (
        <g fill="#2b211c">
          <rect x="6" y="9" width="2" height="1" />
          <rect x="11" y="9" width="2" height="1" />
        </g>
      ) : (
        <g className="pet-px-blink" fill="#2b211c">
          <rect x="6" y="8" width="1" height="2" />
          <rect x="12" y="8" width="1" height="2" />
        </g>
      )}

      {/* 腮红与小鼻 / 喵叫张嘴 */}
      <rect x="5" y="9" width="1" height="1" fill="#f3b6a6" />
      <rect x="13" y="9" width="1" height="1" fill="#f3b6a6" />
      <rect x="9" y="9" width="1" height="1" fill="#b85b4c" />
      {isMeowing && <rect x="9" y="10" width="1" height="1" fill="#f29a8f" />}

      {/* 配饰：小红围巾 */}
      {accessory === 'scarf' && (
        <g>
          <rect x="5" y="11" width="9" height="1" fill="#d9534f" />
          <rect x="6" y="12" width="2" height="2" fill="#c9403c" />
          <rect x="6" y="11" width="1" height="1" fill="#f6c48c" />
          <rect x="10" y="11" width="1" height="1" fill="#f6c48c" />
        </g>
      )}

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
  )
}
