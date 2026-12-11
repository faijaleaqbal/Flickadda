import type { MediaType } from '../types/nextmax';

export function buildManualProgressInput({
  id,
  type,
  season,
  episode,
  runtimeMinutes,
  positionMinutes,
}: {
  id: number;
  type: MediaType;
  season?: number;
  episode?: number;
  runtimeMinutes: number;
  positionMinutes: number;
}) {
  const durationSeconds = Math.round(runtimeMinutes * 60);
  return {
    id,
    type,
    season,
    episode,
    durationSeconds,
    positionSeconds: Math.min(durationSeconds, Math.max(0, Math.round(positionMinutes * 60))),
  };
}
