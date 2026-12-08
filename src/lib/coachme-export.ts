import type { CoachMeFocusTag } from '@/lib/prisma-shared';

// Minimal structural source: any decrypted session object (client-side plaintext).
// Mirrors the export shape built server-side in exportSessionJSON
// (src/app/actions/coachme.ts), but runs on the already-decrypted session so the
// downloaded file contains readable text instead of AES-GCM ciphertext.
export interface CoachMeExportSource {
  createdAt: Date;
  focusTag: CoachMeFocusTag;
  customFocusTag: string | null;
  whyImportant: string | null;
  sessionGoal: string | null;
  sessionSuccessCriteria: string | null;
  miracleSignsA: string | null;
  miracleSignsB: string | null;
  miracleSignsC: string | null;
  miracleOptional: string | null;
  scalingCurrent: number | null;
  scalingAlreadyHere: number | null;
  scalingResources: string | null;
  scalingRecentMoments: string | null;
  scalingNextStep: string | null;
  actionPlanV1: string | null;
  actionPlanFinal: string | null;
  actionOptional: string | null;
  sessionUsefulness: number | null;
  finalReflections: string | null;
}

export interface CoachMeSessionExport {
  session_date: string;
  topic: string | null;
  why_important: string | null;
  session_goal: string | null;
  session_success_criteria: string | null;
  success_criteria: { a: string | null; b: string | null; c: string | null; optional: string | null };
  scaling: {
    current: number | null;
    already_here_score: number | null;
    resources: string | null;
    recent_moments: string | null;
    next_step: string | null;
  };
  action_plan: { initial: string | null; final: string | null; notes: string | null };
  closing: { session_usefulness: number | null; final_reflections: string | null };
}

// Pure builder: same field mapping as the server exportSessionJSON action, but the
// caller passes the client-side DECRYPTED session (the server only holds ciphertext).
export function buildCoachMeSessionExport(session: CoachMeExportSource): CoachMeSessionExport {
  return {
    session_date: session.createdAt.toISOString().split('T')[0],
    topic: session.customFocusTag || session.focusTag,
    why_important: session.whyImportant,
    session_goal: session.sessionGoal,
    session_success_criteria: session.sessionSuccessCriteria,
    success_criteria: {
      a: session.miracleSignsA,
      b: session.miracleSignsB,
      c: session.miracleSignsC,
      optional: session.miracleOptional,
    },
    scaling: {
      current: session.scalingCurrent,
      already_here_score: session.scalingAlreadyHere,
      resources: session.scalingResources,
      recent_moments: session.scalingRecentMoments,
      next_step: session.scalingNextStep,
    },
    action_plan: {
      initial: session.actionPlanV1,
      final: session.actionPlanFinal,
      notes: session.actionOptional,
    },
    closing: {
      session_usefulness: session.sessionUsefulness,
      final_reflections: session.finalReflections,
    },
  };
}

// Browser-only download of an already-built export object. Kept separate from the
// pure builder so unit tests never touch Blob/URL.
export function downloadCoachMeSessionExport(exportData: CoachMeSessionExport, fileBase: string): void {
  const blob = new Blob([JSON.stringify(exportData, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const safeBase = fileBase.replaceAll(/[^a-zA-Z0-9_-]+/g, '_').slice(0, 60) || 'session';
  const a = document.createElement('a');
  a.href = url;
  a.download = `SolutionPath_${safeBase}_${exportData.session_date}.json`;
  a.click();
  URL.revokeObjectURL(url);
}
