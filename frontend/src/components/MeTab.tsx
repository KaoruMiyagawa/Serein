import { useRef, useState, type ChangeEvent, type FormEvent } from 'react'
import { resolveAvatarUrl } from '../api'
import type {
  AtmospherePreference,
  CoupleSpace,
  OAuthProvider,
  OAuthProviderStatus,
  User,
} from '../types'

const ATMOSPHERE_OPTIONS: { value: AtmospherePreference; label: string }[] = [
  { value: 'auto', label: '自动' },
  { value: 'morning', label: '清晨' },
  { value: 'afternoon', label: '午后' },
  { value: 'sunset', label: '傍晚' },
  { value: 'night', label: '深夜' },
]

type MeTabProps = {
  user: User
  space: CoupleSpace
  atmospherePref: AtmospherePreference
  oauthProviders: OAuthProviderStatus[]
  petFishCount: number
  petEnabled: boolean
  isSubmitting: boolean
  onChangeAtmosphere: (pref: AtmospherePreference) => void
  onUpdateNickname: (nickname: string) => Promise<void>
  onUploadAvatar: (file: File) => Promise<void>
  onRemoveAvatar: () => Promise<void>
  onUpdateSpaceName: (spaceName: string) => Promise<void>
  onRegenerateInvite: () => Promise<void>
  onChangePassword: (oldPassword: string, newPassword: string) => Promise<void>
  onBindOAuth: (provider: OAuthProvider) => Promise<void>
  onUnbindOAuth: (provider: OAuthProvider) => Promise<void>
  onCopyInvite: (code: string) => void
  onTogglePet: () => void
  onOpenWardrobe: () => void
  onReplaySplash: () => void
  onLogout: () => void
}

