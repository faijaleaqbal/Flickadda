export function getContactEmail(source: Record<string, string | undefined> = process.env): string | null {
  const email = (source.CONTACT_EMAIL || source.NEXT_PUBLIC_CONTACT_EMAIL)?.trim() ?? '';
  return /^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9.-]+\.[a-z]{2,}$/i.test(email) ? email : null;
}
