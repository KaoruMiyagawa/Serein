import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import './App.css'
import Pet from './Pet'
import {
  API_BASE_URL,
  ATMOSPHERE_STORAGE_KEY,
  TOKEN_STORAGE_KEY,
  apiRequest,
  compressAvatarForUpload,
  compressImageForUpload,
  getAutoAtmosphere,
  getWebSocketUrl,
  parseUtcTimestamp,
} from './api'
import { AuthFormView, SpaceBindView } from './components/AuthView'
import { CatSplashIntro } from './components/CatSplashIntro'
import { ChatTab } from './components/ChatTab'
import { LocationSheet, type LocationUpdatePayload } from './components/LocationSheet'
import {
  MailboxStudio,
  type MailboxInitialMode,
  type SendLetterPayload,
} from './components/MailboxStudio'
import { MeTab } from './components/MeTab'
import { PetWardrobeModal } from './components/PetWardrobeModal'
import { RecordsTab } from './components/RecordsTab'
import { TodayTab } from './components/TodayTab'
import { mailboxSound, readSoundEnabled } from './mailboxSound'
import {
  getMoodCatReaction,
  type Anniversary,
  type AtmospherePreference,
  type AuthMode,
  type CoupleSpace,
  type DailyQuestion,
  type Letter,
  type Memory,
  type Mood,
  type OAuthProvider,
  type OAuthProviderStatus,
  type PetAccessory,
  type PetCoat,
  type PetExpression,
  type PetStatus,
  type SpaceLocations,
  type SpaceMessage,
  type TabKey,
  type TimeAtmosphere,
  type TodayCheckIn,
  type User,
  type Wish,
} from './types'

type ToastState = {
  text: string
  isError: boolean
} | null

type PetSignal = {
  id: number
  text: string
  expression: PetExpression
}

function readStoredAtmosphere(): AtmospherePreference {
  const saved = localStorage.getItem(ATMOSPHERE_STORAGE_KEY)
  if (saved === 'auto' || saved === 'morning' || saved === 'afternoon' || saved === 'sunset' || saved === 'night') {
    return saved
  }
  return 'auto'
}

