import type { PetAccessory, PetCoat, PetStatus } from '../types'
import { PixelCatSvg } from './PixelCatSvg'

const COAT_LIST: { key: PetCoat; label: string; cost: number }[] = [
  { key: 'ginger', label: '暖橘', cost: 0 },
  { key: 'calico', label: '三花', cost: 5 },
  { key: 'tuxedo', label: '奶牛', cost: 8 },
  { key: 'silver', label: '银渐层', cost: 12 },
]

const ACCESSORY_LIST: { key: PetAccessory; label: string; cost: number }[] = [
  { key: 'none', label: '原生态', cost: 0 },
  { key: 'scarf', label: '小红围巾', cost: 4 },
  { key: 'bow', label: '蝴蝶结', cost: 6 },
  { key: 'glasses', label: '小墨镜', cost: 10 },
  { key: 'crown', label: '小金冠', cost: 15 },
]

type PetWardrobeModalProps = {
  open: boolean
  petStatus: PetStatus
  isSubmitting: boolean
  onClose: () => void
  onUpdateStyle: (coat: PetCoat, accessory: PetAccessory) => Promise<void>
}

export function PetWardrobeModal({
  open,
  petStatus,
  isSubmitting,
  onClose,
  onUpdateStyle,
}: PetWardrobeModalProps) {
  if (!open) return null

  return (
    <div
      className="sheet-backdrop"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <div className="sheet-panel wardrobe-panel" role="dialog" aria-modal="true" aria-label="像素小猫衣橱">
        <div className="sheet-handle" />
        <div className="sheet-header">
          <div>
            <strong className="sheet-edit-title serif-display">小猫衣橱</strong>
            <div style={{ fontSize: 12, color: 'var(--s-muted)', marginTop: 2 }}>
              当前拥有 🐟 {petStatus.fish_count} 条小鱼干（打卡/写信/回忆/愿望自动攒）
            </div>
          </div>
          <button className="text-btn" type="button" onClick={onClose}>
            关闭
          </button>
        </div>

        <div className="wardrobe-preview-stage">
          <PixelCatSvg
            coat={petStatus.pet_coat}
            accessory={petStatus.pet_accessory}
            expression="happy"
            showHeart
            className="wardrobe-cat-svg"
          />
          <p className="wardrobe-hint">换装后会同步到另一半的小屋和开屏动画里 ✨</p>
        </div>

        <div className="wardrobe-section">
          <div className="wardrobe-label">毛色</div>
          <div className="wardrobe-grid">
            {COAT_LIST.map((item) => {
              const unlocked = petStatus.unlocked_coats.includes(item.key)
              const active = petStatus.pet_coat === item.key
              return (
                <button
                  key={item.key}
                  type="button"
                  disabled={isSubmitting || !unlocked}
                  className={`wardrobe-chip ${active ? 'active' : ''} ${!unlocked ? 'locked' : ''}`}
                  onClick={() => onUpdateStyle(item.key, petStatus.pet_accessory)}
                >
                  <span>{item.label}</span>
                  {!unlocked && <small>🔒 {item.cost}🐟</small>}
                </button>
              )
            })}
          </div>
        </div>

        <div className="wardrobe-section">
          <div className="wardrobe-label">配饰</div>
          <div className="wardrobe-grid">
            {ACCESSORY_LIST.map((item) => {
              const unlocked = petStatus.unlocked_accessories.includes(item.key)
              const active = petStatus.pet_accessory === item.key
              return (
                <button
                  key={item.key}
                  type="button"
                  disabled={isSubmitting || !unlocked}
                  className={`wardrobe-chip ${active ? 'active' : ''} ${!unlocked ? 'locked' : ''}`}
                  onClick={() => onUpdateStyle(petStatus.pet_coat, item.key)}
                >
                  <span>{item.label}</span>
                  {!unlocked && <small>🔒 {item.cost}🐟</small>}
                </button>
              )
            })}
          </div>
        </div>
      </div>
    </div>
  )
}
