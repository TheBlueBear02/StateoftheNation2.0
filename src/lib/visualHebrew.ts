/**
 * The image renderer behind `next/og` draws every text left to right. These turn Hebrew text into
 * the order it should be seen in, word by word; the caller lays the words out from right to left.
 */

const RUN_RE = /[A-Za-z]+(?:[A-Za-z0-9]*)|[-+\u2212]?\d+(?:[.,:]\d+)*%?|[^A-Za-z\d]/g
const MIRROR: Record<string, string> = { '(': ')', ')': '(', '[': ']', ']': '[' }

/** One word as seen on the screen: Hebrew letters reversed, numbers and Latin words kept. */
export function visualWord(raw: string): string {
  // Direction marks (formatNumber puts one before a minus) are drawn as symbols, and not needed here.
  const word = raw.replace(/[\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, '')
  if (!/[\u0590-\u05ff]/.test(word) && !/[()[\]]/.test(word)) {
    // A number with punctuation after it: "2025." is seen with the dot on the left.
    const tail = /^(.*?[\dA-Za-z%])([.,:;!?]+)$/.exec(word)
    return tail ? [...tail[2]!].reverse().join('') + tail[1] : word
  }
  return (word.match(RUN_RE) ?? [])
    .reverse()
    .map((run) => MIRROR[run] ?? run)
    .join('')
}

export function visualWords(text: string): string[] {
  return text.trim().split(/\s+/).filter(Boolean).map(visualWord)
}
