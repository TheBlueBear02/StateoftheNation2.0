/**
 * Routes still in the classic (pre-redesign) look. The new-design pages must not
 * link to them: elections are out of scope until the next election, and the rest
 * are owner-only edit and pipeline tools.
 */
const LEGACY_PREFIXES = [
  '/elections',
  '/piplines',
  '/knesset/edit',
  '/government/dashboard/edit',
] as const

/** True for an internal href that leads to a page still in the classic design. */
export function isLegacyDesignHref(href: string): boolean {
  const path = href.split(/[?#]/, 1)[0] ?? ''
  return LEGACY_PREFIXES.some(
    (prefix) => path === prefix || path.startsWith(`${prefix}/`),
  )
}
