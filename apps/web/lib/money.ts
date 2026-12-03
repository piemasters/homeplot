/** A price typed by a person: "650k", "£650,000", "0.65m", "650000". A number under 1,000 with no k or m is taken as thousands, so
 * "650" means £650,000 (nobody is searching for a £650 home). Null if it isn't a price. */
export function parseMoney(text: string): number | null {
  const cleaned = text.trim().toLowerCase().replace(/[£,\s]/g, '');
  const match = cleaned.match(/^(\d+(?:\.\d+)?)(k|m)?$/);
  if (!match) return null;
  const typed = Number(match[1]);
  const value = typed * (match[2] === 'm' ? 1_000_000 : match[2] === 'k' || (!match[2] && typed < 1000) ? 1000 : 1);
  return value > 0 && value <= 100_000_000 ? Math.round(value) : null;
}

const short = (n: number) => (n >= 1_000_000 ? `£${+(n / 1_000_000).toFixed(2)}m` : n >= 1000 ? `£${+(n / 1000).toFixed(1)}k` : `£${n}`);

/** "£650k to £700k", "up to £700k", "from £650k". */
export function rangeText(min?: number, max?: number): string {
  if (min !== undefined && max !== undefined) return `${short(min)} to ${short(max)}`;
  if (max !== undefined) return `up to ${short(max)}`;
  if (min !== undefined) return `from ${short(min)}`;
  return 'any price';
}
