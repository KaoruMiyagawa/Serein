export type AuthMode = 'login' | 'register'
export type OAuthProvider = 'wechat' | 'qq'
export type TabKey = 'today' | 'records' | 'chat' | 'me'
export type TimeAtmosphere = 'morning' | 'afternoon' | 'sunset' | 'night'
export type AtmospherePreference = 'auto' | TimeAtmosphere
export type PetExpression = 'awake' | 'happy' | 'sleep'

export type OAuthProviderStatus = {
  provider: OAuthProvider
  label: string
  enabled: boolean
  mode: 'live' | 'mock' | 'unconfigured'
}

export type User = {
  id: number
  login: string
  nickname: string | null
  avatar_url?: string | null
  has_password?: boolean
  bound_providers?: OAuthProvider[]
}

export type CoupleSpace = {
  id: number
  name: string | null
  invite_code: string
  member_count?: number
  partner_nickname?: string | null
  partner_avatar_url?: string | null
}

export type TodayCheckIn = {
  check_in_date: string
  my_checked_in: boolean
  partner_checked_in: boolean
  my_note: string | null
  partner_note: string | null
  total_days?: number
  both_total_days?: number
  current_streak_days?: number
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
export type PetCoat = 'ginger' | 'calico' | 'tuxedo' | 'silver'
export type PetAccessory = 'none' | 'scarf' | 'bow' | 'glasses' | 'crown'

export type PetStatus = {
  pet_coat: PetCoat
  pet_accessory: PetAccessory
  fish_count: number
  unlocked_coats: PetCoat[]
  unlocked_accessories: PetAccessory[]
}

export type Wish = {
  id: number
  creator_id: number
  title: string
  completed: boolean
  completed_at: string | null
  created_at: string
}

export type DailyQuestion = {
  question_date: string
  question_number: number
  question_text: string
  my_answer: string | null
  partner_answered: boolean
  partner_answer: string | null
  unlocked: boolean
}

export type LocationPoint = {
  user_id: number
  latitude: number | null
  longitude: number | null
  accuracy: number | null
  label: string | null
  sharing_enabled: boolean
  fuzzy_mode: boolean
  updated_at: string
}

export type SpaceLocations = {
  my_location: LocationPoint | null
  partner_location: LocationPoint | null
  distance_meters: number | null
}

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
  { type: '开心', emoji: '😊', label: '开心', catLine: '喵呜～看你这么开心，尾巴都翘起来啦 ✨', catExp: 'happy' as PetExpression },
  { type: '贴贴', emoji: '🥰', label: '想贴贴', catLine: '贴贴申请已送达，快抱紧另一半呀 ♥', catExp: 'happy' as PetExpression },
  { type: '想你', emoji: '💭', label: '想你', catLine: '风会把这句想念吹到 TA 身边哦 💌', catExp: 'happy' as PetExpression },
  { type: '元气', emoji: '⚡', label: '元气满满', catLine: '冲呀！今天也是闪闪发光的一天 ✨', catExp: 'happy' as PetExpression },
  { type: '期待', emoji: '🎉', label: '有点期待', catLine: '好事情正在路上赶来啦，喵～', catExp: 'happy' as PetExpression },
  { type: '嘴馋', emoji: '🍓', label: '嘴馋', catLine: '暗示收到！待会儿一起去吃点好吃的 🍰', catExp: 'happy' as PetExpression },
  { type: '平静', emoji: '🌿', label: '平静', catLine: '安静舒服的小日子，最适合晒太阳啦 ☀️', catExp: 'awake' as PetExpression },
  { type: '犯困', emoji: '😴', label: '犯困', catLine: '呼噜噜…困了就眯一小会儿吧 zZz', catExp: 'sleep' as PetExpression },
  { type: '疲惫', emoji: '🌙', label: '疲惫', catLine: '辛苦啦，今晚让另一半给你充充电 🌙', catExp: 'sleep' as PetExpression },
  { type: '难过', emoji: '☁️', label: '有点闷', catLine: '摸摸头，小猫一直蹲在旁边陪着你 🐾', catExp: 'awake' as PetExpression },
  { type: '委屈', emoji: '🌧️', label: '委屈', catLine: '谁惹你委屈啦？快去求一个大抱抱 🫂', catExp: 'awake' as PetExpression },
  { type: '气鼓鼓', emoji: '🔥', label: '气鼓鼓', catLine: '哈气！小猫帮你一起气鼓鼓三秒钟 😤', catExp: 'awake' as PetExpression },
] as const

export function getMoodEmoji(moodType: string | undefined): string {
  const matched = MOOD_OPTIONS.find((item) => item.type === moodType)
  return matched?.emoji ?? '✨'
}

export function getMoodLabel(moodType: string | undefined): string {
  const matched = MOOD_OPTIONS.find((item) => item.type === moodType)
  return matched?.label ?? moodType ?? '未记录'
}

export function getMoodCatReaction(moodType: string | undefined): { text: string; expression: PetExpression } {
  const matched = MOOD_OPTIONS.find((item) => item.type === moodType)
  return {
    text: matched?.catLine ?? '今天的心情已经同步给另一半啦 🐾',
    expression: matched?.catExp ?? 'happy',
  }
}
