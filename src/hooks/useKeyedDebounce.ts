'use client';

import * as Sentry from '@sentry/nextjs';
import { useCallback, useEffect, useRef, useState } from 'react';

type Write = () => Promise<unknown>;
type Pending = { timer: ReturnType<typeof setTimeout>; write: Write };

function reportWriteFailure(error: unknown) {
  Sentry.captureException(error, { tags: { scope: 'debounced-write' } });
}

/**
 * Debounced writes with one pending slot per key: scheduling a key replaces only
 * that key's write, and anything still pending runs on unmount instead of being
 * dropped. `schedule`, `cancel` and `flush` are referentially stable.
 */
export function useKeyedDebounce(delayMs: number) {
  const pendingRef = useRef(new Map<string, Pending>());
  const inFlightRef = useRef(0);
  const [saving, setSaving] = useState(false);

  const run = useCallback(async (write: Write) => {
    inFlightRef.current += 1;
    setSaving(true);
    try {
      await write();
    } finally {
      inFlightRef.current -= 1;
      if (inFlightRef.current === 0) setSaving(false);
    }
  }, []);

  const start = useCallback((write: Write) => {
    void run(write).catch(reportWriteFailure);
  }, [run]);

  const cancel = useCallback((key: string) => {
    const pending = pendingRef.current.get(key);
    if (!pending) return;
    clearTimeout(pending.timer);
    pendingRef.current.delete(key);
  }, []);

  const schedule = useCallback((key: string, write: Write) => {
    cancel(key);
    const timer = setTimeout(() => {
      pendingRef.current.delete(key);
      start(write);
    }, delayMs);
    pendingRef.current.set(key, { timer, write });
  }, [cancel, delayMs, start]);

  const flush = useCallback(() => {
    const due = [...pendingRef.current.values()];
    pendingRef.current.clear();
    for (const { timer, write } of due) {
      clearTimeout(timer);
      start(write);
    }
  }, [start]);

  useEffect(() => flush, [flush]);

  return { schedule, cancel, flush, saving };
}
