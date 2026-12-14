import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { fetchBoulder, storageUrl } from '@/lib/supabase'
import { gradeColor, gradeValue, uniqueRoutes } from '@/lib/grades'
import OpenInAppBar from '@/app/components/OpenInAppBar'
import BoulderTopoViewer from '@/app/components/BoulderTopoViewer'
import type { ViewerFace, ViewerRoute } from '@/app/components/BoulderTopoViewer'
import Section from '@/app/components/Section'
import LinkifiedText from '@/app/components/LinkifiedText'

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params
  const boulder = await fetchBoulder(id)
  if (!boulder) return { title: 'TOBG' }

  const allRoutes = uniqueRoutes(boulder.boulder_faces)
  const grades = Array.from(new Set(allRoutes.map(r => r.grade))).join(' · ')
  const description = `${boulder.area.crag.name} · ${boulder.area.name || ''} · ${allRoutes.length} 條路線${grades ? ` (${grades})` : ''}`

  const coverFace = boulder.boulder_faces.slice().sort((a, b) => a.sort_order - b.sort_order)[0]
  const coverImg = storageUrl(coverFace?.photo_path)

  return {
    title: `${boulder.name} | TOBG`,
    description,
    openGraph: {
      title: boulder.name,
      description,
      url: `https://share.tobg.app/boulder/${id}`,
      images: coverImg ? [{ url: coverImg, width: 1200, height: 630, alt: boulder.name }] : [],
      type: 'website',
      locale: 'zh_TW',
      siteName: 'TOBG 台灣戶外抱石指南',
    },
    twitter: {
      card: 'summary_large_image',
      title: boulder.name,
      description,
      images: coverImg ? [coverImg] : [],
    },
  }
}

export default async function BoulderPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const boulder = await fetchBoulder(id)
  if (!boulder) notFound()

  const sortedFaces = boulder.boulder_faces.slice().sort((a, b) => a.sort_order - b.sort_order)
  const routes = uniqueRoutes(sortedFaces)
  const routeIds = new Set(routes.map(r => r.id))

  const faces: ViewerFace[] = sortedFaces.map(face => ({
    id: face.id,
    label: face.label && !face.is_implicit_default ? face.label : null,
    photoUrl: storageUrl(face.photo_path),
    aspect: face.aspect_ratio && face.aspect_ratio > 0 ? Number(face.aspect_ratio) : 0.8,
    segments: (face.route_segments ?? [])
      .filter(s => s.route && routeIds.has(s.route.id))
      .map(s => ({ routeId: s.route!.id, points: Array.isArray(s.topo_points) ? s.topo_points : [] })),
  }))

  const viewerRoutes: ViewerRoute[] = routes
    .map(r => ({
      id: r.id,
      name: r.name,
      grade: r.grade,
      color: gradeColor(r.grade),
      firstAscentBy: r.first_ascent_by && r.first_ascent_by.trim() ? r.first_ascent_by : null,
      faceIds: faces.filter(f => f.segments.some(s => s.routeId === r.id)).map(f => f.id),
    }))
    .sort((a, b) => gradeValue(a.grade) - gradeValue(b.grade) || a.name.localeCompare(b.name, 'zh-Hant'))

  const situationPhotos = (boulder.boulder_situation_photos ?? [])
    .slice()
    .sort((a, b) => a.sort_order - b.sort_order)

  const hasFinding = !!boulder.finding_notes?.trim() || situationPhotos.length > 0

  return (
    <>
      {/* breadcrumb */}
      <div style={{ padding: '16px 16px 0' }}>
        <a href={`/crag/${boulder.area.crag.id}`} style={{ fontSize: 13, color: 'var(--amber)', fontWeight: 600 }}>
          ← {boulder.area.crag.name}{boulder.area.name ? ` · ${boulder.area.name}` : ''}
        </a>
      </div>

      {/* header：名稱 + 石頭 #N，比照 App */}
      <div style={{ padding: '10px 16px 16px' }}>
        <h1 style={{ fontSize: 28, fontWeight: 700, lineHeight: 1.2 }}>{boulder.name}</h1>
        <p style={{ fontSize: 12, fontWeight: 600, color: 'rgb(128,128,128)', letterSpacing: 1.4, marginTop: 4 }}>
          石頭 #{boulder.sequence_number}
        </p>
      </div>

      <BoulderTopoViewer
        faces={faces}
        routes={viewerRoutes}
        between={
          boulder.notes?.trim() ? (
            <Section title="備註">
              <LinkifiedText text={boulder.notes} style={{ fontSize: 17, lineHeight: 1.45, color: '#fff' }} />
            </Section>
          ) : null
        }
      />

      {hasFinding && (
        <Section title="如何找到這顆石頭">
          {boulder.finding_notes?.trim() && (
            <LinkifiedText
              text={boulder.finding_notes}
              style={{ fontSize: 15, lineHeight: 1.5, color: '#E5E5EA', marginBottom: situationPhotos.length ? 12 : 0 }}
            />
          )}
          {situationPhotos.length > 0 && (
            <div className="tobg-no-scrollbar" style={{ display: 'flex', gap: 8, overflowX: 'auto', scrollbarWidth: 'none' }}>
              {situationPhotos.map(p => {
                const url = storageUrl(p.image_path)
                if (!url) return null
                return (
                  <a key={p.id} href={url} target="_blank" rel="noopener noreferrer" style={{ flexShrink: 0, width: 100 }}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={url}
                      alt={p.caption || '環境照片'}
                      loading="lazy"
                      style={{ width: 100, height: 100, objectFit: 'cover', borderRadius: 4, background: '#2C2C2D' }}
                    />
                    {p.caption && (
                      <p style={{ fontSize: 11, color: 'rgb(128,128,128)', marginTop: 4, lineHeight: 1.3 }}>{p.caption}</p>
                    )}
                  </a>
                )
              })}
            </div>
          )}
        </Section>
      )}

      <div style={{ height: 110 }} />

      <OpenInAppBar entity="boulder" id={id} />
    </>
  )
}
