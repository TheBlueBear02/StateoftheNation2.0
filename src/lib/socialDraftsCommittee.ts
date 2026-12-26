/**
 * "Knesset committee summary" drafts (post category: Knesset posts), made by hand only. The text is
 * the site's own AI summary of the session (the committee page's summary button) and the image
 * headline is written from it; the protocol data parsed here (attendance, agenda, votes, guests)
 * is what the Red Flags check the summary's numbers against.
 * Pure, so `node --test` can check it.
 */

import { KNESSET_COMMITTEE_SUMMARY } from '../content/socialPostTypes.ts'
import { buildCommitteeCardModel, keepNamesTogether, type CommitteeCardModel } from '../components/share/committeeCardModel.ts'
import { checkRedFlags, numbersIn, platformLength, PLATFORM_LIMITS, type QuoteCheck, type RedFlagResult } from './socialRedFlags.ts'

const SITE_ORIGIN = 'https://www.stateofthenation.co.il'

export type CommitteePart = { ordinal: number; speaker_header: string | null; body: string | null }

export type CommitteeSessionInput = {
  sessionId: number
  committeeId: number
  committeeName: string
  knessetNumber: number
  /** ISO start time; the protocol header's date wins when it has one. */
  startAt: string | null
  items: Array<{ name: string; itemTypeDesc: string | null; statusDesc: string | null; ordinal: number | null }>
  /** MKs present (protocol attendance). */
  attendees: Array<{ personId: number; fullName: string; imageUrl: string | null }>
  parts: CommitteePart[]
}

export type CommitteeVote = {
  favor: number
  against: number
  abstain: number
  passed: boolean
  revision: boolean
}

export type CommitteeFacts = {
  sessionId: number
  committeeId: number
  committee: string
  /** DD.MM.YYYY, from the protocol header. */
  date: string
  attendance: number
  topics: string[]
  /** Shared initiator of the bills, e.g. ח"כ אפרת רייטן מרום; null when none or several. */
  initiator: string | null
  purpose: 'first' | 'second_third' | 'discuss'
  votes: CommitteeVote[]
  chair: string | null
  ministers: string[]
  legalCounsel: string | null
  groups: string[]
  link: string
}

const HEBREW_MONTHS = ['ינואר', 'פברואר', 'מרץ', 'אפריל', 'מאי', 'יוני', 'יולי', 'אוגוסט', 'ספטמבר', 'אוקטובר', 'נובמבר', 'דצמבר']

/** Dashes out (Red Flags), bill codes like (פ/59/26) out, spaces tidied. */
export function cleanName(text: string): string {
  return text
    // Bill codes, in brackets or not, with or without spaces: "(פ/59/26)", "פ/ 48/26".
    .replace(/\s*\(\s*[פכמ]\s*\/\s*\d+\s*\/\s*\d+\s*\)/g, '')
    .replace(/(^|\s)[פכמ]\s*\/\s*\d+\s*\/\s*\d+(?=\s|$|[),.])/g, '$1')
    .replace(/,?\s*התש\S*\s*[\-–—]?\s*\d{4}/g, '')
    .replace(/\s*[\-–—]\s*/g, ' ')
    .replace(/\s{2,}/g, ' ')
    .replace(/\s+([),.:])/g, '$1')
    .trim()
}

/** "(30 בנובמבר 2026)" in the protocol header → 30.11.2026; else the start time in Israel. */
export function protocolDate(parts: CommitteePart[], startAt: string | null): string {
  // The session's start time from the database first. The protocol header also holds the
  // committee's name, which may itself carry a date ("טבח 7 באוקטובר 2023").
  if (startAt) {
    const d = new Date(startAt)
    if (!Number.isNaN(d.getTime())) {
      const p = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Jerusalem', day: '2-digit', month: '2-digit', year: 'numeric' }).formatToParts(d)
      const get = (t: string) => p.find((x) => x.type === t)?.value ?? ''
      return `${get('day')}.${get('month')}.${get('year')}`
    }
  }
  // Else the header's session date, the one in brackets: "(30 בנובמבר 2026)".
  const header = parts.find((p) => p.ordinal === 0)?.body ?? ''
  const m = new RegExp(`\\((?:[^()]*?\\s)?(\\d{1,2})\\s+ב(${HEBREW_MONTHS.join('|')})\\s+(\\d{4})\\)`).exec(header)
  if (!m) return ''
  return `${m[1]!.padStart(2, '0')}.${String(HEBREW_MONTHS.indexOf(m[2]!) + 1).padStart(2, '0')}.${m[3]}`
}

