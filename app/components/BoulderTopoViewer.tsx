'use client'

import { useRef, useState } from 'react'
import TopoRoute, { TopoShadowDefs, topoViewBox } from './TopoOverlay'
import type { TopoPoint } from '@/lib/supabase'
import Section from './Section'

export type ViewerFace = {
  id: string
  label: string | null
  photoUrl: string | null
  aspect: number
  segments: { routeId: string; points: TopoPoint[] }[]
}

export type ViewerRoute = {
  id: string
  name: string
  grade: string
  color: string
  firstAscentBy: string | null
  faceIds: string[]
}

const SEC_LABEL = 'rgb(128,128,128)'
const SECONDARY = '#E5E5EA'
const CARD = '#2C2C2D'
const AMBER = '#FF9500'

/**
 * 照片 carousel + 路線清單，對齊 App BoulderDetailView：
 *  - 照片依面向自己的寬高比完整顯示（不裁切），圓角 4
 *  - 多面向時可左右滑，下方路線清單跟著目前面向切換
 *  - 點路線列 → 照片上強調該路線，其他路線淡到 22%
 */
export default function BoulderTopoViewer({
  faces,
  routes,
  between,
}: {
  faces: ViewerFace[]
  routes: ViewerRoute[]
  /** 夾在照片與路線清單之間的內容（App 的「備註」區塊在這個位置） */
  between?: React.ReactNode
}) {
  const [faceIndex, setFaceIndex] = useState(0)
  const [selectedRouteId, setSelectedRouteId] = useState<string | null>(null)
  const scroller = useRef<HTMLDivElement>(null)

  const currentFace = faces[faceIndex]
  const multi = faces.length > 1

  function onScroll() {
    const el = scroller.current
    if (!el || el.clientWidth === 0) return
    const idx = Math.max(0, Math.min(faces.length - 1, Math.round(el.scrollLeft / el.clientWidth)))
    if (idx !== faceIndex) {
      setFaceIndex(idx)
      // 選中的路線在新面向上沒有線段時取消強調，比照 App
      const sel = routes.find(r => r.id === selectedRouteId)
      if (sel && !sel.faceIds.includes(faces[idx].id)) setSelectedRouteId(null)
    }
  }

  function goTo(idx: number) {
    const el = scroller.current
    if (!el) return
    el.scrollTo({ left: idx * el.clientWidth, behavior: 'smooth' })
  }

  const routesOnFace = currentFace
    ? routes.filter(r => r.faceIds.includes(currentFace.id))
    : []

  return (
    <>
      {/* ── 照片 + Topo ── */}
      <div style={{ padding: '0 16px' }}>
        {faces.length === 0 ? (
          <div style={{
            aspectRatio: '0.8', borderRadius: 4, background: CARD,
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            color: SEC_LABEL, fontSize: 14,
          }}>
            尚無照片
          </div>
        ) : (
          <div
            ref={scroller}
            onScroll={onScroll}
            style={{
              display: 'flex',
              alignItems: 'flex-start',
              overflowX: multi ? 'auto' : 'hidden',
              overflowY: 'hidden',
              scrollSnapType: 'x mandatory',
              WebkitOverflowScrolling: 'touch',
              scrollbarWidth: 'none',
              borderRadius: 4,
              aspectRatio: String(currentFace?.aspect ?? 0.8),
              transition: 'aspect-ratio 0.3s ease',
            }}
            className="tobg-no-scrollbar"
          >
            {faces.map(face => (
              <FacePhoto
                key={face.id}
                face={face}
                routes={routes}
                selectedRouteId={selectedRouteId}
              />
            ))}
          </div>
        )}

        {multi && (
          <div style={{ display: 'flex', justifyContent: 'center', gap: 6, marginTop: 10 }}>
            {faces.map((f, i) => (
              <button
                key={f.id}
                aria-label={`第 ${i + 1} 面`}
                onClick={() => goTo(i)}
                style={{
                  width: 7, height: 7, borderRadius: '50%',
                  background: i === faceIndex ? '#fff' : 'rgba(255,255,255,0.3)',
                }}
              />
            ))}
          </div>
        )}
      </div>

      {between}

      {/* ── 路線 ── */}
      <Section title="路線">
        {routesOnFace.length === 0 ? (
          <p style={{ fontSize: 12, color: SEC_LABEL }}>尚無路線</p>
        ) : (
          <div style={{ background: CARD, borderRadius: 4, overflow: 'hidden' }}>
            {routesOnFace.map((r, i) => (
              <div key={r.id}>
                <RouteRow
                  route={r}
                  selected={selectedRouteId === r.id}
                  onToggle={() => setSelectedRouteId(selectedRouteId === r.id ? null : r.id)}
                />
                {i < routesOnFace.length - 1 && (
                  <div style={{ height: 1, background: 'rgba(255,255,255,0.08)' }} />
                )}
              </div>
            ))}
          </div>
        )}
      </Section>
    </>
  )
}

