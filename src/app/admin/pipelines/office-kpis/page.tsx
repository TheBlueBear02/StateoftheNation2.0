import type { Metadata } from 'next'
import { OfficeKpisDashboard } from '@/components/admin/officeKpis/OfficeKpisDashboard'

export const metadata: Metadata = {
  title: 'מדדי משרדים — ניהול',
  robots: { index: false, follow: false },
}

export default function Page() {
  return <OfficeKpisDashboard />
}
