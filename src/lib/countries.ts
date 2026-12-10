const COUNTRY_BY_LANGUAGE: Record<string, string> = {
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
};

/** Only languages with a clear primary production country get a country code. */
export function countryForLanguage(language: string | undefined): string | undefined {
  if (!language) return undefined;
  return COUNTRY_BY_LANGUAGE[language.toLowerCase()];
}

export const COUNTRY_LABELS: Record<string, string> = {
  IN: 'India',
  JP: 'Japan',
  KR: 'South Korea',
  DE: 'Germany',
  FR: 'France',
  IT: 'Italy',
  BR: 'Brazil',
  CN: 'China',
  RU: 'Russia',
};

export function countryLabel(code: string): string {
  return COUNTRY_LABELS[code.toUpperCase()] ?? code.toUpperCase();
}
