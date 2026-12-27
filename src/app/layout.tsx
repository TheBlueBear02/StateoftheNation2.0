import localFont from 'next/font/local'
import type { Metadata, Viewport } from 'next'
import { Analytics } from '@vercel/analytics/next'
import { QueryProvider } from '@/components/QueryProvider'
import {
  getDefaultOgImageUrl,
  getFacebookAppId,
  getSiteUrl,
} from '@/lib/runtimeEnv'
import '@/index.css'
import '@/App.css'

// Heebo is self-hosted (variable font, Hebrew + Latin, SIL OFL: ./fonts/Heebo-OFL.txt).
// next/font/google made Vercel builds fail now and then when the Google font fetch broke.
const heebo = localFont({
  src: './fonts/Heebo-Variable.woff2',
  weight: '100 900',
  style: 'normal',
  display: 'swap',
  variable: '--font-heebo',
  fallback: ['system-ui', 'sans-serif'],
})

const siteUrl = getSiteUrl()
const facebookAppId = getFacebookAppId()
const ogImageUrl = getDefaultOgImageUrl()

const defaultOgImage = {
  url: ogImageUrl,
  secureUrl: ogImageUrl,
  width: 1200,
  height: 630,
  type: 'image/png' as const,
  alt: 'מצב האומה | State of the Nation IL',
}

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
}

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: {
    default: 'מצב האומה | State of the Nation IL',
    template: '%s | מצב האומה',
  },
  description:
    'הבית של המידע הפוליטי בישראל: כל הנתונים על מצב המדינה במקום אחד: תפקוד חברי הכנסת ושרי הממשלה, מדדי משרדי ממשלה, סיכומי ישיבות בוועדות הכנסת ועוד.',
  icons: {
    icon: [{ url: '/site_icon.png', type: 'image/png' }],
    apple: '/site_icon.png',
  },
  openGraph: {
    type: 'website',
    locale: 'he_IL',
    siteName: 'מצב האומה',
    title: 'מצב האומה | State of the Nation IL',
    description:
      'הבית של המידע הפוליטי בישראל: כל הנתונים על מצב המדינה במקום אחד: תפקוד חברי הכנסת ושרי הממשלה, מדדי משרדי ממשלה, סיכומי ישיבות בוועדות הכנסת ועוד.',
    url: siteUrl,
    images: [defaultOgImage],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'מצב האומה | State of the Nation IL',
    description:
      'הבית של המידע הפוליטי בישראל. כל המידע הפוליטי של ישראל במקום אחד',
    images: [ogImageUrl],
  },
  ...(facebookAppId ? { facebook: { appId: facebookAppId } } : {}),
  alternates: {
    canonical: '/',
  },
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <html lang="he" dir="rtl" className={heebo.variable}>
      <body className={heebo.className}>
        <QueryProvider>{children}</QueryProvider>
        <Analytics />
      </body>
    </html>
  )
}
