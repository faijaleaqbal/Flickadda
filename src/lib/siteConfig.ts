export const SITE_NAME = 'MovieDekho';
export const SITE_DOMAIN = 'moviedekh.me';
export const SITE_CONTACT_DOMAIN = 'moviedekh.me';
export const SITE_TAGLINE = 'film, series, sab yahin.';
export const SITE_DESCRIPTION = `${SITE_NAME} — ${SITE_TAGLINE} Browse movies and web series, search the catalogue, and pick up Continue Watching where you left off.`;
export const DEFAULT_SOCIAL_IMAGE = '/assets/brand/moviedekho-og.png';

export function getContactEmail(source: Record<string, string | undefined> = process.env): string | null {
  const email = source.CONTACT_EMAIL?.trim() || '';
  return /^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9.-]+\.[a-z]{2,}$/i.test(email) ? email : null;
}


export function warnIfContactEmailMissing(source: Record<string, string | undefined> = process.env): void {
  if (source.NODE_ENV === 'production' && !getContactEmail(source)) {
    console.error('[MovieDekho] CONTACT_EMAIL is missing or invalid. Set it in /etc/moviedekho/app.env and restart moviedekho.service to enable all contact links.');
  }
}

export function warnIfDataDirMissing(source: Record<string, string | undefined> = process.env): void {
  if (source.NODE_ENV === 'production' && !source.MOVIDEKHO_DATA_DIR) {
    console.warn('[MovieDekho] MOVIDEKHO_DATA_DIR is not set; accounts will be stored in ./.account-data. When migrating an existing deployment, point this at the existing account directory before restarting.');
  }
}
