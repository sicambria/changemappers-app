import { z } from 'zod';
import { hashStable, stableStringify } from '../phase1/contracts';

export const PHASE6_LIMITS = Object.freeze({
  maxTextBytes: 1_000,
  maxIdentifierLength: 192,
  maxInputVersions: 64,
  maxInputRuns: 64,
  maxEvidence: 64,
  maxCaveats: 16,
  maxMetrics: 16,
  maxParameterBytes: 16 * 1024,
  maxSummaryBytes: 2_000,
});

export const PHENOMENA_ANALYSIS_KINDS = ['SEMANTIC_EXTRACTION', 'EMBEDDING', 'GNN', 'CLUSTER', 'CORRELATION'] as const;
export type PhenomenaAnalysisKind = (typeof PHENOMENA_ANALYSIS_KINDS)[number];

export const PHENOMENA_ANALYSIS_MODES = ['DETERMINISTIC_BASELINE', 'PROBABILISTIC_EXPERIMENT'] as const;
export type PhenomenaAnalysisMode = (typeof PHENOMENA_ANALYSIS_MODES)[number];

export const PHENOMENA_ANALYSIS_STATUSES = ['DRAFT', 'RUNNING', 'COMPLETED', 'FAILED', 'WITHDRAWN'] as const;
export type PhenomenaAnalysisStatus = (typeof PHENOMENA_ANALYSIS_STATUSES)[number];

export const PHENOMENA_ANALYSIS_REVIEW_STATES = ['UNREVIEWED', 'REVIEW_REQUIRED', 'ACCEPTED', 'REJECTED', 'WITHDRAWN'] as const;
export type PhenomenaAnalysisReviewState = (typeof PHENOMENA_ANALYSIS_REVIEW_STATES)[number];

export const PHENOMENA_ANALYSIS_CLAIM_CLASSES = ['DESCRIPTIVE', 'ASSOCIATIONAL', 'PREDICTIVE'] as const;
export type PhenomenaAnalysisClaimClass = (typeof PHENOMENA_ANALYSIS_CLAIM_CLASSES)[number];

export const PHENOMENA_ANALYSIS_METRIC_DIRECTIONS = ['HIGHER_IS_BETTER', 'LOWER_IS_BETTER'] as const;
export type PhenomenaAnalysisMetricDirection = (typeof PHENOMENA_ANALYSIS_METRIC_DIRECTIONS)[number];

export const PHENOMENA_ANALYSIS_PUBLICATION_STATES = ['UNPUBLISHED', 'PUBLISHED', 'WITHDRAWN'] as const;
export type PhenomenaAnalysisPublicationState = (typeof PHENOMENA_ANALYSIS_PUBLICATION_STATES)[number];

const digest = z.string().regex(/^[a-f0-9]{64}$/u, 'Expected a lowercase SHA-256 digest');
const identifier = z.string().min(1).max(PHASE6_LIMITS.maxIdentifierLength).regex(/^[^\p{Cc}]+$/u, 'Identifiers cannot contain control characters');
const boundedText = z.string().min(1).max(PHASE6_LIMITS.maxTextBytes).refine(
  (value) => new TextEncoder().encode(value).byteLength <= PHASE6_LIMITS.maxTextBytes,
  'Text exceeds the byte budget',
);
const nullableBoundedText = boundedText.nullable().default(null);
const finiteNullable = z.number().nullable().default(null);
const canonicalParameters = z.record(z.string().max(96), z.unknown()).superRefine((value, context) => {
  const encoded = new TextEncoder().encode(stableStringify(value));
  if (encoded.byteLength > PHASE6_LIMITS.maxParameterBytes) {
    context.addIssue({ code: 'custom', message: 'Analysis parameters exceed the byte budget' });
  }
});
const uniqueIdentifiers = (value: readonly string[], context: z.RefinementCtx): void => {
  if (new Set(value).size !== value.length) context.addIssue({ code: 'custom', message: 'Lineage identifiers must be unique' });
};

function addDefinitionIssue(context: z.RefinementCtx, message: string): void {
  context.addIssue({ code: 'custom', message });
}

function validateDefinitionLineage(definition: z.infer<typeof analysisDefinitionBaseSchema>, context: z.RefinementCtx): void {
  uniqueIdentifiers(definition.inputVersionIds, context);
  uniqueIdentifiers(definition.inputSourceRunIds, context);
  if (definition.inputDigest !== canonicalInputDigest(definition.inputVersionIds, definition.inputSourceRunIds)) addDefinitionIssue(context, 'inputDigest does not match the declared lineage');
  if (definition.parameterDigest !== hashStable(definition.parameters)) addDefinitionIssue(context, 'parameterDigest does not match the declared parameters');
}