const count = (text: string | undefined) => (!text || /אין/.test(text) ? 0 : Number(/\d+/.exec(text)?.[0] ?? 0))

/**
 * Vote blocks as the protocol prints them: a line "הצבעה", then "בעד – 9", "נגד – 8",
 * "נמנעים – אין" and the outcome ("אושרה", "הרוויזיה לא נתקבלה"...).
 */
export function parseVotes(parts: CommitteePart[]): CommitteeVote[] {
  const votes: CommitteeVote[] = []
  for (const part of parts) {
    const lines = (part.body ?? '').split('\n').map((l) => l.trim())
    for (let i = 0; i < lines.length; i++) {
      if (lines[i] !== 'הצבעה') continue
      const block = lines.slice(i + 1, i + 8)
      const favor = block.find((l) => /^בעד/.test(l))
      const against = block.find((l) => /^נגד/.test(l))
      if (!favor || !against) continue
      const abstain = block.find((l) => /^נמנע/.test(l))
      const outcome = block.find((l) => /אושר|נתקבל|התקבל|נדח|נפל/.test(l) && !/^(בעד|נגד|נמנע)/.test(l)) ?? ''
      const revision = /ר[ו]?ויזי|רביזי/.test([favor, outcome, lines[i - 1] ?? ''].join(' '))
      const negative = /לא\s+(נתקבל|התקבל|אושר)|נדח|נפל/.test(outcome)
      const f = count(favor)
      const a = count(against)
      votes.push({
        favor: f,
        against: a,
        abstain: count(abstain),
        passed: outcome ? /אושר|נתקבל|התקבל/.test(outcome) && !negative : f > a,
        revision,
      })
    }
  }
  return votes
}

const partBody = (parts: CommitteePart[], header: RegExp) =>
  parts.find((p) => header.test((p.speaker_header ?? '').trim()))?.body ?? ''

