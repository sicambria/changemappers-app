import { z } from 'zod';

export const createResearchMissionSchema = z.object({
  initiativeId: z.cuid(),
  question: z.string().trim().min(5).max(500),
  whyItMatters: z.string().trim().min(5).max(1000),
  whoKnows: z.string().trim().max(1000).optional(),
  whoIsAffected: z.string().trim().max(1000).optional(),
  whoMayBeMissing: z.string().trim().max(1000).optional(),
  askedBy: z.string().trim().max(500).optional(),
  supportAndResources: z.string().trim().max(1000).optional(),
  decisionAuthority: z.string().trim().max(500).optional(),
  responseCommitment: z.string().trim().max(1000).optional(),
  consentConfirmed: z.boolean(),
  privacyRisk: z.boolean(),
  harmRisk: z.boolean(),
  powerPressureRisk: z.boolean(),
  riskResolution: z.string().trim().max(2000).optional(),
}).strict();

export const updateResearchMissionSchema = createResearchMissionSchema.omit({ initiativeId: true }).partial().extend({
  missionId: z.cuid(),
  priorKnowledge: z.string().trim().max(2000).optional(),
  learningMethods: z.array(z.enum(['LOOK', 'LISTEN', 'COMPARE', 'TRY'])).max(4).optional(),
  observations: z.string().trim().max(3000).optional(),
  surprises: z.string().trim().max(2000).optional(),
  currentConclusion: z.string().trim().max(2000).optional(),
  confidence: z.enum(['LOW', 'MEDIUM', 'HIGH']).nullable().optional(),
  confidenceRationale: z.string().trim().max(1000).optional(),
  nextStep: z.enum(['KEEP_LEARNING', 'TRY_SOMETHING', 'DECIDE', 'SHARE_FINDING', 'STOP', 'NEW_QUESTION']).nullable().optional(),
  decision: z.string().trim().max(2000).optional(),
  decisionMaker: z.string().trim().max(500).optional(),
  decisionRationale: z.string().trim().max(1000).optional(),
  riskResolution: z.string().trim().max(2000).optional(),
  capabilityGained: z.string().trim().max(2000).optional(),
  whatShouldContinue: z.string().trim().max(2000).optional(),
  adaptationForOthers: z.string().trim().max(2000).optional(),
});

export const transitionResearchMissionSchema = z.object({
  missionId: z.cuid(),
  status: z.enum(['FRAMING', 'CONVENING', 'EXPLORING', 'TESTING', 'SYNTHESIZING', 'DECIDING', 'ACTING', 'FOLLOWING_UP', 'CLOSED']),
  reason: z.string().trim().max(500).optional(),
});

export const inviteResearchMemberSchema = z.object({
  missionId: z.cuid(),
  recipientEmail: z.email().max(320),
  roleType: z.enum(['CONTRIBUTOR', 'STEWARD', 'NODE_FACILITATOR', 'SYSTEMS_STEWARD']),
});

export const findingSchema = z.object({
  missionId: z.cuid(),
  claim: z.string().trim().min(5).max(2000),
  claimType: z.string().trim().min(2).max(40),
  scope: z.string().trim().min(2).max(1000),
  confidence: z.enum(['LOW', 'MEDIUM', 'HIGH']),
  limitations: z.string().trim().max(2000).optional(),
  alternativeExplanations: z.string().trim().max(2000).optional(),
  unknowns: z.string().trim().max(2000).optional(),
});

export const publicSlugSchema = z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/).max(100);

export const generativeAnswerSchema = z.object({
  missionId: z.cuid(),
  answer: z.enum(['capabilityGained', 'whatShouldContinue', 'adaptationForOthers']),
  publish: z.boolean(),
}).strict();

export const researchLinkSchema = z.object({
  missionId: z.cuid(),
  findingId: z.cuid().optional(),
  targetType: z.enum(['SIGNAL', 'CASE', 'EVENT', 'PITCH', 'SYSTEMS_CANVAS', 'ENERGY_CANVAS', 'COMMUNITY', 'BOARD', 'INITIATIVE', 'EXTERNAL']),
  targetId: z.cuid().optional(),
  targetUrl: z.url().max(1000).optional(),
  title: z.string().trim().min(2).max(300),
  note: z.string().trim().max(1000).optional(),
  isPublic: z.boolean(),
}).strict().superRefine((value, context) => {
  if (value.targetType === 'EXTERNAL' && !value.targetUrl) {
    context.addIssue({ code: 'custom', path: ['targetUrl'], message: 'External links require a URL.' });
  }
  if (value.targetType !== 'EXTERNAL' && !value.targetId) {
    context.addIssue({ code: 'custom', path: ['targetId'], message: 'Internal links require a target id.' });
  }
});
