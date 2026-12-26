'use client'

import { useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { clearSocialSecret, readSocialSecret, storeSocialSecret, verifySocialSecret } from './socialApi'

/**
 * Second, server-checked password for /admin/social: scheduling a post here is the command to
 * publish it on the public account, so the browser-only admin password is not enough.
 */
export function SocialGate({ children }: { children: ReactNode }) {
  const [phase, setPhase] = useState<'checking' | 'locked' | 'unlocked'>('checking')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [pending, setPending] = useState(false)

  useEffect(() => {
    const existing = readSocialSecret()
    if (!existing) {
      setPhase('locked')
      return
    }
    let cancelled = false
    void verifySocialSecret(existing).then((result) => {
      if (cancelled) return
      if (result.ok) {
        setPhase('unlocked')
        return
      }
      clearSocialSecret()
      setPhase('locked')
      if (result.status !== 401) setError(result.error)
    })
    return () => {
      cancelled = true
    }
  }, [])

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (pending) return
    setPending(true)
    const result = await verifySocialSecret(password)
    setPending(false)
    if (!result.ok) {
      setError(result.status === 401 ? 'סיסמה שגויה' : result.error)
      return
    }
    storeSocialSecret(password)
    setPassword('')
    setError(null)
    setPhase('unlocked')
  }

  if (phase === 'checking') return <p className="ad-empty">בודק גישה…</p>
  if (phase === 'unlocked') return <>{children}</>

  return (
    <form className="ad-gate" onSubmit={submit}>
      <h1>רשתות חברתיות</h1>
      <p>תזמון פוסט כאן הוא הוראה לפרסם אותו, ולכן הסיסמה נבדקת בשרת.</p>
      <label htmlFor="ad-social-pass">סיסמה</label>
      <input
        id="ad-social-pass"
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
      <button type="submit" className="ad-btn ad-btn--blue" disabled={pending}>
        {pending ? 'בודק…' : 'כניסה'}
      </button>
    </form>
  )
}