/** The chair from the attendance list: "גלעד קריב – היו"ר". */
export function chairName(parts: CommitteePart[]): string | null {
  const line = partBody(parts, /^נכחו/)
    .split('\n')
    .find((l) => /[–-]\s*היו["״]ר/.test(l))
  // The line may start with its group label: "חברי הוועדה: גלעד קריב – היו"ר".
  return line ? cleanName(line.replace(/[–-]\s*היו["״]ר.*/, '').replace(/^[^:]*:\s*/, '')) : null
}

/**
 * Invited guests: ministers by their title ("שר החוץ ושר הפנים גדעון סער"), and groups that came
 * with two or more people ("משפחות שכולות"). The list alternates name, "–", role.
 */
export function invitees(parts: CommitteePart[]): { ministers: string[]; groups: string[] } {
  const lines = partBody(parts, /^מוזמנים/)
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)
  const ministers: string[] = []
  const roles = new Map<string, number>()
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]!
    if (line === '–' || line === '-') continue
    const hasRole = lines[i + 1] === '–' || lines[i + 1] === '-'
    if (hasRole) {
      const role = cleanName(lines[i + 2] ?? '')
      if (role) roles.set(role, (roles.get(role) ?? 0) + 1)
      i += 2
      continue
    }
    if (/^(ה?שר|ה?שרת|סגן ה?שר|סגנית ה?שר)\s/.test(line)) ministers.push(cleanName(line))
  }
  const groups = [...roles.entries()].filter(([, n]) => n >= 2).sort((a, b) => b[1] - a[1]).map(([role]) => role)
  return { ministers, groups }
}

/** The bills' shared initiator from the agenda: "..., של ח"כ אפרת רייטן מרום". */
export function sharedInitiator(parts: CommitteePart[]): string | null {
  const agenda = partBody(parts, /^סדר היום/)
  const names = new Set<string>()
  for (const m of agenda.matchAll(/של\s+(ח["״]כ\s+[^\n,()]+)/g)) names.add(cleanName(m[1]!))
  return names.size === 1 ? [...names][0]! : null
}

export function committeeFacts(input: CommitteeSessionInput): CommitteeFacts {
  const items = [...input.items].sort((a, b) => (a.ordinal ?? 0) - (b.ordinal ?? 0))
  const bills = items.filter((i) => /הצעת חוק/.test(i.itemTypeDesc ?? ''))
  const statuses = new Set(bills.map((b) => b.statusDesc ?? ''))
  const purpose: CommitteeFacts['purpose'] =
    bills.length > 0 && bills.length === items.length && statuses.size === 1
      ? /ראשונה/.test([...statuses][0]!)
        ? 'first'
        : /שנייה|שלישית/.test([...statuses][0]!)
          ? 'second_third'
          : 'discuss'
      : 'discuss'
  const topics = items.map((i) => {
    const name = cleanName(i.name)
    // Bills read as "הצעת חוק ...", other items as they are.
    return /הצעת חוק/.test(i.itemTypeDesc ?? '') && !/^הצעת/.test(name) ? `הצעת ${name}` : name
  })
  const { ministers, groups } = invitees(input.parts)
  const counsel = partBody(input.parts, /^ייעוץ משפטי/).split('\n').map((l) => l.trim()).find(Boolean)
  const params = new URLSearchParams({
    knesset: String(input.knessetNumber),
    committee: String(input.committeeId),
    session: String(input.sessionId),
  })
  return {
    sessionId: input.sessionId,
    committeeId: input.committeeId,
    committee: cleanName(input.committeeName),
    date: protocolDate(input.parts, input.startAt),
    attendance: input.attendees.length,
    topics,
    initiator: purpose === 'discuss' ? null : sharedInitiator(input.parts),
    purpose,
    votes: parseVotes(input.parts),
    chair: chairName(input.parts),
    ministers,
    legalCounsel: counsel ? cleanName(counsel) : null,
    groups,
    link: `${SITE_ORIGIN}/knesset/committees?${params}`,
  }
}

/**
 * The site's AI summary made fit for a post: its opening "בישיבה זו" names the committee, and
 * dashes become commas or spaces (Red Flags: no dashes in post text); "ב-2025" reads "ב2025".
 */
export function postSummary(summary: string, committee: string): string {
  return summary
    .trim()
    .replace(/\s*\n+\s*/g, ' ')
    .replace(/^בישיבה זו/, `בישיבת ${committee}`)
    .replace(/\s+[-\u05be\u2010-\u2015\u2212]+\s+/g, ', ')
    .replace(/([\u0590-\u05ff])[-\u05be\u2010-\u2015]+(\d)/g, '$1$2')
    .replace(/(\S)[-\u05be\u2010-\u2015]+(\S)/g, '$1 $2')
    .replace(/[-\u05be\u2010-\u2015\u2212]/g, ' ')
    .replace(/ {2,}/g, ' ')
}

function footer(facts: CommitteeFacts): string {
  return `מקור: פרוטוקול הכנסת (${facts.date})\nלפרוטוקול המלא ולנוכחות סביב שולחן הוועדה: ${facts.link}`
}

/** Characters left for the post text on X once the source and link lines are in (X counts a link as 23). */
export function postTextLimit(facts: CommitteeFacts): number {
  return PLATFORM_LIMITS.x - platformLength(footer(facts), 'x') - 2
}

/** The text within `limit`: whole sentences while they fit, else whole words and "…". */
export function fitText(text: string, limit: number): string {
  if (platformLength(text, 'x') <= limit) return text
  let out = ''
  for (const sentence of text.split(/(?<=[.!?])\s+/)) {
    const next = out ? `${out} ${sentence}` : sentence
    if (platformLength(next, 'x') > limit) break
    out = next
  }
  if (out) return out
  for (const word of text.split(/\s+/)) {
    const next = out ? `${out} ${word}` : word
    if (platformLength(`${next}…`, 'x') > limit) break
    out = next
  }
  return `${out.replace(/[,،:;]$/, '')}…`
}

/**
 * The short post text (or, when the model gave none, the summary), cut to fit X, then the source
 * and the link to the session on the site.
 */
export function committeeBody(facts: CommitteeFacts, text: string): string {
  const clean = postSummary(text, facts.committee)
  // A sentence ends with a period, also when the model left it out.
  const ended = /[.!?…"״]$/.test(clean) ? clean : `${clean}.`
  return `${fitText(ended, postTextLimit(facts))}\n\n${footer(facts)}`
}

/**
 * The image headline as the model wrote it: one line, no dashes, no final period, and outer quotes
 * only dropped when they wrap the whole of it (a quote inside, or ח"כ, stays).
 */
export function cleanHeadline(text: string): string {
  let line = text
    .split('\n')[0]!
    // "כ-68,000" reads "כ68,000", as in the post text; other dashes become spaces.
    .replace(/(^|[\s"״“(])([בהוכלמש])[-\u05be\u2010-\u2015]+(?=\d)/g, '$1$2')
    .replace(/[-\u05be\u2010-\u2015\u2212]+/g, ' ')
    .replace(/ {2,}/g, ' ')
    .trim()
    .replace(/\.(?=["״]?$)/, '')
  const wrapped = /^["״“](.*)["״”]$/.exec(line)
  if (wrapped && !/["״“”]/.test(wrapped[1]!.replace(/[א-ת]["״][א-ת]/g, ''))) line = wrapped[1]!.trim()
  return line
}

export type CommitteeDraftInsert = {
  post_type: string
  platform: 'x'
  status: 'draft'
  title: string
  body: string
  facts: CommitteeFacts & {
    ai: { summary: string; headline: string; quotes: QuoteCheck[]; notMks: string[]; verifiedNumbers: string[] }
  }
  visual: { template: 'committee'; session: number; format: 'x'; card: CommitteeCardModel }
  red_flags: RedFlagResult
  source_update_id: null
  scheduled_at: string
  created_by: 'manual'
  dedupe_key: string
}

/**
 * The quotes in a headline: text between quote marks. A quote mark between two Hebrew letters is
 * an abbreviation (ח"כ, צה"ל), not a quote.
 */
export function headlineQuotes(headline: string): string[] {
  const masked = headline.replace(/([א-ת])["״]([א-ת])/g, '$1\u0001$2')
  return [...masked.matchAll(/["״“”]([^"״“”]+)["״“”]/g)]
    .map((m) => m[1]!.replace(/\u0001/g, '"').trim())
    .filter(Boolean)
}

/** Text as compared for quotes: no niqqud, punctuation, quote marks, dashes or thousands commas. */
function comparable(text: string): string {
  return text
    .replace(/[\u0591-\u05c7]/g, '')
    // "מ-60" in the protocol reads "מ60" in a headline: a prefix letter joins its number.
    .replace(/(^|[^\u05d0-\u05ea])([בהוכלמש])[-\u05be\u2010-\u2015]+(?=\d)/g, '$1$2')
    .replace(/(\d),(?=\d)/g, '$1')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
}

/** A transcript speaker without party, chair title or role: "שר החוץ גדעון סער" → its last two words too. */
function speakerKeys(header: string): string[] {
  const name = header.replace(/\(.*?\)/g, '').replace(/^היו["״]ר\s+/, '').trim()
  const words = name.split(/\s+/)
  return [name, words.slice(-2).join(' ')].filter((k) => k.split(' ').length >= 2).map(comparable)
}

/** A speaker's run of consecutive parts, as one text. */
function speakerRuns(parts: CommitteePart[]): Array<{ speaker: string; text: string }> {
  const runs: Array<{ speaker: string; text: string }> = []
  for (const part of [...parts].sort((a, b) => a.ordinal - b.ordinal)) {
    const speaker = (part.speaker_header ?? '').trim()
    const last = runs[runs.length - 1]
    if (last && last.speaker === speaker) last.text += `\n${part.body ?? ''}`
    else runs.push({ speaker, text: part.body ?? '' })
  }
  return runs
}

/** The headline outside its quotes, where the speakers are named. */
function namedPart(headline: string, quotes: string[]): string {
  let outside = headline
  for (const q of quotes) outside = outside.split(q).join(' ')
  return ` ${comparable(outside)} `
}

const isNamed = (speaker: string, named: string) => speakerKeys(speaker).some((k) => named.includes(` ${k} `))

/**
 * The transcript's sentences closest to a quote, as said: by the speaker the headline names when
 * that speaker spoke, else by anyone. Closest = most of the quote's words. For the headline retry,
 * and to show in the red flag what was really said.
 */
export function closestSentences(
  headline: string,
  quote: string,
  parts: CommitteePart[],
  max = 25,
): Array<{ speaker: string; text: string }> {
  const named = namedPart(headline, headlineQuotes(headline))
  const sentences = speakerRuns(parts)
    .filter((r) => r.speaker && !/^(סדר היום|נכחו|חברי הכנסת|מוזמנים|ייעוץ משפטי|מנהל|רישום|קריאה|קריאות)/.test(r.speaker))
    .flatMap((r) =>
      r.text
        .split(/(?<=[.?!])\s+|\n+/)
        .map((t) => t.trim())
        .filter((t) => t.split(/\s+/).length >= 4 && t.split(/\s+/).length <= 45)
        .map((text) => ({ speaker: r.speaker, text })),
    )
  const byNamed = sentences.filter((s) => isNamed(s.speaker, named))
  const pool = byNamed.length > 0 ? byNamed : sentences
  const words = new Set(comparable(quote).split(' '))
  const score = (t: string) => {
    const own = new Set(comparable(t).split(' '))
    let shared = 0
    for (const w of words) if (own.has(w)) shared++
    return shared / Math.max(words.size, 1)
  }
  return pool
    .map((s) => ({ ...s, score: score(s.text) }))
    .sort((a, b) => b.score - a.score)
    .slice(0, max)
    .map(({ speaker, text }) => ({ speaker, text }))
}

/**
 * Each headline quote looked up word for word in the whole transcript (a speaker's consecutive
 * parts read as one, "…" splits a quote), and the speaker who said it matched to a name in the
 * headline outside the quotes. A quote not found carries the closest sentence that was said.
 */
export function checkHeadlineQuotes(headline: string, parts: CommitteePart[]): QuoteCheck[] {
  const quotes = headlineQuotes(headline)
  if (quotes.length === 0) return []
  const said = speakerRuns(parts).map((r) => ({ speaker: r.speaker, text: ` ${comparable(r.text)} ` }))
  const named = namedPart(headline, quotes)
  return quotes.map((quote) => {
    const pieces = quote.split(/…|\.{3}/).map(comparable).filter(Boolean)
    const where = said.filter((r) => pieces.every((p) => r.text.includes(` ${p} `)))
    if (where.length === 0) {
      return { quote, status: 'not_found' as const, speaker: null, closest: closestSentences(headline, quote, parts, 1)[0] ?? null }
    }
    const byNamed = where.find((r) => isNamed(r.speaker, named))
    if (byNamed) return { quote, status: 'found' as const, speaker: byNamed.speaker }
    return { quote, status: 'other_speaker' as const, speaker: where[0]!.speaker || null }
  })
}

/**
 * People a headline calls ח"כ who are not on the session's MK attendance list: the words after
 * each ח"כ must start with an attendee's name. Nothing to check without an attendance list.
 */
export function notMksInHeadline(headline: string, attendees: Array<{ fullName: string }>): string[] {
  if (attendees.length === 0) return []
  const names = attendees.map((a) => comparable(a.fullName))
  const out: string[] = []
  for (const m of headline.matchAll(/ח["״]כ\s+([^:"״“”,]+)/g)) {
    const after = comparable(m[1]!)
    if (!names.some((n) => after === n || after.startsWith(`${n} `))) out.push(m[1]!.trim().split(/\s+/).slice(0, 3).join(' '))
  }
  return out
}

/** Numbers of the post text that the session's transcript also has (70% → 70). */
export function numbersInTranscript(text: string, parts: CommitteePart[]): string[] {
  const said = new Set(numbersIn(parts.map((p) => `${p.speaker_header ?? ''} ${p.body ?? ''}`).join('\n')))
  return numbersIn(text).filter((n) => said.has(n))
}

/**
 * Everyone named in the session, for keeping names whole on the card: the attendance list, and the
 * transcript's speakers without their party ("טלי גוטליב (עוצמה יהודית...)") or the chair's title,
 * plus each speaker's last two words, so "שר החוץ גדעון סער" also keeps "גדעון סער".
 */
export function sessionNames(input: Pick<CommitteeSessionInput, 'attendees' | 'parts'>): string[] {
  const names = input.attendees.map((a) => a.fullName)
  for (const part of input.parts) {
    const header = (part.speaker_header ?? '').replace(/\(.*?\)/g, '').replace(/^היו["״]ר\s+/, '').trim()
    const words = header.split(/\s+/)
    if (words.length < 2 || words.length > 5) continue
    names.push(header, words.slice(-2).join(' '))
  }
  return names
}

/**
 * What the AI wrote for the session: the site's summary (kept in the facts), the short post text
 * and the image headline (both may be empty when that call failed), and the room photo.
 */
export type CommitteeSummaryText = { summary: string; post: string; headline: string; background: string | null }

/** A committee session draft, made by hand from the admin; on today in the calendar. */
export function committeeDraft(
  input: CommitteeSessionInput,
  { now, summary, post, headline, background }: { now: number } & CommitteeSummaryText,
): CommitteeDraftInsert {
  const facts = committeeFacts(input)
  const body = committeeBody(facts, post.trim() || summary)
  const title = cleanHeadline(headline) || facts.topics[0] || facts.committee
  // The AI text sits under `ai`: not source data for the number check, and the quote check rides
  // with it, so the flag stays after the text is edited.
  const draftFacts = {
    ...facts,
    ai: {
      summary,
      headline: title,
      quotes: checkHeadlineQuotes(title, input.parts),
      notMks: notMksInHeadline(title, input.attendees),
      verifiedNumbers: numbersInTranscript(body, input.parts),
    },
  }
  return {
    post_type: KNESSET_COMMITTEE_SUMMARY.key,
    platform: 'x',
    status: 'draft',
    title: `${facts.committee}, ${facts.date}`,
    body,
    facts: draftFacts,
    visual: {
      template: 'committee',
      session: input.sessionId,
      format: 'x',
      card: buildCommitteeCardModel({
        committee: facts.committee,
        date: facts.date,
        headline: keepNamesTogether(title, sessionNames(input)),
        background,
      }),
    },
    // Numbers are checked against the protocol: attendance, votes and the full transcript. A number
    // the AI wrote that the protocol does not have is flagged for Amir to check.
    red_flags: checkRedFlags(body, { platform: 'x', facts: draftFacts }),
    source_update_id: null,
    scheduled_at: new Date(now).toISOString(),
    created_by: 'manual',
    dedupe_key: `${KNESSET_COMMITTEE_SUMMARY.key}:${input.sessionId}:x:manual:${now}`,
  }
}

/**
 * A committee draft with a new image headline, written by Amir: the card shows it, and the quote
 * and title checks run again against the session's transcript and attendance.
 */
export function retitleCommitteeDraft(
  facts: CommitteeDraftInsert['facts'],
  card: CommitteeCardModel,
  headline: string,
  session: Pick<CommitteeSessionInput, 'attendees' | 'parts'>,
): { facts: CommitteeDraftInsert['facts']; card: CommitteeCardModel } {
  const title = cleanHeadline(headline)
  return {
    facts: {
      ...facts,
      ai: {
        ...facts.ai,
        headline: title,
        quotes: checkHeadlineQuotes(title, session.parts),
        notMks: notMksInHeadline(title, session.attendees),
      },
    },
    card: { ...card, headline: keepNamesTogether(title, sessionNames(session)) },
  }
}
