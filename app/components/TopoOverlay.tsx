import type { TopoPoint } from '@/lib/supabase'

/**
 * 一條路線在「單一面向照片」上的 Topo 線，網頁版。
 *
 * 移植自 iOS `TOBG_TopoRouteRenderer.swift` 的 `.published` 樣式，
 * 所有尺寸常數與 App 一致：
 *   - 線寬 2.5pt、圓頭、Catmull-Rom → 三次貝茲曲線
 *   - 起攀點：空心圓，直徑 20.4pt × size 倍率，線寬 2.25pt × size（最小 1）
 *     線頭沿著「起攀點 → 下一點」方向內縮一個半徑，不穿進圓內
 *   - 雙點起攀：兩個起攀圈之間直線相連，從中點往上接 spline
 *   - 中繼點（MID）不畫記號，只當曲線控制點
 *   - 銜接點（EXIT）：白色小實心點（9pt）
 *   - 完攀點（TOP）：箭頭，方向取最後一段穩定線段（向前找 ≥4pt 的點）
 *
 * 座標系：viewBox 寬固定為 BASE_WIDTH（≈ iPhone 上照片容器的寬度，單位等同 pt），
 * 高 = 寬 / aspect，外層容器必須用同一個 aspect 顯示照片（不裁切），
 * 正規化座標才會對準。
 */

const BASE_WIDTH = 360
const START_CIRCLE_DIAMETER = 20.4
const START_CIRCLE_LINE_WIDTH = 2.25
const LINE_WIDTH = 2.5

type P = { x: number; y: number }

function diameterFor(p: TopoPoint) {
  return START_CIRCLE_DIAMETER * Math.max(0.1, p.size ?? 1)
}
function circleLineWidthFor(p: TopoPoint) {
  return Math.max(1, START_CIRCLE_LINE_WIDTH * Math.max(0.1, p.size ?? 1))
}

function trimmedStart(from: P, towards: P, radius: number): P {
  const dx = towards.x - from.x
  const dy = towards.y - from.y
  const distance = Math.sqrt(dx * dx + dy * dy)
  if (distance <= 0.01) return from
  const offset = Math.min(radius, distance * 0.9)
  return { x: from.x + (dx / distance) * offset, y: from.y + (dy / distance) * offset }
}

const f = (n: number) => Math.round(n * 100) / 100

/** Uniform Catmull-Rom 轉三次貝茲，端點以自己當缺少的鄰點（與 App 相同）。 */
function catmullRom(points: P[], move = true): string {
  if (points.length === 0) return ''
  let d = move ? `M${f(points[0].x)} ${f(points[0].y)}` : ''
  if (points.length === 1) return d
  if (points.length === 2) return `${d} L${f(points[1].x)} ${f(points[1].y)}`
  const n = points.length
  for (let i = 0; i < n - 1; i++) {
    const p0 = points[Math.max(i - 1, 0)]
    const p1 = points[i]
    const p2 = points[i + 1]
    const p3 = points[Math.min(i + 2, n - 1)]
    const c1 = { x: p1.x + (p2.x - p0.x) / 6, y: p1.y + (p2.y - p0.y) / 6 }
    const c2 = { x: p2.x - (p3.x - p1.x) / 6, y: p2.y - (p3.y - p1.y) / 6 }
    d += ` C${f(c1.x)} ${f(c1.y)} ${f(c2.x)} ${f(c2.y)} ${f(p2.x)} ${f(p2.y)}`
  }
  return d
}

export function topoViewBox(aspect: number) {
  return { width: BASE_WIDTH, height: BASE_WIDTH / aspect }
}

/** 共用的陰影濾鏡；每個 <svg> 內放一份（id 相同、內容相同，重複無妨）。 */
export function TopoShadowDefs() {
  return (
    <defs>
      {/* SwiftUI shadow(radius: r) ≈ 高斯 stdDeviation r/2 */}
      <filter id="tobg-sh-line" x="-50%" y="-50%" width="200%" height="200%">
        <feDropShadow dx="0" dy="1" stdDeviation="1" floodColor="#000" floodOpacity="0.6" />
      </filter>
      <filter id="tobg-sh-start" x="-50%" y="-50%" width="200%" height="200%">
        <feDropShadow dx="0" dy="1" stdDeviation="2" floodColor="#000" floodOpacity="0.5" />
      </filter>
      <filter id="tobg-sh-small" x="-50%" y="-50%" width="200%" height="200%">
        <feDropShadow dx="0" dy="1" stdDeviation="1" floodColor="#000" floodOpacity="0.5" />
      </filter>
    </defs>
  )
}

