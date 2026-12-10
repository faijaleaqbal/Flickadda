export const SITE_NAME = 'FlickAdda';

const env = (value: string | undefined): string => value?.trim() ?? '';

/** Public contact address. Never invent a fallback address. */
export const CONTACT_EMAIL = env(process.env.NEXT_PUBLIC_CONTACT_EMAIL);

/** Server-side destination for the contact form (webhook or form service). */
export const CONTACT_FORM_ENDPOINT = env(process.env.CONTACT_FORM_ENDPOINT);

/** True when at least one monitored contact channel exists. */
export const CONTACT_CONFIGURED = Boolean(CONTACT_EMAIL || CONTACT_FORM_ENDPOINT);
