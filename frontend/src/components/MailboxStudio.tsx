import { useEffect, useMemo, useRef, useState, type CSSProperties, type FormEvent } from 'react'
import { createPortal } from 'react-dom'
import { parseUtcTimestamp } from '../api'
import type { Letter, PaperTheme, SealColor, User } from '../types'
import './MailboxStudio.css'

export type MailboxInitialMode = 'mailbox' | 'compose' | 'open-letter'

type MailboxStudioProps = {
  open: boolean
  initialMode: MailboxInitialMode
  initialLetterId: number | null
  user: User
  letters: Letter[]
  isSubmitting: boolean
  onClose: () => void
  onSendLetter: (payload: {
    title: string
    content: string
    sign_off: string
    seal_color: SealColor
    paper_theme: PaperTheme
  }) => Promise<Letter | null>
  onOpenLetter: (letterId: number) => Promise<void>
  onDeleteLetter: (letterId: number) => Promise<void>
}

type StudioView = 'mailbox' | 'compose' | 'sending' | 'opening' | 'reading'
type SendStage = 'ready' | 'fold' | 'seal' | 'stamp' | 'fly' | 'posted'
type OpenStage = 'present' | 'break' | 'flap' | 'extract'

const SEAL_OPTIONS: { key: SealColor; label: string }[] = [
  { key: 'crimson', label: '绯红' },
  { key: 'rose', label: '玫瑰' },
  { key: 'amber', label: '琥珀' },
  { key: 'sage', label: '青苔' },
  { key: 'midnight', label: '星夜' },
]

const PAPER_OPTIONS: { key: PaperTheme; label: string }[] = [
  { key: 'cream', label: '奶白' },
  { key: 'blush', label: '晚霞' },
  { key: 'mist', label: '雾岚' },
  { key: 'night', label: '星夜' },
]

const SPARK_VECTORS = [
  ['-54px', '-36px'],
  ['52px', '-40px'],
  ['-64px', '8px'],
  ['66px', '6px'],
  ['-32px', '-62px'],
  ['36px', '-58px'],
  ['-40px', '46px'],
  ['42px', '44px'],
] as const

const DUST_PARTICLES = [
  { left: '14%', top: '76%', dur: '7.2s', delay: '0s' },
  { left: '28%', top: '34%', dur: '8.4s', delay: '1.1s' },
  { left: '46%', top: '82%', dur: '6.8s', delay: '2.2s' },
  { left: '68%', top: '26%', dur: '9.1s', delay: '0.6s' },
  { left: '84%', top: '64%', dur: '7.6s', delay: '1.8s' },
  { left: '22%', top: '58%', dur: '8.8s', delay: '3.1s' },
  { left: '74%', top: '78%', dur: '6.5s', delay: '2.6s' },
] as const

function formatLetterDate(iso: string) {
  const ms = parseUtcTimestamp(iso)
  if (Number.isNaN(ms)) return ''
  const d = new Date(ms)
  const month = d.getMonth() + 1
  const day = d.getDate()
  const hour = String(d.getHours()).padStart(2, '0')
  const minute = String(d.getMinutes()).padStart(2, '0')
  return `${d.getFullYear()}年${month}月${day}日 ${hour}:${minute}`
}

