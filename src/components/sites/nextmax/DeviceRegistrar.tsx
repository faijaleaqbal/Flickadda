'use client';
import { useEffect } from 'react';
import { registerDevice } from '@/lib/fingerprint.client';

/**
 * Mounts FingerprintJS once for visitors that do not carry a device cookie yet.
 * Renders nothing and never blocks the page — the request is fire-and-forget.
 */
export function DeviceRegistrar() {
  useEffect(() => {
    void registerDevice();
  }, []);
  return null;
}
