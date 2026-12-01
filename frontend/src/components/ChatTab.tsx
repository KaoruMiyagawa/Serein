import { useEffect, useRef, useState, type FormEvent } from 'react'
import { formatMessageTime } from '../api'
import type { SpaceMessage, User } from '../types'

type ChatTabProps = {
  user: User
  messages: SpaceMessage[]
  memberCount: number
  partnerOnline: boolean
  wsConnected: boolean
  isSubmitting: boolean
  onSendMessage: (content: string) => Promise<void>
}

export function ChatTab({
  user,
  messages,
  memberCount,
  partnerOnline,
  wsConnected,
  isSubmitting,
  onSendMessage,
}: ChatTabProps) {
  const [draft, setDraft] = useState('')
  const endRef = useRef<HTMLDivElement | null>(null)

  // 后端按倒序返回最新 50 条，聊天室里按时间正序展示更自然。
  const chronological = [...messages].reverse()

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [chronological.length])

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const trimmed = draft.trim()
    if (!trimmed || isSubmitting) return
    await onSendMessage(trimmed)
    setDraft('')
  }

  return (
    <div className="chat-view">
      <header className="chat-header">
        <h1 className="serif-display">只属于你们的对话</h1>
        <p className={partnerOnline ? 'is-online' : ''}>
          {memberCount < 2
            ? '○ 等待另一半输入邀请码加入（1/2）'
            : partnerOnline
              ? '● 另一半此刻在线'
              : wsConnected
                ? '● 实时通道已连接（对方暂未打开页面）'
                : '○ 正在连接实时通道…'}
        </p>
      </header>

      <div className="chat-stream">
        {chronological.length === 0 ? (
          <p className="empty-hint">这里还安安静静的，发一句想对 TA 说的话吧</p>
        ) : (
          chronological.map((item) => {
            const mine = item.user_id === user.id
            return (
              <div className={`chat-msg ${mine ? 'mine' : 'partner'}`} key={item.id}>
                <p className="chat-bubble">{item.content}</p>
                <span className="chat-time">{formatMessageTime(item.created_at)}</span>
              </div>
            )
          })
        )}
        <div ref={endRef} />
      </div>

      <form className="chat-composer" onSubmit={handleSubmit}>
        <input
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          placeholder="写一句给 TA 的话…"
          maxLength={500}
          required
        />
        <button type="submit" disabled={isSubmitting || !draft.trim()}>
          发送
        </button>
      </form>
    </div>
  )
}
