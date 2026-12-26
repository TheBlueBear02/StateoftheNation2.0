import type { Metadata } from 'next'
import { SocialCalendar } from '@/components/admin/social/SocialCalendar'

export const metadata: Metadata = {
  title: 'רשתות חברתיות — ניהול',
  robots: { index: false, follow: false },
}

export default function Page() {
  return <SocialCalendar />
}
