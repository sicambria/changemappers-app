'use client';

import { isSafeClientDestination } from '@/lib/url-safety';

/**
 * Sink-side navigation (AUDIT-20261019-043). Only relative paths and
 * same-origin http(s) URLs are honored; anything else falls back to `/`
 * instead of handing an attacker-controlled string to location.assign.
 */
export function hardNavigate(destination: string): void {
  globalThis.location.assign(isSafeClientDestination(destination) ? destination : '/');
}
