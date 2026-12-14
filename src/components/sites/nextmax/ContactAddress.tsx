import { getContactEmail } from '@/lib/siteConfig';

export function ContactAddress() {
  const email = getContactEmail();
  if (!email) return 'A contact address has not been configured yet.';
  const at = email.lastIndexOf('@');
  const address = encodeURIComponent(email.slice(0, at)) + email.slice(at);
  return <a className="underline underline-offset-4 text-white" href={`mailto:${address}`}>{email}</a>;
}