function FacePhoto({
  face,
  routes,
  selectedRouteId,
}: {
  face: ViewerFace
  routes: ViewerRoute[]
  selectedRouteId: string | null
}) {
  const vb = topoViewBox(face.aspect)
  const colorOf = (id: string) => routes.find(r => r.id === id)?.color ?? SECONDARY
  // 選中的路線畫在最上層
  const segs = face.segments
    .slice()
    .sort((a, b) => Number(a.routeId === selectedRouteId) - Number(b.routeId === selectedRouteId))

  return (
    <div style={{
      position: 'relative',
      flex: '0 0 100%',
      width: '100%',
      aspectRatio: String(face.aspect),
      scrollSnapAlign: 'start',
      background: CARD,
    }}>
      {face.photoUrl && (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={face.photoUrl}
          alt={face.label || '石頭照片'}
          style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover' }}
        />
      )}
      <svg
        viewBox={`0 0 ${vb.width} ${vb.height}`}
        style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', overflow: 'visible', pointerEvents: 'none' }}
        aria-hidden
      >
        <TopoShadowDefs />
        {segs.map(s => (
          <TopoRoute
            key={s.routeId}
            points={s.points}
            color={colorOf(s.routeId)}
            aspect={face.aspect}
            opacity={selectedRouteId == null || selectedRouteId === s.routeId ? 1 : 0.22}
          />
        ))}
      </svg>
      {face.label && (
        <div style={{
          position: 'absolute', top: 10, left: 10,
          background: 'rgba(0,0,0,0.55)', borderRadius: 4, padding: '3px 8px',
          fontSize: 12, fontWeight: 600, color: AMBER,
        }}>
          {face.label}
        </div>
      )}
    </div>
  )
}

function RouteRow({
  route,
  selected,
  onToggle,
}: {
  route: ViewerRoute
  selected: boolean
  onToggle: () => void
}) {
  const multiFace = route.faceIds.length > 1
  return (
    <button
      onClick={onToggle}
      aria-pressed={selected}
      style={{
        display: 'flex', width: '100%', textAlign: 'left',
        background: selected ? `${route.color}1F` : 'transparent',
        boxShadow: selected ? `inset 0 0 0 1px ${route.color}8C` : 'none',
        borderRadius: selected ? 4 : 0,
        transition: 'background 0.2s ease-in-out',
      }}
    >
      {selected && <span style={{ width: 3, background: AMBER, flexShrink: 0 }} />}
      <span style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '12px 14px', flex: 1, minWidth: 0 }}>
        <span style={{
          width: selected ? 13 : 10, height: selected ? 13 : 10, borderRadius: '50%',
          background: route.color, flexShrink: 0,
          boxShadow: 'inset 0 0 0 0.5px rgba(0,0,0,0.3)',
          transition: 'width 0.2s, height 0.2s',
        }} />
        <span style={{ display: 'flex', flexDirection: 'column', gap: 2, flex: 1, minWidth: 0 }}>
          <span style={{ display: 'flex', alignItems: 'center', gap: 6, minWidth: 0 }}>
            <span style={{ fontSize: 15, color: '#fff', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {route.name}
            </span>
            {multiFace && (
              <span style={{
                fontSize: 11, fontWeight: 600, color: AMBER, flexShrink: 0,
                background: 'rgba(255,149,0,0.15)', borderRadius: 999, padding: '2px 6px',
              }}>
                多面向
              </span>
            )}
          </span>
          {/* 與 App 一樣：沒有首攀資料也保留第二行高度 */}
          <span style={{ fontSize: 11, color: SEC_LABEL, visibility: route.firstAscentBy ? 'visible' : 'hidden' }}>
            首攀：{route.firstAscentBy || '佔位'}
          </span>
        </span>
        <span style={{
          fontSize: 15, fontWeight: 600, color: SECONDARY, flexShrink: 0,
          fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
        }}>
          {route.grade}
        </span>
      </span>
    </button>
  )
}
