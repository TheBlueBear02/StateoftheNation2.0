/**
 * Red Flags checklist for Layer 3 posts (Notion: "Layer 3 – Publishing the data").
 * Runs in the admin editor on every keystroke and on the server before a post is scheduled.
 * Errors block scheduling; warnings are shown but do not block.
 */

export type SocialPlatform = 'x' | 'instagram' | 'facebook'

export type RedFlagIssue = {
  code: 'empty' | 'dash' | 'too_long' | 'no_source' | 'no_link' | 'unknown_number' | 'quote_not_found' | 'wrong_title'
  severity: 'error' | 'warning'
  message: string
}

export type RedFlagResult = {
  ok: boolean
  issues: RedFlagIssue[]
  /** Length as the platform counts it (X: every link counts as 23). */
  length: number
  limit: number
}

export const PLATFORM_LIMITS: Record<SocialPlatform, number> = {
  x: 280,
  instagram: 2200,
  facebook: 63206,
}

export const SITE_HOST = 'stateofthenation.co.il'

const X_LINK_LENGTH = 23
const URL_RE = /https?:\/\/[^\s]+/g
/** Hyphen, maqaf, non-breaking hyphen, figure dash, en dash, em dash, minus sign. */
const DASH_RE = /[-\u05be\u2010\u2011\u2012\u2013\u2014\u2015\u2212]/
const NUMBER_RE = /\d+(?:[.,]\d+)*/g

/** Drops the "מקור:" lines, the one place a dash may appear. */
function withoutSourceLines(text: string): string {
  return text
    .split('\n')
    .filter((line) => !/^\s*מקור\s*:/.test(line))
    .join('\n')
}

function withoutUrls(text: string): string {
  return text.replace(URL_RE, ' ')
}

/** Post length the way the platform counts it. X counts each link as 23 characters. */
export function platformLength(text: string, platform: SocialPlatform): number {
  const chars = [...text]
  if (platform !== 'x') return chars.length
  const urls = text.match(URL_RE) ?? []
  const urlChars = urls.reduce((sum, url) => sum + [...url].length, 0)
  return chars.length - urlChars + urls.length * X_LINK_LENGTH
}

function normalizeNumber(token: string): string {
  return token.replace(/,/g, '')
}

/** The numbers in a text as the number check compares them (70%, 68,000 → 70, 68000). */
export function numbersIn(text: string): string[] {
  return [...new Set((text.match(NUMBER_RE) ?? []).map(normalizeNumber))]
}

/** What the drafter checked in the AI text of a committee draft, kept in its facts under `ai`. */
export type AiChecks = {
  quotes?: QuoteCheck[]
  /** Numbers of the post text that appear in the session's full transcript. */
  verifiedNumbers?: string[]
  /** People the image headline calls ח"כ who are not on the session's MK attendance list. */
  notMks?: string[]
}

/**
 * What an AI wrote for a draft, kept in its facts under `ai` (committee posts): not source data, so
 * its numbers are never taken as known, and its quote check is reported here.
 */
export type QuoteCheck = {
  quote: string
  /** found: word for word, said by the named speaker; other_speaker: said, by someone else. */
  status: 'found' | 'not_found' | 'other_speaker'
  /** Who said it in the transcript, when found. */
  speaker: string | null
  /** When not found: the transcript sentence closest to it, and who said it. */
  closest?: { speaker: string; text: string } | null
}

/** Every number that appears anywhere in the facts JSON (keys excluded, and the AI text under `ai`). */
function numbersInFacts(facts: unknown): Set<string> {
  const found = new Set<string>()
  const visit = (value: unknown, top = false) => {
    if (value == null) return
    if (typeof value === 'number' && Number.isFinite(value)) {
      found.add(String(value))
      found.add(String(Math.abs(value)))
      return
    }
    if (typeof value === 'string') {
      for (const token of value.match(NUMBER_RE) ?? []) {
        found.add(normalizeNumber(token))
        // Dates like 2026-11-30 are matched part by part, so 30.11.2026 can still be checked.
        for (const part of token.split(/[.,]/)) found.add(String(Number(part)))
      }
      return
    }
    if (Array.isArray(value)) {
      value.forEach((v) => visit(v))
      return
    }
    if (typeof value === 'object') {
      for (const [key, inner] of Object.entries(value as Record<string, unknown>)) {
        if (!(top && key === 'ai')) visit(inner)
      }
    }
  }
  visit(facts, true)
  return found
}

