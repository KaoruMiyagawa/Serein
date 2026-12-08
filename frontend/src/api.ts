import type { TimeAtmosphere } from './types'

export const API_BASE_URL = (
  import.meta.env.VITE_API_BASE_URL || `http://${window.location.hostname}:8000`
).replace(/\/+$/, '')

export const TOKEN_STORAGE_KEY = 'chenlun_access_token'
export const ATMOSPHERE_STORAGE_KEY = 'chenlun_atmosphere_pref'

export function getWebSocketUrl(token: string): string {
  const wsBase = API_BASE_URL.replace(/^http/i, 'ws')
  return `${wsBase}/ws/spaces?token=${encodeURIComponent(token)}`
}

export function parseUtcTimestamp(value: string): number {
  if (!value) return Number.NaN
  const hasTimezone = /(?:Z|[+-]\d{2}:\d{2})$/i.test(value)
  return Date.parse(hasTimezone ? value : `${value}Z`)
}

export function formatMessageTime(value: string): string {
  const ms = parseUtcTimestamp(value)
  if (Number.isNaN(ms)) return ''
  const date = new Date(ms)
  const now = new Date()
  const hours = String(date.getHours()).padStart(2, '0')
  const minutes = String(date.getMinutes()).padStart(2, '0')
  const isSameDay =
    date.getFullYear() === now.getFullYear() &&
    date.getMonth() === now.getMonth() &&
    date.getDate() === now.getDate()
  if (isSameDay) return `${hours}:${minutes}`
  return `${date.getMonth() + 1}月${date.getDate()}日 ${hours}:${minutes}`
}

export function formatChineseDate(value: string): string {
  if (!value) return ''
  const parts = value.split('-')
  if (parts.length !== 3) return value
  return `${Number(parts[1])}月${Number(parts[2])}日`
}

export function getDaysFromAnniversary(value: string): number {
  const start = new Date(`${value}T00:00:00`)
  const today = new Date()
  today.setHours(0, 0, 0, 0)
  return Math.floor((today.getTime() - start.getTime()) / 86400000)
}

export function getTodayIsoDate(): string {
  const now = new Date()
  const year = now.getFullYear()
  const month = String(now.getMonth() + 1).padStart(2, '0')
  const day = String(now.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

export function getTodayDisplayLabel(): string {
  const now = new Date()
  return `${now.getMonth() + 1}月${now.getDate()}日`
}

export function getAutoAtmosphere(hour = new Date().getHours()): TimeAtmosphere {
  if (hour >= 5 && hour < 11) return 'morning'
  if (hour >= 11 && hour < 17) return 'afternoon'
  if (hour >= 17 && hour < 21) return 'sunset'
  return 'night'
}

export function getGreetingCopy(atmosphere: TimeAtmosphere, displayName: string): { title: string; subtitle: string } {
  const name = displayName || '你'
  switch (atmosphere) {
    case 'morning':
      return { title: `早安，${name}`, subtitle: '清晨的风很轻，今天也要温柔一点' }
    case 'afternoon':
      return { title: `午后好，${name}`, subtitle: '忙完这一阵，记得给自己倒杯温水' }
    case 'sunset':
      return { title: `傍晚好，${name}`, subtitle: '天快黑了，适合把今天的小事讲给 TA 听' }
    case 'night':
      return { title: `晚安，${name}`, subtitle: '夜深了，橘猫已经蜷成一团准备睡觉啦' }
  }
}

export function resolveAvatarUrl(url?: string | null): string | null {
  if (!url) return null
  if (/^https?:\/\//i.test(url) || url.startsWith('data:')) return url
  return `${API_BASE_URL}${url.startsWith('/') ? '' : '/'}${url}`
}

export async function compressAvatarForUpload(file: File, size = 320, quality = 0.82): Promise<File> {
  if (!file.type.startsWith('image/')) return file
  const objectUrl = URL.createObjectURL(file)
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image()
      el.onload = () => resolve(el)
      el.onerror = () => reject(new Error('图片解码失败'))
      el.src = objectUrl
    })
    const { naturalWidth: w, naturalHeight: h } = img
    if (!w || !h) return file

    const side = Math.min(w, h)
    const sx = Math.floor((w - side) / 2)
    const sy = Math.floor((h - side) / 2)
    const target = Math.min(size, side)

    const canvas = document.createElement('canvas')
    canvas.width = target
    canvas.height = target
    const ctx = canvas.getContext('2d')
    if (!ctx) return file

    ctx.fillStyle = '#ffffff'
    ctx.fillRect(0, 0, target, target)
    ctx.drawImage(img, sx, sy, side, side, 0, 0, target, target)

    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, 'image/jpeg', quality),
    )
    if (!blob) return file
    return new File([blob], 'avatar.jpg', { type: 'image/jpeg' })
  } catch {
    return file
  } finally {
    URL.revokeObjectURL(objectUrl)
  }
}

