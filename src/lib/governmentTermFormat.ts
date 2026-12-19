export function formatGovernmentDate(value: string | null): string {
  if (!value) return 'לא ידוע'
  return new Intl.DateTimeFormat('he-IL', {
    day: 'numeric',
    month: 'numeric',
    year: 'numeric',
  }).format(new Date(value))
}

/** Single line legacy (pyramid): end–start with en-dash. */
export function formatGovernmentPeriod(
  startDate: string | null,
  endDate: string | null,
): string {
  return `${endDate ? formatGovernmentDate(endDate) : 'היום'}–${formatGovernmentDate(startDate)}`
}