'use client';

import Link from 'next/link';
import { useState } from 'react';
import type { MediaType } from '@/types/nextmax';
import { buildManualProgressInput } from '@/lib/watchProgress';
import { useProfile } from './ProfileProvider';

export function WatchProgressEditor({
  id,
  type,
  season,
  episode,
  runtimeMinutes,
}: {
  id: number;
  type: MediaType;
  season?: number;
  episode?: number;
  runtimeMinutes: number | null;
}) {
  const { authState, getProgressForTitle, recordProgress } = useProfile();
  const progress = getProgressForTitle(type, id, season, episode);
  const existing = progress?.season === season && progress?.episode === episode ? progress : null;
  const [minutes, setMinutes] = useState(
    existing ? String(Math.floor(existing.positionSeconds / 60)) : ''
  );
  const [saved, setSaved] = useState(false);

  if (authState === 'signed-out') {
    return (
      <p className="watch-disclosure">
        <Link href="/login">Sign in or continue as Guest</Link> to save your progress manually.
      </p>
    );
  }

  if (!runtimeMinutes || runtimeMinutes <= 0) return null;

  const maximum = Math.floor(runtimeMinutes);

  return (
    <form
      className="watch-progress-editor"
      onSubmit={(event) => {
        event.preventDefault();
        const positionMinutes = Number(minutes);
        if (!Number.isFinite(positionMinutes) || positionMinutes < 0) return;
        recordProgress(buildManualProgressInput({
          id,
          type,
          season,
          episode,
          runtimeMinutes,
          positionMinutes,
        }));
        setSaved(true);
      }}
    >
      <div className="watch-progress-editor-row">
        <label htmlFor="watch-position-minutes">Save a resume point (minutes)</label>
        <input
          id="watch-position-minutes"
          type="number"
          min={0}
          max={maximum}
          step={1}
          value={minutes}
          placeholder={`0–${maximum}`}
          onChange={(event) => {
            setMinutes(event.target.value);
            setSaved(false);
          }}
          required
        />
        <button type="submit" className="btn btn-ghost">Save progress</button>
      </div>
      <p className="watch-disclosure">
        {saved && existing && existing.positionSeconds > 0
          ? `Progress saved at ${Math.floor(existing.positionSeconds / 60)}:${String(Math.floor(existing.positionSeconds % 60)).padStart(2, '0')}. Seek to that time in the player to resume.`
          : existing && existing.positionSeconds > 0
            ? `Last saved at ${Math.floor(existing.positionSeconds / 60)}:${String(Math.floor(existing.positionSeconds % 60)).padStart(2, '0')}. Seek to that time in the player to resume.`
            : 'Save your position to continue from it later. Seek to the saved time in the player when you return.'}
      </p>
    </form>
  );
}
