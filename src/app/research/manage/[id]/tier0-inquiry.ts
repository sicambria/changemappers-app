// Tier 0 inquiry (spec v1.2 steps 5-8): shared shape, DTO projection and save payload.
// Kept out of page.tsx because Next.js restricts which names a page module may export.

export const LEARNING_METHODS = ['LOOK', 'LISTEN', 'COMPARE', 'TRY'] as const;
export const CONFIDENCE_LEVELS = ['LOW', 'MEDIUM', 'HIGH'] as const;
export const NEXT_STEPS = ['KEEP_LEARNING', 'TRY_SOMETHING', 'DECIDE', 'SHARE_FINDING', 'STOP', 'NEW_QUESTION'] as const;

export type LearningMethod = (typeof LEARNING_METHODS)[number];
export type ConfidenceLevel = (typeof CONFIDENCE_LEVELS)[number];
export type NextStep = (typeof NEXT_STEPS)[number];

/** Field limits mirror `updateResearchMissionSchema` and the Prisma column sizes. */
export const TIER0_LIMITS = {
  priorKnowledge: 2000,
  observations: 3000,
  surprises: 2000,
  currentConclusion: 2000,
  confidenceRationale: 1000,
  decision: 2000,
  decisionMaker: 500,
  decisionRationale: 1000,
} as const;

export type Tier0Inquiry = {
  priorKnowledge: string | null;
  learningMethods: LearningMethod[];
  observations: string | null;
  surprises: string | null;
  currentConclusion: string | null;
  confidence: ConfidenceLevel | null;
  confidenceRationale: string | null;
  nextStep: NextStep | null;
  decision: string | null;
  decisionMaker: string | null;
  decisionRationale: string | null;
};

/** Projects the inquiry fields of a mission row into the management DTO. */
export function pickTier0Inquiry(mission: Tier0Inquiry): Tier0Inquiry {
  return {
    priorKnowledge: mission.priorKnowledge,
    learningMethods: [...mission.learningMethods],
    observations: mission.observations,
    surprises: mission.surprises,
    currentConclusion: mission.currentConclusion,
    confidence: mission.confidence,
    confidenceRationale: mission.confidenceRationale,
    nextStep: mission.nextStep,
    decision: mission.decision,
    decisionMaker: mission.decisionMaker,
    decisionRationale: mission.decisionRationale,
  };
}

export type Tier0Draft = {
  priorKnowledge: string;
  learningMethods: LearningMethod[];
  observations: string;
  surprises: string;
  currentConclusion: string;
  confidence: ConfidenceLevel | '';
  confidenceRationale: string;
  nextStep: NextStep | '';
  decision: string;
  decisionMaker: string;
  decisionRationale: string;
};

const EMPTY_DRAFT: Tier0Draft = {
  priorKnowledge: '', learningMethods: [], observations: '', surprises: '', currentConclusion: '', confidence: '',
  confidenceRationale: '', nextStep: '', decision: '', decisionMaker: '', decisionRationale: '',
};

/** Turns stored values into editable form state; unanswered (null) fields start empty. */
export function toTier0Draft(inquiry: Tier0Inquiry): Tier0Draft {
  const answered = Object.entries(inquiry).filter(([, value]) => value !== null);
  return { ...EMPTY_DRAFT, ...Object.fromEntries(answered) };
}

/**
 * Builds the `updateResearchMissionAction` input. Unset choices are sent as null so a saved choice can be cleared, and the
 * what/who/why decision fields are only sent when the chosen next step is a decision.
 */
export function buildTier0Payload(missionId: string, draft: Tier0Draft) {
  return {
    missionId,
    priorKnowledge: draft.priorKnowledge,
    learningMethods: draft.learningMethods,
    observations: draft.observations,
    surprises: draft.surprises,
    currentConclusion: draft.currentConclusion,
    confidence: draft.confidence || null,
    confidenceRationale: draft.confidenceRationale,
    nextStep: draft.nextStep || null,
    ...(draft.nextStep === 'DECIDE'
      ? { decision: draft.decision, decisionMaker: draft.decisionMaker, decisionRationale: draft.decisionRationale }
      : {}),
  };
}
