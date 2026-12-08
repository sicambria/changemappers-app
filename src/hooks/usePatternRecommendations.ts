'use client';

import { useMemo } from 'react';
import type { WizardFormData } from '@/components/features/pitch/wizard/config/wizard-types';
import { recommendPatterns, type PatternRecommendation, type PatternSummary } from '@/lib/pitch/pattern-recommendations';

export function usePatternRecommendations(
  data: WizardFormData,
  patterns: readonly PatternSummary[],
  limit = 3,
): PatternRecommendation[] {
  return useMemo(() => recommendPatterns(data, patterns, limit), [data, patterns, limit]);
}
