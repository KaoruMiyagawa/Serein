import type { FormEvent } from 'react'
import type { AuthMode, OAuthProvider, OAuthProviderStatus } from '../types'

type AuthFormViewProps = {
  mode: AuthMode
  isSubmitting: boolean
  message: string
  error: string
  oauthProviders: OAuthProviderStatus[]
  onSwitchMode: (mode: AuthMode) => void
  onSubmit: (event: FormEvent<HTMLFormElement>) => void
  onOAuthLogin: (provider: OAuthProvider) => void
}

const DEFAULT_OAUTH_PROVIDERS: OAuthProviderStatus[] = [
  { provider: 'wechat', label: '微信', enabled: false, mode: 'unconfigured' },
  { provider: 'qq', label: 'QQ', enabled: false, mode: 'unconfigured' },
]

export function AuthFormView({
  mode,
  isSubmitting,
  message,
  error,
  oauthProviders,
  onSwitchMode,
  onSubmit,
  onOAuthLogin,
}: AuthFormViewProps) {
  const isRegister = mode === 'register'
  const providers = oauthProviders.length > 0 ? oauthProviders : DEFAULT_OAUTH_PROVIDERS
  const hasMockMode = providers.some((item) => item.mode === 'mock')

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

      <div className="auth-divider" aria-hidden="true">
        <span>或使用快捷登录</span>
      </div>

      <div className="oauth-btn-row">
        {providers.map((item) => (
          <button
            key={item.provider}
            type="button"
            className={`oauth-btn ${item.provider} ${item.enabled ? '' : 'is-unconfigured'}`}
            disabled={isSubmitting}
            onClick={() => onOAuthLogin(item.provider)}
          >
            {item.provider === 'wechat' ? (
              <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                <path d="M9.5 4C5.36 4 2 6.86 2 10.4c0 2.02 1.09 3.82 2.8 5.01l-.7 2.13 2.47-1.24c.92.26 1.9.4 2.93.4.34 0 .68-.02 1.01-.06a5.88 5.88 0 0 1-.26-1.74c0-3.2 2.91-5.8 6.5-5.8.27 0 .54.02.8.05C16.91 6.19 13.55 4 9.5 4zm-2.4 5.2a1 1 0 1 1 0-2 1 1 0 0 1 0 2zm4.8 0a1 1 0 1 1 0-2 1 1 0 0 1 0 2zM22 14.9c0-2.82-2.69-5.1-6-5.1s-6 2.28-6 5.1 2.69 5.1 6 5.1c.78 0 1.53-.13 2.22-.36l1.98 1-.56-1.72C21.08 17.97 22 16.53 22 14.9zm-8.1-.8a.85.85 0 1 1 0-1.7.85.85 0 0 1 0 1.7zm4.2 0a.85.85 0 1 1 0-1.7.85.85 0 0 1 0 1.7z" />
              </svg>
            ) : (
              <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                <path d="M12 2.5c-3.3 0-5.4 2.5-5.4 6.1 0 .5.04 1 .1 1.4-1.3 1.4-2.2 3.3-2.2 4.7 0 .8.4 1.2.9 1.2.4 0 .9-.3 1.4-.9.4 1.3 1.3 2.3 2.5 2.9-.8.3-1.4.8-1.4 1.4 0 .8 1.2 1.2 3.1 1.2.5 0 .9 0 1-.1.1.1.5.1 1 .1 1.9 0 3.1-.4 3.1-1.2 0-.6-.6-1.1-1.4-1.4 1.2-.6 2.1-1.6 2.5-2.9.5.6 1 .9 1.4.9.5 0 .9-.4.9-1.2 0-1.4-.9-3.3-2.2-4.7.06-.4.1-.9.1-1.4 0-3.6-2.1-6.1-5.4-6.1z" />
              </svg>
            )}
            <span>{item.label}登录</span>
            {item.mode === 'mock' && <em className="oauth-tag">模拟</em>}
          </button>
        ))}
      </div>

      {hasMockMode && (
        <p className="auth-note">当前已开启本地模拟授权，配置开放平台 AppID 后自动切换为正式登录</p>
      )}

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
