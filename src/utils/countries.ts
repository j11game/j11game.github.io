/**
 * Tiny shared country list + zero-network country guess (timezone / locale)
 * used by every "type your name" surface of the Global Planet Leaderboard.
 */
export const COUNTRY_OPTIONS: Array<{ code: string; labelAr: string; labelEn: string }> = [
  { code: 'AUTO', labelAr: 'تلقائي 🌍', labelEn: 'Auto 🌍' },
  { code: 'KW', labelAr: '🇰🇼 الكويت', labelEn: '🇰🇼 Kuwait' },
  { code: 'SA', labelAr: '🇸🇦 السعودية', labelEn: '🇸🇦 Saudi Arabia' },
  { code: 'AE', labelAr: '🇦🇪 الإمارات', labelEn: '🇦🇪 UAE' },
  { code: 'QA', labelAr: '🇶🇦 قطر', labelEn: '🇶🇦 Qatar' },
  { code: 'BH', labelAr: '🇧🇭 البحرين', labelEn: '🇧🇭 Bahrain' },
  { code: 'OM', labelAr: '🇴🇲 عُمان', labelEn: '🇴🇲 Oman' },
  { code: 'EG', labelAr: '🇪🇬 مصر', labelEn: '🇪🇬 Egypt' },
  { code: 'JO', labelAr: '🇯🇴 الأردن', labelEn: '🇯🇴 Jordan' },
  { code: 'LB', labelAr: '🇱🇧 لبنان', labelEn: '🇱🇧 Lebanon' },
  { code: 'SY', labelAr: '🇸🇾 سوريا', labelEn: '🇸🇾 Syria' },
  { code: 'PS', labelAr: '🇵🇸 فلسطين', labelEn: '🇵🇸 Palestine' },
  { code: 'IQ', labelAr: '🇮🇶 العراق', labelEn: '🇮🇶 Iraq' },
  { code: 'YE', labelAr: '🇾🇪 اليمن', labelEn: '🇾🇪 Yemen' },
  { code: 'MA', labelAr: '🇲🇦 المغرب', labelEn: '🇲🇦 Morocco' },
  { code: 'DZ', labelAr: '🇩🇿 الجزائر', labelEn: '🇩🇿 Algeria' },
  { code: 'TN', labelAr: '🇹🇳 تونس', labelEn: '🇹🇳 Tunisia' },
  { code: 'SD', labelAr: '🇸🇩 السودان', labelEn: '🇸🇩 Sudan' },
  { code: 'TR', labelAr: '🇹🇷 تركيا', labelEn: '🇹🇷 Turkey' },
  { code: 'DE', labelAr: '🇩🇪 ألمانيا', labelEn: '🇩🇪 Germany' },
  { code: 'GB', labelAr: '🇬🇧 بريطانيا', labelEn: '🇬🇧 UK' },
  { code: 'FR', labelAr: '🇫🇷 فرنسا', labelEn: '🇫🇷 France' },
  { code: 'US', labelAr: '🇺🇸 أمريكا', labelEn: '🇺🇸 USA' },
  { code: 'JP', labelAr: '🇯🇵 اليابان', labelEn: '🇯🇵 Japan' },
];

const TZ_TO_COUNTRY: Record<string, string> = {
  'Asia/Kuwait': 'KW', 'Asia/Riyadh': 'SA', 'Asia/Dubai': 'AE', 'Asia/Qatar': 'QA',
  'Asia/Bahrain': 'BH', 'Asia/Muscat': 'OM', 'Africa/Cairo': 'EG', 'Asia/Amman': 'JO',
  'Asia/Beirut': 'LB', 'Asia/Damascus': 'SY', 'Asia/Gaza': 'PS', 'Asia/Hebron': 'PS',
  'Asia/Baghdad': 'IQ', 'Asia/Aden': 'YE', 'Africa/Casablanca': 'MA', 'Africa/Algiers': 'DZ',
  'Africa/Tunis': 'TN', 'Africa/Khartoum': 'SD', 'Europe/Istanbul': 'TR', 'Europe/Berlin': 'DE',
  'Europe/London': 'GB', 'Europe/Paris': 'FR', 'Asia/Tokyo': 'JP',
};

const KNOWN = new Set(COUNTRY_OPTIONS.map((c) => c.code));

/** Best-effort offline guess of the player's country (no network, no permissions). */
export function guessCountry(): string {
  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || '';
    if (TZ_TO_COUNTRY[tz]) return TZ_TO_COUNTRY[tz];
    if (tz.startsWith('America/')) return 'US';
  } catch {
    // ignore
  }
  try {
    const langs = typeof navigator !== 'undefined' ? navigator.languages || [navigator.language] : [];
    for (const l of langs) {
      const region = (l.split('-')[1] || '').toUpperCase();
      if (region && KNOWN.has(region)) return region;
    }
  } catch {
    // ignore
  }
  return 'AUTO';
}

const NICK_AR_A = ['صقر', 'نمر', 'برق', 'نجم', 'أسد', 'ذئب', 'فارس', 'شبح', 'نسر', 'إعصار'];
const NICK_AR_B = ['الليل', 'الصحراء', 'الكوكب', 'الذهبي', 'الأزرق', 'الخليج', 'النار', 'الريح', 'السريع', 'الهادئ'];
const NICK_EN_A = ['Swift', 'Neon', 'Shadow', 'Turbo', 'Pixel', 'Storm', 'Cosmic', 'Golden', 'Silent', 'Rapid'];
const NICK_EN_B = ['Falcon', 'Tiger', 'Wolf', 'Comet', 'Knight', 'Ghost', 'Eagle', 'Viper', 'Rider', 'Fox'];

/** Fun random nickname suggestion (≤ 14 chars). */
export function randomNickname(ar: boolean): string {
  const pick = <T,>(arr: T[]) => arr[Math.floor(Math.random() * arr.length)];
  const nick = ar ? `${pick(NICK_AR_A)} ${pick(NICK_AR_B)}` : `${pick(NICK_EN_A)}${pick(NICK_EN_B)}`;
  return nick.slice(0, 14);
}
