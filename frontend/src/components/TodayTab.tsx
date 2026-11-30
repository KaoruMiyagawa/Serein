import { useState, type CSSProperties, type FormEvent } from 'react'
import { getDaysFromAnniversary, getGreetingCopy, getTodayDisplayLabel } from '../api'
import {
  MOOD_OPTIONS,
  getMoodEmoji,
  getMoodLabel,
  type Anniversary,
  type Mood,
  type SpaceMessage,
  type TabKey,
  type TimeAtmosphere,
  type TodayCheckIn,
  type User,
} from '../types'

const SPARKLE_OFFSETS = [
  ['-42px', '-32px'],
  ['44px', '-34px'],
  ['-58px', '4px'],
  ['60px', '-4px'],
  ['-24px', '-50px'],
  ['26px', '-48px'],
] as const

type TodayTabProps = {
  user: User
  atmosphere: TimeAtmosphere
  todayCheckIn: TodayCheckIn | null
  moods: Mood[]
  anniversaries: Anniversary[]
  messages: SpaceMessage[]
  unreadMessages: number
  isSubmitting: boolean
  onCheckIn: (note: string) => Promise<void>
  onSaveMood: (moodType: string, note: string) => Promise<void>
  onJumpTab: (tab: TabKey) => void
}

export function TodayTab({
  user,
  atmosphere,
  todayCheckIn,
  moods,
  anniversaries,
  messages,
  unreadMessages,
  isSubmitting,
  onCheckIn,
  onSaveMood,
  onJumpTab,
}: TodayTabProps) {
  const [checkInNote, setCheckInNote] = useState('')
  const [noteInput, setNoteInput] = useState('')
  const [showSparkles, setShowSparkles] = useState(false)

  const displayName = user.nickname || user.login
  const avatarChar = displayName.slice(0, 1)
  const greeting = getGreetingCopy(atmosphere, displayName)

  const myMood = moods.find((item) => item.user_id === user.id)
  const partnerMood = moods.find((item) => item.user_id !== user.id)

  const myChecked = Boolean(todayCheckIn?.my_checked_in)
  const partnerChecked = Boolean(todayCheckIn?.partner_checked_in)
  const checkInCount = (myChecked ? 1 : 0) + (partnerChecked ? 1 : 0)
  const bothDone = myChecked && partnerChecked

  const firstAnniversary = anniversaries[0]
  const daysTogether = firstAnniversary ? Math.max(0, getDaysFromAnniversary(firstAnniversary.anniversary_date)) : null
  const latestMessage = messages[0]

  async function handleCheckInSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (isSubmitting) return
    if (!myChecked) {
      setShowSparkles(true)
      window.setTimeout(() => setShowSparkles(false), 900)
    }
    await onCheckIn(checkInNote.trim())
    setCheckInNote('')
  }

  async function handleMoodChipClick(moodType: string) {
    if (isSubmitting) return
    await onSaveMood(moodType, noteInput.trim() || myMood?.note || '')
  }

  async function handleMoodNoteSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!noteInput.trim() || isSubmitting) return
    await onSaveMood(myMood?.mood_type || '平静', noteInput.trim())
    setNoteInput('')
  }

  return (
    <div className="tab-stack">
      {/* 双人连接胶囊 */}
      <div className="couple-capsule">
        <div className="capsule-person">
          <div className="capsule-avatar">{avatarChar}</div>
          <div className="capsule-meta">
            <div className="capsule-name">
              我 · {myMood ? `${getMoodEmoji(myMood.mood_type)} ${getMoodLabel(myMood.mood_type)}` : '未记录'}
            </div>
            <div className="capsule-note">{myMood?.note || '点下面选一个此刻的心情'}</div>
          </div>
        </div>
        <span className="capsule-heart" aria-hidden="true">♥</span>
        <div className="capsule-person right">
          <div className="capsule-meta">
            <div className="capsule-name">
              {partnerMood ? `${getMoodEmoji(partnerMood.mood_type)} ${getMoodLabel(partnerMood.mood_type)}` : '等待记录'} · 另一半
            </div>
            <div className="capsule-note">{partnerMood?.note || '等 TA 分享今天的状态'}</div>
          </div>
          <div className="capsule-avatar partner">TA</div>
        </div>
      </div>

      {/* 动态时段问候 */}
      <div className="greeting-block">
        <h1 className="greeting-title serif-display">{greeting.title}</h1>
        <p className="greeting-sub">{greeting.subtitle}</p>
      </div>

      {/* 仪式感今日打卡主卡 */}
      <section className="s-hero-card">
        {showSparkles && (
          <div className="sparkle-layer" aria-hidden="true">
            {SPARKLE_OFFSETS.map(([tx, ty], index) => (
              <span
                key={index}
                className="sparkle-dot"
                style={{ '--tx': tx, '--ty': ty } as CSSProperties}
              />
            ))}
          </div>
        )}
        <div className="hero-top-row">
          <span>今日共同打卡 · {getTodayDisplayLabel()}</span>
          <span className="hero-badge">{bothDone ? '已点亮 ✨' : myChecked ? '等 TA 点亮' : '等你来点亮'}</span>
        </div>
        <div className="hero-count serif-display">
          {checkInCount} <span>/ 2</span>
        </div>
        <p className="hero-desc">
          {bothDone
            ? '今天也被你们温柔地完成了'
            : myChecked
              ? '你已经完成打卡，等另一半一起点亮今天'
              : partnerChecked
                ? '另一半已经完成打卡，正等你呢'
                : '点一下，把今天记在彼此的日子里'}
        </p>

        {(todayCheckIn?.my_note || todayCheckIn?.partner_note) && (
          <div className="hero-notes">
            {todayCheckIn.my_note && <div className="hero-note-pill">我：{todayCheckIn.my_note}</div>}
            {todayCheckIn.partner_note && <div className="hero-note-pill">TA：{todayCheckIn.partner_note}</div>}
          </div>
        )}

        <form className="hero-checkin-form" onSubmit={handleCheckInSubmit}>
          <input
            className="hero-note-input"
            value={checkInNote}
            onChange={(event) => setCheckInNote(event.target.value)}
            placeholder={myChecked ? '想修改今天的打卡寄语？写在这里…' : '顺手写一句今天的打卡寄语（可选）…'}
            maxLength={200}
          />
          <button
            className={`hero-action-btn ${myChecked && !checkInNote.trim() ? 'done' : ''}`}
            type="submit"
            disabled={isSubmitting || (myChecked && !checkInNote.trim())}
          >
            {isSubmitting
              ? '点亮中…'
              : myChecked
                ? checkInNote.trim()
                  ? '更新打卡寄语'
                  : bothDone
                    ? '✓ 今日已共同完成'
                    : '✓ 我已完成今日打卡'
                : '轻点，一起点亮今天'}
          </button>
        </form>
      </section>

      {/* 情绪徽章选择 */}
      <section className="s-card mood-panel">
        <div className="panel-head">
          <span>此刻的心情</span>
          <small>点一下即可同步给 TA</small>
        </div>
        <div className="mood-chips">
          {MOOD_OPTIONS.map((item) => {
            const active = myMood?.mood_type === item.type
            return (
              <button
                key={item.type}
                type="button"
                className={`mood-chip ${active ? 'active' : ''}`}
                disabled={isSubmitting}
                onClick={() => handleMoodChipClick(item.type)}
              >
                {item.emoji} {item.label}
              </button>
            )
          })}
        </div>
        <form className="mood-note-row" onSubmit={handleMoodNoteSubmit}>
          <input
            className="s-input"
            value={noteInput}
            onChange={(event) => setNoteInput(event.target.value)}
            placeholder={myMood?.note ? `当前备注：${myMood.note}` : '顺手写一句此刻的小状态…'}
            maxLength={200}
          />
          <button className="mood-save-btn" type="submit" disabled={isSubmitting || !noteInput.trim()}>
            更新
          </button>
        </form>
      </section>

      {/* 双列信息卡 */}
      <div className="today-dual-grid">
        <button className="s-soft dual-card" type="button" onClick={() => onJumpTab('records')}>
          <span className="dual-card-label">
            {firstAnniversary ? firstAnniversary.title : '纪念日'}
          </span>
          <div className="dual-card-number serif-display">
            {daysTogether !== null ? (
              <>
                {daysTogether}
                <small>天</small>
              </>
            ) : (
              '—'
            )}
          </div>
          <span className="dual-card-link">{firstAnniversary ? '查看时间线 ›' : '去添加纪念日 ›'}</span>
        </button>

        <button className="s-card dual-card" type="button" onClick={() => onJumpTab('chat')}>
          <span className="dual-card-label">
            <span>最新留言</span>
            {unreadMessages > 0 && <span className="dot-indicator" />}
          </span>
          <p className="dual-card-preview">{latestMessage?.content || '还没有新的留言，去和 TA 说句话吧'}</p>
          <span className="dual-card-link">去聊天 ›</span>
        </button>
      </div>
    </div>
  )
}
