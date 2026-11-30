import { useEffect, useState } from 'react'
import { API_BASE_URL, TOKEN_STORAGE_KEY } from '../api'

type AuthImageProps = {
  src: string
  alt: string
  className?: string
  onOpen?: (objectUrl: string) => void
}

export function AuthImage({ src, alt, className, onOpen }: AuthImageProps) {
  const [objectUrl, setObjectUrl] = useState('')
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    let active = true
    let createdUrl = ''
    const controller = new AbortController()
    const token = localStorage.getItem(TOKEN_STORAGE_KEY)

    fetch(`${API_BASE_URL}${src}`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      signal: controller.signal,
    })
      .then((response) => {
        if (!response.ok) throw new Error('图片加载失败')
        return response.blob()
      })
      .then((blob) => {
        if (!active) return
        createdUrl = URL.createObjectURL(blob)
        setObjectUrl(createdUrl)
        setFailed(false)
      })
      .catch((error: unknown) => {
        if (!active) return
        if (error instanceof DOMException && error.name === 'AbortError') return
        setFailed(true)
      })

    return () => {
      active = false
      controller.abort()
      if (createdUrl) URL.revokeObjectURL(createdUrl)
    }
  }, [src])

  if (failed) {
    return <div className="timeline-photo-fallback">图片加载失败或已删除</div>
  }

  if (!objectUrl) {
    return <div className="timeline-photo-skeleton" aria-label="图片加载中" />
  }

  return (
    <img
      className={className}
      src={objectUrl}
      alt={alt}
      onClick={() => onOpen?.(objectUrl)}
    />
  )
}
