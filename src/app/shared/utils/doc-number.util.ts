/**
 * BR-03: PO-{YYYY}-{0001}. Generated client-side from the highest existing number for the year
 * (server-side once the backend moves to Express).
 */
export function nextDocNumber(prefix: 'PO' | 'SO', existing: readonly string[], year = new Date().getFullYear()): string {
  const re = new RegExp(`^${prefix}-${year}-(\\d+)$`);
  const max = existing.reduce((m, n) => {
    const match = re.exec(n);
    return match ? Math.max(m, Number(match[1])) : m;
  }, 0);
  return `${prefix}-${year}-${String(max + 1).padStart(4, '0')}`;
}
