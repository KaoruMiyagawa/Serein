import { useState, type FormEvent } from 'react'
import type { Wish } from '../types'

const QUICK_WISHES = [
  '一起看一次海边日出',
  '一起做一顿丰盛的晚餐',
  '去拍一组复古拍立得',
  '雨天窝在家里看老电影',
]

type WishListSheetProps = {
  open: boolean
  wishes: Wish[]
  isSubmitting: boolean
  onClose: () => void
  onCreateWish: (title: string) => Promise<void>
  onToggleWish: (wishId: number) => Promise<void>
  onDeleteWish: (wishId: number) => Promise<void>
  onConvertToMemory: (title: string) => void
}

export function WishListSheet({
  open,
  wishes,
  isSubmitting,
  onClose,
  onCreateWish,
  onToggleWish,
  onDeleteWish,
  onConvertToMemory,
}: WishListSheetProps) {
  const [input, setInput] = useState('')

  if (!open) return null

  const completedCount = wishes.filter((w) => w.completed).length

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!input.trim() || isSubmitting) return
    await onCreateWish(input.trim())
    setInput('')
  }

  return (
    <div
      className="sheet-backdrop"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <div className="sheet-panel wish-sheet-panel" role="dialog" aria-modal="true" aria-label="共同愿望清单">
        <div className="sheet-handle" />
        <div className="sheet-header">
          <div>
            <strong className="sheet-edit-title serif-display">共同愿望清单</strong>
            <div style={{ fontSize: 12, color: 'var(--s-muted)', marginTop: 2 }}>
              已完成 {completedCount} / {wishes.length} 件小事 · 完成可得 🐟 +4
            </div>
          </div>
          <button className="text-btn" type="button" onClick={onClose}>
            关闭
          </button>
        </div>

        <form className="mood-note-row" onSubmit={handleSubmit}>
          <input
            className="s-input"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="添一件想一起做的小事…"
            maxLength={120}
          />
          <button className="mood-save-btn" type="submit" disabled={isSubmitting || !input.trim()}>
            添加
          </button>
        </form>

        {wishes.length === 0 ? (
          <div className="wish-empty-wrap">
            <p className="wish-empty-tip">还没有愿望，点下面快速添几个试试：</p>
            <div className="mood-chips" style={{ justifyContent: 'center' }}>
              {QUICK_WISHES.map((item) => (
                <button
                  key={item}
                  type="button"
                  className="mood-chip"
                  disabled={isSubmitting}
                  onClick={() => onCreateWish(item)}
                >
                  + {item}
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div className="wish-list-scroll">
            {wishes.map((item) => (
              <div key={item.id} className={`wish-row ${item.completed ? 'is-done' : ''}`}>
                <button
                  type="button"
                  className={`wish-check ${item.completed ? 'checked' : ''}`}
                  aria-label={item.completed ? '标记为未完成' : '标记为已完成'}
                  disabled={isSubmitting}
                  onClick={() => onToggleWish(item.id)}
                >
                  {item.completed ? '✓' : ''}
                </button>
                <span className="wish-title">{item.title}</span>
                <div className="wish-row-actions">
                  {item.completed && (
                    <button
                      type="button"
                      className="wish-memory-btn"
                      onClick={() => {
                        onClose()
                        onConvertToMemory(item.title)
                      }}
                    >
                      ✨ 存回忆
                    </button>
                  )}
                  <button
                    type="button"
                    className="item-action-btn danger"
                    disabled={isSubmitting}
                    onClick={() => onDeleteWish(item.id)}
                  >
                    删
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
