import type { BoulderFace, Route } from './supabase'

/**
 * V 難度配色，與 App 完全一致。
 * 來源：iOS BoulderDetailView.swift `extension VGrade { var color }`（2026-10 色票盤查後版本）。
 * App 端改色時這裡要跟著改。
 */
export const VGRADE_COLORS: Record<string, string> = {
  V0: '#F43F5E',
  V1: '#66E64C',
  V2: '#A855F7',
  V3: '#FBBF24',
  V4: '#22D3EE',
  V5: '#F472B6',
  V6: '#8468F4',
  V7: '#818CF8',
  V8: '#FB923C',
  V9: '#2DD4BF',
  V10: '#E879F9',
  V11: '#A3E635',
  V12: '#60A5FA',
  V13: '#EAF33F',
  V14: '#3DDD75',
}

export function gradeColor(grade: string | null | undefined): string {
  if (!grade) return '#E5E5EA'
  return VGRADE_COLORS[grade.toUpperCase()] ?? '#E5E5EA'
}

/** 依數字排序用，例如 "V10" → 10 */
export function gradeValue(grade: string | null | undefined): number {
  const n = parseInt(String(grade ?? '').replace(/^V/i, ''), 10)
  return Number.isFinite(n) ? n : 0
}

/**
 * 一顆石頭所有面向上的路線，去重複（跨面向路線每個面向都有一段 segment）
 * 並濾掉被 RLS 擋掉而回 null 的路線、未公開的路線。
 */
export function uniqueRoutes(faces: BoulderFace[]): Route[] {
  const seen = new Map<string, Route>()
  for (const f of faces) {
    for (const s of f.route_segments ?? []) {
      const r = s.route
      if (!r || r.is_published === false) continue
      if (!seen.has(r.id)) seen.set(r.id, r)
    }
  }
  return Array.from(seen.values())
}
