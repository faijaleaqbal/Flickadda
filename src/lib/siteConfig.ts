export function getContactEmail(source: Record<string, string | undefined> = process.env): string | null {
  const email = source.CONTACT_EMAIL?.trim() || '';
  return /^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9.-]+\.[a-z]{2,}$/i.test(email) ? email : null;
}


export function warnIfContactEmailMissing(source: Record<string, string | undefined> = process.env): void {
  if (source.NODE_ENV === 'production' && !getContactEmail(source)) {
    console.error('[FlickAdda] CONTACT_EMAIL is missing or invalid. Set it in /etc/flickadda/app.env and restart flickadda.service to enable all contact links.');
  }
}
