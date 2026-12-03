import { useEffect, useState, type FormEvent } from 'react'
import { formatChineseDate, getDaysFromAnniversary, getTodayIsoDate } from '../api'
import type { Anniversary, Letter, Memory, User, Wish } from '../types'
import { AuthImage } from './AuthImage'
import { WishListSheet } from './WishListSheet'

type RecordsTabProps = {
  user: User
  anniversaries: Anniversary[]
  memories: Memory[]
  letters: Letter[]
  wishes: Wish[]
  isSubmitting: boolean
  onCreateAnniversary: (title: string, date: string) => Promise<void>
  onUpdateAnniversary: (id: number, title: string, date: string) => Promise<void>
  onDeleteAnniversary: (id: number) => Promise<void>
  onCreateMemory: (payload: {
    title: string
    content: string
    date: string
    file: File | null
  }) => Promise<void>
  onUpdateMemory: (id: number, payload: { title: string; content: string; date: string }) => Promise<void>
  onDeleteMemory: (id: number) => Promise<void>
  onCreateWish: (title: string) => Promise<void>
  onToggleWish: (wishId: number) => Promise<void>
  onDeleteWish: (wishId: number) => Promise<void>
  onOpenMailbox: (mode: 'mailbox' | 'compose' | 'open-letter', letterId?: number) => void
  onNotifyError: (message: string) => void
}

