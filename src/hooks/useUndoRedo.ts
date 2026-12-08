'use client';

import { useCallback, useRef, useState } from 'react';

export type HistoryAction<T = unknown> = {
  type: string;
  payload: T;
  inversePayload: T;
  timestamp: number;
};

export interface UseUndoRedoOptions {
  maxHistory?: number;
}

let sessionIdCounter = 0;

export function useUndoRedo<T = unknown>(options: UseUndoRedoOptions = {}) {
  const { maxHistory = 50 } = options;
  const [history, setHistory] = useState<HistoryAction<T>[]>([]);
  const [future, setFuture] = useState<HistoryAction<T>[]>([]);
  // The refs are the source of truth, written only inside callbacks: callers may
  // push and undo within one event, before any re-render. State mirrors them.
  const historyRef = useRef<HistoryAction<T>[]>([]);
  const futureRef = useRef<HistoryAction<T>[]>([]);
  const sessionIdRef = useRef<string>(`session-${sessionIdCounter++}`);

  const canUndo = history.length > 0;
  const canRedo = future.length > 0;

  const commit = useCallback((nextHistory: HistoryAction<T>[], nextFuture: HistoryAction<T>[]) => {
    historyRef.current = nextHistory;
    futureRef.current = nextFuture;
    setHistory(nextHistory);
    setFuture(nextFuture);
  }, []);

  const pushAction = useCallback((action: Omit<HistoryAction<T>, 'timestamp'>) => {
    const fullAction: HistoryAction<T> = {
      ...action,
      timestamp: Date.now(),
    };

    commit([...historyRef.current, fullAction].slice(-maxHistory), []);

    appendToSession(sessionIdRef.current, fullAction, maxHistory);
  }, [commit, maxHistory]);

  const undo = useCallback((): HistoryAction<T> | null => {
    const action = historyRef.current.at(-1);
    if (!action) return null;

    commit(historyRef.current.slice(0, -1), [...futureRef.current, action]);

    return action;
  }, [commit]);

  const redo = useCallback((): HistoryAction<T> | null => {
    const action = futureRef.current.at(-1);
    if (!action) return null;

    commit([...historyRef.current, action], futureRef.current.slice(0, -1));

    return action;
  }, [commit]);

  /** The entry the next undo would return, read synchronously. */
  const peekUndo = useCallback((): HistoryAction<T> | null => historyRef.current.at(-1) ?? null, []);

  /** Drops the redo stack, for an undone action that cannot be re-applied. */
  const discardRedo = useCallback(() => {
    commit(historyRef.current, []);
  }, [commit]);

  const clearHistory = useCallback(() => {
    commit([], []);

    if (globalThis.window !== undefined) {
      try {
        sessionStorage.removeItem(`undo-redo-${sessionIdRef.current}`);
      } catch {
        // Ignore sessionStorage errors
      }
    }
  }, [commit]);

  const restoreFromSession = useCallback(() => {
    if (globalThis.window === undefined) return;

    try {
      const sessionKey = `undo-redo-${sessionIdRef.current}`;
      const stored = sessionStorage.getItem(sessionKey);
      if (stored) {
        const actions = JSON.parse(stored) as HistoryAction<T>[];
        commit(actions, futureRef.current);
      }
    } catch {
      // Ignore sessionStorage errors
    }
  }, [commit]);

  return {
    history,
    future,
    canUndo,
    canRedo,
    pushAction,
    undo,
    redo,
    peekUndo,
    discardRedo,
    clearHistory,
    restoreFromSession,
  };
}

function appendToSession<T>(sessionId: string, action: HistoryAction<T>, maxHistory: number) {
  if (globalThis.window === undefined) return;
  try {
    const sessionKey = `undo-redo-${sessionId}`;
    const stored = sessionStorage.getItem(sessionKey);
    const existing = stored ? JSON.parse(stored) : [];
    sessionStorage.setItem(sessionKey, JSON.stringify([...existing, action].slice(-maxHistory)));
  } catch {
    // Ignore sessionStorage errors
  }
}