function validateDefinitionMode(definition: z.infer<typeof analysisDefinitionBaseSchema>, context: z.RefinementCtx): void {
  const baselineModeInvalid = definition.mode === 'DETERMINISTIC_BASELINE' && (definition.baselineDefinitionId !== null || definition.preregistrationId !== null || definition.modelVersion !== null);
  const experimentModeInvalid = definition.mode === 'PROBABILISTIC_EXPERIMENT' && (definition.baselineDefinitionId === null || definition.preregistrationId === null);
  if (baselineModeInvalid) addDefinitionIssue(context, 'Deterministic baselines cannot declare a model, baseline, or preregistration');
  if (experimentModeInvalid) addDefinitionIssue(context, 'Probabilistic experiments require a baseline and preregistration');
}

function validateExperimentalKind(definition: z.infer<typeof analysisDefinitionBaseSchema>, context: z.RefinementCtx): void {
  const isExperimentalModel = definition.kind === 'EMBEDDING' || definition.kind === 'GNN';
  if (isExperimentalModel && (definition.mode !== 'PROBABILISTIC_EXPERIMENT' || definition.modelVersion === null || definition.publicationDefault)) {
    addDefinitionIssue(context, 'Embeddings and GNNs require an experimental model version and cannot default to publication');
  }
}

export const analysisEvidenceSchema = z.object({
  evidenceId: identifier,
  sourceVersionId: identifier,
  locator: boundedText,
  evidenceType: z.enum(['SOURCE_RECORD', 'METHODOLOGY', 'EVALUATION', 'REVIEW']),
  contentHash: digest.nullable().default(null),
}).strict();
export type PhenomenaAnalysisEvidence = z.output<typeof analysisEvidenceSchema>;

export const analysisMetricSchema = z.object({
  metricName: boundedText,
  direction: z.enum(PHENOMENA_ANALYSIS_METRIC_DIRECTIONS),
  baselineScore: z.number(),
  candidateScore: z.number(),
  minimumImprovement: z.number().min(0).max(1_000_000),
  sampleCount: z.number().int().min(1).max(10_000_000),
  confidence: z.number().min(0).max(1).nullable().default(null),
  uncertainty: z.number().min(0).nullable().default(null),
}).strict();
export type PhenomenaAnalysisMetric = z.output<typeof analysisMetricSchema>;

const analysisDefinitionBaseSchema = z.object({
  definitionId: identifier,
  slug: z.string().min(1).max(96).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/u),
  name: boundedText,
  kind: z.enum(PHENOMENA_ANALYSIS_KINDS),
  mode: z.enum(PHENOMENA_ANALYSIS_MODES),
  inputVersionIds: z.array(identifier).min(1).max(PHASE6_LIMITS.maxInputVersions),
  inputSourceRunIds: z.array(identifier).max(PHASE6_LIMITS.maxInputRuns).default([]),
  inputDigest: digest,
  baselineDefinitionId: identifier.nullable().default(null),
  preregistrationId: identifier.nullable().default(null),
  method: boundedText,
  softwareVersion: boundedText,
  modelVersion: nullableBoundedText,
  parameters: canonicalParameters,
  parameterDigest: digest,
  outputSchemaVersion: boundedText,
  publicationDefault: z.literal(false).default(false),
  claimClass: z.enum(PHENOMENA_ANALYSIS_CLAIM_CLASSES).default('DESCRIPTIVE'),
}).strict();

export const analysisDefinitionSchema = analysisDefinitionBaseSchema.superRefine((definition, context) => {
  validateDefinitionLineage(definition, context);
  validateDefinitionMode(definition, context);
  validateExperimentalKind(definition, context);
});
export type PhenomenaAnalysisDefinition = z.output<typeof analysisDefinitionSchema>;
export type PhenomenaAnalysisDefinitionInput = z.input<typeof analysisDefinitionSchema>;

export const analysisRunSchema = z.object({
  runId: identifier,
  definitionId: identifier,
  definitionHash: digest,
  inputDigest: digest,
  parameterDigest: digest,
  status: z.enum(PHENOMENA_ANALYSIS_STATUSES),
  reviewState: z.enum(PHENOMENA_ANALYSIS_REVIEW_STATES).default('UNREVIEWED'),
  claimClass: z.enum(PHENOMENA_ANALYSIS_CLAIM_CLASSES),
  summary: z.string().max(PHASE6_LIMITS.maxSummaryBytes).refine(
    (value) => new TextEncoder().encode(value).byteLength <= PHASE6_LIMITS.maxSummaryBytes,
    'Summary exceeds the byte budget',
  ).nullable().default(null),
  evidence: z.array(analysisEvidenceSchema).max(PHASE6_LIMITS.maxEvidence).default([]),
  caveats: z.array(boundedText).max(PHASE6_LIMITS.maxCaveats).default([]),
  confidence: finiteNullable,
  uncertainty: z.number().min(0).nullable().default(null),
  evaluation: analysisMetricSchema.nullable().default(null),
  reviewerReference: nullableBoundedText,
  causalClaim: z.literal(false).default(false),
  artifactId: identifier.nullable().default(null),
}).strict();
export type PhenomenaAnalysisRun = z.output<typeof analysisRunSchema>;
export type PhenomenaAnalysisRunInput = z.input<typeof analysisRunSchema>;