function MailboxIllustration({
  flagRaised,
  slotGlowing,
  className,
}: {
  flagRaised: boolean
  slotGlowing: boolean
  className?: string
}) {
  return (
    <svg className={className} viewBox="0 0 110 100" fill="none" aria-hidden="true">
      {/* 柔和背光 */}
      <ellipse cx="52" cy="78" rx="36" ry="9" fill="rgba(0,0,0,0.34)" />
      {/* 支柱 */}
      <rect x="47" y="64" width="10" height="24" rx="4" fill="#6f5348" />
      {/* 邮箱主体 */}
      <path
        d="M22 40C22 25.64 33.64 14 48 14H66C80.36 14 92 25.64 92 40V64C92 67.31 89.31 70 86 70H28C24.69 70 22 67.31 22 64V40Z"
        fill="url(#mbBodyGrad)"
        stroke="rgba(255,232,212,0.28)"
        strokeWidth="1.5"
      />
      {/* 正面拱门 */}
      <path
        d="M22 40C22 25.64 33.64 14 48 14C62.36 14 74 25.64 74 40V70H28C24.69 70 22 67.31 22 64V40Z"
        fill="url(#mbFrontGrad)"
        stroke="rgba(255,234,218,0.22)"
        strokeWidth="1.2"
      />
      {/* 投递口 */}
      <rect x="33" y="34" width="30" height="7" rx="3.5" fill="#231815" />
      <rect
        className={`mb-slot-glow ${slotGlowing ? 'active' : ''}`}
        x="31"
        y="32"
        width="34"
        height="11"
        rx="5.5"
        fill="rgba(255,212,148,0.65)"
      />
      {/* 正面小爱心铭牌 */}
      <path
        d="M48 56.5C48 56.5 42.5 52.7 42.5 49.4C42.5 47.6 43.9 46.2 45.6 46.2C46.7 46.2 47.6 46.8 48 47.6C48.4 46.8 49.3 46.2 50.4 46.2C52.1 46.2 53.5 47.6 53.5 49.4C53.5 52.7 48 56.5 48 56.5Z"
        fill="rgba(255,222,196,0.72)"
      />
      {/* 侧边信箱小红旗 */}
      <g className={`mb-flag-arm ${flagRaised ? 'raised' : ''}`}>
        <rect x="61" y="42" width="26" height="4" rx="2" fill="#e9c89b" />
        <path d="M81 36L95 40L81 46V36Z" fill="#df6352" />
        <circle cx="62" cy="44" r="3.5" fill="#f7dec0" />
      </g>
      <defs>
        <linearGradient id="mbBodyGrad" x1="22" y1="14" x2="92" y2="70" gradientUnits="userSpaceOnUse">
          <stop stopColor="#b56756" />
          <stop offset="1" stopColor="#773c33" />
        </linearGradient>
        <linearGradient id="mbFrontGrad" x1="22" y1="14" x2="74" y2="70" gradientUnits="userSpaceOnUse">
          <stop stopColor="#cf7e68" />
          <stop offset="1" stopColor="#8d493d" />
        </linearGradient>
      </defs>
    </svg>
  )
}

export function MailboxStudio(props: MailboxStudioProps) {
  if (!props.open) return null
  return (
    <MailboxStudioInner
      key={`${props.initialMode}-${props.initialLetterId ?? 'none'}`}
      {...props}
    />
  )
}

