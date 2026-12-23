'use client'

import { useEffect, useState, type FormEvent, type ReactNode } from 'react'
import {
  clearKnessetEditSecret,
  readKnessetEditSecret,
  storeKnessetEditSecret,
  verifyKnessetEditSecret,
} from '../../../lib/knessetEditSession'

/**
 * Knesset saves are checked on the server against KNESSET_EDIT_SECRET, so the
 * admin password alone is not enough. Same session key as /knesset/edit:
 * unlocking one unlocks the other.
 */
export function KnessetServerGate({ children }: { children: ReactNode }) {
  const [phase, setPhase] = useState<'checking' | 'locked' | 'unlocked'>('checking')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [pending, setPending] = useState(false)

  useEffect(() => {
    const existing = readKnessetEditSecret()
    if (!existing) {
      setPhase('locked')
      return
    }
    let cancelled = false
    void verifyKnessetEditSecret(existing).then((result) => {
      if (cancelled) return
      if (result.ok) {
        setPhase('unlocked')
        return
      }
      clearKnessetEditSecret()
      setPhase('locked')
      if (result.status === 503) setError(result.error)
    })
    return () => {
      cancelled = true
    }
  }, [])

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (pending) return
    setPending(true)
    const result = await verifyKnessetEditSecret(password)
    setPending(false)
    if (!result.ok) {
      setError(result.status === 401 ? 'סיסמה שגויה' : result.error)
      return
    }
    storeKnessetEditSecret(password)
    setPassword('')
    setError(null)
    setPhase('unlocked')
  }

  if (phase === 'checking') return <p className="ad-empty">בודק גישה…</p>
  if (phase === 'unlocked') return <>{children}</>

  return (
    <form className="ad-gate" onSubmit={submit}>
      <h1>עריכת נתוני הכנסת</h1>
      <p>שמירה בטבלאות הכנסת נבדקת בשרת. הזינו את סיסמת העריכה של הכנסת.</p>
      <label htmlFor="ad-kn-pass">סיסמה</label>
      <input
        id="ad-kn-pass"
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
