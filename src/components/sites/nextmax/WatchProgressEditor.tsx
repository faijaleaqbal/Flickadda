'use client';

import Link from 'next/link';
import type { MediaType } from '@/types/nextmax';
import { useProfile } from './ProfileProvider';

function clock(seconds: number): string {
  const whole = Math.max(0, Math.floor(seconds));
  const hours = Math.floor(whole / 3600);
  const minutes = Math.floor((whole % 3600) / 60);
  const secs = whole % 60;
  if (hours > 0) return `${hours}:${String(minutes).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  return `${minutes}:${String(secs).padStart(2, '0')}`;
}

/**
 * Read-only resume status. Progress is recorded automatically while the player
 * runs and pressing Play resumes from the saved position, so the old manual
 * "Save a resume point" form and its "seek to that time yourself" instruction
 * were both misleading and redundant.
 */
export function WatchProgressEditor({
  id,
  type,
  season,
  episode,
}: {
  id: number;
  type: MediaType;
  season?: number;
  episode?: number;
  runtimeMinutes?: number | null;
}) {
  const { authState, getProgressForTitle } = useProfile();
  const progress = getProgressForTitle(type, id, season, episode);
  const existing = progress?.season === season && progress?.episode === episode ? progress : null;

  if (authState === 'signed-out') {
    return (
      <p className="watch-disclosure">
        <Link href="/login">Sign in or continue as Guest</Link> to have your resume point saved automatically.
      </p>
    );
  }

  if (!existing || existing.positionSeconds <= 0) {
    return <p className="watch-disclosure">Your position is saved automatically while you watch.</p>;
  }

  return (
    <p className="watch-disclosure" data-resume-status="true">
      Saved automatically · pressing Play resumes at {clock(existing.positionSeconds)}. Use “Start over” above to
      begin again.
    </p>
  );
}
