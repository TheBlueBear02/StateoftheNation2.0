'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useEffect, useState, type FormEvent, type ReactNode } from 'react'
import {
  getPipelineSecretConfigured,
  isPipelineUnlockedInSession,
  PIPELINE_SECRET_MISSING_MESSAGE,
  setPipelineUnlockedInSession,
  verifyPipelinePassword,
} from '../../lib/pipelineAuth'
import './admin.css'

const ADMIN_NAV = [
  { label: 'צינורות נתונים', href: '/admin/pipelines' },
  { label: 'נתוני הכנסת', href: '/admin/knesset' },
  { label: 'רשתות חברתיות', href: '/admin/social' },
  { label: 'תיעוד', href: '/piplines/docs' },
  { label: 'לאתר', href: '/' },
] as const

/** Password gate shared with /piplines and the /edit pages (same session key). */
function AdminGate({ children }: { children: ReactNode }) {
  const configured = getPipelineSecretConfigured()
  const [checked, setChecked] = useState(false)
  const [unlocked, setUnlocked] = useState(false)
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    setUnlocked(isPipelineUnlockedInSession())
    setChecked(true)
  }, [])

  function submit(event: FormEvent) {
    event.preventDefault()
    if (!verifyPipelinePassword(password)) {
      setError('סיסמה שגויה')
      return
    }
    setPipelineUnlockedInSession()
    setUnlocked(true)
    setPassword('')
  }

  if (!configured) {
    return (
      <p className="ad-alert" role="alert">
        {PIPELINE_SECRET_MISSING_MESSAGE}
      </p>
    )
  }
  if (!checked) return <p className="ad-empty">טוען…</p>
  if (unlocked) return <>{children}</>

  return (
    <form className="ad-gate" onSubmit={submit}>
      <h1>ניהול האתר</h1>
      <p>הזינו את סיסמת הניהול כדי לראות את מצב צינורות הנתונים.</p>
      <label htmlFor="ad-pass">סיסמה</label>
      <input
        id="ad-pass"
        type="password"
        value={password}
        autoComplete="current-password"
        required
        onChange={(e) => {
          setPassword(e.target.value)
          setError(null)
        }}
      />
      {error ? (
        <p className="ad-gate__err" role="alert">
          {error}
        </p>
      ) : null}
      <button type="submit" className="ad-btn ad-btn--blue">
        כניסה
      </button>
    </form>
  )
}

/** Frame for every /admin page: top strip, admin navbar, password gate. */
export function AdminShell({ children }: { children: ReactNode }) {
  const pathname = usePathname() ?? ''
  return (
    <div className="ad" dir="rtl">
      <div className="ad-topbar" aria-hidden="true" />
      <header className="ad-header">
        <div className="ad-wrap ad-nav">
          <Link className="ad-logo" href="/" aria-label="מצב האומה">
            <img src="/header-logo%203.svg" alt="מצב האומה" width={104} height={34} />
          </Link>
          <ul className="ad-menu">
            {ADMIN_NAV.map((item) => (
              <li key={item.href}>
                <Link
                  href={item.href}
                  aria-current={
                    item.href !== '/' && pathname.startsWith(item.href) ? 'page' : undefined
                  }
                >
                  {item.label}
                </Link>
              </li>
            ))}
          </ul>
          <span className="ad-badge">ניהול</span>
        </div>
      </header>
      <main className="ad-wrap ad-main">
        <AdminGate>{children}</AdminGate>
      </main>
    </div>
  )
}
