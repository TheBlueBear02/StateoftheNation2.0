'use client'

/** Shows what broke instead of a blank page when an admin page throws. */
export default function AdminError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div className="adm-alert" role="alert" style={{ marginTop: 24 }}>
      <p style={{ margin: '0 0 8px', fontWeight: 700 }}>העמוד נתקע בשגיאה</p>
      <p style={{ margin: '0 0 12px', direction: 'ltr', textAlign: 'left', fontFamily: 'monospace', fontSize: 13 }}>
        {error.message || 'Unknown error'}
        {error.digest ? ` (${error.digest})` : ''}
      </p>
      <button type="button" className="adm-btn" onClick={reset}>
        לנסות שוב
      </button>
    </div>
  )
}