function MailboxStudioInner({
  initialMode,
  initialLetterId,
  user,
  letters,
  isSubmitting,
  onClose,
  onSendLetter,
  onOpenLetter,
  onDeleteLetter,
}: MailboxStudioProps) {
  const initialTarget =
    initialMode === 'open-letter' && initialLetterId !== null
      ? letters.find((item) => item.id === initialLetterId) ?? null
      : null
  const initialView: StudioView =
    initialMode === 'compose'
      ? 'compose'
      : initialTarget
        ? initialTarget.sender_id !== user.id && !initialTarget.opened_at
          ? 'opening'
          : 'reading'
        : 'mailbox'

  const [view, setView] = useState<StudioView>(initialView)
  const [filter, setFilter] = useState<'all' | 'received' | 'sent'>('all')
  const [activeLetterId, setActiveLetterId] = useState<number | null>(initialLetterId)

  // 写信表单状态
  const [title, setTitle] = useState('')
  const [content, setContent] = useState('')
  const [signOff, setSignOff] = useState(user.nickname || '')
  const [sealColor, setSealColor] = useState<SealColor>('crimson')
  const [paperTheme, setPaperTheme] = useState<PaperTheme>('cream')

  // 动画阶段状态
  const [sendStage, setSendStage] = useState<SendStage>('ready')
  const [openStage, setOpenStage] = useState<OpenStage>('present')
  const [sendingPreview, setSendingPreview] = useState<{
    title: string
    content: string
    sealColor: SealColor
    paperTheme: PaperTheme
  } | null>(null)
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null)

  const timersRef = useRef<number[]>([])

  const clearTimers = () => {
    timersRef.current.forEach((id) => window.clearTimeout(id))
    timersRef.current = []
  }

  const scheduleTimer = (fn: () => void, ms: number) => {
    const id = window.setTimeout(fn, ms)
    timersRef.current.push(id)
  }

  useEffect(() => {
    return () => clearTimers()
  }, [])

  const unreadLetters = useMemo(
    () => letters.filter((item) => item.sender_id !== user.id && !item.opened_at),
    [letters, user.id],
  )

  const filteredLetters = useMemo(() => {
    if (filter === 'received') return letters.filter((item) => item.sender_id !== user.id)
    if (filter === 'sent') return letters.filter((item) => item.sender_id === user.id)
    return letters
  }, [letters, filter, user.id])

  const activeLetter = useMemo(
    () => letters.find((item) => item.id === activeLetterId) ?? null,
    [letters, activeLetterId],
  )

  function startCompose(replyToTitle?: string) {
    clearTimers()
    setTitle(replyToTitle ? `回信：${replyToTitle.replace(/^回信：/, '')}` : '')
    setContent('')
    setSignOff(user.nickname || '')
    setView('compose')
  }

  function handleSelectLetter(letter: Letter) {
    clearTimers()
    setActiveLetterId(letter.id)
    setConfirmDeleteId(null)
    const isUnopenedIncoming = letter.sender_id !== user.id && !letter.opened_at
    if (isUnopenedIncoming) {
      setOpenStage('present')
      setView('opening')
    } else {
      setView('reading')
    }
  }

  function replayOpenAnimation() {
    if (!activeLetter) return
    clearTimers()
    setOpenStage('present')
    setView('opening')
  }

  function handleBreakSealAndOpen() {
    if (!activeLetter || openStage !== 'present') return
    clearTimers()
    setOpenStage('break')

    if (activeLetter.sender_id !== user.id && !activeLetter.opened_at) {
      void onOpenLetter(activeLetter.id)
    }

    scheduleTimer(() => setOpenStage('flap'), 520)
    scheduleTimer(() => setOpenStage('extract'), 1180)
    scheduleTimer(() => setView('reading'), 2020)
  }

  async function handleSubmitCompose(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!title.trim() || !content.trim() || isSubmitting) return

    clearTimers()
    const payload = {
      title: title.trim(),
      content: content.trim(),
      sign_off: signOff.trim(),
      seal_color: sealColor,
      paper_theme: paperTheme,
    }

    setSendingPreview({
      title: payload.title,
      content: payload.content,
      sealColor: payload.seal_color,
      paperTheme: payload.paper_theme,
    })
    setSendStage('ready')
    setView('sending')

    // 同步保存至后端，同时播放完整 5 段电影感装封投递动画
    const sendPromise = onSendLetter(payload)

    scheduleTimer(() => setSendStage('fold'), 140)
    scheduleTimer(() => setSendStage('seal'), 1020)
    scheduleTimer(() => setSendStage('stamp'), 1820)
    scheduleTimer(() => setSendStage('fly'), 2680)
    scheduleTimer(() => setSendStage('posted'), 3560)

    const created = await sendPromise
    if (!created) {
      clearTimers()
      setView('compose')
      return
    }

    scheduleTimer(() => {
      setTitle('')
      setContent('')
      setActiveLetterId(created.id)
      setFilter('all')
      setView('mailbox')
    }, 4550)
  }

  async function handleConfirmDelete(letterId: number) {
    await onDeleteLetter(letterId)
    setConfirmDeleteId(null)
    setActiveLetterId(null)
    setView('mailbox')
  }

  const sendCaption =
    sendStage === 'ready' || sendStage === 'fold'
      ? { title: '正在折好信纸，装入信封…', sub: '把想对 TA 说的话，轻轻收进纸页里' }
      : sendStage === 'seal'
        ? { title: '合上信封，封存此刻心意…', sub: '即将盖上专属于这封信的火漆印章' }
        : sendStage === 'stamp'
          ? { title: '火漆印章已落印', sub: '只有你们彼此，能拆开这份温柔' }
          : sendStage === 'fly'
            ? { title: '正在投递进你们的情侣邮箱…', sub: '带着一点星光，稳稳飞向 TA' }
            : { title: '已投递进邮箱啦 ✨', sub: '邮箱小红旗已经竖起，静等 TA 来拆信' }

  const openCaption =
    openStage === 'present'
      ? {
          title: activeLetter?.title || '一封来自 TA 的信',
          sub: '轻触中央火漆印章，亲手拆开这封信',
        }
      : openStage === 'break'
        ? { title: '火漆印章已揭开…', sub: '信封正在缓缓打开' }
        : openStage === 'flap'
          ? { title: '信封已开启', sub: '正在为你抽出里面的信纸…' }
          : { title: '展开信纸…', sub: '请慢用这份只写给你的温柔' }

  return createPortal(
    <div
      className="mailbox-overlay"
      role="dialog"
      aria-modal="true"
      aria-label="Serein 情侣信箱"
      onClick={(event) => {
        if (event.target === event.currentTarget && view !== 'sending') {
          onClose()
        }
      }}
    >
      <div className="mailbox-ambient-dust" aria-hidden="true">
        {DUST_PARTICLES.map((p, idx) => (
          <span
            key={idx}
            className="mb-dust"
            style={
              {
                left: p.left,
                top: p.top,
                '--dur': p.dur,
                '--delay': p.delay,
              } as CSSProperties
            }
          />
        ))}
      </div>

      <div className="mailbox-shell">
        <header className="mailbox-topbar">
          {view === 'mailbox' ? (
            <button className="mb-icon-btn" type="button" onClick={onClose}>
              ‹ 返回
            </button>
          ) : view === 'sending' ? (
            <span className="mb-topbar-title">SEALING &amp; POSTING</span>
          ) : (
            <button
              className="mb-icon-btn"
              type="button"
              onClick={() => {
                clearTimers()
                setView('mailbox')
              }}
            >
              ‹ 回信箱
            </button>
          )}

          <span className="mb-topbar-title">
            {view === 'mailbox'
              ? 'LOVE MAILBOX'
              : view === 'compose'
                ? 'WRITE A LETTER'
                : view === 'opening'
                  ? 'UNSEALING'
                  : view === 'reading'
                    ? 'LETTER'
                    : ''}
          </span>

          {view === 'mailbox' ? (
            <button className="mb-icon-btn primary" type="button" onClick={() => startCompose()}>
              ✎ 写信
            </button>
          ) : view !== 'sending' ? (
            <button className="mb-icon-btn" type="button" onClick={onClose}>
              关闭
            </button>
          ) : (
            <span style={{ width: 52 }} />
          )}
        </header>

        {/* ===== 1. 情侣信箱列表视图 ===== */}
        {view === 'mailbox' && (
          <>
            <section className="mb-vault-hero">
              <div className="mb-mailbox-figure">
                <MailboxIllustration
                  className="mb-mailbox-svg"
                  flagRaised={unreadLetters.length > 0}
                  slotGlowing={unreadLetters.length > 0}
                />
              </div>
              <div className="mb-vault-copy">
                <div className="mb-vault-kicker">SEREIN POST OFFICE</div>
                <h2 className="mb-vault-title serif-display">
                  {unreadLetters.length > 0
                    ? `有 ${unreadLetters.length} 封未拆封的信`
                    : '我们的时光信箱'}
                </h2>
                <p className="mb-vault-sub">
                  {unreadLetters.length > 0
                    ? '邮箱小红旗正为你竖着，点开下方带火漆印章的信封吧'
                    : letters.length > 0
                      ? `已珍藏 ${letters.length} 封往来信件，随时写一封塞进邮箱`
                      : '把平时不好意思当面说的话，装进信封寄给另一半'}
                </p>
              </div>
            </section>

            <div className="mb-filter-row">
              <div className="mb-filter-tabs" role="tablist" aria-label="筛选信件">
                <button
                  type="button"
                  className={`mb-filter-pill ${filter === 'all' ? 'active' : ''}`}
                  onClick={() => setFilter('all')}
                >
                  全部
                </button>
                <button
                  type="button"
                  className={`mb-filter-pill ${filter === 'received' ? 'active' : ''}`}
                  onClick={() => setFilter('received')}
                >
                  收到
                  {unreadLetters.length > 0 && <span className="mb-filter-dot">{unreadLetters.length}</span>}
                </button>
                <button
                  type="button"
                  className={`mb-filter-pill ${filter === 'sent' ? 'active' : ''}`}
                  onClick={() => setFilter('sent')}
                >
                  寄出
                </button>
              </div>
              <small style={{ color: 'rgba(246,237,228,0.5)', fontSize: 12 }}>
                共 {filteredLetters.length} 封
              </small>
            </div>

            {filteredLetters.length === 0 ? (
              <div className="mb-empty-box">
                <div className="mb-empty-emblem">
                  <svg width="28" height="28" fill="none" stroke="currentColor" strokeWidth="1.7" viewBox="0 0 24 24">
                    <rect x="3" y="5" width="18" height="14" rx="2.5" />
                    <path strokeLinecap="round" strokeLinejoin="round" d="M3.5 6.5 12 13l8.5-6.5" />
                  </svg>
                </div>
                <h3 className="serif-display">信箱里暂时空空的</h3>
                <p>写一封带火漆印章的信，亲手装进信封投进你们的专属邮箱吧。</p>
                <button className="mb-icon-btn primary" type="button" onClick={() => startCompose()}>
                  ✎ 写第一封信
                </button>
              </div>
            ) : (
              <div className="mb-list">
                {filteredLetters.map((item) => {
                  const isMine = item.sender_id === user.id
                  const isSealedForMe = !isMine && !item.opened_at
                  return (
                    <button
                      key={item.id}
                      type="button"
                      className={`mb-letter-card ${isSealedForMe ? 'is-sealed' : ''}`}
                      onClick={() => handleSelectLetter(item)}
                    >
                      <div className={`mb-mini-env ${isSealedForMe || (isMine && !item.opened_at) ? '' : 'opened'}`}>
                        <div className="mb-mini-env-flap" />
                        <span className={`mb-mini-seal seal-${item.seal_color}`}>♥</span>
                      </div>
                      <div className="mb-letter-info">
                        <div className="mb-letter-head">
                          <span className="mb-letter-from">{isMine ? '我寄给 TA' : 'TA 寄给我'}</span>
                          <span className={`mb-letter-status ${isSealedForMe ? 'sealed' : ''}`}>
                            {isSealedForMe
                              ? '未拆封 · 轻触拆信'
                              : isMine
                                ? item.opened_at
                                  ? 'TA 已拆封'
                                  : '静候 TA 拆封'
                                : '已读'}
                          </span>
                        </div>
                        <h3 className="mb-letter-title serif-display">{item.title}</h3>
                        <div className="mb-letter-meta">{formatLetterDate(item.created_at)}</div>
                      </div>
                    </button>
                  )
                })}
              </div>
            )}
          </>
        )}

        {/* ===== 2. 写信视图 ===== */}
        {view === 'compose' && (
          <form className="mb-compose-wrap" onSubmit={handleSubmitCompose}>
            <div className="mb-style-bar">
              <div className="mb-style-row">
                <span className="mb-style-label">信纸质感</span>
                <div className="mb-swatch-group">
                  {PAPER_OPTIONS.map((opt) => (
                    <button
                      key={opt.key}
                      type="button"
                      className={`mb-paper-chip ${paperTheme === opt.key ? 'active' : ''}`}
                      onClick={() => setPaperTheme(opt.key)}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
              <div className="mb-style-row">
                <span className="mb-style-label">火漆印章</span>
                <div className="mb-swatch-group">
                  {SEAL_OPTIONS.map((opt) => (
                    <button
                      key={opt.key}
                      type="button"
                      title={opt.label}
                      aria-label={`选择${opt.label}火漆印章`}
                      className={`mb-seal-swatch seal-${opt.key} ${sealColor === opt.key ? 'active' : ''}`}
                      onClick={() => setSealColor(opt.key)}
                    />
                  ))}
                </div>
              </div>
            </div>

            <div className={`stationery-sheet paper-${paperTheme}`}>
              <div className="stationery-kicker">
                <span>SEREIN LETTER</span>
                <span>{new Date().toLocaleDateString('zh-CN')}</span>
              </div>
              <input
                className="stationery-title-input"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="给这封信写个标题或称呼…"
                maxLength={100}
                required
              />
              <textarea
                className="stationery-body-input"
                value={content}
                onChange={(e) => setContent(e.target.value)}
                placeholder="慢慢写下你想对 TA 说的话，写好后会装进信封、盖上火漆印章放进邮箱…"
                maxLength={3000}
                required
              />
              <div className="stationery-signoff-row">
                <span style={{ fontSize: 12, opacity: 0.55 }}>落款</span>
                <input
                  className="stationery-signoff-input"
                  value={signOff}
                  onChange={(e) => setSignOff(e.target.value)}
                  placeholder={user.nickname || '你的名字'}
                  maxLength={80}
                />
              </div>
            </div>

            <button
              className="mb-send-btn"
              type="submit"
              disabled={isSubmitting || !title.trim() || !content.trim()}
            >
              装入信封，盖章投递进邮箱 ✉
            </button>
          </form>
        )}

        {/* ===== 3. 装信封 → 盖火漆 → 飞入邮箱 电影感转场 ===== */}
        {view === 'sending' && sendingPreview && (
          <div className="cinema-stage">
            <div
              className={`cinema-mailbox-dock ${sendStage === 'fly' || sendStage === 'posted' ? 'visible' : ''} ${sendStage === 'posted' ? 'posted' : ''}`}
            >
              <MailboxIllustration
                className="cinema-dock-svg"
                flagRaised={sendStage === 'posted'}
                slotGlowing={sendStage === 'fly' || sendStage === 'posted'}
              />
            </div>

            <div
              className={`env-3d-wrap ${sendStage === 'fly' || sendStage === 'posted' ? 'fly-to-mailbox' : ''}`}
            >
              <div className="env-back">
                <div className="env-inner-lining" />
              </div>

              <div
                className={`env-letter-slip paper-${sendingPreview.paperTheme} ${
                  sendStage === 'ready'
                    ? 'above-ready'
                    : sendStage === 'fold'
                      ? 'folding-in'
                      : 'tucked'
                }`}
              >
                <div className="slip-title">{sendingPreview.title}</div>
                <div className="slip-lines">{sendingPreview.content}</div>
              </div>

              <div className="env-front-pocket" />

              <div
                className={`env-flap-3d ${sendStage === 'ready' || sendStage === 'fold' ? 'is-open' : ''}`}
              >
                <div className="env-flap-face" />
              </div>

              <div
                className={`wax-seal-btn seal-${sendingPreview.sealColor} ${
                  sendStage === 'ready' || sendStage === 'fold' || sendStage === 'seal'
                    ? 'hidden-before-stamp'
                    : 'stamping'
                }`}
                aria-hidden="true"
              >
                <svg width="24" height="24" fill="currentColor" viewBox="0 0 24 24">
                  <path d="M12 20.4C12 20.4 4.5 15.2 4.5 9.8C4.5 7.2 6.5 5.2 9 5.2C10.5 5.2 11.5 6 12 7.1C12.5 6 13.5 5.2 15 5.2C17.5 5.2 19.5 7.2 19.5 9.8C19.5 15.2 12 20.4 12 20.4Z" />
                </svg>
              </div>

              {sendStage === 'stamp' && (
                <div className="seal-spark-burst" aria-hidden="true">
                  {SPARK_VECTORS.map(([sx, sy], i) => (
                    <span
                      key={i}
                      className="seal-spark"
                      style={{ '--sx': sx, '--sy': sy } as CSSProperties}
                    />
                  ))}
                </div>
              )}
            </div>

            <div className="cinema-caption" key={sendStage}>
              <h3 className="cinema-caption-title serif-display">{sendCaption.title}</h3>
              <p className="cinema-caption-sub">{sendCaption.sub}</p>
            </div>
          </div>
        )}

        {/* ===== 4. 收到信封 → 点开火漆 → 3D 翻盖抽信 电影感转场 ===== */}
        {view === 'opening' && activeLetter && (
          <div className="cinema-stage">
            <div
              className={`env-3d-wrap ${openStage === 'present' ? 'is-floating' : ''} ${
                openStage === 'extract' ? 'recede-away' : ''
              }`}
            >
              <div className="env-back">
                <div className="env-inner-lining" />
              </div>

              <div
                className={`env-letter-slip paper-${activeLetter.paper_theme} ${
                  openStage === 'extract' ? 'extracting-out' : 'tucked'
                }`}
              >
                <div className="slip-title">{activeLetter.title}</div>
                <div className="slip-lines">{activeLetter.content}</div>
              </div>

              <div className="env-front-pocket" />

              <div
                className={`env-flap-3d ${
                  openStage === 'flap' || openStage === 'extract' ? 'is-open' : ''
                }`}
              >
                <div className="env-flap-face" />
              </div>

              <button
                type="button"
                className={`wax-seal-btn seal-${activeLetter.seal_color} ${
                  openStage === 'present' ? 'is-interactive' : 'breaking'
                }`}
                onClick={handleBreakSealAndOpen}
                aria-label="轻触火漆印章拆开信封"
              >
                <svg width="24" height="24" fill="currentColor" viewBox="0 0 24 24">
                  <path d="M12 20.4C12 20.4 4.5 15.2 4.5 9.8C4.5 7.2 6.5 5.2 9 5.2C10.5 5.2 11.5 6 12 7.1C12.5 6 13.5 5.2 15 5.2C17.5 5.2 19.5 7.2 19.5 9.8C19.5 15.2 12 20.4 12 20.4Z" />
                </svg>
              </button>

              {openStage === 'break' && (
                <div className="seal-spark-burst" aria-hidden="true">
                  {SPARK_VECTORS.map(([sx, sy], i) => (
                    <span
                      key={i}
                      className="seal-spark"
                      style={{ '--sx': sx, '--sy': sy } as CSSProperties}
                    />
                  ))}
                </div>
              )}
            </div>

            <div className="cinema-caption" key={openStage}>
              <h3 className="cinema-caption-title serif-display">{openCaption.title}</h3>
              <p className="cinema-caption-sub">{openCaption.sub}</p>
            </div>
          </div>
        )}

        {/* ===== 5. 完整信纸阅读视图 ===== */}
        {view === 'reading' && activeLetter && (
          <div className="reading-wrap">
            <article className={`stationery-sheet paper-${activeLetter.paper_theme}`}>
              <div className={`reading-seal-corner seal-${activeLetter.seal_color}`} aria-hidden="true">
                ♥
              </div>
              <div className="stationery-kicker">
                <span>{activeLetter.sender_id === user.id ? 'SENT TO PARTNER' : 'FROM PARTNER'}</span>
              </div>
              <h2 className="reading-title serif-display">{activeLetter.title}</h2>
              <p className="reading-body">{activeLetter.content}</p>
              <div className="reading-footer">
                <div className="reading-stamp-date">
                  <div>寄于 {formatLetterDate(activeLetter.created_at)}</div>
                  {activeLetter.opened_at && (
                    <div>拆封于 {formatLetterDate(activeLetter.opened_at)}</div>
                  )}
                </div>
                <div className="reading-signoff">
                  — {activeLetter.sign_off || (activeLetter.sender_id === user.id ? user.nickname || '我' : '你的另一半')}
                </div>
              </div>
            </article>

            <div className="reading-actions">
              <button
                className="mb-icon-btn"
                style={{ justifyContent: 'center', padding: '12px 14px' }}
                type="button"
                onClick={replayOpenAnimation}
              >
                ✨ 重温拆信动画
              </button>
              <button
                className="mb-icon-btn primary"
                style={{ justifyContent: 'center', padding: '12px 14px' }}
                type="button"
                onClick={() => startCompose(activeLetter.title)}
              >
                ✎ 给 TA 回一封信
              </button>
            </div>

            <div className="reading-secondary-row">
              {confirmDeleteId === activeLetter.id ? (
                <>
                  <button
                    type="button"
                    className="mb-ghost-link danger"
                    onClick={() => handleConfirmDelete(activeLetter.id)}
                  >
                    确认删除这封信
                  </button>
                  <button
                    type="button"
                    className="mb-ghost-link"
                    onClick={() => setConfirmDeleteId(null)}
                  >
                    取消
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  className="mb-ghost-link"
                  onClick={() => setConfirmDeleteId(activeLetter.id)}
                >
                  删除这封信
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    </div>,
    document.body,
  )
}
