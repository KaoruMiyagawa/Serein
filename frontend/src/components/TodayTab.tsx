import { useState, type CSSProperties, type FormEvent } from 'react'
import {
  formatDistanceLabel,
  formatRelativeTime,
  getDaysFromAnniversary,
  getGreetingCopy,
  getTodayDisplayLabel,
  resolveAvatarUrl,
} from '../api'
import {
  MOOD_OPTIONS,
  getMoodEmoji,
  getMoodLabel,
  type Anniversary,
  type DailyQuestion,
  type Letter,
  type Mood,
  type SpaceLocations,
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
  partnerNickname?: string | null
  partnerAvatarUrl?: string | null
  atmosphere: TimeAtmosphere
  todayCheckIn: TodayCheckIn | null
  dailyQuestion: DailyQuestion | null
  locations: SpaceLocations | null
  moods: Mood[]
  anniversaries: Anniversary[]
  messages: SpaceMessage[]
  letters: Letter[]
  unreadMessages: number
  isSubmitting: boolean
  onCheckIn: (note: string) => Promise<void>
  onSaveMood: (moodType: string, note: string) => Promise<void>
  onAnswerDailyQuestion: (answer: string) => Promise<void>
  onPokePartner: () => Promise<void>
  onOpenLocationSheet: () => void
  onJumpTab: (tab: TabKey) => void
  onOpenMailbox: (mode: 'mailbox' | 'compose' | 'open-letter', letterId?: number) => void
}

