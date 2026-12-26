import type { Metadata } from 'next'
import { NotFoundPage } from '@/views/NotFoundPage'

export const metadata: Metadata = {
  title: 'העמוד לא נמצא',
  robots: { index: false },
}

export default function NotFound() {
  return <NotFoundPage />
}
