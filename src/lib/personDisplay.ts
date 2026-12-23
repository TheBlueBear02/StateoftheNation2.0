/** Small display helpers for people and factions: avatar initials and colors. */

/** Two-letter avatar fallback: first + last name initial, or the first two letters. */
export function getInitials(fullName: string): string {
  const parts = fullName.trim().split(/\s+/).filter(Boolean)

  if (parts.length === 0) {
    return '?'
  }

  if (parts.length === 1) {
    return parts[0].slice(0, 2)
  }

  return `${parts[0][0] ?? ''}${parts[parts.length - 1][0] ?? ''}`
}

/** Translucent version of a `#rrggbb` or `hsl(...)` color; grey for anything else. */
export function tintColor(hex: string, alpha = 0.2): string {
  const normalized = hex.replace('#', '')

  if (normalized.length === 6) {
    const red = Number.parseInt(normalized.slice(0, 2), 16)
    const green = Number.parseInt(normalized.slice(2, 4), 16)
    const blue = Number.parseInt(normalized.slice(4, 6), 16)

    return `rgba(${red}, ${green}, ${blue}, ${alpha})`
  }

  const hslMatch = hex.match(/^hsl\((\d+),\s*([\d.]+)%,\s*([\d.]+)%\)$/)

  if (hslMatch) {
    const [, hue, saturation, lightness] = hslMatch
    return `hsla(${hue}, ${saturation}%, ${lightness}%, ${alpha})`
  }

  return `rgba(180, 180, 180, ${alpha})`
}

function hashString(value: string): number {
  let hash = 0

  for (let index = 0; index < value.length; index += 1) {
    hash = Math.imul(31, hash) + value.charCodeAt(index)
    hash = Math.imul(hash ^ (hash >>> 16), 0x45d9f3b)
    hash = hash ^ (hash >>> 16)
  }

  return Math.abs(hash)
}

/** Stable generated color, so a faction without a stored color keeps the same one. */
function factionColorFromId(
  factionId: number | null,
  factionName?: string | null,
): string {
  if (factionId !== null) {
    let hash = factionId
    hash = Math.imul(hash ^ (hash >>> 16), 0x45d9f3b)
    hash = Math.imul(hash ^ (hash >>> 16), 0x45d9f3b)
    hash = hash ^ (hash >>> 16)
    const hue = Math.abs(hash) % 360

    return `hsl(${hue}, 55%, 45%)`
  }

  if (factionName?.trim()) {
    const hue = hashString(factionName.trim()) % 360
    return `hsl(${hue}, 55%, 45%)`
  }

  return '#c8c8c8'
}

/** The faction's stored color when it has one, otherwise a stable generated color. */
export function resolveFactionColor(
  factionId: number | null,
  color: string | null | undefined,
  factionName?: string | null,
): string {
  const dbColor = color?.trim()

  if (dbColor) {
    return dbColor
  }

  return factionColorFromId(factionId, factionName)
}
