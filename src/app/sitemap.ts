import type { MetadataRoute } from 'next'
import { getSiteUrl } from '@/lib/runtimeEnv'
import { createServerSupabaseClient } from '@/lib/supabaseServer'
import { indexPageHref } from '@/lib/indexPageMeta'
import { listIndexPages } from '@/lib/queries/indexPage'

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const siteUrl = getSiteUrl()
  const now = new Date()

  const entries: MetadataRoute.Sitemap = [
    { url: siteUrl, lastModified: now, changeFrequency: 'daily', priority: 1 },
    {
      url: `${siteUrl}/elections`,
      lastModified: now,
      changeFrequency: 'daily',
      priority: 0.9,
    },
    {
      url: `${siteUrl}/elections/polls`,
      lastModified: now,
      changeFrequency: 'hourly',
      priority: 0.9,
    },
    {
      url: `${siteUrl}/elections/lists`,
      lastModified: now,
      changeFrequency: 'weekly',
      priority: 0.7,
    },
    {
      url: `${siteUrl}/elections/dream-government`,
      lastModified: now,
      changeFrequency: 'weekly',
      priority: 0.7,
    },
    {
      url: `${siteUrl}/elections/government-borders`,
      lastModified: now,
      changeFrequency: 'daily',
      priority: 0.7,
    },
    {
      url: `${siteUrl}/government`,
      lastModified: now,
      changeFrequency: 'weekly',
      priority: 0.8,
    },
    {
      url: `${siteUrl}/government/dashboard`,
      lastModified: now,
      changeFrequency: 'weekly',
      priority: 0.75,
    },
    {
      url: `${siteUrl}/knesset`,
      lastModified: now,
      changeFrequency: 'weekly',
      priority: 0.8,
    },
    {
      url: `${siteUrl}/knesset/committees`,
      lastModified: now,
      changeFrequency: 'daily',
      priority: 0.75,
    },
    {
      url: `${siteUrl}/about`,
      lastModified: now,
      changeFrequency: 'yearly',
      priority: 0.4,
    },
    {
      url: `${siteUrl}/terms`,
      lastModified: now,
      changeFrequency: 'yearly',
      priority: 0.3,
    },
  ]

  const client = createServerSupabaseClient()
  if (client) {
    const { data } = await client
      .from('election_parties')
      .select('id')
      .eq('party_status', 'confirmed')

    for (const party of data ?? []) {
      entries.push({
        url: `${siteUrl}/elections/${party.id}`,
        lastModified: now,
        changeFrequency: 'weekly',
        priority: 0.7,
      })
    }

    const indexPages = await listIndexPages().catch((e) => {
      console.error('[sitemap] could not list the index pages', e)
      return []
    })
    for (const { id } of indexPages) {
      entries.push({
        url: `${siteUrl}${indexPageHref(id)}`,
        lastModified: now,
        changeFrequency: 'monthly',
        priority: 0.7,
      })
    }

    const officeIds = new Set<number>()
    for (let from = 0; ; from += 1000) {
      const { data: appointments, error } = await client
        .from('minister_appointments')
        .select('office_id')
        .not('office_id', 'is', null)
        .range(from, from + 999)
      if (error) break
      for (const row of appointments ?? []) {
        if (typeof row.office_id === 'number') officeIds.add(row.office_id)
      }
      if (!appointments || appointments.length < 1000) break
    }

    for (const officeId of officeIds) {
      entries.push({
        url: `${siteUrl}/government/${officeId}`,
        lastModified: now,
        changeFrequency: 'weekly',
        priority: 0.6,
      })
    }
  }

  return entries
}
