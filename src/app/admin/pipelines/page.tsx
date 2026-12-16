import type { Metadata } from 'next'
import { PipelinesOverview } from '@/components/admin/PipelinesOverview'

export const metadata: Metadata = {
  title: 'צינורות נתונים — ניהול',
  robots: { index: false, follow: false },
}

export default function Page() {
  return <PipelinesOverview />
}
