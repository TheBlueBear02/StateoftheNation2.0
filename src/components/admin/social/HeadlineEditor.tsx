'use client'

import { useState } from 'react'
import type { QuoteCheck } from '@/lib/socialRedFlags'

/** A transcript speaker as the headline names them: without the party in brackets. */
function speakerName(header: string): string {
  return header.replace(/\s*\(.*?\)/g, '').trim()
}

/**
 * The image headline of a committee draft, editable. When its quote was not found in the
 * protocol, the closest sentence that was really said is shown, with a button that puts it in the
 * field as a quote. Saving checks the quote again on the server and redraws the image.
 */
export function HeadlineEditor({
  headline,
  quotes,
  busy,
  onSave,
}: {
  headline: string
  quotes: QuoteCheck[]
  busy: boolean
  onSave: (headline: string) => void
}) {
  const [value, setValue] = useState(headline)
  const failed = quotes.filter((q) => q.status !== 'found')
  const closest = failed.map((q) => q.closest).find(Boolean) ?? null
  const changed = value.trim() !== headline.trim()

  return (
    <div className="sc-form sc-headline">
      <label>
        <span>כותרת על התמונה</span>
        <textarea rows={3} value={value} disabled={busy} onChange={(e) => setValue(e.target.value)} />
      </label>
      {closest ? (
        <div className="sc-headline__said">
          <p>
            <strong>נאמר בפרוטוקול, {speakerName(closest.speaker)}:</strong> &quot;{closest.text}&quot;
          </p>
          <button
            type="button"
            className="adm-btn adm-btn--quiet"
            disabled={busy}
            onClick={() => setValue(`${speakerName(closest.speaker)}: "${closest.text}"`)}
          >
            החלפה בציטוט מהפרוטוקול
          </button>
          <p className="sc-note">
            אחרי ההחלפה אפשר לקצר את הציטוט מההתחלה או מהסוף, או להשמיט אמצע עם &quot;…&quot;, ולהוסיף לפני השם
            תואר (ח&quot;כ, השר) או נושא מחוץ למירכאות. מילים בתוך המירכאות חייבות להישאר כפי שנאמרו.
          </p>
        </div>
      ) : null}
      <div className="sc-actions">
        <button
          type="button"
          className="adm-btn"
          disabled={busy || !changed || !value.trim()}
          onClick={() => onSave(value.trim())}
        >
          {busy ? 'שומר…' : 'שמירת הכותרת ויצירת התמונה מחדש'}
        </button>
      </div>
    </div>
  )
}
