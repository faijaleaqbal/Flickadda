import { GoogleLogin } from './GoogleLogin';
export const metadata = { title: 'Sign in', robots: { index: false } };
export default async function Login({ searchParams }: { searchParams: Promise<{next?: string}> }) {
  const { next } = await searchParams;
  return <main className="profile-entry"><section className="profile-entry-panel login-panel">
    <img alt="FlickAdda" src="/assets/brand/flickadda-mark.svg" width="48" height="48" />
    <h1>Sign in to FlickAdda</h1>
    <p>Choose your profile and find your watchlist and history on any device.</p>
    <GoogleLogin clientId={process.env.GOOGLE_CLIENT_ID || ''} next={typeof next === 'string' ? next : '/'} />
  </section></main>;
}