function App() {
  const [mode, setMode] = useState<AuthMode>('login')
  const [user, setUser] = useState<User | null>(null)
  const [space, setSpace] = useState<CoupleSpace | null>(null)
  const [spaceLoading, setSpaceLoading] = useState(false)
  const [todayCheckIn, setTodayCheckIn] = useState<TodayCheckIn | null>(null)
  const [anniversaries, setAnniversaries] = useState<Anniversary[]>([])
  const [messages, setMessages] = useState<SpaceMessage[]>([])
  const [unreadMessages, setUnreadMessages] = useState(0)
  const [moods, setMoods] = useState<Mood[]>([])
  const [memories, setMemories] = useState<Memory[]>([])
  const [letters, setLetters] = useState<Letter[]>([])
  const [wishes, setWishes] = useState<Wish[]>([])
  const [dailyQuestion, setDailyQuestion] = useState<DailyQuestion | null>(null)
  const [locations, setLocations] = useState<SpaceLocations | null>(null)
  const [locationSheetOpen, setLocationSheetOpen] = useState(false)
  const [petStatus, setPetStatus] = useState<PetStatus>({
    pet_coat: 'ginger',
    pet_accessory: 'none',
    fish_count: 10,
    unlocked_coats: ['ginger', 'calico', 'tuxedo'],
    unlocked_accessories: ['none', 'scarf', 'bow', 'glasses'],
  })
  const [wardrobeOpen, setWardrobeOpen] = useState(false)
  const [heartbeatKey, setHeartbeatKey] = useState(0)
  const [mailboxOpen, setMailboxOpen] = useState(false)
  const [mailboxInitialMode, setMailboxInitialMode] = useState<MailboxInitialMode>('mailbox')
  const [mailboxInitialLetterId, setMailboxInitialLetterId] = useState<number | null>(null)
  const [petEnabled, setPetEnabled] = useState(
    () => localStorage.getItem('serein_pet_enabled') !== 'false',
  )
  const [splashVisible, setSplashVisible] = useState(
    () => localStorage.getItem('serein_pet_enabled') !== 'false',
  )
  const [splashKey, setSplashKey] = useState(0)

  const [spaceMode, setSpaceMode] = useState<'create' | 'join'>('create')
  const [spaceName, setSpaceName] = useState('')
  const [inviteCode, setInviteCode] = useState('')

  const [activeTab, setActiveTab] = useState<TabKey>('today')
  const [atmospherePref, setAtmospherePref] = useState<AtmospherePreference>(readStoredAtmosphere)
  const [autoAtmosphere, setAutoAtmosphere] = useState<TimeAtmosphere>(() => getAutoAtmosphere())

  const [authMessage, setAuthMessage] = useState('')
  const [authError, setAuthError] = useState('')
  const [oauthProviders, setOauthProviders] = useState<OAuthProviderStatus[]>([])
  const [toast, setToast] = useState<ToastState>(null)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [petSignal, setPetSignal] = useState<PetSignal>({ id: 0, text: '', expression: 'awake' })
  const [wsConnected, setWsConnected] = useState(false)
  const [partnerOnline, setPartnerOnline] = useState(false)

  const toastTimerRef = useRef<number | null>(null)
  const activeTabRef = useRef<TabKey>(activeTab)
  const activeAtmosphere: TimeAtmosphere = atmospherePref === 'auto' ? autoAtmosphere : atmospherePref

  useEffect(() => {
    activeTabRef.current = activeTab
  }, [activeTab])

  const showToast = useCallback((text: string, isError = false) => {
    setToast({ text, isError })
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current)
    toastTimerRef.current = window.setTimeout(() => setToast(null), 2400)
  }, [])

  const triggerPet = useCallback((text: string, expression: PetExpression = 'happy') => {
    setPetSignal({ id: Date.now(), text, expression })
  }, [])

  useEffect(() => {
    const timer = window.setInterval(() => {
      setAutoAtmosphere(getAutoAtmosphere())
    }, 60_000)
    return () => window.clearInterval(timer)
  }, [])

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current)
    }
  }, [])

  const loadSpaceData = useCallback(async (token: string) => {
    const [
      checkInData,
      anniversaryData,
      messageData,
      moodData,
      memoryData,
      letterData,
      wishData,
      questionData,
      petData,
      locationData,
    ] = await Promise.all([
      apiRequest<TodayCheckIn>('/checkins/today', {}, token).catch(() => null),
      apiRequest<Anniversary[]>('/anniversaries/me', {}, token).catch(() => []),
      apiRequest<SpaceMessage[]>('/messages/me', {}, token).catch(() => []),
      apiRequest<Mood[]>('/moods/today', {}, token).catch(() => []),
      apiRequest<Memory[]>('/memories/me', {}, token).catch(() => []),
      apiRequest<Letter[]>('/letters/me', {}, token).catch(() => []),
      apiRequest<Wish[]>('/wishes/me', {}, token).catch(() => []),
      apiRequest<DailyQuestion>('/daily-question/today', {}, token).catch(() => null),
      apiRequest<PetStatus>('/pet/status', {}, token).catch(() => null),
      apiRequest<SpaceLocations>('/locations/me', {}, token).catch(() => null),
    ])
    if (checkInData) setTodayCheckIn(checkInData)
    setAnniversaries(anniversaryData)
    setMessages(messageData)
    setMoods(moodData)
    setMemories(memoryData)
    setLetters(letterData)
    setWishes(wishData)
    if (questionData) setDailyQuestion(questionData)
    if (petData) setPetStatus(petData)
    if (locationData) setLocations(locationData)
  }, [])

  const loadSpace = useCallback(
    async (token: string) => {
      setSpaceLoading(true)
      try {
        const spaceData = await apiRequest<CoupleSpace>('/spaces/me', {}, token)
        setSpace(spaceData)
        setSpaceName(spaceData.name ?? '')
        await loadSpaceData(token)
      } catch {
        setSpace(null)
      } finally {
        setSpaceLoading(false)
      }
    },
    [loadSpaceData],
  )

  useEffect(() => {
    apiRequest<OAuthProviderStatus[]>('/auth/oauth/providers')
      .then((list) => setOauthProviders(list))
      .catch(() => {})
  }, [])

  useEffect(() => {
    const restoreSession = () => {
      const token = localStorage.getItem(TOKEN_STORAGE_KEY)
      if (!token) return
      apiRequest<User>('/auth/me', {}, token)
        .then(async (currentUser) => {
          setUser(currentUser)
          await loadSpace(token)
        })
        .catch(() => localStorage.removeItem(TOKEN_STORAGE_KEY))
    }

    const url = new URL(window.location.href)
    const ticket = url.searchParams.get('ticket')
    const oauthError = url.searchParams.get('oauth_error')
    const isOAuthCallback = url.pathname === '/oauth/callback' || Boolean(ticket || oauthError)

    if (isOAuthCallback) {
      window.history.replaceState({}, '', '/')
      if (oauthError) {
        setAuthError(oauthError)
        showToast(oauthError, true)
        restoreSession()
        return
      }
      if (ticket) {
        setIsSubmitting(true)
        apiRequest<{ access_token: string; user: User; action: string; provider: string }>(
          '/auth/oauth/exchange',
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ ticket }),
          },
        )
          .then(async (data) => {
            localStorage.setItem(TOKEN_STORAGE_KEY, data.access_token)
            setUser(data.user)
            const providerLabel = data.provider === 'wechat' ? '微信' : data.provider === 'qq' ? 'QQ' : '第三方账号'
            showToast(data.action === 'bind' ? `${providerLabel}绑定成功` : `${providerLabel}登录成功`)
            await loadSpace(data.access_token)
          })
          .catch((err) => {
            const msg = err instanceof Error ? err.message : '第三方登录失败，请重试'
            setAuthError(msg)
            showToast(msg, true)
            restoreSession()
          })
          .finally(() => setIsSubmitting(false))
        return
      }
    }

    restoreSession()
  }, [loadSpace, showToast])

  const syncRealtimeData = useCallback(
    async (token: string, currentUserId: number) => {
      const [latestMessages, checkInData, moodData, spaceData, letterData] = await Promise.all([
        apiRequest<SpaceMessage[]>('/messages/me', {}, token).catch(() => null),
        apiRequest<TodayCheckIn>('/checkins/today', {}, token).catch(() => null),
        apiRequest<Mood[]>('/moods/today', {}, token).catch(() => null),
        apiRequest<CoupleSpace>('/spaces/me', {}, token).catch(() => null),
        apiRequest<Letter[]>('/letters/me', {}, token).catch(() => null),
      ])
      if (latestMessages) {
        setMessages(latestMessages)
        if (activeTabRef.current !== 'chat') {
          const lastReadRaw = localStorage.getItem(`chenlun_messages_read_${currentUserId}`) ?? ''
          const lastReadMs = parseUtcTimestamp(lastReadRaw)
          const count = latestMessages.filter((item) => {
            if (item.user_id === currentUserId) return false
            if (Number.isNaN(lastReadMs)) return true
            const createdMs = parseUtcTimestamp(item.created_at)
            return !Number.isNaN(createdMs) && createdMs > lastReadMs
          }).length
          setUnreadMessages(count)
        }
      }
      if (checkInData) setTodayCheckIn(checkInData)
      if (moodData) setMoods(moodData)
      if (spaceData) setSpace(spaceData)
      if (letterData) setLetters(letterData)
    },
    [],
  )

  const spaceId = space?.id ?? null

  // WebSocket 实时通道：实时接收对方留言、在线状态、打卡和心情更新；重连与切回前台时自动补拉漏掉的数据
  useEffect(() => {
    if (!user || !spaceId) return
    const token = localStorage.getItem(TOKEN_STORAGE_KEY)
    if (!token) return

    let disposed = false
    let ws: WebSocket | null = null
    let reconnectTimer: number | null = null
    let pingTimer: number | null = null
    let attempt = 0

    const connect = () => {
      if (disposed) return
      if (ws && (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING)) return
      ws = new WebSocket(getWebSocketUrl(token))

      ws.onopen = () => {
        if (disposed) return
        attempt = 0
        setWsConnected(true)
        syncRealtimeData(token, user.id)
        pingTimer = window.setInterval(() => {
          if (ws && ws.readyState === WebSocket.OPEN) {
            ws.send('ping')
          }
        }, 25_000)
      }

      ws.onmessage = (event) => {
        try {
          const payload = JSON.parse(event.data)
          if (payload.type === 'presence' && Array.isArray(payload.online_user_ids)) {
            setPartnerOnline(payload.online_user_ids.some((uid: number) => uid !== user.id))
          } else if (payload.type === 'space_joined') {
            setSpace((current) =>
              current ? { ...current, member_count: payload.member_count ?? 2 } : current,
            )
            triggerPet('另一半已经加入你们的空间啦 ✨', 'happy')
          } else if (payload.type === 'message' && payload.data) {
            const incoming: SpaceMessage = payload.data
            setMessages((current) =>
              current.some((item) => item.id === incoming.id) ? current : [incoming, ...current],
            )
            if (incoming.user_id !== user.id && activeTabRef.current !== 'chat') {
              setUnreadMessages((count) => count + 1)
              triggerPet('收到一条新悄悄话 💌', 'happy')
            }
          } else if (payload.type === 'checkin') {
            apiRequest<TodayCheckIn>('/checkins/today', {}, token)
              .then((data) => {
                setTodayCheckIn(data)
                if (payload.user_id !== user.id) {
                  triggerPet('另一半刚刚完成今日打卡啦 ✨', 'happy')
                }
              })
              .catch(() => {})
          } else if (payload.type === 'mood') {
            apiRequest<Mood[]>('/moods/today', {}, token)
              .then((data) => setMoods(data))
              .catch(() => {})
          } else if (payload.type === 'letter_new' && payload.data) {
            const incoming: Letter = payload.data
            setLetters((current) =>
              current.some((item) => item.id === incoming.id) ? current : [incoming, ...current],
            )
            if (incoming.sender_id !== user.id) {
              triggerPet('邮箱里收到一封新信啦，快去拆封 ✉️', 'happy')
            }
          } else if (payload.type === 'letter_opened' && payload.data) {
            const updated: Letter = payload.data
            setLetters((current) =>
              current.map((item) => (item.id === updated.id ? updated : item)),
            )
            if (updated.sender_id === user.id) {
              triggerPet('另一半刚刚拆开了你寄的信 ✨', 'happy')
            }
          } else if (payload.type === 'poke') {
            if (payload.user_id !== user.id) {
              setHeartbeatKey(Date.now())
              mailboxSound.heartbeat(readSoundEnabled())
              triggerPet('TA 刚刚轻轻戳了你一下，想你啦 ♥', 'happy')
            }
          } else if (payload.type === 'daily_question') {
            apiRequest<DailyQuestion>('/daily-question/today', {}, token)
              .then((data) => {
                setDailyQuestion(data)
                if (payload.user_id !== user.id) {
                  triggerPet(
                    data.unlocked ? '每日一问双方已解锁，快去翻牌 ✨' : 'TA 回答了今天的每日一问，等你翻牌～',
                    'happy',
                  )
                }
              })
              .catch(() => {})
          } else if (payload.type === 'wish_update') {
            apiRequest<Wish[]>('/wishes/me', {}, token)
              .then((data) => setWishes(data))
              .catch(() => {})
            apiRequest<PetStatus>('/pet/status', {}, token)
              .then((data) => setPetStatus(data))
              .catch(() => {})
          } else if (payload.type === 'pet_style' && payload.data) {
            setPetStatus(payload.data as PetStatus)
            if (payload.user_id !== user.id) {
              triggerPet('另一半帮小猫换了新装扮，喵～ ✨', 'happy')
            }
          } else if (payload.type === 'location_update') {
            apiRequest<SpaceLocations>('/locations/me', {}, token)
              .then((data) => {
                setLocations(data)
                if (payload.user_id !== user.id && data.partner_location) {
                  triggerPet(
                    data.partner_location.label
                      ? `TA 更新了位置：${data.partner_location.label} 📍`
                      : '另一半刚刚更新了位置 📍',
                    'happy',
                  )
                }
              })
              .catch(() => {})
          }
        } catch {
          // 忽略无法解析的帧
        }
      }

      ws.onclose = () => {
        setWsConnected(false)
        setPartnerOnline(false)
        if (pingTimer) window.clearInterval(pingTimer)
        if (!disposed) {
          const delay = Math.min(10_000, 1200 * 2 ** attempt)
          attempt += 1
          reconnectTimer = window.setTimeout(connect, delay)
        }
      }

      ws.onerror = () => {
        ws?.close()
      }
    }

    const handleResume = () => {
      if (document.visibilityState === 'hidden') return
      syncRealtimeData(token, user.id)
      if (!ws || ws.readyState === WebSocket.CLOSED) {
        if (reconnectTimer) window.clearTimeout(reconnectTimer)
        connect()
      }
    }

    connect()
    document.addEventListener('visibilitychange', handleResume)
    window.addEventListener('focus', handleResume)
    window.addEventListener('online', handleResume)

    return () => {
      disposed = true
      document.removeEventListener('visibilitychange', handleResume)
      window.removeEventListener('focus', handleResume)
      window.removeEventListener('online', handleResume)
      if (pingTimer) window.clearInterval(pingTimer)
      if (reconnectTimer) window.clearTimeout(reconnectTimer)
      ws?.close()
    }
  }, [user, spaceId, triggerPet, syncRealtimeData])

  // 仅在 WebSocket 未连接时启用 5 秒兜底轮询
  useEffect(() => {
    if (!user || !space || wsConnected) return
    const token = localStorage.getItem(TOKEN_STORAGE_KEY)
    if (!token) return

    const refreshMessages = async () => {
      try {
        const latestMessages = await apiRequest<SpaceMessage[]>('/messages/me', {}, token)
        setMessages(latestMessages)
        if (activeTab !== 'chat') {
          const lastReadRaw = localStorage.getItem(`chenlun_messages_read_${user.id}`) ?? ''
          const lastReadMs = parseUtcTimestamp(lastReadRaw)
          const count = latestMessages.filter((item) => {
            if (item.user_id === user.id) return false
            if (Number.isNaN(lastReadMs)) return true
            const createdMs = parseUtcTimestamp(item.created_at)
            return !Number.isNaN(createdMs) && createdMs > lastReadMs
          }).length
          setUnreadMessages(count)
        }
      } catch {
        // 静默忽略后台轮询偶发失败
      }
    }

    const timer = window.setInterval(refreshMessages, 5000)
    return () => window.clearInterval(timer)
  }, [user, space, activeTab, wsConnected])

  useEffect(() => {
    if (!user || activeTab !== 'chat') return
    const latestMessageMs = messages.reduce((maxMs, item) => {
      const ms = parseUtcTimestamp(item.created_at)
      return Number.isNaN(ms) ? maxMs : Math.max(maxMs, ms)
    }, 0)
    const readAtIso = new Date(Math.max(Date.now(), latestMessageMs)).toISOString()
    localStorage.setItem(`chenlun_messages_read_${user.id}`, readAtIso)
  }, [user, activeTab, messages])

  function handleChangeAtmosphere(pref: AtmospherePreference) {
    setAtmospherePref(pref)
    localStorage.setItem(ATMOSPHERE_STORAGE_KEY, pref)
    if (pref === 'night') {
      triggerPet('夜深啦，早点休息哦 zZz', 'sleep')
    }
  }

  function handleLogout() {
    localStorage.removeItem(TOKEN_STORAGE_KEY)
    setUser(null)
    setSpace(null)
    setTodayCheckIn(null)
    setAnniversaries([])
    setMessages([])
    setMoods([])
    setMemories([])
    setLetters([])
    setWishes([])
    setDailyQuestion(null)
    setLocations(null)
    setLocationSheetOpen(false)
    setWardrobeOpen(false)
    setMailboxOpen(false)
    setUnreadMessages(0)
    setActiveTab('today')
  }

  async function handleAuthSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setAuthError('')
    setAuthMessage('')
    setIsSubmitting(true)

    const formData = new FormData(event.currentTarget)
    const login = String(formData.get('login') ?? '')
    const password = String(formData.get('password') ?? '')
    const confirmPassword = String(formData.get('confirmPassword') ?? '')

    if (mode === 'register' && password !== confirmPassword) {
      setAuthError('两次输入的密码不一致')
      setIsSubmitting(false)
      return
    }

    try {
      if (mode === 'register') {
        await apiRequest<User>('/auth/register', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ login, password }),
        })
        setMode('login')
        setAuthMessage('注册成功，请登录')
      } else {
        const data = await apiRequest<{ access_token: string; user: User }>('/auth/login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ login, password }),
        })
        localStorage.setItem(TOKEN_STORAGE_KEY, data.access_token)
        setUser(data.user)
        await loadSpace(data.access_token)
      }
    } catch (requestError) {
      setAuthError(requestError instanceof Error ? requestError.message : '请求失败，请检查后端是否运行')
    } finally {
      setIsSubmitting(false)
    }
  }

  async function handleSpaceSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const token = localStorage.getItem(TOKEN_STORAGE_KEY)
    if (!token) {
      setAuthError('登录状态已失效，请重新登录')
      return
    }

    setAuthError('')
    setAuthMessage('')
    setIsSubmitting(true)
    try {
      const endpoint = spaceMode === 'create' ? '/spaces' : '/spaces/join'
      const body =
        spaceMode === 'create'
          ? { name: spaceName.trim() || null }
          : { invite_code: inviteCode.trim().toUpperCase() }
      const spaceData = await apiRequest<CoupleSpace>(
        endpoint,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        },
        token,
      )
      setSpace(spaceData)
      await loadSpaceData(token)
      showToast(spaceMode === 'create' ? '空间已创建，把邀请码发给 TA 吧' : '绑定成功，欢迎回家')
    } catch (requestError) {
      setAuthError(requestError instanceof Error ? requestError.message : '操作失败')
    } finally {
      setIsSubmitting(false)
    }
  }

  async function handleCheckIn(note: string) {
    const token = localStorage.getItem(TOKEN_STORAGE_KEY)
    if (!token) return
    const wasChecked = Boolean(todayCheckIn?.my_checked_in)
    setIsSubmitting(true)
    try {
      const data = await apiRequest<TodayCheckIn>(
        '/checkins/today',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ note: note || null }),
        },
        token,
      )
      setTodayCheckIn(data)
      showToast(wasChecked ? '打卡寄语已更新' : '今日打卡已完成')
      if (!wasChecked) {
        triggerPet(
          data.partner_checked_in ? '耶！今天也一起完成打卡啦 ✨' : '打卡成功，等另一半也来点亮吧',
          'happy',
        )
      }
    } catch (requestError) {
      showToast(requestError instanceof Error ? requestError.message : '打卡失败', true)
    } finally {
      setIsSubmitting(false)
    }
  }

  async function handleSaveMood(moodType: string, note: string) {
    const token = localStorage.getItem(TOKEN_STORAGE_KEY)
    if (!token) return
    setIsSubmitting(true)
    try {
      const data = await apiRequest<Mood>(
        '/moods/today',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ mood_type: moodType, note: note.trim() || null }),
        },
        token,
      )
      setMoods((current) => [...current.filter((item) => item.user_id !== data.user_id), data])
      const catReaction = getMoodCatReaction(moodType)
      triggerPet(catReaction.text, catReaction.expression)
      showToast('今天的心情已同步')
    } catch (requestError) {
      showToast(requestError instanceof Error ? requestError.message : '心情保存失败', true)
    } finally {
      setIsSubmitting(false)
    }
  }

  async function handleCreateAnniversary(title: string, anniversaryDate: string) {
    const token = localStorage.getItem(TOKEN_STORAGE_KEY)
    if (!token) return
    setIsSubmitting(true)
    try {
      const data = await apiRequest<Anniversary>(
        '/anniversaries',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ title, anniversary_date: anniversaryDate }),
        },
        token,
      )
      setAnniversaries((current) => [...current, data])
      showToast('纪念日已保存')
      triggerPet('又记下了一个重要的日子 ✨', 'happy')
    } catch (requestError) {
      showToast(requestError instanceof Error ? requestError.message : '纪念日保存失败', true)
    } finally {
      setIsSubmitting(false)
    }
  }

  async function handleUpdateAnniversary(id: number, title: string, anniversaryDate: string) {
    const token = localStorage.getItem(TOKEN_STORAGE_KEY)
    if (!token) return
    setIsSubmitting(true)
    try {
      const data = await apiRequest<Anniversary>(
        `/anniversaries/${id}`,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ title, anniversary_date: anniversaryDate }),
        },
        token,
      )
      setAnniversaries((current) => current.map((item) => (item.id === id ? data : item)))
      showToast('纪念日已更新')
    } catch (requestError) {
      showToast(requestError instanceof Error ? requestError.message : '纪念日更新失败', true)
    } finally {
      setIsSubmitting(false)
    }
  }

  async function handleDeleteAnniversary(id: number) {
    const token = localStorage.getItem(TOKEN_STORAGE_KEY)
    if (!token) return
    setIsSubmitting(true)
    try {
      await apiRequest<{ message: string }>(`/anniversaries/${id}`, { method: 'DELETE' }, token)
      setAnniversaries((current) => current.filter((item) => item.id !== id))
      showToast('纪念日已删除')
    } catch (requestError) {
      showToast(requestError instanceof Error ? requestError.message : '纪念日删除失败', true)
    } finally {
      setIsSubmitting(false)
    }
  }

  async function handleCreateMemory(payload: {
    title: string
    content: string
    date: string
    file: File | null
  }) {
    const token = localStorage.getItem(TOKEN_STORAGE_KEY)
    if (!token) return
    setIsSubmitting(true)
    try {
      let data: Memory
      if (payload.file) {
        const compressed = await compressImageForUpload(payload.file)
        const formData = new FormData()
        formData.append('title', payload.title)
        formData.append('content', payload.content)
        formData.append('memory_date', payload.date)
        formData.append('image', compressed)
        data = await apiRequest<Memory>('/memories/upload', { method: 'POST', body: formData }, token)
      } else {
        data = await apiRequest<Memory>(
          '/memories',
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              title: payload.title,
              content: payload.content,
              memory_date: payload.date,
            }),
          },
          token,
        )
      }
      setMemories((current) => [data, ...current])
      showToast('新回忆已放进时间线')
      triggerPet('又多了一份共同的回忆 ✨', 'happy')
    } catch (requestError) {
      showToast(requestError instanceof Error ? requestError.message : '回忆保存失败', true)
    } finally {
      setIsSubmitting(false)
    }
  }

  async function handleUpdateMemory(
    id: number,
    payload: { title: string; content: string; date: string },
  ) {
    const token = localStorage.getItem(TOKEN_STORAGE_KEY)
    if (!token) return
    setIsSubmitting(true)
    try {
      const data = await apiRequest<Memory>(
        `/memories/${id}`,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            title: payload.title,
            content: payload.content,
            memory_date: payload.date,
          }),
        },
        token,
      )
      setMemories((current) => current.map((item) => (item.id === id ? data : item)))
      showToast('回忆已更新')
    } catch (requestError) {
      showToast(requestError instanceof Error ? requestError.message : '回忆更新失败', true)
    } finally {
      setIsSubmitting(false)
    }
  }

  async function handleDeleteMemory(id: number) {
    const token = localStorage.getItem(TOKEN_STORAGE_KEY)
    if (!token) return
    setIsSubmitting(true)
    try {
      await apiRequest<{ message: string }>(`/memories/${id}`, { method: 'DELETE' }, token)
      setMemories((current) => current.filter((item) => item.id !== id))
      showToast('回忆已删除')
    } catch (requestError) {
      showToast(requestError instanceof Error ? requestError.message : '回忆删除失败', true)
    } finally {
      setIsSubmitting(false)
    }
  }

  async function handleSendMessage(content: string) {
    const token = localStorage.getItem(TOKEN_STORAGE_KEY)
    if (!token) return
    setIsSubmitting(true)
    try {
      const data = await apiRequest<SpaceMessage>(
        '/messages',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ content }),
        },
        token,
      )
      setMessages((current) =>
        current.some((item) => item.id === data.id) ? current : [data, ...current],
      )
      triggerPet('悄悄话已经送达啦 💌', 'happy')
    } catch (requestError) {
      showToast(requestError instanceof Error ? requestError.message : '留言发送失败', true)
    } finally {
      setIsSubmitting(false)
    }
  }

  async function handleUpdateNickname(nickname: string) {
    const token = localStorage.getItem(TOKEN_STORAGE_KEY)
    if (!token) return
    setIsSubmitting(true)
    try {
      const data = await apiRequest<User>(
        '/auth/me',
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ nickname }),
        },
        token,
      )
      setUser(data)
      showToast('昵称已更新')
    } catch (requestError) {
      showToast(requestError instanceof Error ? requestError.message : '昵称保存失败', true)
    } finally {
      setIsSubmitting(false)
    }
  }

  async function handleUploadAvatar(file: File) {
    const token = localStorage.getItem(TOKEN_STORAGE_KEY)
    if (!token) return
    setIsSubmitting(true)
    try {
      const cropped = await compressAvatarForUpload(file)
      const formData = new FormData()
      formData.append('image', cropped)
      const data = await apiRequest<User>('/auth/me/avatar', { method: 'POST', body: formData }, token)
      setUser(data)
      showToast('头像已更新 ✨')
    } catch (requestError) {
      showToast(requestError instanceof Error ? requestError.message : '头像上传失败', true)
    } finally {
      setIsSubmitting(false)
    }
  }

  async function handleRemoveAvatar() {
    const token = localStorage.getItem(TOKEN_STORAGE_KEY)
    if (!token) return
    setIsSubmitting(true)
    try {
      const data = await apiRequest<User>('/auth/me/avatar', { method: 'DELETE' }, token)
      setUser(data)
      showToast('已恢复默认文字头像')
    } catch (requestError) {
      showToast(requestError instanceof Error ? requestError.message : '操作失败', true)
    } finally {
      setIsSubmitting(false)
    }
  }

  async function handleUpdateSpaceName(nextName: string) {
    const token = localStorage.getItem(TOKEN_STORAGE_KEY)
    if (!token) return
    setIsSubmitting(true)
    try {
      const data = await apiRequest<CoupleSpace>(
        '/spaces/me',
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ name: nextName || null }),
        },
        token,
      )
      setSpace(data)
      setSpaceName(data.name ?? '')
      showToast('空间名称已更新')
    } catch (requestError) {
      showToast(requestError instanceof Error ? requestError.message : '空间名称保存失败', true)
    } finally {
      setIsSubmitting(false)
    }
  }

  async function handleRegenerateInvite() {
    const token = localStorage.getItem(TOKEN_STORAGE_KEY)
    if (!token) return
    setIsSubmitting(true)
    try {
      const data = await apiRequest<CoupleSpace>('/spaces/me/regenerate-invite', { method: 'POST' }, token)
      setSpace(data)
      showToast('邀请码已刷新，旧码已失效')
    } catch (requestError) {
      showToast(requestError instanceof Error ? requestError.message : '邀请码刷新失败', true)
    } finally {
      setIsSubmitting(false)
    }
  }

  async function handleChangePassword(oldPassword: string, newPassword: string) {
    const token = localStorage.getItem(TOKEN_STORAGE_KEY)
    if (!token) return
    setIsSubmitting(true)
    try {
      const data = await apiRequest<{ message: string }>(
        '/auth/password',
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            old_password: oldPassword || null,
            new_password: newPassword,
          }),
        },
        token,
      )
      setUser((current) => (current ? { ...current, has_password: true } : current))
      showToast(data.message || '密码已修改')
    } catch (requestError) {
      showToast(requestError instanceof Error ? requestError.message : '密码修改失败', true)
    } finally {
      setIsSubmitting(false)
    }
  }

  function handleOAuthLogin(provider: OAuthProvider) {
    const matched = oauthProviders.find((item) => item.provider === provider)
    const label = provider === 'wechat' ? '微信' : 'QQ'
    if (matched && !matched.enabled) {
      const tip = `${label}登录尚未配置开放平台参数，可在 backend/.env 配置或开启 OAUTH_MOCK_ENABLED=true`
      setAuthError(tip)
      showToast(tip, true)
      return
    }
    const origin = encodeURIComponent(window.location.origin)
    window.location.href = `${API_BASE_URL}/auth/oauth/${provider}/login?frontend_origin=${origin}`
  }

  async function handleOAuthBind(provider: OAuthProvider) {
    const token = localStorage.getItem(TOKEN_STORAGE_KEY)
    if (!token) return
    setIsSubmitting(true)
    try {
      const origin = encodeURIComponent(window.location.origin)
      const data = await apiRequest<{ authorize_url: string }>(
        `/auth/oauth/${provider}/bind-url?frontend_origin=${origin}`,
        { method: 'POST' },
        token,
      )
      window.location.href = data.authorize_url
    } catch (requestError) {
      showToast(requestError instanceof Error ? requestError.message : '发起绑定失败', true)
      setIsSubmitting(false)
    }
  }

  async function handleOAuthUnbind(provider: OAuthProvider) {
    const token = localStorage.getItem(TOKEN_STORAGE_KEY)
    if (!token) return
    setIsSubmitting(true)
    try {
      const updatedUser = await apiRequest<User>(
        `/auth/oauth/${provider}/unbind`,
        { method: 'DELETE' },
        token,
      )
      setUser(updatedUser)
      showToast(`${provider === 'wechat' ? '微信' : 'QQ'}已解绑`)
    } catch (requestError) {
      showToast(requestError instanceof Error ? requestError.message : '解绑失败', true)
    } finally {
      setIsSubmitting(false)
    }
  }

  function handleCopyInvite(code: string) {
    if (navigator.clipboard) {
      navigator.clipboard
        .writeText(code)
        .then(() => showToast(`邀请码 ${code} 已复制`))
        .catch(() => showToast(`邀请码：${code}`))
    } else {
      showToast(`邀请码：${code}`)
    }
  }

  function handleSelectTab(tab: TabKey) {
    setActiveTab(tab)
    if (tab === 'chat') {
      setUnreadMessages(0)
    }
  }

  function handleOpenMailbox(mode: MailboxInitialMode, letterId?: number) {
    setMailboxInitialMode(mode)
    setMailboxInitialLetterId(letterId ?? null)
    setMailboxOpen(true)
  }

  async function handleSendLetter(payload: SendLetterPayload): Promise<Letter | null> {
    const token = localStorage.getItem(TOKEN_STORAGE_KEY)
    if (!token) return null
    setIsSubmitting(true)
    try {
      let created: Letter
      if (payload.file) {
        const compressed = await compressImageForUpload(payload.file)
        const formData = new FormData()
        formData.append('title', payload.title)
        formData.append('content', payload.content)
        if (payload.sign_off) formData.append('sign_off', payload.sign_off)
        formData.append('seal_color', payload.seal_color)
        formData.append('paper_theme', payload.paper_theme)
        formData.append('stamp_type', payload.stamp_type)
        if (payload.unlock_at) formData.append('unlock_at', payload.unlock_at)
        formData.append('image', compressed)
        created = await apiRequest<Letter>(
          '/letters/with-image',
          { method: 'POST', body: formData },
          token,
        )
      } else {
        created = await apiRequest<Letter>(
          '/letters',
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              title: payload.title,
              content: payload.content,
              sign_off: payload.sign_off || null,
              seal_color: payload.seal_color,
              paper_theme: payload.paper_theme,
              stamp_type: payload.stamp_type,
              unlock_at: payload.unlock_at,
            }),
          },
          token,
        )
      }
      setLetters((current) =>
        current.some((item) => item.id === created.id) ? current : [created, ...current],
      )
      triggerPet(
        payload.unlock_at ? '时光胶囊已封存进邮箱啦 ⏳' : '信封已盖章投递进邮箱啦 ✉️',
        'happy',
      )
      return created
    } catch (requestError) {
      showToast(requestError instanceof Error ? requestError.message : '寄信失败', true)
      return null
    } finally {
      setIsSubmitting(false)
    }
  }

  async function handleOpenLetter(letterId: number) {
    const token = localStorage.getItem(TOKEN_STORAGE_KEY)
    if (!token) return
    try {
      const updated = await apiRequest<Letter>(`/letters/${letterId}/open`, { method: 'POST' }, token)
      setLetters((current) => current.map((item) => (item.id === updated.id ? updated : item)))
    } catch {
      // 拆信动画不因网络抖动中断
    }
  }

  async function handleDeleteLetter(letterId: number) {
    const token = localStorage.getItem(TOKEN_STORAGE_KEY)
    if (!token) return
    setIsSubmitting(true)
    try {
      await apiRequest<{ message: string }>(`/letters/${letterId}`, { method: 'DELETE' }, token)
      setLetters((current) => current.filter((item) => item.id !== letterId))
      showToast('信件已删除')
    } catch (requestError) {
      showToast(requestError instanceof Error ? requestError.message : '信件删除失败', true)
    } finally {
      setIsSubmitting(false)
    }
  }

  const unreadLettersCount = user
    ? letters.filter((item) => item.sender_id !== user.id && !item.opened_at).length
    : 0

  async function refreshPetStatus(token: string) {
    apiRequest<PetStatus>('/pet/status', {}, token)
      .then((data) => setPetStatus(data))
      .catch(() => {})
  }

  async function handlePokePartner() {
    const token = localStorage.getItem(TOKEN_STORAGE_KEY)
    if (!token) return
    setHeartbeatKey(Date.now())
    mailboxSound.heartbeat(readSoundEnabled())
    triggerPet('已经轻轻戳了 TA 一下，心跳送达 ♥', 'happy')
    apiRequest<{ message: string }>('/space/poke', { method: 'POST' }, token).catch(() => {})
  }

  async function handleAnswerDailyQuestion(answer: string) {
    const token = localStorage.getItem(TOKEN_STORAGE_KEY)
    if (!token) return
    setIsSubmitting(true)
    try {
      const data = await apiRequest<DailyQuestion>(
        '/daily-question/today',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ answer }),
        },
        token,
      )
      setDailyQuestion(data)
      triggerPet(
        data.unlocked ? '双方答案已一起揭晓啦 ✨' : '你的回答已收好，等 TA 写完一起翻牌～',
        'happy',
      )
      showToast(data.unlocked ? '✨ 双方答案已解锁' : '回答已保存，等待 TA 解锁')
    } catch (requestError) {
      showToast(requestError instanceof Error ? requestError.message : '提交失败', true)
    } finally {
      setIsSubmitting(false)
    }
  }

  async function handleCreateWish(title: string) {
    const token = localStorage.getItem(TOKEN_STORAGE_KEY)
    if (!token) return
    setIsSubmitting(true)
    try {
      const created = await apiRequest<Wish>(
        '/wishes',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ title }),
        },
        token,
      )
      setWishes((current) => [created, ...current])
      showToast('已加入你们的愿望清单')
    } catch (requestError) {
      showToast(requestError instanceof Error ? requestError.message : '添加愿望失败', true)
    } finally {
      setIsSubmitting(false)
    }
  }

  async function handleToggleWish(wishId: number) {
    const token = localStorage.getItem(TOKEN_STORAGE_KEY)
    if (!token) return
    setIsSubmitting(true)
    try {
      const updated = await apiRequest<Wish>(`/wishes/${wishId}/toggle`, { method: 'POST' }, token)
      setWishes((current) =>
        current
          .map((item) => (item.id === updated.id ? updated : item))
          .sort((a, b) => Number(a.completed) - Number(b.completed)),
      )
      if (updated.completed) {
        triggerPet('又一起实现了一个小愿望！获得 🐟 +4 ✨', 'happy')
      }
      await refreshPetStatus(token)
    } catch (requestError) {
      showToast(requestError instanceof Error ? requestError.message : '更新愿望失败', true)
    } finally {
      setIsSubmitting(false)
    }
  }

  async function handleDeleteWish(wishId: number) {
    const token = localStorage.getItem(TOKEN_STORAGE_KEY)
    if (!token) return
    setIsSubmitting(true)
    try {
      await apiRequest<{ message: string }>(`/wishes/${wishId}`, { method: 'DELETE' }, token)
      setWishes((current) => current.filter((item) => item.id !== wishId))
      await refreshPetStatus(token)
    } catch (requestError) {
      showToast(requestError instanceof Error ? requestError.message : '删除愿望失败', true)
    } finally {
      setIsSubmitting(false)
    }
  }

  async function handleUpdatePetStyle(pet_coat: PetCoat, pet_accessory: PetAccessory) {
    const token = localStorage.getItem(TOKEN_STORAGE_KEY)
    if (!token) return
    setIsSubmitting(true)
    try {
      const updated = await apiRequest<PetStatus>(
        '/pet/style',
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ pet_coat, pet_accessory }),
        },
        token,
      )
      setPetStatus(updated)
      mailboxSound.catMeow(readSoundEnabled())
      triggerPet('喵～新装扮真好看 ✨', 'happy')
    } catch (requestError) {
      showToast(requestError instanceof Error ? requestError.message : '换装失败', true)
    } finally {
      setIsSubmitting(false)
    }
  }

  async function handleUpdateLocation(payload: LocationUpdatePayload) {
    const token = localStorage.getItem(TOKEN_STORAGE_KEY)
    if (!token) return
    setIsSubmitting(true)
    try {
      const updated = await apiRequest<SpaceLocations>(
        '/locations/me',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        },
        token,
      )
      setLocations(updated)
      if (!payload.sharing_enabled) {
        showToast('已暂停共享我的位置')
      } else {
        showToast(payload.fuzzy_mode ? '已以模糊模式同步此刻位置 📍' : '已同步此刻位置给 TA 📍')
      }
    } catch (requestError) {
      showToast(requestError instanceof Error ? requestError.message : '位置同步失败', true)
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <div className="serein-shell" data-atmosphere={activeAtmosphere}>
      {splashVisible && (
        <CatSplashIntro
          key={splashKey}
          atmosphere={activeAtmosphere}
          spaceName={space?.name}
          coat={petStatus.pet_coat}
          accessory={petStatus.pet_accessory}
          onDone={() => setSplashVisible(false)}
        />
      )}
      {heartbeatKey > 0 && (
        <div key={heartbeatKey} className="heartbeat-ripple-layer" aria-hidden="true">
          <span className="heartbeat-ring" />
          <span className="heartbeat-ring delay" />
        </div>
      )}
      {toast && <div className={`toast-pill ${toast.isError ? 'is-error' : ''}`}>{toast.text}</div>}

      {!user ? (
        <main className="app-stage auth-stage">
          <div className="ambient-orb ambient-orb-1" aria-hidden="true" />
          <div className="ambient-orb ambient-orb-2" aria-hidden="true" />
          <AuthFormView
            mode={mode}
            isSubmitting={isSubmitting}
            message={authMessage}
            error={authError}
            oauthProviders={oauthProviders}
            onSwitchMode={(nextMode) => {
              setMode(nextMode)
              setAuthError('')
              setAuthMessage('')
            }}
            onSubmit={handleAuthSubmit}
            onOAuthLogin={handleOAuthLogin}
          />
        </main>
      ) : spaceLoading ? (
        <main className="app-stage auth-stage">
          <div className="ambient-orb ambient-orb-1" aria-hidden="true" />
          <section className="auth-panel">
            <p className="auth-eyebrow">SEREIN · 沉沦</p>
            <p className="auth-subtitle" style={{ marginBottom: 0 }}>正在准备你们的私人空间…</p>
          </section>
        </main>
      ) : !space ? (
        <main className="app-stage auth-stage">
          <div className="ambient-orb ambient-orb-1" aria-hidden="true" />
          <div className="ambient-orb ambient-orb-2" aria-hidden="true" />
          <SpaceBindView
            spaceMode={spaceMode}
            spaceName={spaceName}
            inviteCode={inviteCode}
            isSubmitting={isSubmitting}
            message={authMessage}
            error={authError}
            onChangeMode={setSpaceMode}
            onChangeSpaceName={setSpaceName}
            onChangeInviteCode={setInviteCode}
            onSubmit={handleSpaceSubmit}
            onLogout={handleLogout}
          />
        </main>
      ) : (
        <main className="app-stage">
          <div className="ambient-orb ambient-orb-1" aria-hidden="true" />
          <div className="ambient-orb ambient-orb-2" aria-hidden="true" />

          <div className="stage-content">
            <div className="stage-topbar">
              <span>SEREIN</span>
              <span className="topbar-space-pill">
                {space.name || '我们的小屋'} · {(space.member_count ?? 1) >= 2 ? '2/2' : '待绑定 1/2'}
              </span>
            </div>

            {activeTab === 'today' && (
              <TodayTab
                user={user}
                partnerNickname={space.partner_nickname}
                partnerAvatarUrl={space.partner_avatar_url}
                atmosphere={activeAtmosphere}
                todayCheckIn={todayCheckIn}
                dailyQuestion={dailyQuestion}
                locations={locations}
                moods={moods}
                anniversaries={anniversaries}
                messages={messages}
                letters={letters}
                unreadMessages={unreadMessages}
                isSubmitting={isSubmitting}
                onCheckIn={handleCheckIn}
                onSaveMood={handleSaveMood}
                onAnswerDailyQuestion={handleAnswerDailyQuestion}
                onPokePartner={handlePokePartner}
                onOpenLocationSheet={() => setLocationSheetOpen(true)}
                onJumpTab={handleSelectTab}
                onOpenMailbox={handleOpenMailbox}
              />
            )}

            {activeTab === 'records' && (
              <RecordsTab
                user={user}
                anniversaries={anniversaries}
                memories={memories}
                letters={letters}
                wishes={wishes}
                isSubmitting={isSubmitting}
                onCreateAnniversary={handleCreateAnniversary}
                onUpdateAnniversary={handleUpdateAnniversary}
                onDeleteAnniversary={handleDeleteAnniversary}
                onCreateMemory={handleCreateMemory}
                onUpdateMemory={handleUpdateMemory}
                onDeleteMemory={handleDeleteMemory}
                onCreateWish={handleCreateWish}
                onToggleWish={handleToggleWish}
                onDeleteWish={handleDeleteWish}
                onOpenMailbox={handleOpenMailbox}
                onNotifyError={(msg) => showToast(msg, true)}
              />
            )}

            {activeTab === 'chat' && (
              <ChatTab
                user={user}
                messages={messages}
                memberCount={space.member_count ?? 1}
                partnerOnline={partnerOnline}
                wsConnected={wsConnected}
                isSubmitting={isSubmitting}
                onSendMessage={handleSendMessage}
              />
            )}

            {activeTab === 'me' && (
              <MeTab
                user={user}
                space={space}
                atmospherePref={atmospherePref}
                oauthProviders={oauthProviders}
                petFishCount={petStatus.fish_count}
                petEnabled={petEnabled}
                isSubmitting={isSubmitting}
                onChangeAtmosphere={handleChangeAtmosphere}
                onUpdateNickname={handleUpdateNickname}
                onUploadAvatar={handleUploadAvatar}
                onRemoveAvatar={handleRemoveAvatar}
                onUpdateSpaceName={handleUpdateSpaceName}
                onRegenerateInvite={handleRegenerateInvite}
                onChangePassword={handleChangePassword}
                onBindOAuth={handleOAuthBind}
                onUnbindOAuth={handleOAuthUnbind}
                onCopyInvite={handleCopyInvite}
                onTogglePet={() => {
                  setPetEnabled((prev) => {
                    const next = !prev
                    localStorage.setItem('serein_pet_enabled', next ? 'true' : 'false')
                    showToast(next ? '像素小猫已回来陪伴啦 🐱' : '已隐藏像素小猫，随时可在设置开启')
                    if (next) {
                      triggerPet('喵～我回来啦！', 'happy')
                    }
                    return next
                  })
                }}
                onOpenWardrobe={() => setWardrobeOpen(true)}
                onReplaySplash={() => {
                  setSplashKey((k) => k + 1)
                  setSplashVisible(true)
                }}
                onLogout={handleLogout}
              />
            )}
          </div>

          {petEnabled && (
            <Pet
              isNight={activeAtmosphere === 'night'}
              hasUnread={(activeTab !== 'chat' && unreadMessages > 0) || unreadLettersCount > 0}
              signalId={petSignal.id}
              signalText={petSignal.text}
              signalExpression={petSignal.expression}
              coat={petStatus.pet_coat}
              accessory={petStatus.pet_accessory}
            />
          )}

          <PetWardrobeModal
            open={wardrobeOpen}
            petStatus={petStatus}
            isSubmitting={isSubmitting}
            onClose={() => setWardrobeOpen(false)}
            onUpdateStyle={handleUpdatePetStyle}
          />

          <LocationSheet
            open={locationSheetOpen}
            isNight={activeAtmosphere === 'night'}
            user={user}
            locations={locations}
            isSubmitting={isSubmitting}
            onClose={() => setLocationSheetOpen(false)}
            onUpdateLocation={handleUpdateLocation}
          />

          <MailboxStudio
            open={mailboxOpen}
            initialMode={mailboxInitialMode}
            initialLetterId={mailboxInitialLetterId}
            user={user}
            letters={letters}
            isSubmitting={isSubmitting}
            onClose={() => setMailboxOpen(false)}
            onSendLetter={handleSendLetter}
            onOpenLetter={handleOpenLetter}
            onDeleteLetter={handleDeleteLetter}
            onNotifyError={(msg) => showToast(msg, true)}
          />

          <div className="floating-nav-wrap">
            <nav className="floating-nav" aria-label="主导航">
              <button
                className={`nav-item ${activeTab === 'today' ? 'active' : ''}`}
                type="button"
                onClick={() => handleSelectTab('today')}
              >
                <svg fill="none" stroke="currentColor" strokeWidth="1.8" viewBox="0 0 24 24" aria-hidden="true">
                  <circle cx="12" cy="12" r="4" />
                  <path strokeLinecap="round" d="M12 3v2m0 14v2M4.93 4.93l1.41 1.41m11.32 11.32l1.41 1.41M3 12h2m14 0h2M4.93 19.07l1.41-1.41m11.32-11.32l1.41-1.41" />
                </svg>
                <span>今天</span>
              </button>

              <button
                className={`nav-item ${activeTab === 'records' ? 'active' : ''}`}
                type="button"
                onClick={() => handleSelectTab('records')}
              >
                <svg fill="none" stroke="currentColor" strokeWidth="1.8" viewBox="0 0 24 24" aria-hidden="true">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20" />
                  <path strokeLinecap="round" strokeLinejoin="round" d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z" />
                </svg>
                <span>记录</span>
              </button>

              <button
                className={`nav-item ${activeTab === 'chat' ? 'active' : ''}`}
                type="button"
                onClick={() => handleSelectTab('chat')}
              >
                {activeTab !== 'chat' && unreadMessages > 0 && (
                  <span className="nav-badge">{unreadMessages > 9 ? '9+' : unreadMessages}</span>
                )}
                <svg fill="none" stroke="currentColor" strokeWidth="1.8" viewBox="0 0 24 24" aria-hidden="true">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z" />
                </svg>
                <span>聊天</span>
              </button>

              <button
                className={`nav-item ${activeTab === 'me' ? 'active' : ''}`}
                type="button"
                onClick={() => handleSelectTab('me')}
              >
                <svg fill="none" stroke="currentColor" strokeWidth="1.8" viewBox="0 0 24 24" aria-hidden="true">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
                  <circle cx="12" cy="7" r="4" />
                </svg>
                <span>我</span>
              </button>
            </nav>
          </div>
        </main>
      )}
    </div>
  )
}

export default App
