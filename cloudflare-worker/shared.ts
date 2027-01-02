/** Rough brake against scripts, per data centre. A whole plane or school behind one address still fits. */
const hits = new Map<string, number>();
let hitsWindow = 0;
export function tooMany(ip: string, most = 90): boolean {
  const minute = Math.floor(Date.now() / 60_000);
  if (minute !== hitsWindow) {
    hitsWindow = minute;
    hits.clear();
  }
  const n = (hits.get(ip) || 0) + 1;
  hits.set(ip, n);
  return n > most;
}

export async function sha256Hex(input: string): Promise<string> {
  const bytes = new TextEncoder().encode(input);
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export function sanitizeName(raw: unknown, most = 14): string {
  if (typeof raw !== 'string') return 'Player';
  // Strip control characters and collapse whitespace
  const cleaned = raw
    .replace(/[\u0000-\u001F\u007F-\u009F<>]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, most);
  return cleaned.length > 0 ? cleaned : 'Player';
}

export function sanitizeCountry(raw: unknown, cfCountry: unknown): string {
  if (typeof raw === 'string') {
    const up = raw.trim().toUpperCase();
    if (/^[A-Z]{2}$/.test(up) && up !== 'UN' && up !== 'XX') return up;
  }
  if (typeof cfCountry === 'string') {
    const up = cfCountry.trim().toUpperCase();
    if (/^[A-Z]{2}$/.test(up) && up !== 'XX' && up !== 'T1') return up;
  }
  return 'UN';
}

/** One home has one IPv4 address, or one /64 of IPv6 */
export function homeOf(ip: string): string {
  if (!ip.includes(':')) return ip;
  const g = ip.split('::')[0].split(':');
  return [0, 1, 2, 3].map((i) => parseInt(g[i] || '0', 16).toString(16)).join(':');
}
