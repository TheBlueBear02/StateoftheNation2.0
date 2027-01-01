'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useState, type FormEvent, type ReactNode } from 'react'
import { usePipelineSession } from '../../lib/usePipelineSession'
import './admin.css'

const ADMIN_NAV = [
  { label: 'צינורות נתונים', href: '/admin/pipelines' },
  { label: 'נתוני הכנסת', href: '/admin/knesset' },
  { label: 'רשתות חברתיות', href: '/admin/social' },
  { label: 'תיעוד', href: '/piplines/docs' },
  { label: 'לאתר', href: '/' },
] as const

type AdminSession = ReturnType<typeof usePipelineSession>

/** The one login for every /admin page, /piplines and the /edit pages. The server sets a cookie. */
function AdminLogin({ session }: { session: AdminSession }) {
  const { phase, configError, error, setError, pending, login } = session
  const [password, setPassword] = useState('')

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (pending) return
    if (await login(password)) setPassword('')
  }

  if (phase === 'missing') {
    return (
      <p className="adm-alert" role="alert">
        {configError ?? 'חסר PIPELINE_EDIT_SECRET בשרת'}
      </p>
    )
  }
  if (phase === 'checking') return <p className="adm-empty">טוען…</p>

  return (
    <form className="adm-gate" onSubmit={submit}>
      <h1>ניהול האתר</h1>
      <p>הזינו את סיסמת הניהול. כניסה אחת פותחת את כל עמודי הניהול.</p>
      <label htmlFor="adm-pass">סיסמה</label>
      <input
        id="adm-pass"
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
        <p className="adm-gate__err" role="alert">
          {error}
        </p>
      ) : null}
      <button type="submit" className="adm-btn adm-btn--blue" disabled={pending}>
        {pending ? 'בודק…' : 'כניסה'}
      </button>
    </form>
  )
}

/** Frame for every /admin page. Before login it shows only the password form, without the navbar. */
export function AdminShell({ children }: { children: ReactNode }) {
  const pathname = usePathname() ?? ''
  const session = usePipelineSession()
  const unlocked = session.phase === 'unlocked'
  return (
    <div className="adm" dir="rtl">
      <div className="adm-topbar" aria-hidden="true" />
      {unlocked ? (
        <header className="adm-header">
          <div className="adm-wrap adm-nav">
            <Link className="adm-logo" href="/" aria-label="מצב האומה">
              <img src="/header-logo%203.svg" alt="מצב האומה" width={104} height={34} />
            </Link>
            <ul className="adm-menu">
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
            <span className="adm-badge">ניהול</span>
          </div>
        </header>
      ) : null}
      <main className="adm-wrap adm-main">
        {unlocked ? children : <AdminLogin session={session} />}
      </main>
    </div>
  )
}