export default function TopoRoute({
  points,
  color,
  aspect,
  opacity = 1,
}: {
  points: TopoPoint[]
  color: string
  aspect: number
  opacity?: number
}) {
  const { width: W, height: H } = topoViewBox(aspect)
  const sorted = (points ?? [])
    .filter(p => Number.isFinite(p?.xRatio) && Number.isFinite(p?.yRatio))
    .slice()
    .sort((a, b) => a.order - b.order)
  if (sorted.length === 0) return null

  const pts: P[] = sorted.map(p => ({ x: p.xRatio * W, y: p.yRatio * H }))

  // 開頭連續的 START 節點：1 = 單點起攀，2 = 雙點起攀（只有 segment 0 會有）
  const startNodes: TopoPoint[] = []
  for (const p of sorted) {
    if (p.nodeType === 'START') startNodes.push(p)
    else break
  }
  const hasDualStart = startNodes.length >= 2
  const defaultR = START_CIRCLE_DIAMETER / 2

  // ── Line ──
  let d = ''
  if (pts.length > 1) {
    if (hasDualStart) {
      const r0 = startNodes[0] ? diameterFor(startNodes[0]) / 2 : defaultR
      const r1 = startNodes[1] ? diameterFor(startNodes[1]) / 2 : defaultR
      const a = trimmedStart(pts[0], pts[1], r0)
      const b = trimmedStart(pts[1], pts[0], r1)
      d = `M${f(a.x)} ${f(a.y)} L${f(b.x)} ${f(b.y)}`
      if (pts.length >= 3) {
        const mid = { x: (pts[0].x + pts[1].x) / 2, y: (pts[0].y + pts[1].y) / 2 }
        d += ' ' + catmullRom([mid, ...pts.slice(2)])
      }
    } else {
      const r = startNodes[0] ? diameterFor(startNodes[0]) / 2 : defaultR
      const trimmed = pts.slice()
      trimmed[0] = trimmedStart(pts[0], pts[1], r)
      d = catmullRom(trimmed)
    }
  }

  // ── End arrow（只有真正的完攀點 TOP 才畫）──
  let arrow: { x: number; y: number; deg: number } | null = null
  const last = sorted[sorted.length - 1]
  if (
    sorted.length > 1 &&
    last.nodeType === 'TOP' &&
    !startNodes.some(s => s.id === last.id)
  ) {
    const end = pts[pts.length - 1]
    let from: P | null = null
    for (let i = pts.length - 2; i >= 0; i--) {
      const dx = end.x - pts[i].x
      const dy = end.y - pts[i].y
      if (Math.sqrt(dx * dx + dy * dy) >= 4) {
        from = pts[i]
        break
      }
    }
    if (from) {
      const rad = Math.atan2(end.y - from.y, end.x - from.x) + Math.PI / 2
      arrow = { x: end.x, y: end.y, deg: (rad * 180) / Math.PI }
    }
  }

  return (
    <g opacity={opacity} style={{ transition: 'opacity 0.2s ease-in-out' }}>
      {d && (
        <path
          d={d}
          fill="none"
          stroke={color}
          strokeWidth={LINE_WIDTH}
          strokeLinecap="round"
          strokeLinejoin="round"
          filter="url(#tobg-sh-line)"
        />
      )}

      {startNodes.map(n => (
        <circle
          key={`s-${n.id}`}
          cx={f(n.xRatio * W)}
          cy={f(n.yRatio * H)}
          r={f(diameterFor(n) / 2)}
          fill="none"
          stroke={color}
          strokeWidth={circleLineWidthFor(n)}
          filter="url(#tobg-sh-start)"
        />
      ))}

      {sorted
        .filter(p => p.nodeType === 'EXIT')
        .map(p => (
          <circle
            key={`e-${p.id}`}
            cx={f(p.xRatio * W)}
            cy={f(p.yRatio * H)}
            r={4.5}
            fill="#fff"
            stroke="rgba(0,0,0,0.5)"
            strokeWidth={1}
            filter="url(#tobg-sh-small)"
          />
        ))}

      {arrow && (
        // SF Symbol arrowtriangle.up.fill @14pt，旋轉 0 時朝上
        <polygon
          points="0,-5.75 6.25,5.75 -6.25,5.75"
          fill={color}
          strokeLinejoin="round"
          stroke={color}
          strokeWidth={1}
          transform={`translate(${f(arrow.x)} ${f(arrow.y)}) rotate(${f(arrow.deg)})`}
          filter="url(#tobg-sh-small)"
        />
      )}
    </g>
  )
}
