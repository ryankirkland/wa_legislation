import type { MetadataRoute } from 'next'
import { getDataClient } from '@/lib/data-client'

export default function sitemap(): MetadataRoute.Sitemap {
  const baseUrl = process.env.NEXT_PUBLIC_SITE_URL ?? 'http://localhost:3000'
  const client = getDataClient()
  const biennia = client.listBiennia()
  const latestBiennium = biennia[0]

  const staticRoutes: MetadataRoute.Sitemap = [
    { url: `${baseUrl}/`, changeFrequency: 'daily', priority: 1.0 },
    { url: `${baseUrl}/bills`, changeFrequency: 'daily', priority: 0.9 },
    { url: `${baseUrl}/feeds/governor`, changeFrequency: 'daily', priority: 0.8 },
    { url: `${baseUrl}/feeds/introduced`, changeFrequency: 'daily', priority: 0.8 },
    { url: `${baseUrl}/legislators`, changeFrequency: 'weekly', priority: 0.7 },
    { url: `${baseUrl}/committees`, changeFrequency: 'weekly', priority: 0.7 },
  ]

  if (!latestBiennium) return staticRoutes

  // Keep sitemap generation cheap for now during migration; expand once Supabase is live.
  const recentBills = client.billList({ biennium: latestBiennium, limit: 500, offset: 0 })
  const billRoutes: MetadataRoute.Sitemap = recentBills.map((b) => ({
    url: `${baseUrl}/bills/${encodeURIComponent(b.biennium)}/${b.bill_number}`,
    changeFrequency: 'daily',
    priority: 0.8,
  }))

  return [...staticRoutes, ...billRoutes]
}
