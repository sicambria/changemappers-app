'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useDebounce } from './useDebounce';

/**
 * Draft-safe form persistence.
 *
 * Generalises the pitch-wizard localStorage autosave (see
 * `PitchWizardShell.tsx`) into a reusable, entity-scoped, versioned, TTL'd
 * hook. A form passes its live serialisable state; the hook debounce-persists
 * it, exposes any restored draft for a Restore/Discard banner, and clears on
 * submit success.
 *
 * Key contract: callers pass an already entity-scoped `key`
 * (`${formType}:${entityId ?? 'new'}`) so an edit draft for entity A can never
 * surface on entity B's form.
 */

const PREFIX = 'cm-draft';
const DEFAULT_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days
const DEFAULT_DEBOUNCE_MS = 500;

type StoredDraft<T> = { savedAt: number; value: T };

export type UseFormDraftOptions = {
  /** Bump to invalidate drafts whose serialised shape changed. */
  version?: number;
  /** Debounce for autosave writes. */
  debounceMs?: number;
  /** Abandoned drafts older than this are treated as absent and purged. */
  ttlMs?: number;
};

export type UseFormDraft<T> = {
  /** The saved draft read once at mount, or null if none/expired/invalid. */
  restored: T | null;
  /** Whether a usable draft existed at mount (drives the banner). */
  hasDraft: boolean;
  /** Remove the persisted draft (call on submit success and on Discard). */
  clear: () => void;
  /** Hide the banner without removing the draft (call on Restore). */
  dismiss: () => void;
  /** Whether the banner has been dismissed/restored/discarded this session. */
  dismissed: boolean;
  /** Persist the current live value synchronously (call before a reload). */
  flush: () => void;
};

function storageKey(key: string, version: number): string {
  return `${PREFIX}:${key}:v${version}`;
}

function readDraft<T>(fullKey: string, ttlMs: number): T | null {
  if (globalThis.window === undefined) return null;
  try {
    const raw = globalThis.localStorage.getItem(fullKey);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as StoredDraft<T>;
    if (!parsed || typeof parsed.savedAt !== 'number') return null;
    if (Date.now() - parsed.savedAt > ttlMs) {
      globalThis.localStorage.removeItem(fullKey);
      return null;
    }
    return parsed.value;
  } catch {
    return null;
  }
}

function writeDraft<T>(fullKey: string, value: T): void {
  if (globalThis.window === undefined) return;
  try {
    const payload: StoredDraft<T> = { savedAt: Date.now(), value };
    globalThis.localStorage.setItem(fullKey, JSON.stringify(payload));
  } catch {
    /* quota / serialisation errors are non-fatal for a draft */
  }
}

export function useFormDraft<T>(
  key: string,
  liveValue: T,
  options: UseFormDraftOptions = {},
): UseFormDraft<T> {
  const { version = 1, debounceMs = DEFAULT_DEBOUNCE_MS, ttlMs = DEFAULT_TTL_MS } = options;
  const fullKey = storageKey(key, version);

  // Read the draft exactly once, at mount.
  const [mountState] = useState<{ restored: T | null; hasDraft: boolean }>(() => {
    const r = readDraft<T>(fullKey, ttlMs);
    return { restored: r, hasDraft: r !== null };
  });
  const [dismissed, setDismissed] = useState(false);

  // Keep the latest live value in a ref for a synchronous flush. A render-time
  // ref write is disallowed (react-hooks/refs); a no-deps effect commits it after
  // every render, which is fine since flush() only runs from later event handlers.
  const liveRef = useRef(liveValue);
  useEffect(() => {
    liveRef.current = liveValue;
  });

  // Debounced autosave — MUST skip the mount run, or the form's empty defaults
  // would overwrite the saved draft before the user can click Restore.
  const debounced = useDebounce(liveValue, debounceMs);
  const didMount = useRef(false);
  useEffect(() => {
    if (!didMount.current) {
      didMount.current = true;
      return;
    }
    writeDraft(fullKey, debounced);
  }, [debounced, fullKey]);

  const clear = useCallback(() => {
    if (globalThis.window !== undefined) {
      try {
        globalThis.localStorage.removeItem(fullKey);
      } catch {
        /* ignore */
      }
    }
    setDismissed(true);
  }, [fullKey]);

  const dismiss = useCallback(() => setDismissed(true), []);

  const flush = useCallback(() => writeDraft(fullKey, liveRef.current), [fullKey]);

  return { restored: mountState.restored, hasDraft: mountState.hasDraft, clear, dismiss, dismissed, flush };
}

export type UseUncontrolledFormDraft<T> = {
  restored: T | null;
  hasDraft: boolean;
  /** Debounced persist — call from a form-level onInput with a FormData snapshot. */
  save: (value: T) => void;
  /** Persist synchronously (call before a reload). */
  flush: (value: T) => void;
  clear: () => void;
  dismiss: () => void;
  dismissed: boolean;
};

/**
 * Draft persistence for UNCONTROLLED forms (e.g. `PitchForm`, whose inputs are
 * `defaultValue`/`defaultChecked` and read via `FormData` on submit). Unlike
 * `useFormDraft` there is no React `liveValue` to autosave — the caller snapshots
 * `new FormData(formEl)` on a form-level `onInput` and passes it to the debounced
 * `save`. Restore is done by the caller (keyed remount + `setState` for the
 * mirrored controlled fields), using `restored`.
 */
export function useUncontrolledFormDraft<T>(
  key: string,
  options: UseFormDraftOptions = {},
): UseUncontrolledFormDraft<T> {
  const { version = 1, debounceMs = DEFAULT_DEBOUNCE_MS, ttlMs = DEFAULT_TTL_MS } = options;
  const fullKey = storageKey(key, version);

  const [mountState] = useState<{ restored: T | null; hasDraft: boolean }>(() => {
    const r = readDraft<T>(fullKey, ttlMs);
    return { restored: r, hasDraft: r !== null };
  });
  const [dismissed, setDismissed] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const save = useCallback(
    (value: T) => {
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => writeDraft(fullKey, value), debounceMs);
    },
    [fullKey, debounceMs],
  );

  const flush = useCallback(
    (value: T) => {
      if (timer.current) clearTimeout(timer.current);
      writeDraft(fullKey, value);
    },
    [fullKey],
  );

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );

  const clear = useCallback(() => {
    if (globalThis.window !== undefined) {
      try {
        globalThis.localStorage.removeItem(fullKey);
      } catch {
        /* ignore */
      }
    }
    setDismissed(true);
  }, [fullKey]);

  const dismiss = useCallback(() => setDismissed(true), []);

  return { restored: mountState.restored, hasDraft: mountState.hasDraft, save, flush, clear, dismiss, dismissed };
}

/**
 * Remove every persisted form draft. Call on logout so PII-bearing drafts do
 * not outlive the session on a shared device.
 */
export function clearAllFormDrafts(): void {
  if (globalThis.window === undefined) return;
  try {
    const toRemove: string[] = [];
    for (let i = 0; i < globalThis.localStorage.length; i++) {
      const k = globalThis.localStorage.key(i);
      if (k?.startsWith(`${PREFIX}:`)) toRemove.push(k);
    }
    for (const k of toRemove) globalThis.localStorage.removeItem(k);
  } catch {
    /* ignore */
  }
}
