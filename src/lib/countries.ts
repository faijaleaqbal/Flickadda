import type { MediaItem } from '../types/nextmax';

const COUNTRY_BY_LANGUAGE: Record<string, string> = {
  en: 'US',
  es: 'ES',
  hi: 'IN',
  ta: 'IN',
  te: 'IN',
  ml: 'IN',
  kn: 'IN',
  bn: 'IN',
  mr: 'IN',
  pa: 'IN',
  ja: 'JP',
  ko: 'KR',
  de: 'DE',
  fr: 'FR',
  it: 'IT',
  pt: 'BR',
  zh: 'CN',
  ru: 'RU',
  nl: 'NL',
  af: 'ZA',
  yo: 'NG',
  ig: 'NG',
  ha: 'NG',
  // Languages whose primary production country is unambiguous. Only used when a
  // record has no explicit production country of its own.
  el: 'GR',
  fi: 'FI',
  hu: 'HU',
  is: 'IS',
  ms: 'MY',
  ro: 'RO',
  th: 'TH',
  ur: 'PK',
  sv: 'SE',
  da: 'DK',
  nb: 'NO',
  no: 'NO',
  pl: 'PL',
  tr: 'TR',
  vi: 'VN',
  id: 'ID',
  uk: 'UA',
  cs: 'CZ',
  sk: 'SK',
  hr: 'HR',
  sr: 'RS',
  bg: 'BG',
  sl: 'SI',
  lt: 'LT',
  lv: 'LV',
  et: 'EE',
  ca: 'ES',
  eu: 'ES',
  gl: 'ES',
  fa: 'IR',
  he: 'IL',
  ka: 'GE',
  hy: 'AM',
  az: 'AZ',
  kk: 'KZ',
  uz: 'UZ',
  mn: 'MN',
  ne: 'NP',
  si: 'LK',
  my: 'MM',
  km: 'KH',
  lo: 'LA',
  ps: 'AF',
  so: 'SO',
  sw: 'TZ',
  zu: 'ZA',
  am: 'ET',
  fil: 'PH',
  tl: 'PH',
};

/**
 * Verified production-country overrides for catalogue titles whose country of
 * origin differs from their primary language default (e.g. British or
 * Australian English-language titles, Mexican Spanish-language titles).
 */
export const COUNTRY_OVERRIDES_BY_KEY: Record<string, string> = {
  // TMDB publishes both US and UK credits. Use the same primary market for Inception on every surface.
  'movie:27205': 'US',
  // United Kingdom — Movies
  'movie:62': 'GB',
  'movie:348': 'GB',
  'movie:694': 'GB',
  'movie:1124': 'GB',
  'movie:1368337': 'GB',
  // United Kingdom — TV Shows
  'tv:291': 'GB',
  'tv:1871': 'GB',
  'tv:19885': 'GB',
  'tv:42009': 'GB',
  'tv:42213': 'GB',
  'tv:57243': 'GB',
  'tv:60574': 'GB',
  'tv:60679': 'GB',
  'tv:65494': 'GB',
  'tv:72655': 'GB',
  'tv:87108': 'GB',
  'tv:90766': 'GB',
  'tv:94192': 'GB',
  'tv:95480': 'GB',
  'tv:126114': 'GB',
  'tv:210885': 'GB',
  'tv:224148': 'GB',
  'tv:247718': 'GB',
  'tv:249810': 'GB',
  // Other non-default production countries
  'movie:76341': 'AU',
  'movie:1384402': 'MX',
  'tv:267119': 'MX',
  'tv:2180': 'NL',
  'tv:41046': 'ZA',
};

export function normalizeCountryCode(code: string | undefined): string {
  const upper = (code ?? '').trim().toUpperCase();
  if (upper === 'UK') return 'GB';
  return upper;
}

/** Only languages with a clear primary production country get a country code. */
export function countryForLanguage(language: string | undefined): string | undefined {
  if (!language) return undefined;
  return COUNTRY_BY_LANGUAGE[language.toLowerCase()];
}

/** Resolves a catalogue item's production country code (e.g. US, GB, IN). */
export function countryForItem(
  item: Pick<MediaItem, 'id' | 'type' | 'country' | 'originalLanguage'>
): string | undefined {
  const override = COUNTRY_OVERRIDES_BY_KEY[`${item.type}:${item.id}`];
  if (override) return override;
  const explicit = normalizeCountryCode(item.country);
  if (explicit) return explicit;
  return countryForLanguage(item.originalLanguage);
}

const regionNames = new Intl.DisplayNames(['en'], { type: 'region', fallback: 'none' });
export const COUNTRY_LABELS: Record<string, string> = {
  SU: 'Soviet Union',
  XC: 'Czechoslovakia',
  YU: 'Yugoslavia',
  XI: 'East Germany',
  US: 'United States',
  GB: 'United Kingdom',
  UK: 'United Kingdom',
  IN: 'India',
  JP: 'Japan',
  KR: 'South Korea',
  DE: 'Germany',
  FR: 'France',
  IT: 'Italy',
  BR: 'Brazil',
  CN: 'China',
  RU: 'Russia',
  ES: 'Spain',
  MX: 'Mexico',
  AU: 'Australia',
  NZ: 'New Zealand',
  CA: 'Canada',
  IE: 'Ireland',
  NL: 'Netherlands',
  BE: 'Belgium',
  LU: 'Luxembourg',
  CH: 'Switzerland',
  AT: 'Austria',
  SE: 'Sweden',
  NO: 'Norway',
  DK: 'Denmark',
  FI: 'Finland',
  IS: 'Iceland',
  PL: 'Poland',
  CZ: 'Czechia',
  SK: 'Slovakia',
  HU: 'Hungary',
  RO: 'Romania',
  BG: 'Bulgaria',
  GR: 'Greece',
  HR: 'Croatia',
  RS: 'Serbia',
  SI: 'Slovenia',
  LT: 'Lithuania',
  LV: 'Latvia',
  EE: 'Estonia',
  UA: 'Ukraine',
  TR: 'Türkiye',
  IL: 'Israel',
  AE: 'United Arab Emirates',
  SA: 'Saudi Arabia',
  EG: 'Egypt',
  MA: 'Morocco',
  ZA: 'South Africa',
  NG: 'Nigeria',
  GH: 'Ghana',
  KE: 'Kenya',
  PK: 'Pakistan',
  BD: 'Bangladesh',
  LK: 'Sri Lanka',
  NP: 'Nepal',
  TH: 'Thailand',
  VN: 'Vietnam',
  ID: 'Indonesia',
  MY: 'Malaysia',
  SG: 'Singapore',
  PH: 'Philippines',
  HK: 'Hong Kong',
  TW: 'Taiwan',
  AR: 'Argentina',
  CL: 'Chile',
  CO: 'Colombia',
  PE: 'Peru',
  VE: 'Venezuela',
  UY: 'Uruguay',
  PT: 'Portugal',
  MT: 'Malta',
  CY: 'Cyprus',
  QA: 'Qatar',
};

export function countryLabel(code: string): string {
  const normalized = normalizeCountryCode(code);
  if (!/^[A-Z]{2}$/.test(normalized)) return normalized;
  return COUNTRY_LABELS[normalized] ?? regionNames.of(normalized) ?? normalized;
}

export function formatCountryOptionLabel(code: string, count?: number): string {
  const label = countryLabel(code);
  if (typeof count === 'number' && Number.isFinite(count) && count >= 0) {
    return `${label} (${count})`;
  }
  return label;
}