export function TodayTab({
  user,
  partnerNickname,
  partnerAvatarUrl,
  atmosphere,
  todayCheckIn,
  dailyQuestion,
  locations,
  moods,
  anniversaries,
  messages,
  letters,
  unreadMessages,
  isSubmitting,
  onCheckIn,
  onSaveMood,
  onAnswerDailyQuestion,
  onPokePartner,
  onOpenLocationSheet,
  onJumpTab,
  onOpenMailbox,
}: TodayTabProps) {
  const [checkInNote, setCheckInNote] = useState('')
  const [noteInput, setNoteInput] = useState('')
  const [showSparkles, setShowSparkles] = useState(false)
  const [questionExpanded, setQuestionExpanded] = useState(false)
  const [questionInput, setQuestionInput] = useState('')
  const [poking, setPoking] = useState(false)
  const [moodSyncedTick, setMoodSyncedTick] = useState(0)
  const [hasPokedBefore, setHasPokedBefore] = useState(
    () => localStorage.getItem('serein_poke_discovered') === '1',
  )

  const displayName = user.nickname || user.login
  const avatarChar = displayName.slice(0, 1)
  const myAvatarSrc = resolveAvatarUrl(user.avatar_url)
  const partnerAvatarSrc = resolveAvatarUrl(partnerAvatarUrl)
  const partnerChar = partnerNickname ? partnerNickname.slice(0, 1) : 'TA'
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
  const unreadLetters = letters.filter((item) => item.sender_id !== user.id && !item.opened_at)
  const latestUnreadLetter = unreadLetters[0] ?? null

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
    setMoodSyncedTick((t) => t + 1)
  }

  async function handleMoodNoteSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!noteInput.trim() || isSubmitting) return
    await onSaveMood(myMood?.mood_type || '平静', noteInput.trim())
    setNoteInput('')
    setMoodSyncedTick((t) => t + 1)
  }

  async function handlePokeClick() {
    if (poking) return
    setPoking(true)
    if (!hasPokedBefore) {
      setHasPokedBefore(true)
      localStorage.setItem('serein_poke_discovered', '1')
    }
    await onPokePartner()
    window.setTimeout(() => setPoking(false), 700)
  }

  async function handleQuestionSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!questionInput.trim() || isSubmitting) return
    await onAnswerDailyQuestion(questionInput.trim())
    setQuestionInput('')
  }

  return (
    <div className="tab-stack">
      {/* 双人连接胶囊（轻点中间爱心或 TA 的头像可发送心跳轻拍） */}
      <div className="couple-capsule">
        <div className="capsule-person">
          <div className="capsule-avatar">
            {myAvatarSrc ? <img src={myAvatarSrc} alt={displayName} /> : avatarChar}
          </div>
          <div className="capsule-meta">
            <div className="capsule-name">
              我 · {myMood ? `${getMoodEmoji(myMood.mood_type)} ${getMoodLabel(myMood.mood_type)}` : '未记录'}
            </div>
            <div className="capsule-note">{myMood?.note || '点下面选一个此刻的心情'}</div>
          </div>
        </div>
        <div className="capsule-poke-wrap">
          <button
            type="button"
            className={`capsule-poke-btn ${poking ? 'is-poking' : ''}`}
            onClick={handlePokeClick}
            title="轻轻戳一下 TA，发送想你心跳"
            aria-label="轻轻戳一下另一半"
          >
            ♥
          </button>
          {!hasPokedBefore && <span className="poke-first-hint">轻点戳TA</span>}
        </div>
        <div className="capsule-person right">
          <div className="capsule-meta">
            <div className="capsule-name">
              {partnerMood ? `${getMoodEmoji(partnerMood.mood_type)} ${getMoodLabel(partnerMood.mood_type)}` : '等待记录'} · 另一半
            </div>
            <div className="capsule-note">{partnerMood?.note || '点中间 ♥ 可轻轻戳一下 TA'}</div>
          </div>
          <button
            type="button"
            className="capsule-avatar partner"
            style={{ border: 0, cursor: 'pointer' }}
            onClick={handlePokeClick}
            title="轻轻戳一下 TA"
          >
            {partnerAvatarSrc ? <img src={partnerAvatarSrc} alt={partnerNickname || '另一半'} /> : partnerChar}
          </button>
        </div>
      </div>

      {/* 极简一行距离胶囊（不占版面，点开查看双人互动地图与隐私开关） */}
      <button type="button" className="location-strip-pill" onClick={onOpenLocationSheet}>
        <span className="location-strip-left">
          <span aria-hidden="true">📍</span>
          <span>
            {locations?.distance_meters !== null && locations?.distance_meters !== undefined
              ? `${formatDistanceLabel(locations.distance_meters)}${
                  locations.partner_location?.label ? ` · TA ${locations.partner_location.label}` : ''
                }`
              : locations?.partner_location
                ? `TA ${formatRelativeTime(locations.partner_location.updated_at)}更新了位置`
                : '位置共享 · 点击同步此刻位置或报平安'}
          </span>
        </span>
        <span className="location-strip-action">看地图 ›</span>
      </button>

      {/* 动态时段问候 */}
      <div className="greeting-block">
        <h1 className="greeting-title serif-display">{greeting.title}</h1>
        <p className="greeting-sub">{greeting.subtitle}</p>
      </div>

      {/* 未拆封信件即时提醒（有新信时在今天页置顶醒目呈现） */}
      {latestUnreadLetter && (
        <button
          type="button"
          className="s-card mailbox-entry-card has-unread today-letter-alert"
          onClick={() => onOpenMailbox('open-letter', latestUnreadLetter.id)}
        >
          <div className="mailbox-entry-main">
            <div className="entry-env-icon is-ringing" aria-hidden="true">
              <div className="entry-env-flap" />
              <span className={`entry-env-seal seal-${latestUnreadLetter.seal_color}`}>♥</span>
            </div>
            <div className="mailbox-entry-copy">
              <div className="mailbox-entry-title-row">
                <span className="mailbox-entry-title serif-display">你有一封新信件</span>
                <span className="mailbox-entry-badge">未拆封</span>
              </div>
              <p className="mailbox-entry-desc">
                「{latestUnreadLetter.title}」· 轻触揭开火漆印章拆信 ›
              </p>
            </div>
          </div>
        </button>
      )}

      {/* 仪式感今日打卡主卡 */}
      <section className={`s-hero-card ${bothDone ? 'is-both-done' : ''}`}>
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
        <div className="hero-count-row">
          <div key={checkInCount} className="hero-count serif-display mi-num-pop">
            {checkInCount} <span>/ 2</span>
          </div>
          <div className="hero-streak-stats">
            <span key={`s-${todayCheckIn?.current_streak_days ?? 0}`} className="hero-stat-pill mi-num-pop">
              🔥 连续 {todayCheckIn?.current_streak_days ?? 0} 天
            </span>
            <span key={`t-${todayCheckIn?.total_days ?? 0}`} className="hero-stat-pill mi-num-pop">
              累计 {todayCheckIn?.total_days ?? 0} 天
            </span>
          </div>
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
            className={`hero-action-btn ${myChecked && !checkInNote.trim() ? 'done' : ''} ${isSubmitting ? 'is-loading' : ''}`}
            type="submit"
            disabled={isSubmitting || (myChecked && !checkInNote.trim())}
          >
            {isSubmitting ? (
              <span className="mi-btn-loading">
                <span className="mi-spinner" aria-hidden="true" /> 点亮中…
              </span>
            ) : myChecked ? (
              checkInNote.trim() ? (
                '更新打卡寄语'
              ) : bothDone ? (
                '✓ 今日已共同完成'
              ) : (
                '✓ 我已完成今日打卡'
              )
            ) : (
              '轻点，一起点亮今天'
            )}
          </button>
        </form>
      </section>

      {/* 情绪徽章选择 */}
      <section className="s-card mood-panel">
        <div className="panel-head">
          <span>此刻的心情</span>
          {moodSyncedTick > 0 ? (
            <small key={moodSyncedTick} className="mi-inline-synced">
              ✓ 已同步给 TA
            </small>
          ) : (
            <small>点一下即可同步给 TA</small>
          )}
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

      {/* 每日一问（极简折叠卡，双方回答后同步翻牌揭晓） */}
      {dailyQuestion && (
        <section className={`s-card daily-q-card ${questionExpanded ? 'is-open' : ''}`}>
          <button
            type="button"
            className="daily-q-header"
            onClick={() => setQuestionExpanded((open) => !open)}
          >
            <div className="daily-q-head-left">
              <span className="daily-q-kicker">✨ 每日一问 · #{dailyQuestion.question_number}</span>
              <span
                className={`daily-q-pill ${
                  dailyQuestion.unlocked ? 'unlocked' : dailyQuestion.my_answer ? 'waiting' : ''
                }`}
              >
                {dailyQuestion.unlocked
                  ? '双方已解锁'
                  : dailyQuestion.my_answer
                    ? '等 TA 翻牌'
                    : dailyQuestion.partner_answered
                      ? 'TA 已答 · 等你'
                      : '去回答'}
              </span>
            </div>
            <p className="daily-q-text serif-display">{dailyQuestion.question_text}</p>
          </button>

          {questionExpanded && (
            <div className="daily-q-body">
              {dailyQuestion.unlocked ? (
                <div className="daily-q-reveal-grid">
                  <div className="daily-q-ans-box">
                    <small>我的回答</small>
                    <p>{dailyQuestion.my_answer}</p>
                  </div>
                  <div className="daily-q-ans-box partner">
                    <small>TA 的回答</small>
                    <p>{dailyQuestion.partner_answer}</p>
                  </div>
                </div>
              ) : dailyQuestion.my_answer ? (
                <div className="daily-q-waiting-box">
                  <div className="daily-q-ans-box">
                    <small>我已写好（静待 TA 回答后一起翻牌）</small>
                    <p>{dailyQuestion.my_answer}</p>
                  </div>
                </div>
              ) : (
                <form className="daily-q-form" onSubmit={handleQuestionSubmit}>
                  <div className="mi-input-wrap">
                    <input
                      className="s-input"
                      value={questionInput}
                      onChange={(e) => setQuestionInput(e.target.value)}
                      placeholder="写下你的回答，双方都答完才能互相看到…"
                      maxLength={400}
                    />
                    {questionInput.length > 0 && (
                      <span className={`mi-char-count ${questionInput.length > 350 ? 'near-limit' : ''}`}>
                        {questionInput.length}/400
                      </span>
                    )}
                  </div>
                  <button className="mood-save-btn" type="submit" disabled={isSubmitting || !questionInput.trim()}>
                    {isSubmitting ? '提交中…' : '提交'}
                  </button>
                </form>
              )}
            </div>
          )}
        </section>
      )}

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

      {/* 情侣信箱常驻入口 */}
      {!latestUnreadLetter && (
        <section className="s-card mailbox-entry-card">
          <div className="mailbox-entry-main" onClick={() => onOpenMailbox('mailbox')}>
            <div className="entry-env-icon" aria-hidden="true">
              <div className="entry-env-flap" />
              <span className="entry-env-seal seal-crimson">♥</span>
            </div>
            <div className="mailbox-entry-copy">
              <div className="mailbox-entry-title-row">
                <span className="mailbox-entry-title serif-display">情侣信箱</span>
                <span className="mailbox-entry-count">共 {letters.length} 封</span>
              </div>
              <p className="mailbox-entry-desc">写一封装进信封、盖上火漆印章的信给 TA</p>
            </div>
          </div>
          <div className="mailbox-entry-actions">
            <button
              className="entry-action-pill"
              type="button"
              onClick={() => onOpenMailbox('mailbox')}
            >
              查看信箱
            </button>
            <button
              className="entry-action-pill accent"
              type="button"
              onClick={() => onOpenMailbox('compose')}
            >
              ✎ 写一封信
            </button>
          </div>
        </section>
      )}
    </div>
  )
}
