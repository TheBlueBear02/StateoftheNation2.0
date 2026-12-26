/**
 * The committee summary card, in the style of a news photo post: a photo of a committee room
 * across the whole card, darker toward the bottom, the committee and date as a white line, the
 * headline in white on the site's blue (at most three lines), and the white logo in the bottom
 * right corner. Portrait 4:5 (1080×1350): Instagram's tallest feed size, full height on Facebook
 * and in the X app (X on desktop may crop it). Pure: no React.
 */

export const COMMITTEE_CARD_SIZE = { width: 1080, height: 1350 } as const

/** Space between the card's sides and the text. */
export const COMMITTEE_SIDE = 36
/** The most headline lines on the card. */
export const COMMITTEE_MAX_LINES = 3
const HEADLINE_SIZES = [80, 74, 68, 62]
/**
 * Heebo Bold, measured from a drawn card: about 0.58 of its size per letter, spaces included. Used
 * only to pick the size; the browser does the wrapping.
 */
const CHAR_WIDTH = 0.58
const STRIP_PADDING = 36

/** Where the room photos live (under public/), picked by session so posts vary. */
export const COMMITTEE_BACKGROUND_DIR = 'social/committee-backgrounds'

export type CommitteeCardModel = {
  kind: 'committee'
  /** The white line above the headline: the committee name. */
  committee: string
  /** DD.MM.YYYY */
  date: string
  /** Written from the session summary. */
  headline: string
  /** A room photo under public/, or null for the plain dark background. */
  background: string | null
  source: string
}

export function isCommitteeCard(model: unknown): model is CommitteeCardModel {
  return Boolean(model && typeof model === 'object' && (model as { kind?: unknown }).kind === 'committee')
}

/** A committee name too long to share its row with the date (at 40px, about 43 letters a row). */
export function committeeOnTwoRows(committee: string): boolean {
  return committee.length > 30
}

/**
 * The committee name as the card shows it: a long name loses a closing bracketed nickname
 * ("... באוקטובר 2023 (טבח שמחת תורה)"), so two rows do not end inside a bracket.
 */
export function cardCommitteeName(committee: string): string {
  if (committee.length <= 60) return committee
  const short = committee.replace(/\s*\([^()]*\)\s*$/, '').trim()
  return short || committee
}

/** Characters per strip at a headline size, across the card's text width. */
export function headlineLineLength(size: number): number {
  return Math.floor((COMMITTEE_CARD_SIZE.width - 2 * COMMITTEE_SIDE - STRIP_PADDING) / (size * CHAR_WIDTH))
}

/**
 * The biggest headline size whose lines fit in three; at the smallest size a longer headline keeps
 * its first three lines, the last ending in "…".
 */
export function headlineLayout(headline: string): { size: number; lines: string[] } {
  for (const size of HEADLINE_SIZES) {
    const lines = headlineLines(headline, headlineLineLength(size))
    if (lines.length <= COMMITTEE_MAX_LINES) return { size, lines }
  }
  const size = HEADLINE_SIZES[HEADLINE_SIZES.length - 1]!
  const lines = headlineLines(headline, headlineLineLength(size)).slice(0, COMMITTEE_MAX_LINES)
  lines[lines.length - 1] = `${lines[lines.length - 1]}…`
  return { size, lines }
}

/**
 * The headline split into lines of about `max` characters, each drawn on its own blue strip as in
 * the example. Words are never cut.
 */
export function headlineLines(headline: string, max: number): string[] {
  const lines: string[] = []
  let line = ''
  // Split on plain spaces only: a name joined by no-break spaces (keepNamesTogether) stays whole.
  for (const word of headline.split(/ +/).filter(Boolean)) {
    if (line && line.length + 1 + word.length > max) {
      lines.push(line)
      line = word
    } else {
      line = line ? `${line} ${word}` : word
    }
  }
  if (line) lines.push(line)
  return lines
}

/**
 * The names in a headline joined by no-break spaces, so a line never breaks inside one
 * ("שירה עמיאל בן / אבא"). Longest names first, so a full name wins over its last two words.
 */
export function keepNamesTogether(headline: string, names: string[]): string {
  let out = headline
  const sorted = [...new Set(names.map((n) => n.trim()).filter((n) => n.includes(' ')))].sort((a, b) => b.length - a.length)
  for (const name of sorted) out = out.split(name).join(name.replace(/ /g, '\u00a0'))
  return out
}

/** One of the room photos for a session, the same one every time for that session. */
export function pickBackground(files: string[], sessionId: number): string | null {
  const photos = files.filter((f) => /\.(jpe?g|png|webp)$/i.test(f)).sort()
  if (photos.length === 0) return null
  return `/${COMMITTEE_BACKGROUND_DIR}/${photos[sessionId % photos.length]}`
}

export function buildCommitteeCardModel(input: {
  committee: string
  date: string
  headline: string
  background: string | null
}): CommitteeCardModel {
  return { kind: 'committee', ...input, source: 'פרוטוקול הכנסת' }
}
