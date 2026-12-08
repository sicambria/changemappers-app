import type { WizardFormData } from '@/components/features/pitch/wizard/config/wizard-types';

/** Compact projection of a grassroots change pattern (see docs/data/<lang>/grassroots-change-patterns.json). */
export type PatternSummary = {
  id: string;
  abbr: string;
  name: string;
  definition: string;
  bestContext: string;
  mechanism: string;
};

export type PatternRecommendation = { pattern: PatternSummary; score: number };

const MIN_TOKEN_LENGTH = 4;
const TEXT_FIELDS: Array<keyof WizardFormData> = [
  'summary',
  'localContext',
  'systemicChallenge',
  'vision',
  'expectedOutcomes',
  'mainObstacles',
];

function tokenize(text: string): Set<string> {
  const tokens = text
    .toLowerCase()
    .normalize('NFD')
    .replaceAll(/\p{Diacritic}/gu, '')
    .split(/[^\p{L}\p{N}]+/u)
    .filter((token) => token.length >= MIN_TOKEN_LENGTH);
  return new Set(tokens);
}

function pitchTokens(data: WizardFormData): Set<string> {
  const parts: string[] = [];
  for (const field of TEXT_FIELDS) {
    const value = data[field];
    if (typeof value === 'string') parts.push(value);
  }
  for (const tag of data.topicTags ?? []) parts.push(tag);
  return tokenize(parts.join(' '));
}

/**
 * Client-side scoring: share of a pattern's distinctive tokens that also appear in the pitch text.
 * Pure and deterministic so it can run on every wizard keystroke without a server round trip.
 */
export function recommendPatterns(
  data: WizardFormData,
  patterns: readonly PatternSummary[],
  limit = 3,
): PatternRecommendation[] {
  const wanted = pitchTokens(data);
  if (wanted.size === 0) return [];
  const scored: PatternRecommendation[] = [];
  for (const pattern of patterns) {
    const patternTokens = tokenize(`${pattern.name} ${pattern.definition} ${pattern.bestContext} ${pattern.mechanism}`);
    if (patternTokens.size === 0) continue;
    let hits = 0;
    for (const token of patternTokens) if (wanted.has(token)) hits += 1;
    if (hits === 0) continue;
    scored.push({ pattern, score: hits / Math.sqrt(patternTokens.size) });
  }
  scored.sort((a, b) => b.score - a.score || a.pattern.id.localeCompare(b.pattern.id));
  return scored.slice(0, limit);
}
