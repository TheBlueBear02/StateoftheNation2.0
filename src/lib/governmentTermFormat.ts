export function formatGovernmentDate(value: string | null): string {
  if (!value) return 'לא ידוע'
  return new Intl.DateTimeFormat('he-IL', {
    day: 'numeric',
    month: 'numeric',
    year: 'numeric',
  }).format(new Date(value))
}
