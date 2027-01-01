'use client'

import { useState, type FormEvent, type ReactNode } from 'react'
import { usePipelineSession } from '../../lib/usePipelineSession'

type PipelineUnlockGateProps = {
  children: ReactNode
  /** Optional class on the missing-secret alert panel */
  panelClassName?: string
  /** Optional class on the password form card */
  gateClassName?: string
  onUnlock?: () => void
}

export function PipelineUnlockGate({
  children,
  panelClassName = 'election-edit-page__panel',
  gateClassName = 'election-edit-page__gate party-detail-card',
  onUnlock,
}: PipelineUnlockGateProps) {
  const { phase, configError, error, setError, pending, login } = usePipelineSession()
  const [password, setPassword] = useState('')

  async function handleUnlock(event: FormEvent) {
    event.preventDefault()
    if (pending) return
    if (await login(password)) {
      setPassword('')
      onUnlock?.()
    }
  }

  if (phase === 'missing') {
    return (
      <p className={panelClassName} role="alert">
        {configError ?? 'חסר PIPELINE_EDIT_SECRET בשרת'} — הוסיפו את המשתנה
        והפעילו מחדש את השרת.
      </p>
    )
  }

  if (phase === 'checking') {
    return <p className={panelClassName}>בודק גישה…</p>
  }

  if (phase !== 'unlocked') {
    return (
      <form className={gateClassName} onSubmit={handleUnlock}>
        <div className="party-detail-card__header">
          <p className="party-detail-card__eyebrow">גישה</p>
          <h2 className="party-detail-card__title">הזינו סיסמה</h2>
        </div>
        <label className="candidate-edit-card__field">
          <span>סיסמה</span>
          <input
            type="password"
            value={password}
            onChange={(event) => {
              setPassword(event.target.value)
              setError(null)
            }}
            autoComplete="current-password"
            required
          />
        </label>
        {error ? (
          <p
            className="candidate-edit-card__status candidate-edit-card__status--error"
            role="alert"
          >
            {error}
          </p>
        ) : null}
        <button type="submit" className="candidate-edit-card__save" disabled={pending}>
          {pending ? 'בודק…' : 'כניסה'}
        </button>
      </form>
    )
  }

  return <>{children}</>
}