export function RecordsTab({
  user,
  anniversaries,
  memories,
  letters,
  wishes,
  isSubmitting,
  onCreateAnniversary,
  onUpdateAnniversary,
  onDeleteAnniversary,
  onCreateMemory,
  onUpdateMemory,
  onDeleteMemory,
  onCreateWish,
  onToggleWish,
  onDeleteWish,
  onOpenMailbox,
  onNotifyError,
}: RecordsTabProps) {
  const [sheetOpen, setSheetOpen] = useState(false)
  const [wishSheetOpen, setWishSheetOpen] = useState(false)
  const [sheetMode, setSheetMode] = useState<'memory' | 'anniversary'>('memory')
  const [editingId, setEditingId] = useState<number | null>(null)
  const [title, setTitle] = useState('')
  const [date, setDate] = useState(getTodayIsoDate)
  const [content, setContent] = useState('')
  const [file, setFile] = useState<File | null>(null)
  const [previewUrl, setPreviewUrl] = useState('')
  const [lightboxUrl, setLightboxUrl] = useState('')
  const [confirmDeleteKey, setConfirmDeleteKey] = useState<string | null>(null)
  const [selectedMonth, setSelectedMonth] = useState<string>('all')

  useEffect(() => {
    if (!previewUrl) return
    return () => {
      URL.revokeObjectURL(previewUrl)
    }
  }, [previewUrl])

  const firstAnniversary = anniversaries[0]
  const coverDays = firstAnniversary ? Math.max(0, getDaysFromAnniversary(firstAnniversary.anniversary_date)) : null
  const isEditing = editingId !== null
  const unreadLetters = letters.filter((item) => item.sender_id !== user.id && !item.opened_at)
  const latestUnreadLetter = unreadLetters[0] ?? null
  const completedWishes = wishes.filter((w) => w.completed).length

  const availableMonths = Array.from(
    new Set(memories.map((item) => item.memory_date.slice(0, 7)).filter(Boolean)),
  ).sort((a, b) => b.localeCompare(a))

  const activeMonth = selectedMonth !== 'all' && availableMonths.includes(selectedMonth) ? selectedMonth : 'all'
  const visibleMemories =
    activeMonth === 'all'
      ? memories
      : memories.filter((item) => item.memory_date.startsWith(activeMonth))

  function formatMonthLabel(ym: string) {
    const [year, month] = ym.split('-')
    return `${year}年${Number(month)}月`
  }

  function openCreateSheet(mode: 'memory' | 'anniversary' = 'memory', prefillTitle = '') {
    setEditingId(null)
    setSheetMode(mode)
    setTitle(prefillTitle)
    setContent('')
    setDate(getTodayIsoDate())
    setFile(null)
    setPreviewUrl('')
    setSheetOpen(true)
  }

  function openEditAnniversary(item: Anniversary) {
    setEditingId(item.id)
    setSheetMode('anniversary')
    setTitle(item.title)
    setDate(item.anniversary_date)
    setContent('')
    setFile(null)
    setPreviewUrl('')
    setConfirmDeleteKey(null)
    setSheetOpen(true)
  }

  function openEditMemory(item: Memory) {
    setEditingId(item.id)
    setSheetMode('memory')
    setTitle(item.title)
    setDate(item.memory_date)
    setContent(item.content)
    setFile(null)
    setPreviewUrl('')
    setConfirmDeleteKey(null)
    setSheetOpen(true)
  }

  function closeSheet() {
    setSheetOpen(false)
    setEditingId(null)
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!title.trim() || !date) return

    if (sheetMode === 'memory') {
      if (!content.trim()) return
      if (editingId !== null) {
        await onUpdateMemory(editingId, {
          title: title.trim(),
          content: content.trim(),
          date,
        })
      } else {
        await onCreateMemory({
          title: title.trim(),
          content: content.trim(),
          date,
          file,
        })
      }
    } else if (editingId !== null) {
      await onUpdateAnniversary(editingId, title.trim(), date)
    } else {
      await onCreateAnniversary(title.trim(), date)
    }

    setTitle('')
    setContent('')
    setFile(null)
    setPreviewUrl('')
    setEditingId(null)
    setSheetOpen(false)
  }

  async function handleConfirmDelete(kind: 'anniv' | 'memory', id: number) {
    setConfirmDeleteKey(null)
    if (kind === 'anniv') {
      await onDeleteAnniversary(id)
    } else {
      await onDeleteMemory(id)
    }
  }

  return (
    <>
      <div className="tab-stack">
        {/* 杂志封面式相伴天数 */}
        <section className="s-hero-card">
          <div className="archive-cover-kicker">OUR ARCHIVE</div>
          <h1 className="archive-cover-days serif-display">
            {coverDays !== null ? `${coverDays} 天` : '我们的故事'}
          </h1>
          <p className="archive-cover-meta">
            {firstAnniversary
              ? `从 ${firstAnniversary.anniversary_date} 起 · 已收藏 ${memories.length} 段回忆`
              : `已收藏 ${memories.length} 段回忆 · ${letters.length} 封信件`}
          </p>
        </section>

        {/* 极简双列入口：时光信箱 + 共同愿望清单（不拉长页面，保持清爽构图） */}
        <div className="records-bento-row">
          <button
            type="button"
            className={`s-card bento-tile ${latestUnreadLetter ? 'has-unread' : ''}`}
            onClick={() => onOpenMailbox(latestUnreadLetter ? 'open-letter' : 'mailbox', latestUnreadLetter?.id)}
          >
            <div className="bento-tile-top">
              <span className="bento-emoji" aria-hidden="true">✉️</span>
              {unreadLetters.length > 0 ? (
                <span className="mailbox-entry-badge">{unreadLetters.length} 未拆</span>
              ) : (
                <span className="bento-count">{letters.length} 封</span>
              )}
            </div>
            <div className="bento-title serif-display">时光信箱</div>
            <div className="bento-sub">
              {latestUnreadLetter ? `新信「${latestUnreadLetter.title}」` : '写信封缄 · 投递邮箱 ›'}
            </div>
          </button>

          <button
            type="button"
            className="s-card bento-tile"
            onClick={() => setWishSheetOpen(true)}
          >
            <div className="bento-tile-top">
              <span className="bento-emoji" aria-hidden="true">📝</span>
              <span className="bento-count">
                {completedWishes}/{wishes.length}
              </span>
            </div>
            <div className="bento-title serif-display">愿望清单</div>
            <div className="bento-sub">
              {wishes.length > 0 ? '情侣 100 件小事 ›' : '添一件想一起做的事 ›'}
            </div>
          </button>
        </div>

        {/* 重要日子列表 */}
      <section className="s-card anniv-list-card">
        <div className="panel-head">
          <span>重要日子</span>
          <button className="text-btn" type="button" onClick={() => openCreateSheet('anniversary')}>
            + 新增
          </button>
        </div>
        {anniversaries.length === 0 ? (
          <p className="empty-hint">还没有记录纪念日，添一个属于你们的日子吧</p>
        ) : (
          <div>
            {anniversaries.map((item) => {
              const days = getDaysFromAnniversary(item.anniversary_date)
              const deleteKey = `anniv-${item.id}`
              return (
                <div className="anniv-row" key={item.id}>
                  <div className="anniv-main">
                    <div className="anniv-title">{item.title}</div>
                    <div className="anniv-date">{item.anniversary_date}</div>
                  </div>
                  <div className="anniv-right">
                    <span className="anniv-pill">
                      {days >= 0 ? `已经 ${days} 天` : `还有 ${Math.abs(days)} 天`}
                    </span>
                    {confirmDeleteKey === deleteKey ? (
                      <div className="inline-confirm">
                        <button
                          className="item-action-btn danger"
                          type="button"
                          disabled={isSubmitting}
                          onClick={() => handleConfirmDelete('anniv', item.id)}
                        >
                          确认删
                        </button>
                        <button
                          className="item-action-btn"
                          type="button"
                          onClick={() => setConfirmDeleteKey(null)}
                        >
                          取消
                        </button>
                      </div>
                    ) : (
                      <div className="item-actions">
                        <button
                          className="item-action-btn"
                          type="button"
                          onClick={() => openEditAnniversary(item)}
                        >
                          编辑
                        </button>
                        <button
                          className="item-action-btn danger"
                          type="button"
                          onClick={() => setConfirmDeleteKey(deleteKey)}
                        >
                          删除
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </section>

      {/* 垂直回忆时间线 */}
      <section className="timeline-section">
        <div className="panel-head">
          <span>回忆时间线</span>
          <small>共 {visibleMemories.length} 条</small>
        </div>

        {availableMonths.length > 0 && (
          <div className="month-filter-bar" role="tablist" aria-label="按月份筛选回忆">
            <button
              type="button"
              className={`month-pill ${activeMonth === 'all' ? 'active' : ''}`}
              onClick={() => setSelectedMonth('all')}
            >
              全部
            </button>
            {availableMonths.map((ym) => (
              <button
                key={ym}
                type="button"
                className={`month-pill ${activeMonth === ym ? 'active' : ''}`}
                onClick={() => setSelectedMonth(ym)}
              >
                {formatMonthLabel(ym)}
              </button>
            ))}
          </div>
        )}

        {visibleMemories.length === 0 ? (
          <div className="s-card timeline-empty-card">
            <div className="timeline-empty-icon" aria-hidden="true">✦</div>
            <p className="timeline-empty-title serif-display">时间线还空着</p>
            <p className="timeline-empty-sub">记录一次散步、一顿晚饭，或一张舍不得删的照片</p>
            <button
              className="entry-action-pill accent"
              type="button"
              onClick={() => openCreateSheet('memory')}
            >
              + 收藏第一段回忆
            </button>
          </div>
        ) : (
          <div className="timeline-list">
            <div className="timeline-line" aria-hidden="true" />
            {visibleMemories.map((item) => {
              const deleteKey = `memory-${item.id}`
              return (
                <article className="s-card timeline-card" key={item.id}>
                  <span className="timeline-node" aria-hidden="true" />
                  <div className="timeline-card-head">
                    <div className="timeline-date">
                      {formatChineseDate(item.memory_date)} · {item.memory_date.slice(0, 4)}
                    </div>
                    {confirmDeleteKey === deleteKey ? (
                      <div className="inline-confirm">
                        <button
                          className="item-action-btn danger"
                          type="button"
                          disabled={isSubmitting}
                          onClick={() => handleConfirmDelete('memory', item.id)}
                        >
                          确认删除
                        </button>
                        <button
                          className="item-action-btn"
                          type="button"
                          onClick={() => setConfirmDeleteKey(null)}
                        >
                          取消
                        </button>
                      </div>
                    ) : (
                      <div className="item-actions">
                        <button
                          className="item-action-btn"
                          type="button"
                          onClick={() => openEditMemory(item)}
                        >
                          编辑
                        </button>
                        <button
                          className="item-action-btn danger"
                          type="button"
                          onClick={() => setConfirmDeleteKey(deleteKey)}
                        >
                          删除
                        </button>
                      </div>
                    )}
                  </div>

                  {item.image_url && (
                    <AuthImage
                      className="timeline-photo"
                      src={item.image_url}
                      alt={item.title}
                      onOpen={(url) => setLightboxUrl(url)}
                    />
                  )}
                  <h3 className="timeline-title serif-display">{item.title}</h3>
                  <p className="timeline-body">{item.content}</p>
                </article>
              )
            })}
          </div>
        )}
      </section>
      </div>

      {/* 悬浮记一笔按钮（放在 .tab-stack 外层、.serein-shell 内层：既不受入场 transform 影响定位，又能继承全部氛围主题变量） */}
      <button className="fab-add" type="button" onClick={() => openCreateSheet('memory')}>
        <svg width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2.3" viewBox="0 0 24 24" aria-hidden="true">
          <path strokeLinecap="round" strokeLinejoin="round" d="M12 5v14M5 12h14" />
        </svg>
        记一笔
      </button>

      {/* 底部抽屉（新建 / 编辑共用） */}
      {sheetOpen && (
        <div
          className="sheet-backdrop"
          onClick={(event) => {
            if (event.target === event.currentTarget) closeSheet()
          }}
        >
          <div className="sheet-panel" role="dialog" aria-modal="true" aria-label={isEditing ? '编辑记录' : '新增记录'}>
            <div className="sheet-handle" />
            <div className="sheet-header">
              {isEditing ? (
                <strong className="sheet-edit-title serif-display">
                  {sheetMode === 'memory' ? '编辑回忆' : '编辑纪念日'}
                </strong>
              ) : (
                <div className="segment-tabs">
                  <button
                    type="button"
                    className={sheetMode === 'memory' ? 'active' : ''}
                    onClick={() => setSheetMode('memory')}
                  >
                    写回忆
                  </button>
                  <button
                    type="button"
                    className={sheetMode === 'anniversary' ? 'active' : ''}
                    onClick={() => setSheetMode('anniversary')}
                  >
                    记纪念日
                  </button>
                </div>
              )}
              <button className="text-btn" type="button" onClick={closeSheet}>
                关闭
              </button>
            </div>

            <form className="auth-form" onSubmit={handleSubmit}>
              <input
                className="s-input"
                value={title}
                onChange={(event) => setTitle(event.target.value)}
                placeholder={sheetMode === 'memory' ? '给这一刻起个标题…' : '纪念日名称，例如：在一起'}
                maxLength={100}
                required
              />
              <input
                className="s-input"
                type="date"
                value={date}
                onChange={(event) => setDate(event.target.value)}
                required
              />
              {sheetMode === 'memory' && (
                <>
                  <textarea
                    className="s-textarea"
                    value={content}
                    onChange={(event) => setContent(event.target.value)}
                    placeholder="把今天发生的小事写下来…"
                    maxLength={1000}
                    required
                  />
                  {!isEditing && (
                    <>
                      <label className="upload-zone">
                        <div className="upload-zone-top">
                          <span>添加一张照片（可选）</span>
                          <span className="upload-chip">{file ? '更换照片' : '选择照片'}</span>
                        </div>
                        <small>支持 JPG、PNG、WEBP，最大 5MB</small>
                        <input
                          className="sr-file-input"
                          type="file"
                          accept="image/jpeg,image/png,image/webp"
                          onChange={(event) => {
                            const selected = event.target.files?.[0] ?? null
                            if (!selected) return
                            if (selected.size > 5 * 1024 * 1024) {
                              onNotifyError('图片不能超过 5MB')
                              event.currentTarget.value = ''
                              return
                            }
                            setFile(selected)
                            setPreviewUrl(URL.createObjectURL(selected))
                          }}
                        />
                      </label>
                      {previewUrl && <img className="upload-preview" src={previewUrl} alt="待上传回忆预览" />}
                    </>
                  )}
                </>
              )}
              <button className="primary-btn" type="submit" disabled={isSubmitting}>
                {isSubmitting
                  ? '保存中…'
                  : isEditing
                    ? '保存修改'
                    : sheetMode === 'memory'
                      ? '保存到我们的时间线'
                      : '保存纪念日'}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* 共同愿望清单抽屉 */}
      <WishListSheet
        open={wishSheetOpen}
        wishes={wishes}
        isSubmitting={isSubmitting}
        onClose={() => setWishSheetOpen(false)}
        onCreateWish={onCreateWish}
        onToggleWish={onToggleWish}
        onDeleteWish={onDeleteWish}
        onConvertToMemory={(wishTitle) => openCreateSheet('memory', wishTitle)}
      />

      {/* 图片大图预览 */}
      {lightboxUrl && (
        <div className="lightbox-backdrop" onClick={() => setLightboxUrl('')}>
          <img className="lightbox-img" src={lightboxUrl} alt="回忆大图" />
        </div>
      )}
    </>
  )
}
