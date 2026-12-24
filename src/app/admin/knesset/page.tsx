import type { Metadata } from 'next'
import { KnessetDataEditor } from '@/components/admin/knesset/KnessetDataEditor'

export const metadata: Metadata = {
  title: 'נתוני הכנסת — ניהול',
  robots: { index: false, follow: false },
}

export default function Page() {
  return <KnessetDataEditor />
}
