export type AuthMode = 'login' | 'register'
export type TabKey = 'today' | 'records' | 'chat' | 'me'
export type TimeAtmosphere = 'morning' | 'afternoon' | 'sunset' | 'night'
export type AtmospherePreference = 'auto' | TimeAtmosphere
export type PetExpression = 'awake' | 'happy' | 'sleep'

export type User = {
  id: number
  login: string
  nickname: string | null
}

export type CoupleSpace = {
  id: number
  name: string | null
  invite_code: string
  member_count?: number
}

export type TodayCheckIn = {
  check_in_date: string
  my_checked_in: boolean
  partner_checked_in: boolean
  my_note: string | null
  partner_note: string | null
}

export type Anniversary = {
  id: number
  title: string
  anniversary_date: string
}

export type SpaceMessage = {
  id: number
  user_id: number
  content: string
  created_at: string
}

export type Mood = {
  id: number
  user_id: number
  mood_date: string
  mood_type: string
  note: string | null
}

export type Memory = {
  id: number
  user_id: number
  title: string
  content: string
  image_url: string | null
  memory_date: string
  created_at: string
}

export type SealColor = 'crimson' | 'rose' | 'sage' | 'amber' | 'midnight'
export type PaperTheme = 'cream' | 'blush' | 'mist' | 'night'
export type StampType = 'moon' | 'breeze' | 'rose' | 'cat' | 'sakura'

export type Letter = {
  id: number
  sender_id: number
  title: string
  content: string
  sign_off: string | null
  seal_color: SealColor
  paper_theme: PaperTheme
  stamp_type: StampType
  image_url: string | null
  unlock_at: string | null
  opened_at: string | null
  created_at: string
}

export const MOOD_OPTIONS = [
  { type: '开心', emoji: '😊', label: '开心' },
  { type: '平静', emoji: '🌿', label: '平静' },
  { type: '想你', emoji: '💭', label: '想你' },
  { type: '疲惫', emoji: '🌙', label: '疲惫' },
  { type: '难过', emoji: '☁️', label: '有点闷' },
] as const

export function getMoodEmoji(moodType: string | undefined): string {
  const matched = MOOD_OPTIONS.find((item) => item.type === moodType)
  return matched?.emoji ?? '✨'
}

export function getMoodLabel(moodType: string | undefined): string {
  const matched = MOOD_OPTIONS.find((item) => item.type === moodType)
  return matched?.label ?? moodType ?? '未记录'
}
