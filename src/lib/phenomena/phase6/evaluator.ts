import {
  canonicalAnalysisDefinitionHash,
  parseAnalysisArtifact,
  parseAnalysisDefinition,
  parseAnalysisRun,
  PhenomenaAnalysisError,
  type PhenomenaAnalysisArtifact,
  type PhenomenaAnalysisDefinition,
  type PhenomenaAnalysisRun,
} from './contracts';

export const PHENOMENA_ANALYSIS_DECISIONS = [
  'BASELINE_DECLARED',
  'CANDIDATE_BEATS_BASELINE',
  'CANDIDATE_FAILS_BASELINE',
  'FAILED',
  'REJECTED',
  'WITHDRAWN',
] as const;
export type PhenomenaAnalysisDecision = (typeof PHENOMENA_ANALYSIS_DECISIONS)[number];

export interface PhenomenaAnalysisEvaluation {
  decision: PhenomenaAnalysisDecision;
  improvement: number | null;
  reason: string;
}

function assertRunMatchesDefinition(definition: PhenomenaAnalysisDefinition, run: PhenomenaAnalysisRun): void {
  if (run.definitionId !== definition.definitionId || run.definitionHash !== canonicalAnalysisDefinitionHash(definition) || run.inputDigest !== definition.inputDigest || run.parameterDigest !== definition.parameterDigest) {
    throw new PhenomenaAnalysisError('LINEAGE_MISMATCH', 'Analysis run lineage does not match its definition');
  }
  if (run.claimClass !== definition.claimClass) throw new PhenomenaAnalysisError('LINEAGE_MISMATCH', 'Analysis run claim class does not match its definition');
}

function metricImprovement(baselineScore: number, candidateScore: number, direction: 'HIGHER_IS_BETTER' | 'LOWER_IS_BETTER'): number {
  return direction === 'HIGHER_IS_BETTER' ? candidateScore - baselineScore : baselineScore - candidateScore;
}

function assertExperimentalEvidence(run: PhenomenaAnalysisRun): void {
  if (run.evidence.length === 0) throw new PhenomenaAnalysisError('EVIDENCE_REQUIRED', 'Experimental analysis requires evidence references');
  if (run.caveats.length === 0 || run.uncertainty === null) throw new PhenomenaAnalysisError('EVIDENCE_REQUIRED', 'Experimental analysis requires uncertainty and caveats');
  if (run.evaluation === null) throw new PhenomenaAnalysisError('BASELINE_REQUIRED', 'Experimental analysis requires a baseline evaluation');
}

function terminalDecision(run: PhenomenaAnalysisRun): PhenomenaAnalysisEvaluation | null {
  if (run.reviewState === 'WITHDRAWN' || run.status === 'WITHDRAWN') return { decision: 'WITHDRAWN', improvement: null, reason: 'Analysis was withdrawn' };
  if (run.reviewState === 'REJECTED' || run.status === 'FAILED') return { decision: run.reviewState === 'REJECTED' ? 'REJECTED' : 'FAILED', improvement: null, reason: 'Analysis is not eligible for acceptance' };
  if (run.status !== 'COMPLETED') return { decision: 'FAILED', improvement: null, reason: 'Analysis has not completed' };
  return null;
}

function evaluateCompletedAnalysis(definition: PhenomenaAnalysisDefinition, run: PhenomenaAnalysisRun): PhenomenaAnalysisEvaluation {
  if (definition.mode === 'DETERMINISTIC_BASELINE') return { decision: 'BASELINE_DECLARED', improvement: null, reason: 'Deterministic result is the declared baseline' };
  assertExperimentalEvidence(run);
  const metric = run.evaluation;
  if (metric === null) throw new PhenomenaAnalysisError('BASELINE_REQUIRED', 'Experimental analysis requires a baseline evaluation');
  const improvement = metricImprovement(metric.baselineScore, metric.candidateScore, metric.direction);
  const decision = improvement >= metric.minimumImprovement ? 'CANDIDATE_BEATS_BASELINE' : 'CANDIDATE_FAILS_BASELINE';
  return { decision, improvement, reason: decision === 'CANDIDATE_BEATS_BASELINE' ? 'Candidate clears the preregistered baseline margin' : 'Candidate does not clear the preregistered baseline margin' };
}

export function evaluateAnalysis(definitionInput: unknown, runInput: unknown): PhenomenaAnalysisEvaluation {
  const definition = parseAnalysisDefinition(definitionInput);
  const run = parseAnalysisRun(runInput);
  assertRunMatchesDefinition(definition, run);
  const terminal = terminalDecision(run);
  return terminal ?? evaluateCompletedAnalysis(definition, run);
}

function assertAcceptedReview(run: PhenomenaAnalysisRun, artifact: PhenomenaAnalysisArtifact): void {
  if (run.reviewState !== 'ACCEPTED' || run.reviewerReference === null || artifact.reviewState !== 'ACCEPTED' || artifact.publicationState !== 'PUBLISHED') throw new PhenomenaAnalysisError('REVIEW_REQUIRED', 'A reviewed and explicitly published artifact is required');
}

function assertArtifactLineage(definition: PhenomenaAnalysisDefinition, run: PhenomenaAnalysisRun, artifact: PhenomenaAnalysisArtifact): void {
  if (run.artifactId !== artifact.artifactId || artifact.runId !== run.runId || artifact.inputDigest !== definition.inputDigest || artifact.kind !== definition.kind || artifact.claimClass !== definition.claimClass || artifact.outputSchemaVersion !== definition.outputSchemaVersion) {
    throw new PhenomenaAnalysisError('LINEAGE_MISMATCH', 'Artifact lineage does not match the reviewed run');
  }
}

function assertPublishedEvidence(artifact: PhenomenaAnalysisArtifact): void {
  if (artifact.evidence.length === 0 || artifact.caveats.length === 0 || artifact.uncertainty === null) throw new PhenomenaAnalysisError('EVIDENCE_REQUIRED', 'Published analysis requires evidence, caveats, and uncertainty');
}

export function assertAnalysisPublishable(definitionInput: unknown, runInput: unknown, artifactInput: unknown): void {
  const definition = parseAnalysisDefinition(definitionInput);
  const run = parseAnalysisRun(runInput);
  const artifact = parseAnalysisArtifact(artifactInput);
  const decision = evaluateAnalysis(definition, run);
  assertRunMatchesDefinition(definition, run);
  if (decision.decision !== 'BASELINE_DECLARED' && decision.decision !== 'CANDIDATE_BEATS_BASELINE') throw new PhenomenaAnalysisError('NOT_PUBLISHABLE', 'Only a passing baseline or candidate can be published');
  assertAcceptedReview(run, artifact);
  assertArtifactLineage(definition, run, artifact);
  assertPublishedEvidence(artifact);
}
