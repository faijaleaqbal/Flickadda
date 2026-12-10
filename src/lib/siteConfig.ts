export const SITE_NAME = 'FlickAdda';

const env = (value: string | undefined): string => value?.trim() ?? '';

/** Public contact address. Never invent a fallback address. */
export const CONTACT_EMAIL = env(process.env.NEXT_PUBLIC_CONTACT_EMAIL);

/** Optional server-side destination for the contact form (webhook or form service). */
export const CONTACT_FORM_ENDPOINT =
  env(process.env.CONTACT_FORM_ENDPOINT) || env(process.env.NEXT_PUBLIC_CONTACT_FORM_ENDPOINT);

export const DMCA_CONTACT_EMAIL =
  env(process.env.NEXT_PUBLIC_DMCA_CONTACT_EMAIL) || CONTACT_EMAIL;

export const PRIVACY_CONTACT_EMAIL =
  env(process.env.NEXT_PUBLIC_PRIVACY_CONTACT_EMAIL) || CONTACT_EMAIL;

export const CONTACT_CHANNEL_CONFIGURED =
  Boolean(CONTACT_EMAIL || CONTACT_FORM_ENDPOINT);
