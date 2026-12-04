import { useEffect, useRef, useState, type FormEvent } from 'react'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { formatDistanceLabel, formatRelativeTime } from '../api'
import type { SpaceLocations, User } from '../types'
import './LocationSheet.css'

export type LocationUpdatePayload = {
  latitude: number | null
  longitude: number | null
  accuracy: number | null
  label?: string
  sharing_enabled: boolean
  fuzzy_mode: boolean
}

type LocationSheetProps = {
  open: boolean
  isNight: boolean
  user: User
  locations: SpaceLocations | null
  isSubmitting: boolean
  onClose: () => void
  onUpdateLocation: (payload: LocationUpdatePayload) => Promise<void>
}

export function LocationSheet({
  open,
  isNight,
  user,
  locations,
  isSubmitting,
  onClose,
  onUpdateLocation,
}: LocationSheetProps) {
  const [noteInput, setNoteInput] = useState('')
  const [locating, setLocating] = useState(false)
  const [geoError, setGeoError] = useState('')

  const mapContainerRef = useRef<HTMLDivElement | null>(null)
  const mapInstanceRef = useRef<L.Map | null>(null)
  const layerGroupRef = useRef<L.LayerGroup | null>(null)

  const myLoc = locations?.my_location ?? null
  const partnerLoc = locations?.partner_location ?? null
  const sharingEnabled = myLoc ? myLoc.sharing_enabled : true
  const fuzzyMode = myLoc ? myLoc.fuzzy_mode : false

  const hasMyCoords = Boolean(myLoc?.sharing_enabled && myLoc.latitude !== null && myLoc.longitude !== null)
  const hasPartnerCoords = Boolean(
    partnerLoc?.sharing_enabled && partnerLoc.latitude !== null && partnerLoc.longitude !== null,
  )
  const hasAnyCoords = hasMyCoords || hasPartnerCoords

  const myChar = (user.nickname || user.login || '我').slice(0, 1)

  // 初始化与更新 Leaflet 双人地图
  useEffect(() => {
    if (!open || !hasAnyCoords || !mapContainerRef.current) {
      if (mapInstanceRef.current) {
        mapInstanceRef.current.remove()
        mapInstanceRef.current = null
        layerGroupRef.current = null
      }
      return
    }

    if (!mapInstanceRef.current) {
      const map = L.map(mapContainerRef.current, {
        zoomControl: false,
        attributionControl: false,
      })
      const tileUrl = isNight
        ? 'https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png'
        : 'https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png'
      L.tileLayer(tileUrl, { subdomains: 'abcd', maxZoom: 18 }).addTo(map)
      layerGroupRef.current = L.layerGroup().addTo(map)
      mapInstanceRef.current = map
    }

    const map = mapInstanceRef.current
    const group = layerGroupRef.current
    if (!map || !group) return
    group.clearLayers()

    const points: L.LatLngExpression[] = []

    if (hasMyCoords && myLoc && myLoc.latitude !== null && myLoc.longitude !== null) {
      const pos: L.LatLngExpression = [myLoc.latitude, myLoc.longitude]
      points.push(pos)
      const icon = L.divIcon({
        className: 'serein-map-pin',
        html: `<div class="serein-pin-core me" style="color:#d47f6a">${myChar}</div>`,
        iconSize: [34, 34],
        iconAnchor: [17, 17],
      })
      L.marker(pos, { icon })
        .bindTooltip(myLoc.label ? `我 · ${myLoc.label}` : '我的位置', { direction: 'top', offset: [0, -16] })
        .addTo(group)
      if (myLoc.fuzzy_mode) {
        L.circle(pos, {
          radius: 480,
          color: '#c47664',
          weight: 1,
          fillColor: '#c47664',
          fillOpacity: 0.12,
        }).addTo(group)
      }
    }

    if (hasPartnerCoords && partnerLoc && partnerLoc.latitude !== null && partnerLoc.longitude !== null) {
      const pos: L.LatLngExpression = [partnerLoc.latitude, partnerLoc.longitude]
      points.push(pos)
      const icon = L.divIcon({
        className: 'serein-map-pin',
        html: `<div class="serein-pin-core partner" style="color:#7a9481">TA</div>`,
        iconSize: [34, 34],
        iconAnchor: [17, 17],
      })
      L.marker(pos, { icon })
        .bindTooltip(partnerLoc.label ? `TA · ${partnerLoc.label}` : '另一半的位置', {
          direction: 'top',
          offset: [0, -16],
        })
        .addTo(group)
      if (partnerLoc.fuzzy_mode) {
        L.circle(pos, {
          radius: 480,
          color: '#7a9481',
          weight: 1,
          fillColor: '#7a9481',
          fillOpacity: 0.12,
        }).addTo(group)
      }
    }

    if (points.length === 2) {
      L.polyline(points, {
        color: '#c47664',
        weight: 2.5,
        opacity: 0.82,
        dashArray: '6 8',
      }).addTo(group)
      map.fitBounds(L.latLngBounds(points), { padding: [46, 46], maxZoom: 15 })
    } else if (points.length === 1) {
      map.setView(points[0], 14)
    }

    const resizeTimer = window.setTimeout(() => {
      map.invalidateSize()
    }, 120)
    return () => window.clearTimeout(resizeTimer)
  }, [open, isNight, hasAnyCoords, hasMyCoords, hasPartnerCoords, myLoc, partnerLoc, myChar])

  useEffect(() => {
    return () => {
      if (mapInstanceRef.current) {
        mapInstanceRef.current.remove()
        mapInstanceRef.current = null
        layerGroupRef.current = null
      }
    }
  }, [])

  if (!open) return null

  function requestGpsAndSync(nextFuzzy = fuzzyMode, customLabel?: string) {
    setGeoError('')
    if (!('geolocation' in navigator)) {
      setGeoError('当前浏览器不支持定位功能')
      return
    }
    setLocating(true)
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        try {
          await onUpdateLocation({
            latitude: pos.coords.latitude,
            longitude: pos.coords.longitude,
            accuracy: pos.coords.accuracy,
            label: customLabel !== undefined ? customLabel : myLoc?.label ?? '',
            sharing_enabled: true,
            fuzzy_mode: nextFuzzy,
          })
          setNoteInput('')
        } finally {
          setLocating(false)
        }
      },
      (err) => {
        setLocating(false)
        if (err.code === err.PERMISSION_DENIED) {
          setGeoError('定位权限被拒绝，请在浏览器地址栏或手机设置中允许定位')
        } else if (err.code === err.TIMEOUT) {
          setGeoError('获取定位超时，请到信号较好的地方再试一次')
        } else {
          setGeoError('暂时无法获取当前位置（请确保使用 HTTPS 网址访问）')
        }
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 30000 },
    )
  }

  function handleSyncSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    requestGpsAndSync(fuzzyMode, noteInput.trim() || myLoc?.label || '')
  }

  async function handleToggleSharing() {
    if (sharingEnabled) {
      await onUpdateLocation({
        latitude: null,
        longitude: null,
        accuracy: null,
        sharing_enabled: false,
        fuzzy_mode: fuzzyMode,
      })
    } else {
      requestGpsAndSync(fuzzyMode)
    }
  }

  async function handleToggleFuzzy() {
    const nextFuzzy = !fuzzyMode
    if (sharingEnabled) {
      requestGpsAndSync(nextFuzzy)
    } else {
      await onUpdateLocation({
        latitude: null,
        longitude: null,
        accuracy: null,
        sharing_enabled: false,
        fuzzy_mode: nextFuzzy,
      })
    }
  }

  const distanceText = formatDistanceLabel(locations?.distance_meters)

  return (
    <div
      className="sheet-backdrop"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <div className="sheet-panel loc-sheet-panel" role="dialog" aria-modal="true" aria-label="双人位置共享">
        <div className="sheet-handle" />
        <div className="sheet-header">
          <strong className="sheet-edit-title serif-display">我们的距离</strong>
          <button className="text-btn" type="button" onClick={onClose}>
            关闭
          </button>
        </div>

        <div className="loc-distance-banner">
          <div>
            <div className="loc-distance-val serif-display">
              {distanceText || (hasPartnerCoords ? 'TA 已分享位置' : '等待同步')}
            </div>
            <div className="loc-distance-sub">
              {distanceText
                ? '打开 App 或轻点下方按钮即可更新此刻位置'
                : '双方开启共享后即可在地图上看到彼此距离'}
            </div>
          </div>
          <span style={{ fontSize: 22 }} aria-hidden="true">
            📍
          </span>
        </div>

        <div className="loc-map-frame">
          <div ref={mapContainerRef} className="loc-map-canvas" />
          {!hasAnyCoords && (
            <div className="loc-map-empty">
              <strong>地图正等着你们点亮</strong>
              <span>点击下方「同步此刻位置」，把你的定位温柔地分享给 TA</span>
            </div>
          )}
        </div>

        <div className="loc-status-grid">
          <div className="loc-person-card">
            <div className="loc-person-head">
              <span>我 {myLoc?.fuzzy_mode ? '· 模糊' : ''}</span>
              <small style={{ color: 'var(--s-muted)', fontWeight: 400 }}>
                {hasMyCoords ? formatRelativeTime(myLoc?.updated_at) : sharingEnabled ? '未同步' : '已暂停'}
              </small>
            </div>
            <div className="loc-person-meta">
              {myLoc?.label || (hasMyCoords ? '已分享此刻位置' : '点击下方同步报平安')}
            </div>
          </div>

          <div className="loc-person-card">
            <div className="loc-person-head">
              <span>另一半 {partnerLoc?.fuzzy_mode ? '· 模糊' : ''}</span>
              <small style={{ color: 'var(--s-muted)', fontWeight: 400 }}>
                {hasPartnerCoords ? formatRelativeTime(partnerLoc?.updated_at) : '未共享'}
              </small>
            </div>
            <div className="loc-person-meta">
              {partnerLoc?.label || (hasPartnerCoords ? '已分享此刻位置' : '等待 TA 开启位置共享')}
            </div>
          </div>
        </div>

        <form className="loc-sync-form" onSubmit={handleSyncSubmit}>
          <input
            className="s-input"
            value={noteInput}
            onChange={(e) => setNoteInput(e.target.value)}
            placeholder={myLoc?.label ? `当前状态：${myLoc.label}` : '顺手报个平安：到家啦 / 刚下地铁…'}
            maxLength={80}
          />
          <button className="mood-save-btn" type="submit" disabled={locating || isSubmitting}>
            {locating ? '定位中…' : '📍 同步'}
          </button>
        </form>

        {geoError && <p className="loc-error-tip">{geoError}</p>}

        <div className="loc-privacy-box">
          <div className="loc-privacy-row">
            <div className="loc-privacy-copy">
              <span>共享我的位置</span>
              <small>关闭后立即隐藏你的坐标，随时可重新开启</small>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={sharingEnabled}
              className={`s-switch ${sharingEnabled ? 'is-on' : ''}`}
              disabled={locating || isSubmitting}
              onClick={handleToggleSharing}
            >
              <span className="s-switch-thumb" />
            </button>
          </div>

          <div className="loc-privacy-row">
            <div className="loc-privacy-copy">
              <span>模糊位置模式（约 500m 保护）</span>
              <small>只显示大概商圈与彼此距离，不暴露精确门牌</small>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={fuzzyMode}
              className={`s-switch ${fuzzyMode ? 'is-on' : ''}`}
              disabled={locating || isSubmitting}
              onClick={handleToggleFuzzy}
            >
              <span className="s-switch-thumb" />
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
