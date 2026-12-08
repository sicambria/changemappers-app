'use client';

import { useMemo, useRef } from 'react';

export type EntityPlacement = { positionX: number; positionY: number; scaleBandY: number };

/**
 * The band to persist after a move: the stored one while the layout band is
 * unchanged, since band heights are session-local and may disagree with it.
 */
export function resolveBand(stored: number, layoutBefore: number, layoutAfter: number): number {
  return layoutBefore === layoutAfter ? stored : layoutAfter;
}

type DragSession = { id: string; from: EntityPlacement; startBand: number; to: EntityPlacement };

/**
 * The running entity drag, held in a ref so it is read and written in the same
 * event that changes it: the undo baseline is the placement at pointer down.
 */
export function useEntityDragSession() {
  const ref = useRef<DragSession | null>(null);
  return useMemo(() => ({
    entityId: () => ref.current?.id ?? null,
    /** `startBand` is the band the current layout gives the starting position. */
    start: ({ id, positionX, positionY, scaleBandY }: EntityPlacement & { id: string }, startBand: number) => {
      const from = { positionX, positionY, scaleBandY };
      ref.current = { id, from, startBand, to: from };
    },
    /** Records and returns the placement to show and persist. */
    move: (positionX: number, positionY: number, layoutBand: number): EntityPlacement => {
      const session = ref.current;
      const scaleBandY = session ? resolveBand(session.from.scaleBandY, session.startBand, layoutBand) : layoutBand;
      const to = { positionX, positionY, scaleBandY };
      if (session) session.to = to;
      return to;
    },
    /** Closes the session; returns it only when the placement changed. */
    end: (): DragSession | null => {
      const session = ref.current;
      ref.current = null;
      if (!session) return null;
      const { from, to } = session;
      const moved = from.positionX !== to.positionX || from.positionY !== to.positionY || from.scaleBandY !== to.scaleBandY;
      return moved ? session : null;
    },
  }), []);
}
