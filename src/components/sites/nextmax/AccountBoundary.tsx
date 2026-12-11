'use client';
import { useEffect, useState, useSyncExternalStore } from 'react';
import { initializeAccount, currentAccount, subscribeAccount } from '@/lib/accountClient';
import { mergeGuestLibraryIntoAccount } from '@/lib/profileStorage';
import { ProfileProvider } from './ProfileProvider';

export function AccountBoundary({
  account,
  initial,
  initialKids,
  isGuest = false,
  children,
}: {
  account: string;
  initial: Record<string, string>;
  initialKids: boolean;
  isGuest?: boolean;
  children: React.ReactNode;
}) {
  const ready = useSyncExternalStore(subscribeAccount, currentAccount, () => '') === account;
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    initializeAccount(account, initial, isGuest);
    if (!isGuest) {
      mergeGuestLibraryIntoAccount();
    }
    const onFailure = () => setFailed(true);
    window.addEventListener('account-save-failed', onFailure);
    return () => window.removeEventListener('account-save-failed', onFailure);
    // Initialize once per authenticated document. Navigation can refresh layout props.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  if (failed) {
    return (
      <main className="profile-entry">
        <section className="profile-entry-panel login-panel">
          <h1>Changes couldn’t be saved</h1>
          <p>Reload the latest account data and try again.</p>
          <button className="btn btn-primary" onClick={() => location.reload()}>Reload</button>
        </section>
      </main>
    );
  }
  if (!ready) return <main className="profile-entry" role="status">Loading your profile…</main>;
  return (
    <ProfileProvider initialKids={initialKids} isGuestAccount={isGuest} isAuthenticated={true}>
      {children}
    </ProfileProvider>
  );
}
