'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import {
  ACCOUNT_DELETE_CONFIRMATION_PHRASE,
  triggerAccountExportDownload,
} from '@/lib/accountClient';
import { TrashIcon } from './icons';
import { useProfile } from './ProfileProvider';

export function AccountDangerZone() {
  const router = useRouter();
  const {
    authState,
    isGuestAccount,
    profiles,
    deleteAccount,
    exportAccountData,
  } = useProfile();

  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);
  const [exportSuccess, setExportSuccess] = useState<string | null>(null);

  const [showDeletePanel, setShowDeletePanel] = useState(false);
  const [confirmText, setConfirmText] = useState('');
  const [deletingAccount, setDeletingAccount] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [accountDeleted, setAccountDeleted] = useState(false);

  if (authState === 'signed-out') {
    return null;
  }

  const isConfirmValid =
    confirmText.trim() === ACCOUNT_DELETE_CONFIRMATION_PHRASE;

  const handleExport = async () => {
    if (exporting) return;
    setExporting(true);
    setExportError(null);
    setExportSuccess(null);
    try {
      const result = await exportAccountData();
      if (!result.ok) {
        setExportError(result.error);
        return;
      }
      const filename = triggerAccountExportDownload(result.data);
      setExportSuccess(
        filename
          ? `Downloaded ${filename}.`
          : 'Account data export prepared.'
      );
    } finally {
      setExporting(false);
    }
  };

  const handleOpenDeletePanel = () => {
    setShowDeletePanel(true);
    setDeleteError(null);
  };

  const handleCancelDelete = () => {
    if (deletingAccount) return;
    setShowDeletePanel(false);
    setConfirmText('');
    setDeleteError(null);
  };

  const handleDeleteAccount = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!isConfirmValid || deletingAccount) return;
    setDeletingAccount(true);
    setDeleteError(null);
    try {
      const result = await deleteAccount(confirmText);
      if (!result.ok) {
        setDeleteError(result.error);
        return;
      }
      setAccountDeleted(true);
      router.replace('/login?deleted=1');
      router.refresh();
    } finally {
      setDeletingAccount(false);
    }
  };

  return (
    <section
      className="mt-2 border-t border-white/15 pt-6 flex flex-col gap-4"
      aria-labelledby="account-data-heading"
    >
      <div className="flex flex-col gap-1">
        <h2
          id="account-data-heading"
          className="text-base font-bold tracking-tight text-[#f7f7fb] m-0"
        >
          Account data &amp; privacy
        </h2>
        <p className="text-sm text-[#b2b7c9] m-0">
          Download your MovieDekho library data or manage account deletion.
        </p>
      </div>

      {isGuestAccount && (
        <div
          role="note"
          className="rounded-xl border border-amber-400/35 bg-amber-500/10 px-4 py-3 text-sm text-[#fde68a]"
        >
          <strong className="font-semibold text-[#fef3c7]">Guest mode:</strong>{' '}
          You are signed in as a guest. Your watchlists, likes, and playback
          progress are saved only in this browser for up to 30 days and are not
          synced to a MovieDekho account.
        </div>
      )}

      <div className="grid gap-4 md:grid-cols-2">
        <div className="rounded-2xl border border-white/12 bg-white/[0.03] p-4 flex flex-col justify-between gap-4">
          <div className="flex flex-col gap-1.5">
            <h3 className="text-sm font-semibold text-[#f7f7fb] m-0">
              {isGuestAccount ? 'Export guest data' : 'Export account data'}
            </h3>
            <p className="text-sm text-[#b2b7c9] m-0 leading-relaxed">
              {isGuestAccount
                ? 'Download a JSON copy of your guest watchlists, liked titles, and watch progress stored in this browser.'
                : 'Download a JSON copy of your profiles, watchlists, liked titles, watch progress, and watch history.'}
            </p>
          </div>

          <div className="flex flex-col gap-2.5">
            <button
              type="button"
              className="btn btn-secondary self-start"
              onClick={handleExport}
              disabled={exporting || accountDeleted}
              aria-busy={exporting}
            >
              {exporting
                ? 'Exporting data…'
                : isGuestAccount
                  ? 'Export guest data'
                  : 'Export account data'}
            </button>

            {exportSuccess && (
              <p
                role="status"
                className="m-0 rounded-lg border border-emerald-400/30 bg-emerald-500/10 px-3 py-2 text-sm text-[#86efac]"
              >
                {exportSuccess}
              </p>
            )}

            {exportError && (
              <div
                role="alert"
                className="rounded-lg border border-red-400/35 bg-red-500/10 px-3 py-2 text-sm text-[#fca5a5]"
              >
                {exportError}
              </div>
            )}
          </div>
        </div>

        <div className="rounded-2xl border border-red-400/25 bg-red-950/15 p-4 flex flex-col justify-between gap-4">
          <div className="flex flex-col gap-1.5">
            <h3 className="text-sm font-semibold text-[#fca5a5] m-0">
              Delete account
            </h3>
            {isGuestAccount ? (
              <p className="text-sm text-[#b2b7c9] m-0 leading-relaxed">
                Guest sessions do not have a permanent account stored on
                MovieDekho servers. Use &ldquo;Sign out&rdquo; above to end your
                guest session.
              </p>
            ) : (
              <p className="text-sm text-[#b2b7c9] m-0 leading-relaxed">
                Permanently erase your MovieDekho account, all profiles,
                watchlists, playback progress, and watch history.
              </p>
            )}
          </div>

          {!isGuestAccount && !showDeletePanel && (
            <div>
              <button
                type="button"
                className="inline-flex items-center gap-2 rounded-full border border-red-400/45 bg-red-900/35 px-4 py-2.5 text-xs font-bold uppercase tracking-[0.12em] text-[#fecaca] hover:bg-red-800/50 transition-colors cursor-pointer"
                aria-expanded={showDeletePanel}
                onClick={handleOpenDeletePanel}
              >
                <TrashIcon size={16} />
                <span>Delete account</span>
              </button>
            </div>
          )}

          {!isGuestAccount && showDeletePanel && (
            <form
              className="flex flex-col gap-3 rounded-xl border border-red-400/35 bg-[#0b0d14]/85 p-3.5"
              onSubmit={handleDeleteAccount}
              aria-labelledby="account-delete-confirm-heading"
            >
              <div className="flex flex-col gap-1.5">
                <h4
                  id="account-delete-confirm-heading"
                  className="text-sm font-bold text-[#fecaca] m-0"
                >
                  Confirm permanent account deletion
                </h4>
                <p className="text-xs text-[#f7f7fb] m-0">
                  The following data will be permanently deleted and cannot be
                  recovered:
                </p>
                <ul className="m-0 pl-5 text-xs text-[#b2b7c9] flex flex-col gap-1 list-disc">
                  <li>Your MovieDekho login credentials and active sessions</li>
                  <li>
                    All {profiles.length}{' '}
                    {profiles.length === 1 ? 'profile' : 'profiles'} on this
                    account (including your primary profile)
                  </li>
                  <li>
                    All saved watchlists, liked titles, playback progress, and
                    watch history
                  </li>
                </ul>
              </div>

              <div className="flex flex-col gap-1.5">
                <label
                  htmlFor="delete-account-confirmation"
                  className="text-xs font-semibold text-[#f7f7fb]"
                >
                  Type <strong>{ACCOUNT_DELETE_CONFIRMATION_PHRASE}</strong> to
                  confirm
                </label>
                <input
                  id="delete-account-confirmation"
                  type="text"
                  autoComplete="off"
                  spellCheck={false}
                  value={confirmText}
                  onChange={(event) => {
                    setConfirmText(event.target.value);
                    if (deleteError) setDeleteError(null);
                  }}
                  disabled={deletingAccount || accountDeleted}
                  placeholder={ACCOUNT_DELETE_CONFIRMATION_PHRASE}
                  className="rounded-lg border border-white/20 bg-[#06070c] px-3 py-2 text-sm text-[#f7f7fb] placeholder:text-[#949bb2]"
                />
              </div>

              {deleteError && (
                <div
                  role="alert"
                  className="rounded-lg border border-red-400/40 bg-red-500/15 px-3 py-2 text-xs text-[#fecaca]"
                >
                  {deleteError}
                </div>
              )}

              {accountDeleted && (
                <p
                  role="status"
                  className="m-0 rounded-lg border border-emerald-400/35 bg-emerald-500/10 px-3 py-2 text-xs text-[#86efac]"
                >
                  Account deleted. Redirecting to sign in…
                </p>
              )}

              <div className="flex flex-wrap items-center gap-2.5 pt-1">
                <button
                  type="submit"
                  disabled={!isConfirmValid || deletingAccount || accountDeleted}
                  aria-busy={deletingAccount}
                  className="inline-flex items-center justify-center gap-2 rounded-full border border-red-500/50 bg-[#b91c1c] px-4 py-2 text-xs font-bold uppercase tracking-[0.1em] text-white hover:bg-[#991b1b] disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer transition-colors"
                >
                  {deletingAccount
                    ? 'Deleting account…'
                    : 'Permanently delete account'}
                </button>
                <button
                  type="button"
                  disabled={deletingAccount || accountDeleted}
                  onClick={handleCancelDelete}
                  className="btn btn-ghost text-xs py-2 px-4 disabled:opacity-45"
                >
                  Cancel
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </section>
  );
}
