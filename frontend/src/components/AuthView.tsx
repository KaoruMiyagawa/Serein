import type { FormEvent } from 'react'
import type { AuthMode } from '../types'

type AuthFormViewProps = {
  mode: AuthMode
  isSubmitting: boolean
  message: string
  error: string
  onSwitchMode: (mode: AuthMode) => void
  onSubmit: (event: FormEvent<HTMLFormElement>) => void
}

export function AuthFormView({
  mode,
  isSubmitting,
  message,
  error,
  onSwitchMode,
  onSubmit,
}: AuthFormViewProps) {
  const isRegister = mode === 'register'

  return (
    <section className="auth-panel" aria-label="沉沦账号入口">
      <p className="auth-eyebrow">SEREIN · 沉沦</p>
      <h1 className="auth-title serif-display">{isRegister ? '开启你们的空间' : '欢迎回来'}</h1>
      <p className="auth-subtitle">一个只属于两个人的私密日常角落</p>

      <form className="auth-form" onSubmit={onSubmit}>
        <label className="auth-field">
          <span>手机号或邮箱</span>
          <input
            className="s-input"
            name="login"
            type="text"
            placeholder="输入手机号或邮箱"
            autoComplete="username"
            required
          />
        </label>
        <label className="auth-field">
          <span>{isRegister ? '设置密码' : '密码'}</span>
          <input
            className="s-input"
            name="password"
            type="password"
            placeholder="至少 8 位密码"
            autoComplete={isRegister ? 'new-password' : 'current-password'}
            minLength={8}
            required
          />
        </label>
        {isRegister && (
          <label className="auth-field">
            <span>确认密码</span>
            <input
              className="s-input"
              name="confirmPassword"
              type="password"
              placeholder="再次输入密码"
              autoComplete="new-password"
              required
            />
          </label>
        )}
        <button className="primary-btn" type="submit" disabled={isSubmitting}>
          {isSubmitting ? '处理中…' : isRegister ? '注册账号' : '进入沉沦'}
        </button>
      </form>

      {message && <p className="inline-feedback ok">{message}</p>}
      {error && <p className="inline-feedback err">{error}</p>}

      <div className="auth-footer">
        <span>{isRegister ? '已经有账号？' : '还没有账号？'}</span>
        <button
          className="text-btn"
          type="button"
          onClick={() => onSwitchMode(isRegister ? 'login' : 'register')}
        >
          {isRegister ? '去登录' : '注册账号'}
        </button>
      </div>
      <p className="auth-note">微信 / QQ 登录将在后续版本加入</p>
    </section>
  )
}

type SpaceBindViewProps = {
  spaceMode: 'create' | 'join'
  spaceName: string
  inviteCode: string
  isSubmitting: boolean
  message: string
  error: string
  onChangeMode: (mode: 'create' | 'join') => void
  onChangeSpaceName: (value: string) => void
  onChangeInviteCode: (value: string) => void
  onSubmit: (event: FormEvent<HTMLFormElement>) => void
  onLogout: () => void
}

export function SpaceBindView({
  spaceMode,
  spaceName,
  inviteCode,
  isSubmitting,
  message,
  error,
  onChangeMode,
  onChangeSpaceName,
  onChangeInviteCode,
  onSubmit,
  onLogout,
}: SpaceBindViewProps) {
  return (
    <section className="auth-panel" aria-label="情侣空间绑定">
      <p className="auth-eyebrow">SEREIN · 沉沦</p>
      <h1 className="auth-title serif-display">绑定彼此</h1>
      <p className="auth-subtitle">先创建你们的私人空间，或输入另一半发来的 6 位邀请码</p>

      <div className="segment-tabs">
        <button
          className={spaceMode === 'create' ? 'active' : ''}
          type="button"
          onClick={() => onChangeMode('create')}
        >
          创建空间
        </button>
        <button
          className={spaceMode === 'join' ? 'active' : ''}
          type="button"
          onClick={() => onChangeMode('join')}
        >
          输入邀请码
        </button>
      </div>

      <form className="auth-form" onSubmit={onSubmit}>
        {spaceMode === 'create' ? (
          <label className="auth-field">
            <span>空间名称（可选）</span>
            <input
              className="s-input"
              value={spaceName}
              onChange={(event) => onChangeSpaceName(event.target.value)}
              placeholder="例如：我们的小屋"
              maxLength={80}
            />
          </label>
        ) : (
          <label className="auth-field">
            <span>6 位邀请码</span>
            <input
              className="s-input"
              value={inviteCode}
              onChange={(event) => onChangeInviteCode(event.target.value.toUpperCase())}
              placeholder="例如：SR8K2M"
              maxLength={6}
              required
            />
          </label>
        )}
        <button className="primary-btn" type="submit" disabled={isSubmitting}>
          {isSubmitting ? '处理中…' : spaceMode === 'create' ? '创建空间' : '确认绑定'}
        </button>
      </form>

      {message && <p className="inline-feedback ok">{message}</p>}
      {error && <p className="inline-feedback err">{error}</p>}

      <div className="auth-footer">
        <button className="text-btn" type="button" onClick={onLogout}>
          切换其他账号
        </button>
      </div>
    </section>
  )
}