function numberIsKnown(token: string, known: Set<string>): boolean {
  const plain = normalizeNumber(token)
  if (known.has(plain) || known.has(String(Number(plain)))) return true
  // A date (30.11.2026) is fine when each of its parts is in the facts.
  const parts = token.split('.')
  return parts.length === 3 && parts.every((p) => known.has(String(Number(p))))
}

export function checkRedFlags(
  text: string,
  options: { platform: SocialPlatform; facts?: unknown },
): RedFlagResult {
  const { platform, facts } = options
  const limit = PLATFORM_LIMITS[platform]
  const length = platformLength(text, platform)
  const issues: RedFlagIssue[] = []
  const trimmed = text.trim()

  if (!trimmed) {
    issues.push({ code: 'empty', severity: 'error', message: 'הפוסט ריק' })
    return { ok: false, issues, length, limit }
  }

  // Links are left out: a URL that has a hyphen cannot be written without it.
  const prose = withoutUrls(text)
  // The source line names the source as it is written (e.g. migdal-webpages.energy-apps.org),
  // so dashes are allowed there and only there.
  const dash = withoutSourceLines(prose).match(DASH_RE)
  if (dash) {
    issues.push({
      code: 'dash',
      severity: 'error',
      message: `יש מקף בטקסט ("${dash[0]}"). כתבו בלי מקפים, עם פסיק או נקודה במקומם`,
    })
  }

  if (length > limit) {
    issues.push({
      code: 'too_long',
      severity: 'error',
      message: `ארוך מדי: ${length} תווים מתוך ${limit}`,
    })
  }

  if (!/מקור\s*:/.test(text)) {
    issues.push({ code: 'no_source', severity: 'error', message: 'חסרה שורת "מקור:"' })
  }

  if (!text.includes(SITE_HOST)) {
    issues.push({ code: 'no_link', severity: 'error', message: 'חסר קישור לאתר מצב האומה' })
  }

  if (facts !== undefined && facts !== null) {
    const known = numbersInFacts(facts)
    // Committee posts: numbers the drafter found in the full transcript.
    for (const n of (facts as { ai?: AiChecks }).ai?.verifiedNumbers ?? []) known.add(n)
    const unknown = [...new Set(prose.match(NUMBER_RE) ?? [])].filter((t) => !numberIsKnown(t, known))
    if (unknown.length > 0) {
      issues.push({
        code: 'unknown_number',
        severity: 'warning',
        message: `מספרים שלא נמצאו בנתוני המקור: ${unknown.join(', ')}`,
      })
    }
  }

  // Quotes on the image that are not word for word in the protocol (committee posts).
  const ai = (facts as { ai?: AiChecks } | null | undefined)?.ai
  for (const name of ai?.notMks ?? []) {
    issues.push({
      code: 'wrong_title',
      severity: 'error',
      message: `בתמונה כתוב ח"כ ${name}, אבל ${name} לא ברשימת חברי הכנסת שנכחו בישיבה (אולי מוזמן/ת)`,
    })
  }
  const checks = ai?.quotes ?? []
  for (const check of checks) {
    if (check.status === 'found') continue
    issues.push({
      code: 'quote_not_found',
      severity: 'error',
      message:
        check.status === 'other_speaker'
          ? `הציטוט בתמונה נאמר בפרוטוקול על ידי ${check.speaker ?? 'דובר אחר'}, לא על ידי מי שמופיע בכותרת: "${check.quote}"`
          : `הציטוט בתמונה לא נמצא מילה במילה בפרוטוקול: "${check.quote}"` +
            (check.closest ? `. הכי קרוב בפרוטוקול, ${check.closest.speaker}: "${check.closest.text}"` : ''),
    })
  }

  return { ok: !issues.some((i) => i.severity === 'error'), issues, length, limit }
}