export async function compressImageForUpload(
  file: File,
  maxDimension = 1080,
  quality = 0.78,
): Promise<File> {
  if (!file.type.startsWith('image/') || file.size <= 140 * 1024) {
    return file
  }
  const objectUrl = URL.createObjectURL(file)
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image()
      el.onload = () => resolve(el)
      el.onerror = () => reject(new Error('图片解码失败'))
      el.src = objectUrl
    })
    const { naturalWidth: w, naturalHeight: h } = img
    if (!w || !h) return file

    const scale = Math.min(1, maxDimension / Math.max(w, h))
    const targetW = Math.max(1, Math.round(w * scale))
    const targetH = Math.max(1, Math.round(h * scale))

    const canvas = document.createElement('canvas')
    canvas.width = targetW
    canvas.height = targetH
    const ctx = canvas.getContext('2d')
    if (!ctx) return file

    ctx.fillStyle = '#ffffff'
    ctx.fillRect(0, 0, targetW, targetH)
    ctx.drawImage(img, 0, 0, targetW, targetH)

    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, 'image/jpeg', quality),
    )
    if (!blob || blob.size >= file.size) {
      return file
    }
    const baseName = file.name.replace(/\.[^.]+$/, '') || 'photo'
    return new File([blob], `${baseName}.jpg`, { type: 'image/jpeg' })
  } catch {
    return file
  } finally {
    URL.revokeObjectURL(objectUrl)
  }
}

export async function apiRequest<T>(
  path: string,
  options: RequestInit = {},
  token?: string | null,
): Promise<T> {
  const headers = new Headers(options.headers)
  if (token) {
    headers.set('Authorization', `Bearer ${token}`)
  }
  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...options,
    headers,
  })
  const data = await response.json().catch(() => ({}))
  if (!response.ok) {
    throw new Error(typeof data.detail === 'string' ? data.detail : '请求失败，请稍后再试')
  }
  return data as T
}

export function formatDistanceLabel(meters: number | null | undefined): string {
  if (meters === null || meters === undefined || Number.isNaN(meters)) return ''
  if (meters < 120) return `就在彼此身边 ${Math.max(1, Math.round(meters))} m`
  if (meters < 1000) return `相距 ${Math.round(meters)} m`
  if (meters < 100_000) return `相距 ${(meters / 1000).toFixed(1)} km`
  return `相距 ${Math.round(meters / 1000)} km`
}

export function formatRelativeTime(iso: string | undefined): string {
  if (!iso) return '未更新'
  const ms = parseUtcTimestamp(iso)
  if (Number.isNaN(ms)) return '刚刚'
  const diffSec = Math.max(0, Math.floor((Date.now() - ms) / 1000))
  if (diffSec < 60) return '刚刚'
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)} 分钟前`
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)} 小时前`
  return `${Math.floor(diffSec / 86400)} 天前`
}