export const analysisArtifactSchema = z.object({
  artifactId: identifier,
  runId: identifier,
  kind: z.enum(PHENOMENA_ANALYSIS_KINDS),
  inputDigest: digest,
  outputDigest: digest,
  outputSchemaVersion: boundedText,
  evidence: z.array(analysisEvidenceSchema).max(PHASE6_LIMITS.maxEvidence).default([]),
  caveats: z.array(boundedText).max(PHASE6_LIMITS.maxCaveats).default([]),
  confidence: finiteNullable,
  uncertainty: z.number().min(0).nullable().default(null),
  reviewState: z.enum(PHENOMENA_ANALYSIS_REVIEW_STATES),
  publicationState: z.enum(PHENOMENA_ANALYSIS_PUBLICATION_STATES).default('UNPUBLISHED'),
  claimClass: z.enum(PHENOMENA_ANALYSIS_CLAIM_CLASSES),
  autoPublish: z.literal(false).default(false),
  causalClaim: z.literal(false).default(false),
}).strict();
export type PhenomenaAnalysisArtifact = z.output<typeof analysisArtifactSchema>;

export const analysisReviewDecisionSchema = z.object({
  decision: z.enum(['ACCEPT', 'REJECT', 'WITHDRAW']),
  reviewerReference: boundedText,
  rationale: boundedText,
  evidenceIds: z.array(identifier).min(1).max(PHASE6_LIMITS.maxEvidence),
}).strict();
export type PhenomenaAnalysisReviewDecision = z.output<typeof analysisReviewDecisionSchema>;

export class PhenomenaAnalysisError extends Error {
  constructor(
    public readonly code: 'DEFINITION_INVALID' | 'RUN_INVALID' | 'ARTIFACT_INVALID' | 'LINEAGE_MISMATCH' | 'BASELINE_REQUIRED' | 'EVIDENCE_REQUIRED' | 'REVIEW_REQUIRED' | 'NOT_PUBLISHABLE' | 'WITHDRAWN',
    message: string,
  ) {
    super(message);
    this.name = 'PhenomenaAnalysisError';
  }
}

export function canonicalInputDigest(inputVersionIds: readonly string[], inputSourceRunIds: readonly string[] = []): string {
  const compareIdentifiers = (left: string, right: string): number => left.localeCompare(right);
  return hashStable({ inputVersionIds: [...inputVersionIds].sort(compareIdentifiers), inputSourceRunIds: [...inputSourceRunIds].sort(compareIdentifiers) });
}

export function parseAnalysisDefinition(input: unknown): PhenomenaAnalysisDefinition {
  const parsed = analysisDefinitionSchema.safeParse(input);
  if (!parsed.success) throw new PhenomenaAnalysisError('DEFINITION_INVALID', parsed.error.issues[0]?.message ?? 'Analysis definition is invalid');
  return parsed.data;
}

export function parseAnalysisRun(input: unknown): PhenomenaAnalysisRun {
  const parsed = analysisRunSchema.safeParse(input);
  if (!parsed.success) throw new PhenomenaAnalysisError('RUN_INVALID', parsed.error.issues[0]?.message ?? 'Analysis run is invalid');
  return parsed.data;
}

export function parseAnalysisArtifact(input: unknown): PhenomenaAnalysisArtifact {
  const parsed = analysisArtifactSchema.safeParse(input);
  if (!parsed.success) throw new PhenomenaAnalysisError('ARTIFACT_INVALID', parsed.error.issues[0]?.message ?? 'Analysis artifact is invalid');
  return parsed.data;
}

export function canonicalAnalysisDefinitionHash(definition: PhenomenaAnalysisDefinition): string {
  return hashStable(definition);
}

export function analysisIdempotencyKey(definition: PhenomenaAnalysisDefinition, runInputDigest = definition.inputDigest): string {
  if (runInputDigest !== definition.inputDigest) throw new PhenomenaAnalysisError('LINEAGE_MISMATCH', 'Run input digest does not match the definition lineage');
  return hashStable({ definitionHash: canonicalAnalysisDefinitionHash(definition), inputDigest: runInputDigest, parameterDigest: definition.parameterDigest });
}

export function assertReviewTransition(from: PhenomenaAnalysisReviewState, to: PhenomenaAnalysisReviewState): void {
  const transitions: Record<PhenomenaAnalysisReviewState, readonly PhenomenaAnalysisReviewState[]> = {
    UNREVIEWED: ['REVIEW_REQUIRED', 'REJECTED', 'WITHDRAWN'],
    REVIEW_REQUIRED: ['ACCEPTED', 'REJECTED', 'WITHDRAWN'],
    ACCEPTED: ['WITHDRAWN'],
    REJECTED: ['WITHDRAWN'],
    WITHDRAWN: [],
  };
  if (!transitions[from].includes(to)) throw new PhenomenaAnalysisError('REVIEW_REQUIRED', 'Invalid analysis review transition');
}