export function MeTab({
  user,
  space,
  atmospherePref,
  oauthProviders,
  petFishCount,
  petEnabled,
  isSubmitting,
  onChangeAtmosphere,
  onUpdateNickname,
  onUploadAvatar,
  onRemoveAvatar,
  onUpdateSpaceName,
  onRegenerateInvite,
  onChangePassword,
  onBindOAuth,
  onUnbindOAuth,
  onCopyInvite,
  onTogglePet,
  onOpenWardrobe,
  onReplaySplash,
  onLogout,
}: MeTabProps) {
  const [expanded, setExpanded] = useState<'none' | 'profile' | 'space' | 'password' | 'oauth'>('none')
  const [nicknameInput, setNicknameInput] = useState(user.nickname ?? '')
  const [spaceNameInput, setSpaceNameInput] = useState(space.name ?? '')
  const [oldPassword, setOldPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const avatarInputRef = useRef<HTMLInputElement | null>(null)

  const displayName = user.nickname || '还没有昵称'
  const avatarChar = (user.nickname || user.login).slice(0, 1)
  const avatarSrc = resolveAvatarUrl(user.avatar_url)
  const hasPassword = user.has_password !== false
  const boundProviders = user.bound_providers ?? []
  const visibleProviders = oauthProviders.filter(
    (item) => item.enabled || boundProviders.includes(item.provider),
  )

  function handlePickAvatar() {
    if (isSubmitting) return
    avatarInputRef.current?.click()
  }

  async function handleAvatarFileChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    await onUploadAvatar(file)
  }

  function toggle(section: 'profile' | 'space' | 'password' | 'oauth') {
    setExpanded((current) => (current === section ? 'none' : section))
  }

  async function handleProfileSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!nicknameInput.trim()) return
    await onUpdateNickname(nicknameInput.trim())
    setExpanded('none')
  }

  async function handleSpaceSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    await onUpdateSpaceName(spaceNameInput.trim())
    setExpanded('none')
  }

  async function handlePasswordSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if ((hasPassword && !oldPassword) || !newPassword) return
    await onChangePassword(hasPassword ? oldPassword : '', newPassword)
    setOldPassword('')
    setNewPassword('')
    setExpanded('none')
  }

  return (
    <div className="tab-stack">
      {/* 个人名片 */}
      <section className="s-card me-profile-card">
        <button
          type="button"
          className="me-avatar-btn"
          onClick={handlePickAvatar}
          disabled={isSubmitting}
          title="点击更换头像"
          aria-label="点击更换头像"
        >
          <div className="me-avatar serif-display">
            {avatarSrc ? <img src={avatarSrc} alt={displayName} /> : avatarChar}
          </div>
          <span className="me-avatar-badge" aria-hidden="true">📷</span>
        </button>
        <input
          ref={avatarInputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          style={{ display: 'none' }}
          onChange={handleAvatarFileChange}
        />
        <div className="me-profile-info">
          <h2 className="serif-display">{displayName}</h2>
          <p>{space.name || '你们的小屋'} · {user.login}</p>
          <div className="me-avatar-actions">
            <button type="button" className="text-btn" onClick={handlePickAvatar} disabled={isSubmitting}>
              {avatarSrc ? '更换头像' : '设置头像'}
            </button>
            {avatarSrc && (
              <button
                type="button"
                className="text-btn muted-link"
                onClick={() => void onRemoveAvatar()}
                disabled={isSubmitting}
              >
                恢复默认
              </button>
            )}
          </div>
        </div>
      </section>

      {/* 邀请码卡片 */}
      <section className="s-card invite-card">
        <div>
          <div style={{ fontSize: 12, color: 'var(--s-muted)' }}>
            空间邀请码 · {(space.member_count ?? 1) >= 2 ? '已绑定 (2/2)' : '等待另一半加入 (1/2)'}
          </div>
          <div className="invite-code-val">{space.invite_code}</div>
        </div>
        <div className="invite-actions">
          <button
            className="mini-pill-btn"
            type="button"
            onClick={() => onCopyInvite(space.invite_code)}
          >
            复制
          </button>
          <button
            className="mini-pill-btn"
            type="button"
            onClick={onRegenerateInvite}
            disabled={isSubmitting}
          >
            刷新
          </button>
        </div>
      </section>

      {/* 时间氛围 / 深夜暖黑切换 */}
      <section className="s-card atmosphere-card">
        <div className="panel-head">
          <span>空间氛围</span>
          <small>自动随早午晚夜流转</small>
        </div>
        <div className="atmosphere-grid">
          {ATMOSPHERE_OPTIONS.map((option) => (
            <button
              key={option.value}
              type="button"
              className={`atmo-btn ${atmospherePref === option.value ? 'active' : ''}`}
              onClick={() => onChangeAtmosphere(option.value)}
            >
              {option.label}
            </button>
          ))}
        </div>
      </section>

      {/* 账号与空间设置 */}
      <section className="s-card settings-group">
        <button className="settings-row" type="button" onClick={() => toggle('profile')}>
          <span>个人昵称</span>
          <small>{user.nickname || '去设置'} ›</small>
        </button>
        {expanded === 'profile' && (
          <form className="settings-expand" onSubmit={handleProfileSubmit}>
            <input
              className="s-input"
              value={nicknameInput}
              onChange={(event) => setNicknameInput(event.target.value)}
              placeholder="输入昵称"
              maxLength={80}
              required
            />
            <button className="primary-btn" type="submit" disabled={isSubmitting}>
              保存昵称
            </button>
          </form>
        )}

        <button className="settings-row" type="button" onClick={() => toggle('space')}>
          <span>空间名称</span>
          <small>{space.name || '你们的小屋'} ›</small>
        </button>
        {expanded === 'space' && (
          <form className="settings-expand" onSubmit={handleSpaceSubmit}>
            <input
              className="s-input"
              value={spaceNameInput}
              onChange={(event) => setSpaceNameInput(event.target.value)}
              placeholder="例如：我们的小屋"
              maxLength={80}
            />
            <button className="primary-btn" type="submit" disabled={isSubmitting}>
              保存空间名称
            </button>
          </form>
        )}

        <div className="settings-row" role="group" aria-label="像素小猫陪伴开关">
          <span>🐾 像素小猫陪伴</span>
          <button
            type="button"
            role="switch"
            aria-checked={petEnabled}
            className={`s-switch ${petEnabled ? 'is-on' : ''}`}
            onClick={onTogglePet}
          >
            <span className="s-switch-thumb" />
          </button>
        </div>

        <button className="settings-row" type="button" onClick={onOpenWardrobe}>
          <span>🐱 像素小猫衣橱</span>
          <small>🐟 {petFishCount} 条小鱼干 ›</small>
        </button>

        <button className="settings-row" type="button" onClick={onReplaySplash}>
          <span>🐱 重播小猫开屏动画</span>
          <small>再看一遍 ›</small>
        </button>

        {visibleProviders.length > 0 && (
          <>
            <button className="settings-row" type="button" onClick={() => toggle('oauth')}>
              <span>微信 / QQ 绑定</span>
              <small>{boundProviders.length > 0 ? `已绑 ${boundProviders.length} 项` : '去绑定'} ›</small>
            </button>
            {expanded === 'oauth' && (
              <div className="settings-expand oauth-bind-list">
                {visibleProviders.map((item) => {
                  const isBound = boundProviders.includes(item.provider)
                  return (
                    <div key={item.provider} className="oauth-bind-item">
                      <div>
                        <strong>{item.label}</strong>
                        <small>
                          {isBound
                            ? '已绑定'
                            : item.mode === 'mock'
                              ? '未绑定 · 本地模拟'
                              : '未绑定'}
                        </small>
                      </div>
                      {isBound ? (
                        <button
                          className="mini-pill-btn"
                          type="button"
                          disabled={isSubmitting}
                          onClick={() => onUnbindOAuth(item.provider)}
                        >
                          解绑
                        </button>
                      ) : (
                        <button
                          className="mini-pill-btn"
                          type="button"
                          disabled={isSubmitting}
                          onClick={() => onBindOAuth(item.provider)}
                        >
                          去绑定
                        </button>
                      )}
                    </div>
                  )
                })}
              </div>
            )}
          </>
        )}

        <button className="settings-row" type="button" onClick={() => toggle('password')}>
          <span>{hasPassword ? '修改密码' : '设置密码'}</span>
          <small>›</small>
        </button>
        {expanded === 'password' && (
          <form className="settings-expand" onSubmit={handlePasswordSubmit}>
            {hasPassword && (
              <input
                className="s-input"
                type="password"
                value={oldPassword}
                onChange={(event) => setOldPassword(event.target.value)}
                placeholder="旧密码"
                minLength={8}
                required
              />
            )}
            <input
              className="s-input"
              type="password"
              value={newPassword}
              onChange={(event) => setNewPassword(event.target.value)}
              placeholder={hasPassword ? '新密码（至少 8 位）' : '设置登录密码（至少 8 位）'}
              minLength={8}
              required
            />
            <button className="primary-btn" type="submit" disabled={isSubmitting}>
              {hasPassword ? '保存新密码' : '保存密码'}
            </button>
          </form>
        )}

        <button className="settings-row danger" type="button" onClick={onLogout}>
          <span>退出登录</span>
          <small>›</small>
        </button>
      </section>
    </div>
  )
}
