import { randomUUID } from 'node:crypto';
import prisma, { Visibility, Prisma } from '@/lib/prisma';
import { bustRecommendationCacheForUser } from '@/lib/matchmaking/recommendation-cache';
import { decryptHighRiskContent, isEncryptedHighRiskContent } from '@/lib/high-risk-content-crypto';
import { buildLearnHubErasureOperations, buildLearnHubExportDomains } from './learn-hub';
import { erasedAccountRightsAndChoices } from './erased-account-fields';

const DIRECT_MESSAGE_ENCRYPTION_CONTEXT = 'changemappers:direct-message:v1';

// B-F10: a rotated/missing export key must not 500 the whole Art. 15 export
// (availability). Per-message degrade: undecryptable rows keep their metadata
// with a marker instead of throwing through buildGdprExportPayload.
function decryptDirectMessageRows<T extends { content?: string | null }>(messages: T[]): T[] {
  return messages.map((message) => {
    if (typeof message.content !== 'string' || !isEncryptedHighRiskContent(message.content)) {
      return message;
    }
    try {
      return { ...message, content: decryptHighRiskContent(message.content, DIRECT_MESSAGE_ENCRYPTION_CONTEXT) };
    } catch {
      return { ...message, content: '[undecryptable — export key mismatch]' };
    }
  });
}

type GdprPrismaClient = typeof prisma;

export const GDPR_USER_RELATION_COVERAGE = [
  'AuditLog',
  'experimentalFeatureAssignments',
  'createdBacklogItems',
  'BacklogResonance',
  'Board',
  'CanvasNodeComment',
  'CoachMeConsent',
  'CoachMeSession',
  'CoachingOffer',
  'CoachingRequest',
  'claimedCommunities',
  'ownedCommunities',
  'communityMemberships',
  'ownedNetworks',
  'phenomenaDatasetsStewarded',
  'phenomenaImportRunsInitiated',
  'phenomenaSavedViews',
  'phenomenaShareGrants',
  'phenomenaCanvasEvidenceBindings',
  'requestedNetworkMemberships',
  'networkRetrospectives',
  'CompassProfile',
  'receivedConnections',
  'sentConnections',
  'ContributionOffer',
  'ContributionRequest',
  'EnergyCanvas',
  'EnergyEntity',
  'EnergyPatternEntry',
  'EnergyRelation',
  'claimedEvents',
  'hostedEvents',
  'eventRsvps',
  'eventOrganizerRoles',
  'FeedComment',
  'FeedCommentReaction',
  'FeedPostReaction',
  'FeedPostRdgAnnotation',
  'FeedPostTagAnnotation',
  'FeedMention',
  'FeedPost',
  'Feedback',
  'ideaPosts',
  'ideaVotes',
  'ideaComments',
  'CaseWithProvenance',
  'ForwardReciprocityPrompt',
  'assignedInitiatives',
  'createdInitiatives',
  'InitiativeRole',
  'InitiativeUpdate',
  'researchMemberships',
  'researchInvitations',
  'authoredResearchFindings',
  'createdResearchLinks',
  'InterventionRecord',
  'createdInvites',
  'receivedInvites',
  'revokedInvites',
  'campaigns',
  'IssueDispute',
  'IssueVouch',
  'givenAppreciations',
  'receivedAppreciations',
  'MatchRejectionLog',
  'MentorProfile',
  'MentoringRequest',
  'receivedMessages',
  'sentMessages',
  'refreshTokenSessions',
  'twoFactorBackupCodes',
  'sentNotifications',
  'Notification',
  'PageVisitLog',
  'PatternLibraryEntry',
  'PeerSupportOffer',
  'PeerSupportRequest',
  'Pitch',
  'PitchEndorsement',
  'ProjectReflection',
  'ReflectionRecord',
  'filedReports',
  'targetedReports',
  'RootCauseDiagnostic',
  'SavedVolunteerOpportunity',
  'SchedulingPoll',
  'SchedulingResponse',
  'Story',
  'StoryComment',
  'SocialIssue',
  'SystemsCanvas',
  'SystemsCanvasNode',
  'invitedBy',
  'TrainingOffer',
  'TrainingRequest',
  'Course',
  'Enrollment',
  'Certificate',
  'invitedUsers',
  'functionalProfile',
  'interests',
  'onboardingState',
  'onboardingJourneySteps',
  'skills',
  'values',
  'VolunteerApplication',
  'VolunteerOpportunity',
  'interestedCauses',
  'mainCauses',
  'managedCauses',
  'weakSignals',
  'signalResonanceVotes',
  'signalCorroborations',
  'weakSignalPatterns',
  'signalCollections',
  'signalCollectionItems',
  'signalProjectLinks',
  'signalCommunityLinks',
  'announcementAcks',
] as const;

export const GDPR_USER_DATA_INVENTORY = [
  'account.profile',
  'account.functionalProfile',
  'account.onboardingState',
  'account.onboardingJourneySteps',
  'account.skills',
  'account.values',
  'account.interests',
  'learning.courses',
  'learning.enrollments',
  'learning.progress',
  'learning.submissions',
  'learning.certificates',
  'communications.directMessages',
  'communications.notifications',
  'communications.invitations',
  'social.connections',
  'social.feedPosts',
  'social.feedComments',
  'social.feedReactions',
  'social.feedAnnotations',
  'social.feedMentions',
  'projects.pitches',
  'support.coachMeConsent',
  'support.coachMeSessions',
  'communities.memberships',
  'events.rsvps',
  'events.organizerRoles',
  'scheduling.polls',
  'scheduling.responses',
  'trust.reports',
  'operations.auditLogs',
  'operations.pageVisits',
  'operations.refreshTokenSessions',
  'operations.experimentalFeatureAssignments',
  'operations.campaigns',
  'operations.matchRejections',
  'commons.backlog',
  'commons.boardsAndCanvases',
  'commons.caseProvenance',
  'commons.phenomena',
  'reciprocity.forwardPrompts',
  'commons.issuesSignalsStories',
  'modalities.coaching',
  'modalities.contribution',
  'modalities.mentoring',
  'modalities.peerSupport',
  'modalities.training',
  'modalities.volunteering',
  'projects.initiatives',
  'projects.jointActionResearch',
  'networks.retrospectives',
  'networks.memberships',
  'feedback.submissions',
  'community.ideas',
] as const;

export type GdprUserDataInventoryItem = (typeof GDPR_USER_DATA_INVENTORY)[number];

function anonymizedEmailFor(userId: string): string {
  return `deleted-${userId}@changemappers.deleted`;
}

type GdprDelegateMethod = (args: Record<string, unknown>) => Prisma.PrismaPromise<unknown>;
type GdprDelegate = Partial<Record<'findMany' | 'findUnique' | 'deleteMany' | 'updateMany', GdprDelegateMethod>>;

function getDelegate(client: GdprPrismaClient, model: string): GdprDelegate {
  return (client as unknown as Record<string, GdprDelegate>)[model] ?? {};
}

function callDelegate(
  client: GdprPrismaClient,
  model: string,
  method: 'findMany' | 'findUnique' | 'deleteMany' | 'updateMany',
  args: Record<string, unknown>,
): Prisma.PrismaPromise<unknown> {
  const delegate = getDelegate(client, model);
  const fn = delegate[method];
  if (!fn) throw new Error(`GDPR delegate missing: ${model}.${method}`);
  return fn(args);
}

function findMany(client: GdprPrismaClient, model: string, where: Record<string, unknown>) {
  return callDelegate(client, model, 'findMany', { where });
}

function deleteMany(client: GdprPrismaClient, model: string, where: Record<string, unknown>) {
  return callDelegate(client, model, 'deleteMany', { where });
}

function updateMany(client: GdprPrismaClient, model: string, where: Record<string, unknown>, data: Record<string, unknown>) {
  return callDelegate(client, model, 'updateMany', { where, data });
}

function buildExtendedUserErasureOperations(client: GdprPrismaClient, userId: string, erasedAt: Date): Prisma.PrismaPromise<unknown>[] {
  return [
    deleteMany(client, 'backlogResonance', { userId }),
    updateMany(client, 'backlogItem', { createdById: userId }, { title: 'Deleted backlog item', description: '[deleted]' }),
    updateMany(client, 'board', { ownerId: userId }, { ownerId: null, deletedAt: erasedAt }),
    updateMany(client, 'canvasNodeComment', { authorId: userId }, { content: '[deleted]', deletedAt: erasedAt }),
    updateMany(client, 'coachingOffer', { coachId: userId }, { coacheeKnow: '[deleted]', isArchived: true }),
    updateMany(client, 'coachingRequest', { requesterId: userId }, { stuckOn: '[deleted]', shiftsWanted: '[deleted]', isWithdrawn: true }),
    updateMany(client, 'contributionOffer', { offererId: userId }, { prerequisites: null, isArchived: true }),
    updateMany(client, 'contributionRequest', { requesterId: userId }, { whatNeeded: '[deleted]', alreadyTried: null, willDoWith: null, isWithdrawn: true }),
    updateMany(client, 'mentorProfile', { userId }, { whatCanOffer: '[deleted]', professionalUrl: null, isArchived: true }),
    updateMany(client, 'mentoringRequest', { requesterId: userId }, { inflectionPoint: '[deleted]', guidanceSought: '[deleted]', isWithdrawn: true }),
    updateMany(client, 'peerSupportOffer', { offererId: userId }, { boundaryStatement: '[deleted]', isArchived: true, isPaused: true }),
    updateMany(client, 'peerSupportRequest', { requesterId: userId }, { whatSupportLooks: '[deleted]', whatNotLooking: '[deleted]', isWithdrawn: true }),
    updateMany(client, 'trainingOffer', { creatorId: userId }, { description: '[deleted]', professionalUrl: null, isArchived: true, city: null, cityLat: null, cityLng: null }),
    updateMany(client, 'trainingRequest', { requesterId: userId }, { skillGapDescription: '[deleted]', isWithdrawn: true }),
    updateMany(client, 'feedback', { userId }, { userId: null, expectation: '[deleted]', reality: '[deleted]', improvement: null, otherComment: null, metadata: {} }),
    updateMany(client, 'event', { hostId: userId }, { deletedAt: erasedAt, description: null, address: null, onlineLink: null, facebookEventUrl: null, latitude: null, longitude: null }),
    deleteMany(client, 'eventOrganizer', { userId }),
    updateMany(client, 'caseWithProvenance', { authorId: userId }, { contributorNotes: null, attribution: 'Deleted user', lineageAcknowledgment: null }),
    deleteMany(client, 'forwardReciprocityPrompt', { userId }),
    deleteMany(client, 'experimentalFeatureAssignment', { userId }),
    updateMany(client, 'user', { invitedById: userId }, { invitedById: null }),
    // Phenomena catalog/import records are public operational metadata; detach the
    // erased steward/initiator while retaining the dataset and import audit trail.
    updateMany(client, 'phenomenaDataset', { stewardId: userId }, { stewardId: null }),
    updateMany(client, 'phenomenaImportRun', { initiatedById: userId }, { initiatedById: null }),
    deleteMany(client, 'phenomenaShareGrant', { ownerId: userId }),
    deleteMany(client, 'phenomenaCanvasEvidenceBinding', { ownerId: userId }),
    deleteMany(client, 'phenomenaSavedView', { ownerId: userId }),
    updateMany(client, 'compassProfile', { userId }, { northStar: null, originQuestion: null, biographyEntries: {}, communicationNote: null, conflictStyleNote: null, emotionalPattern: null, energyPatterns: null, experiments: {}, riskFears: null, storyShift: null, storyVision: null, storyWhy: null, supportNetwork: {}, translationMap: {} }),
    updateMany(client, 'energyCanvas', { createdById: userId }, { description: null, stateReason: null, deletedAt: erasedAt }),
    updateMany(client, 'energyEntity', { createdById: userId }, { roleLabel: 'Deleted entity', notes: null, widgetContent: null, deletedAt: erasedAt }),
    updateMany(client, 'energyRelation', { createdById: userId }, { notes: null, patternDetected: null, deletedAt: erasedAt }),
    updateMany(client, 'energyPatternEntry', { proposedById: userId }, { definition: '[deleted]', mechanismDescription: '[deleted]', realWorldExamples: '[deleted]', status: 'RETIRED' }),
    updateMany(client, 'patternLibraryEntry', { proposedById: userId }, { requirements: null, limitations: null, examples: null, status: 'RETIRED' }),
    updateMany(client, 'initiative', { createdById: userId }, { description: '[deleted]', why: '[deleted]', archivedAt: erasedAt, archiveReason: 'Author erased' }),
    updateMany(client, 'initiative', { assigneeId: userId }, { assigneeId: null }),
    deleteMany(client, 'initiativeRole', { userId }),
    updateMany(client, 'initiativeUpdate', { authorId: userId }, { narrative: '[deleted]', whatShifting: null, whatHard: null, helpNeeded: null, publicConsentAt: null, publishedAt: null, allowPublicAttribution: false }),
    updateMany(client, 'researchMission', { initiative: { createdById: userId } }, { question: '[deleted]', whyItMatters: '[deleted]', whoKnows: null, whoIsAffected: null, whoMayBeMissing: null, askedBy: null, supportAndResources: null, decisionAuthority: null, responseCommitment: null, priorKnowledge: null, observations: null, surprises: null, currentConclusion: null, confidence: null, confidenceRationale: null, nextStep: null, learningMethods: [], decision: null, decisionMaker: null, decisionRationale: null, riskResolution: null, capabilityGained: null, whatShouldContinue: null, adaptationForOthers: null, publishedAt: null, publicSlug: null, capabilityGainedPublishedAt: null, whatShouldContinuePublishedAt: null, adaptationForOthersPublishedAt: null, status: 'CLOSED', closureReason: 'Owner erased' }),
    deleteMany(client, 'researchMembership', { userId }),
    // AUDIT-20261018-004: erasure deleted memberships by userId but the export
    // reads OR(userId, invitedById) — inviter linkage survived. Null it here
    // (SetNull parity with the schema onDelete); the deleteMany above and this
    // updateMany are disjoint unless a user invited themselves, where delete wins.
    updateMany(client, 'researchMembership', { invitedById: userId }, { invitedById: null }),
    updateMany(client, 'researchFinding', { authorId: userId }, { claim: '[deleted]', scope: '[deleted]', limitations: null, alternativeExplanations: null, unknowns: null, authorId: null, status: 'DRAFT', publishedAt: null }),
    updateMany(client, 'researchLink', { createdById: userId }, { createdById: null, note: null, isPublic: false }),
    updateMany(client, 'interventionRecord', { authorId: userId }, { reflection: '[deleted]' }),
    // 2026-06-18 audit G2 (Art. 17): MentoringFeedback.authorId and
    // PeerSupportFeedback.authorId are bare String fields with no @relation to
    // User, so deleting a user never cascades to them. Scrub their free-text PII
    // by authorId, mirroring interventionRecord. The bare-authorId guard in
    // gdpr-user-data.test.ts asserts every such model is covered here.
    updateMany(client, 'mentoringFeedback', { authorId: userId }, { reflection: '[deleted]' }),
    updateMany(client, 'peerSupportFeedback', { authorId: userId }, { publicNote: null }),
    // B-F2 major (Art. 17, 20261018-gdpr-engagement-feedback-residue): the
    // engagement + feedback layer hangs off offer/request rows, not User, so the
    // direct-relation guard never saw it. Relation-filtered wheres keep every
    // op inside this single erasure transaction (no pre-read round-trip).
    // Free-text PII reachable via the 1-hop chain is scrubbed in place; shared
    // engagement rows survive for the counterparty (scrub, not delete).
    updateMany(client, 'coachingEngagement', { OR: [{ offer: { coachId: userId } }, { request: { requesterId: userId } }] }, { arcLength: '[deleted]', checkInRhythm: null }),
    updateMany(client, 'coachingFeedback', { CoachingEngagement: { OR: [{ offer: { coachId: userId } }, { request: { requesterId: userId } }] } }, { coacheeReflection: '[deleted]', coachObservation: '[deleted]' }),
    // TrainingEngagement carries no free-text fields (status only) — no scrub
    // op; its feedback is covered below.
    updateMany(client, 'trainingFeedback', { TrainingEngagement: { OR: [{ offer: { creatorId: userId } }, { request: { requesterId: userId } }] } }, { learnerReflection: '[deleted]', trainerObservation: '[deleted]' }),
    updateMany(client, 'mentoringRelationship', { OR: [{ mentor: { userId } }, { request: { requesterId: userId } }] }, { arcLength: '[deleted]', checkInRhythm: '[deleted]' }),
    updateMany(client, 'contributionFeedback', { connection: { OR: [{ offer: { offererId: userId } }, { request: { requesterId: userId } }] } }, { publicReflection: '[deleted]' }),
    // Counterparty-authored second-hop feedback about the erased subject is
    // reachable only via the relationship/connection chain, never by authorId,
    // so it needs the same relation-filtered scrub as the coaching/training/
    // contribution feedbacks above (independent-review round, 2026-10-19).
    updateMany(client, 'mentoringFeedback', { MentoringRelationship: { OR: [{ mentor: { userId } }, { request: { requesterId: userId } }] } }, { reflection: '[deleted]' }),
    updateMany(client, 'peerSupportFeedback', { PeerSupportConnection: { OR: [{ offer: { offererId: userId } }, { request: { requesterId: userId } }] } }, { publicNote: null }),
    // ContributionConnection carries no free-text fields (status only) — no
    // scrub op; its feedback is covered above. PeerSupportConnection.arcLength
    // is a nullable free-text field, so it is nulled via the same chain.
    updateMany(client, 'peerSupportConnection', { OR: [{ offer: { offererId: userId } }, { request: { requesterId: userId } }] }, { arcLength: null }),
    // B-F6: EnergySnapshot.createdBy + ExperimentalFeatureAssignment.createdBy
    // are bare String provenance with no FK (schema.prisma:663/:1976) — matched
    // by value, not relation. No migration per scope; the bare string is assumed (documented, not proven) to hold only the
    // authorizer/creator userId written at creation time; value-match keeps
    // this correct even if the assumption ever weakens.
    updateMany(client, 'energySnapshot', { createdBy: userId }, { createdBy: '[deleted]' }),
    updateMany(client, 'experimentalFeatureAssignment', { createdBy: userId }, { createdBy: '[deleted]' }),
    deleteMany(client, 'issueDispute', { userId }),
    deleteMany(client, 'issueVouch', { userId }),
    deleteMany(client, 'appreciate', { OR: [{ giverId: userId }, { targetUserId: userId }] }),
    updateMany(client, 'story', { authorId: userId }, { title: 'Deleted story', summary: '[deleted]', context: '[deleted]', challenge: '[deleted]', whatHappened: '[deleted]', outcome: '[deleted]', lessonsLearned: '[deleted]', retrospectiveWhatWorked: null, retrospectiveWhatToChange: null, retrospectiveAdvice: null }),
    updateMany(client, 'storyComment', { authorId: userId }, { content: '[deleted]' }),
    // §9 gdpr-erasure-coord-nulling-parity: null latitude/longitude too (matching the
    // event/volunteerOpportunity erasure paths) so no precise location survives erasure.
    updateMany(client, 'socialIssue', { createdById: userId }, { description: null, sources: [], locationName: null, latitude: null, longitude: null, deletedAt: erasedAt }),
    updateMany(client, 'weakSignal', { createdById: userId }, { description: '[deleted]', context: null, sourceUrl: null, locationName: null, latitude: null, longitude: null, deletedAt: erasedAt }),
    deleteMany(client, 'signalResonanceVote', { userId }),
    updateMany(client, 'signalCorroboration', { userId }, { evidence: '[deleted]', sourceUrl: null }),
    updateMany(client, 'weakSignalPattern', { proposedById: userId }, { description: '[deleted]', hypothesis: null, status: 'RETIRED' }),
    updateMany(client, 'signalCollection', { createdById: userId }, { description: null }),
    deleteMany(client, 'signalCollectionItem', { addedById: userId }),
    updateMany(client, 'signalProjectLink', { linkedById: userId }, { note: null }),
    updateMany(client, 'signalCommunityLink', { linkedById: userId }, { note: null }),
    updateMany(client, 'systemsCanvas', { createdById: userId }, { description: null, diagramXml: null, status: 'ARCHIVED' }),
    updateMany(client, 'systemsCanvasNode', { createdById: userId }, { title: 'Deleted node', description: null, deletedAt: erasedAt }),
    deleteMany(client, 'projectReflection', { userId }),
    deleteMany(client, 'reflectionRecord', { userId }),
    deleteMany(client, 'rootCauseDiagnostic', { authorId: userId }),
    deleteMany(client, 'savedVolunteerOpportunity', { userId }),
    updateMany(client, 'volunteerApplication', { volunteerId: userId }, { message: null, availabilityDetails: null, relevantExperience: null, volunteerFeedback: null, requesterFeedback: null, cancelledAt: erasedAt }),
    updateMany(client, 'volunteerOpportunity', { requesterId: userId }, { description: null, location: null, latitude: null, longitude: null, equipmentNeeded: null, dressCode: null, expectedImpact: null, impactMeasurement: null, moreInfoUrl: null, deletedAt: erasedAt }),
    deleteMany(client, 'announcementAck', { userId }),
    deleteMany(client, 'communityMember', { userId }),
    // NetworkMembership.requestedById is provenance only — null it so the org↔network
    // affiliation survives the requester's erasure (the network keeps its members). The
    // network's own owner FK is retained as an anonymized tombstone (like ownedCommunities).
    updateMany(client, 'networkMembership', { requestedById: userId }, { requestedById: null }),
    // NetworkRetrospective.authorId is a required FK (Restrict) → the retrospective is shared
    // network learning content that survives its author's erasure; scrub its free-text in place
    // (mirrors InitiativeUpdate) rather than cascading.
    updateMany(client, 'networkRetrospective', { authorId: userId }, { title: 'Deleted retrospective', publicNarrative: '[deleted]' }),
    deleteMany(client, 'eventRsvp', { userId }),
    deleteMany(client, 'userOnboardingJourneyStep', { userId }),
    // Community ideas: votes deleted (like BacklogResonance); idea posts + comments scrub-retained
    // in place for community continuity (like Story/Initiative/StoryComment). User row is anonymized,
    // not deleted, so the Restrict FKs on createdById/userId hold.
    deleteMany(client, 'ideaVote', { userId }),
    updateMany(client, 'ideaComment', { userId }, { content: '[deleted]' }),
    updateMany(client, 'ideaPost', { createdById: userId }, { title: 'Deleted idea', description: '[deleted]', tags: [], rdgTags: [] }),
    // AUDIT-20261108-001 Learn Hub ops live in ./learn-hub (split for the
    // god-file ratchet); same child-first + scrub-retain semantics.
    ...buildLearnHubErasureOperations(client, userId),
  ];
}

async function buildExtendedGdprExportDomains(client: GdprPrismaClient, userId: string) {
  const [
    backlogItems,
    backlogResonances,
    boards,
    canvasNodeComments,
    coachingOffers,
    coachingRequests,
    contributionOffers,
    contributionRequests,
    mentorProfiles,
    mentoringRequests,
    peerSupportOffers,
    peerSupportRequests,
    trainingOffers,
    trainingRequests,
    feedback,
    compassProfiles,
    eventOrganizerRoles,
    caseProvenance,
    forwardPrompts,
    energyCanvases,
    energyEntities,
    energyRelations,
    energyPatternEntries,
    patternLibraryEntries,
    hostedEvents,
    initiativesCreated,
    initiativesAssigned,
    initiativeRoles,
    initiativeUpdates,
    researchMemberships,
    networkRetrospectives,
    researchFindings,
    researchLinks,
    interventionRecords,
    issueDisputes,
    issueVouches,
    appreciationsGiven,
    appreciationsReceived,
    stories,
    storyComments,
    socialIssues,
    weakSignals,
    signalResonanceVotes,
    signalCorroborations,
    weakSignalPatterns,
    signalCollections,
    signalCollectionItems,
    signalProjectLinks,
    signalCommunityLinks,
    systemsCanvases,
    systemsCanvasNodes,
    phenomenaSavedViews,
    phenomenaShareGrants,
    phenomenaCanvasEvidenceBindings,
    projectReflections,
    reflectionRecords,
    rootCauseDiagnostics,
    savedVolunteerOpportunities,
    volunteerApplications,
    volunteerOpportunities,
    announcementAcks,
    ideaPosts,
    ideaVotes,
    ideaComments,
    experimentalFeatureAssignments,
    coachingEngagements,
    coachingFeedbacks,
    trainingEngagements,
    trainingFeedbacks,
    mentoringRelationships,
    mentoringFeedbacks,
    peerSupportConnections,
    contributionConnections,
    contributionFeedbacks,
    peerSupportFeedbacks,
  ] = await Promise.all([
    findMany(client, 'backlogItem', { createdById: userId }),
    findMany(client, 'backlogResonance', { userId }),
    findMany(client, 'board', { ownerId: userId }),
    findMany(client, 'canvasNodeComment', { authorId: userId }),
    findMany(client, 'coachingOffer', { coachId: userId }),
    findMany(client, 'coachingRequest', { requesterId: userId }),
    findMany(client, 'contributionOffer', { offererId: userId }),
    findMany(client, 'contributionRequest', { requesterId: userId }),
    findMany(client, 'mentorProfile', { userId }),
    findMany(client, 'mentoringRequest', { requesterId: userId }),
    findMany(client, 'peerSupportOffer', { offererId: userId }),
    findMany(client, 'peerSupportRequest', { requesterId: userId }),
    findMany(client, 'trainingOffer', { creatorId: userId }),
    findMany(client, 'trainingRequest', { requesterId: userId }),
    findMany(client, 'feedback', { userId }),
    findMany(client, 'compassProfile', { userId }),
    findMany(client, 'eventOrganizer', { userId }),
    findMany(client, 'caseWithProvenance', { authorId: userId }),
    findMany(client, 'forwardReciprocityPrompt', { userId }),
    findMany(client, 'energyCanvas', { createdById: userId }),
    findMany(client, 'energyEntity', { createdById: userId }),
    findMany(client, 'energyRelation', { createdById: userId }),
    findMany(client, 'energyPatternEntry', { proposedById: userId }),
    findMany(client, 'patternLibraryEntry', { proposedById: userId }),
    findMany(client, 'event', { hostId: userId }),
    findMany(client, 'initiative', { createdById: userId }),
    findMany(client, 'initiative', { assigneeId: userId }),
    findMany(client, 'initiativeRole', { userId }),
    findMany(client, 'initiativeUpdate', { authorId: userId }),
    findMany(client, 'researchMembership', { OR: [{ userId }, { invitedById: userId }] }),
    findMany(client, 'networkRetrospective', { authorId: userId }),
    findMany(client, 'researchFinding', { authorId: userId }),
    findMany(client, 'researchLink', { createdById: userId }),
    findMany(client, 'interventionRecord', { authorId: userId }),
    findMany(client, 'issueDispute', { userId }),
    findMany(client, 'issueVouch', { userId }),
    findMany(client, 'appreciate', { giverId: userId }),
    findMany(client, 'appreciate', { targetUserId: userId }),
    findMany(client, 'story', { authorId: userId }),
    findMany(client, 'storyComment', { authorId: userId }),
    findMany(client, 'socialIssue', { createdById: userId }),
    findMany(client, 'weakSignal', { createdById: userId }),
    findMany(client, 'signalResonanceVote', { userId }),
    findMany(client, 'signalCorroboration', { userId }),
    findMany(client, 'weakSignalPattern', { proposedById: userId }),
    findMany(client, 'signalCollection', { createdById: userId }),
    findMany(client, 'signalCollectionItem', { addedById: userId }),
    findMany(client, 'signalProjectLink', { linkedById: userId }),
    findMany(client, 'signalCommunityLink', { linkedById: userId }),
    findMany(client, 'systemsCanvas', { createdById: userId }),
    findMany(client, 'systemsCanvasNode', { createdById: userId }),
    findMany(client, 'phenomenaSavedView', { ownerId: userId }),
    findMany(client, 'phenomenaShareGrant', { ownerId: userId }),
    findMany(client, 'phenomenaCanvasEvidenceBinding', { ownerId: userId }),
    findMany(client, 'projectReflection', { userId }),
    findMany(client, 'reflectionRecord', { userId }),
    findMany(client, 'rootCauseDiagnostic', { authorId: userId }),
    findMany(client, 'savedVolunteerOpportunity', { userId }),
    findMany(client, 'volunteerApplication', { volunteerId: userId }),
    findMany(client, 'volunteerOpportunity', { requesterId: userId }),
    findMany(client, 'announcementAck', { userId }),
    findMany(client, 'ideaPost', { createdById: userId }),
    findMany(client, 'ideaVote', { userId }),
    findMany(client, 'ideaComment', { userId }),
    findMany(client, 'experimentalFeatureAssignment', { userId }),
    // B-F2 export half: same 1-hop relation filters as the erasure ops above,
    // so Art. 15 completes what Art. 17 removes.
    findMany(client, 'coachingEngagement', { OR: [{ offer: { coachId: userId } }, { request: { requesterId: userId } }] }),
    findMany(client, 'coachingFeedback', { CoachingEngagement: { OR: [{ offer: { coachId: userId } }, { request: { requesterId: userId } }] } }),
    findMany(client, 'trainingEngagement', { OR: [{ offer: { creatorId: userId } }, { request: { requesterId: userId } }] }),
    findMany(client, 'trainingFeedback', { TrainingEngagement: { OR: [{ offer: { creatorId: userId } }, { request: { requesterId: userId } }] } }),
    findMany(client, 'mentoringRelationship', { OR: [{ mentor: { userId } }, { request: { requesterId: userId } }] }),
    findMany(client, 'mentoringFeedback', { MentoringRelationship: { OR: [{ mentor: { userId } }, { request: { requesterId: userId } }] } }),
    findMany(client, 'peerSupportConnection', { OR: [{ offer: { offererId: userId } }, { request: { requesterId: userId } }] }),
    findMany(client, 'contributionConnection', { OR: [{ offer: { offererId: userId } }, { request: { requesterId: userId } }] }),
    findMany(client, 'contributionFeedback', { connection: { OR: [{ offer: { offererId: userId } }, { request: { requesterId: userId } }] } }),
    findMany(client, 'peerSupportFeedback', { PeerSupportConnection: { OR: [{ offer: { offererId: userId } }, { request: { requesterId: userId } }] } }),
  ]);

  // Learn Hub + parity export domains (./learn-hub module, split for the
  // god-file ratchet).
  const learnHub = await buildLearnHubExportDomains(client, userId);

  return {
    commons: {
      backlog: { items: backlogItems, resonances: backlogResonances },
      boardsAndCanvases: { boards, canvasNodeComments, systemsCanvases, systemsCanvasNodes, energyCanvases, energySnapshots: learnHub.energySnapshots, energyEntities, energyRelations, energyPatternEntries, patternLibraryEntries, compassProfiles },
      caseProvenance,
      phenomena: { savedViews: phenomenaSavedViews, shareGrants: phenomenaShareGrants, canvasEvidenceBindings: phenomenaCanvasEvidenceBindings, ...learnHub.phenomena },
      issuesSignalsStories: {
        socialIssues,
        issueDisputes,
        issueVouches,
        weakSignals,
        signalResonanceVotes,
        signalCorroborations,
        weakSignalPatterns,
        signalCollections,
        signalCollectionItems,
        signalProjectLinks,
        signalCommunityLinks,
        stories,
        storyComments,
        appreciationsGiven,
        appreciationsReceived,
      },
    },
    modalities: {
      coaching: { offers: coachingOffers, requests: coachingRequests, engagements: coachingEngagements, feedback: coachingFeedbacks },
      contribution: { offers: contributionOffers, requests: contributionRequests, connections: contributionConnections, feedback: contributionFeedbacks },
      mentoring: { profiles: mentorProfiles, requests: mentoringRequests, relationships: mentoringRelationships, feedback: mentoringFeedbacks },
      peerSupport: { offers: peerSupportOffers, requests: peerSupportRequests, connections: peerSupportConnections, feedback: peerSupportFeedbacks },
      training: { offers: trainingOffers, requests: trainingRequests, engagements: trainingEngagements, feedback: trainingFeedbacks },
      volunteering: { saved: savedVolunteerOpportunities, applications: volunteerApplications, opportunities: volunteerOpportunities },
    },
    projects: { initiativesCreated, initiativesAssigned, initiativeRoles, initiativeUpdates, networkMemberships: learnHub.networkMemberships, networkRetrospectives, jointActionResearch: { memberships: researchMemberships, findings: researchFindings, links: researchLinks, missions: learnHub.researchMissions }, interventionRecords, projectReflections, reflectionRecords, rootCauseDiagnostics },
    feedback: { submissions: feedback },
    learning: learnHub.learning,
    events: { hosted: hostedEvents, organizerRoles: eventOrganizerRoles },
    announcementAcks,
    reciprocity: { forwardPrompts },
    community: { ideas: { posts: ideaPosts, votes: ideaVotes, comments: ideaComments } },
    experimentalFeatureAssignments,
    campaigns: learnHub.campaigns,
    matchRejectionLogs: learnHub.matchRejectionLogs,
    onboardingJourneySteps: learnHub.onboardingJourneySteps,
  };
}

export function buildUserErasureOperations(client: GdprPrismaClient, userId: string, erasedAt: Date = new Date()) {
  return [
    client.user.update({
      where: { id: userId },
      data: {
        deletedAt: erasedAt,
        // Defense-in-depth (AUDIT-20260628-006): stamp tokenInvalidatedAt so any still-valid
        // refresh token minted before erasure is rejected by the iat-vs-tokenInvalidatedAt
        // guard in refreshAccessToken, alongside the deletedAt guard.
        // Not serialized with the user-row lock or made monotonic like the other cutoff
        // writers: deletedAt is checked by getCurrentUser and refresh, so an erased account
        // cannot be revived by an earlier cutoff.
        tokenInvalidatedAt: erasedAt,
        scheduledDeletionAt: null,
        scheduledDeletionReason: null,
        inactiveAt: null,
        inactivityWarning30SentAt: null,
        inactivityWarning15SentAt: null,
        inactivityWarning3SentAt: null,
        inactivityFinalNoticeSentAt: null,
        processingRestricted: true,
        declineAlgorithmicMatching: true,
        showOnMap: false,
        profileVisibility: Visibility.CONNECTIONS,
        locationVisibility: Visibility.CONNECTIONS,
        name: 'Törölt felhasználó',
        displayName: 'Törölt felhasználó',
        email: anonymizedEmailFor(userId),
        passwordHash: '',
        invitedById: null,
        bio: null,
        motto: null,
        profilePhoto: null,
        coverImage: null,
        website: null,
        socialLinks: {},
        canHelpWith: null,
        lookingForHelp: null,
        calendlyUrl: null,
        showEmail: false,
        city: null,
        country: null,
        region: null,
        latitude: null,
        longitude: null,
        enjoyDoing: null,
        currentIntention: null,
        constraints: null,
        availabilityDetails: {},
        collaborationPreference: [],
        verificationToken: null,
        verificationTokenExpiry: null,
        // Art. 17 residue (Wave4-C): stable identifiers, outstanding auth tokens,
        // org free text, and JSON prefs must not survive erasure alongside the
        // already-cleared verificationToken.
        googleId: null,
        pronouns: null,
        primaryLanguage: null,
        spokenLanguages: [],
        uiLanguage: null,
        organizationName: null,
        organizationDescription: null,
        magicLinkToken: null,
        magicLinkTokenExpiry: null,
        resetToken: null,
        resetTokenExpiry: null,
        resetTokenClaimedAt: null,
        dashboardLayout: Prisma.JsonNull,
        bottomBarSettings: Prisma.JsonNull,
        invitationCode: null,
        didPublicKey: null,
        federationConsentAt: null,
        federationSettings: {},
        usedInviteCode: null,
        lastInviteSlotGranted: null,
        lastUnreadNotificationAt: null,
        lastReflectionReminderAt: null,
        reflectionReminderOptOut: false,
        featureVisibilityPreferences: Prisma.JsonNull,
        mainCommunity: null,
        rdgAreas: [],
        mainCauses: { set: [] },
        interestedCauses: { set: [] },
        managedCauses: { set: [] },
        ...erasedAccountRightsAndChoices(),
      },
    }),
    client.userSkill.deleteMany({ where: { userId } }),
    client.userValue.deleteMany({ where: { userId } }),
    client.userInterest.deleteMany({ where: { userId } }),
    client.userFunctionalProfile.deleteMany({ where: { userId } }),
    client.userOnboardingState.deleteMany({ where: { userId } }),
    client.refreshTokenSession.deleteMany({ where: { userId } }),
    client.twoFactorBackupCode.deleteMany({ where: { userId } }),
    client.pageVisitLog.deleteMany({ where: { userId } }),
    client.matchRejectionLog.deleteMany({ where: { OR: [{ targetUserId: userId }, { candidateUserId: userId }] } }),
    client.message.deleteMany({ where: { OR: [{ senderId: userId }, { receiverId: userId }] } }),
    client.notification.deleteMany({ where: { userId } }),
    client.notification.updateMany({ where: { senderId: userId }, data: { senderId: null } }),
    client.connection.deleteMany({ where: { OR: [{ senderId: userId }, { receiverId: userId }] } }),
    client.feedCommentReaction.deleteMany({ where: { userId } }),
    client.feedPostReaction.deleteMany({ where: { userId } }),
    client.feedPostRdgAnnotation.deleteMany({ where: { userId } }),
    client.feedPostTagAnnotation.deleteMany({ where: { userId } }),
    client.feedMention.deleteMany({ where: { mentionedUserId: userId } }),
    // B-F8: mentions are inbound-only by key (mentionedUserId) but the subject
    // also authors mentions inside their own posts/comments. Those rows
    // (keyed by post/comment author chain) would otherwise survive and keep
    // linking third parties to the erased author's content — delete them too.
    client.feedMention.deleteMany({
      where: { OR: [{ FeedPost: { authorId: userId } }, { FeedComment: { authorId: userId } }] },
    }),
    client.feedComment.updateMany({
      where: { authorId: userId },
      data: { content: '[deleted]', plainText: null, deletedAt: erasedAt },
    }),
    client.feedPost.updateMany({
      where: { authorId: userId },
      data: { content: null, plainText: null, attachments: {}, youtubeLinks: [], deletedAt: erasedAt },
    }),
    client.pitchEndorsement.deleteMany({ where: { endorserId: userId } }),
    client.pitch.updateMany({
      where: { authorId: userId },
      // AUDIT-20261018-005: explicit retention-by-scrub decision. Self-service
      // erasure keeps the User row as an anonymized tombstone, so pitches would
      // otherwise survive readable under it; hard delete instead destroys them
      // (Pitch.author onDelete: Cascade). Scrubbing here aligns both paths on
      // removal rather than content-retaining tombstones. Booleans/stage/status
      // are operational (non-PII) and retained for referential integrity.
      data: {
        name: 'Deleted pitch',
        summary: '[deleted]',
        location: '[deleted]',
        localContext: '[deleted]',
        systemicChallenge: '[deleted]',
        vision: '[deleted]',
        expectedOutcomes: '[deleted]',
        teamDescription: '[deleted]',
        experience: null,
        mainObstacles: '[deleted]',
        needsSkills: [],
        fundingAmount: null,
        fundingCurrency: null,
        needsKnowledge: null,
        needsOther: null,
        notInRoomAck: null,
        callToAction: '[deleted]',
        contactEmail: null,
        usePlatformMessaging: false,
        publishedAt: null,
        topicTags: [],
        evidenceLinks: [],
        protocolLabels: [],
        communityId: null,
        initiativeId: null,
        website: null,
        archivedAt: erasedAt,
      },
    }),
    client.coachMeSession.deleteMany({ where: { userId } }),
    client.coachMeConsent.deleteMany({ where: { userId } }),
    client.invite.deleteMany({ where: { createdById: userId } }),
    client.invite.updateMany({ where: { recipientId: userId }, data: { recipientId: null, recipientEmail: null } }),
    client.invite.updateMany({ where: { revokedById: userId }, data: { revokedById: null, revokeReason: null } }),
    // Campaign is operational admin content; only the creator link is personal. Null it; the campaign survives (mirrors auditLog.userId).
    client.campaign.updateMany({ where: { createdById: userId }, data: { createdById: null } }),
    client.schedulingPoll.updateMany({
      where: { creatorId: userId },
      data: {
        creatorId: null,
        // Random UUIDs ensure the erased token does not contain or leak the userId.
        participantToken: randomUUID(),
        organizerToken: randomUUID(),
        organizerName: 'Törölt felhasználó',
      },
    }),
    client.schedulingResponse.updateMany({
      where: { userId },
      data: { participantName: 'Deleted user', userId: null },
    }),
    client.report.updateMany({ where: { filerId: userId }, data: { description: null } }),
    client.report.updateMany({ where: { targetId: userId }, data: { description: null } }),
    // B-F14: entityId is deliberately NOT scrubbed. The audit trail needs the
    // subject key for integrity (who-did-what-to-whom); identity linkage is
    // accepted retention because the User row itself is anonymized and the
    // admin hard-delete path re-records entityId post-erasure anyway.
    client.auditLog.updateMany({ where: { userId }, data: { userId: null, userEmail: null, ipAddress: null, userAgent: null } }),
    ...buildExtendedUserErasureOperations(client, userId, erasedAt),
  ];
}

export async function eraseUserPersonalData(client: GdprPrismaClient, userId: string, erasedAt: Date = new Date()): Promise<void> {
  await client.$transaction(buildUserErasureOperations(client, userId, erasedAt));
  // Erasure removes eligibility + profile inputs: bust the erased user's own
  // entries and bump the generation so third-party cached sets containing them
  // expire. Best-effort, never throws.
  await bustRecommendationCacheForUser(userId);
}

export async function buildGdprExportPayload(userId: string, client: GdprPrismaClient = prisma) {
  const [
    user,
    functionalProfile,
    onboardingState,
    skills,
    values,
    interests,
    sentMessages,
    receivedMessages,
    notifications,
    sentNotifications,
    createdInvites,
    receivedInvites,
    revokedInvites,
    sentConnections,
    receivedConnections,
    feedPosts,
    feedComments,
    feedPostReactions,
    feedCommentReactions,
    feedRdgAnnotations,
    feedTagAnnotations,
    feedMentions,
    pitches,
    pitchEndorsements,
    coachMeConsent,
    coachMeSessions,
    memberships,
    eventRsvps,
    schedulingPolls,
    schedulingResponses,
    reportsFiled,
    reportsTargetingUser,
    auditLogs,
    pageVisits,
    refreshTokenSessions,
    authoredMentions,
  ] = await Promise.all([
    client.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        name: true,
        invitedById: true,
        email: true,
        displayName: true,
        bio: true,
        canHelpWith: true,
        lookingForHelp: true,
        motto: true,
        website: true,
        socialLinks: true,
        calendlyUrl: true,
        federationSettings: true,
        federationConsentAt: true,
        profileVisibility: true,
        locationVisibility: true,
        locationPrecision: true,
        showOnMap: true,
        showEmail: true,
        processingRestricted: true,
        declineAlgorithmicMatching: true,
        reflectionReminderOptOut: true,
        featureVisibilityPreferences: true,
        city: true,
        region: true,
        country: true,
        latitude: true,
        longitude: true,
        createdAt: true,
        updatedAt: true,
        lastActiveAt: true,
        lastLoginAt: true,
        archetypes: true,
        changemakeLevel: true,
        profileType: true,
        seekingLocalEcoCommunity: true,
        seekingIntentionalCommunity: true,
        highStakesProjectHelp: true,
        strictNoRomance: true,
        mainCauses: { select: { id: true, title: true } },
        interestedCauses: { select: { id: true, title: true } },
        managedCauses: { select: { id: true, title: true } },
        claimedCommunities: { select: { id: true, name: true } },
        ownedCommunities: { select: { id: true, name: true } },
        claimedEvents: { select: { id: true, title: true, status: true } },
      },
    }),
    client.userFunctionalProfile.findUnique({
      where: { userId },
      select: {
        cmapLevel: true,
        assessmentResponses: true,
        networkRoles: true,
        availabilityMode: true,
        currentOffer: true,
        focusMode: true,
        rdgMain: true,
        rdgInterested: true,
        currentProjectDescription: true,
        momentNeeds: true,
        protectionNeeds: true,
        developmentGaps: true,
        systemicExperience: true,
        updatedAt: true,
      },
    }),
    client.userOnboardingState.findUnique({
      where: { userId },
      select: {
        lastStageCompleted: true,
        agreementsAcceptedAt: true,
        orientationSeenAt: true,
        updatedAt: true,
      },
    }),
    client.userSkill.findMany({ where: { userId }, select: { skill: true, skillType: true } }),
    client.userValue.findMany({ where: { userId }, select: { value: true } }),
    client.userInterest.findMany({ where: { userId }, select: { interest: true } }),
    client.message.findMany({ where: { senderId: userId }, select: { id: true, receiverId: true, content: true, isRead: true, createdAt: true, editedAt: true, deletedAt: true } }),
    client.message.findMany({ where: { receiverId: userId }, select: { id: true, senderId: true, content: true, isRead: true, createdAt: true, editedAt: true, deletedAt: true } }),
    client.notification.findMany({ where: { userId }, select: { id: true, type: true, title: true, message: true, link: true, isRead: true, senderId: true, eventId: true, communityId: true, createdAt: true } }),
    // AUDIT-20261018-007 (Art. 15(4) symmetry): the sender-side direction must
    // not leak the recipient's third-party userId — dropped from the select
    // (mirrors the filer/description stripping on reportsTargetingUser).
    client.notification.findMany({ where: { senderId: userId }, select: { id: true, type: true, title: true, message: true, link: true, isRead: true, eventId: true, communityId: true, createdAt: true } }),
    client.invite.findMany({ where: { createdById: userId }, select: { id: true, code: true, recipientEmail: true, recipientId: true, status: true, resendCount: true, createdAt: true, sentAt: true, openedAt: true, acceptedAt: true, expiresAt: true, revokedAt: true, revokedById: true, revokeReason: true, notes: true } }),
    client.invite.findMany({ where: { recipientId: userId }, select: { id: true, code: true, createdById: true, recipientEmail: true, status: true, createdAt: true, sentAt: true, openedAt: true, acceptedAt: true, expiresAt: true } }),
    client.invite.findMany({ where: { revokedById: userId }, select: { id: true, code: true, createdById: true, recipientEmail: true, recipientId: true, status: true, revokedAt: true, revokeReason: true } }),
    client.connection.findMany({ where: { senderId: userId }, select: { id: true, receiverId: true, type: true, status: true, message: true, createdAt: true, updatedAt: true, respondedAt: true, deletedAt: true } }),
    client.connection.findMany({ where: { receiverId: userId }, select: { id: true, senderId: true, type: true, status: true, message: true, createdAt: true, updatedAt: true, respondedAt: true, deletedAt: true } }),
    client.feedPost.findMany({ where: { authorId: userId }, select: { id: true, content: true, plainText: true, attachments: true, youtubeLinks: true, visibility: true, status: true, createdAt: true, updatedAt: true, deletedAt: true, communityId: true } }),
    client.feedComment.findMany({ where: { authorId: userId }, select: { id: true, postId: true, parentId: true, content: true, plainText: true, createdAt: true, updatedAt: true, deletedAt: true } }),
    client.feedPostReaction.findMany({ where: { userId }, select: { id: true, postId: true, type: true, createdAt: true } }),
    client.feedCommentReaction.findMany({ where: { userId }, select: { id: true, commentId: true, type: true, createdAt: true } }),
    client.feedPostRdgAnnotation.findMany({ where: { userId }, select: { id: true, postId: true, source: true, rdgSlug: true, createdAt: true, updatedAt: true } }),
    client.feedPostTagAnnotation.findMany({ where: { userId }, select: { id: true, postId: true, source: true, tagKey: true, tagLabel: true, tagCategory: true, createdAt: true, updatedAt: true } }),
    client.feedMention.findMany({ where: { mentionedUserId: userId }, select: { id: true, postId: true, commentId: true, createdAt: true } }),
    client.pitch.findMany({
      where: { authorId: userId },
      select: { id: true, name: true, summary: true, location: true, website: true, language: true, localContext: true, systemicChallenge: true, vision: true, expectedOutcomes: true, teamDescription: true, experience: true, evidenceLinks: true, stage: true, mainObstacles: true, needsSkills: true, needsFunding: true, fundingAmount: true, fundingCurrency: true, needsPartners: true, needsVolunteers: true, needsKnowledge: true, needsOther: true, callToAction: true, contactEmail: true, usePlatformMessaging: true, status: true, publishedAt: true, topicTags: true, communityId: true, initiativeId: true, createdAt: true, updatedAt: true, archivedAt: true },
    }),
    client.pitchEndorsement.findMany({ where: { endorserId: userId }, select: { id: true, pitchId: true, message: true, createdAt: true } }),
    client.coachMeConsent.findUnique({ where: { userId }, select: { id: true, agreedAt: true, encryptionModel: true, encryptionSalt: true, encryptedDek: true } }),
    client.coachMeSession.findMany({ where: { userId }, select: { id: true, focusTag: true, customFocusTag: true, whyImportant: true, sessionGoal: true, miracleSignsA: true, miracleSignsB: true, miracleSignsC: true, miracleOptional: true, actionPlanV1: true, actionPlanFinal: true, actionOptional: true, sessionUsefulness: true, finalReflections: true, currentPhase: true, createdAt: true, updatedAt: true, completedAt: true, archivedAt: true } }),
    client.communityMember.findMany({ where: { userId }, select: { id: true, role: true, status: true, joinedAt: true, community: { select: { id: true, name: true } } } }),
    client.eventRsvp.findMany({ where: { userId }, select: { id: true, status: true, createdAt: true, updatedAt: true, event: { select: { id: true, title: true } } } }),
    client.schedulingPoll.findMany({ where: { creatorId: userId }, select: { id: true, participantToken: true, organizerToken: true, title: true, description: true, organizerName: true, location: true, timezone: true, confirmedAt: true, isArchived: true, createdAt: true, updatedAt: true, expiresAt: true } }),
    client.schedulingResponse.findMany({ where: { userId }, select: { id: true, pollId: true, participantName: true, participantToken: true, createdAt: true, updatedAt: true, votes: { select: { timeOptionId: true, vote: true } } } }),
    client.report.findMany({ where: { filerId: userId }, select: { id: true, targetId: true, targetType: true, category: true, description: true, status: true, resolution: true, resolvedAt: true, resolvedById: true, createdAt: true } }),
    client.report.findMany({ where: { targetId: userId }, select: { id: true, targetType: true, category: true, status: true, resolvedAt: true, createdAt: true } }),
    client.auditLog.findMany({ where: { userId }, select: { action: true, entityType: true, entityId: true, metadata: true, createdAt: true } }),
    client.pageVisitLog.findMany({ where: { userId }, select: { path: true, module: true, userArchetypes: true, createdAt: true } }),
    client.refreshTokenSession.findMany({ where: { userId }, select: { id: true, familyId: true, expiresAt: true, consumedAt: true, revokedAt: true, createdAt: true } }),
    // B-F8 export half: mentions the subject authored inside their own
    // posts/comments (the inbound direction is exported above). Last in the
    // array to match the trailing authoredMentions binding above.
    client.feedMention.findMany({ where: { OR: [{ FeedPost: { authorId: userId } }, { FeedComment: { authorId: userId } }] }, select: { id: true, postId: true, commentId: true, createdAt: true } }),
  ]);

  if (!user) return null;

  const extendedDomains = await buildExtendedGdprExportDomains(client, userId);

  const decryptedSentMessages = decryptDirectMessageRows(sentMessages);
  const decryptedReceivedMessages = decryptDirectMessageRows(receivedMessages);
  // Art. 15(4) rights-of-others: reports ABOUT the subject are not the subject's
  // personal data. Strip reporter identity + free text at the payload boundary so
  // a future select widening above cannot reintroduce the leak (defense in depth
  // alongside the narrowed select). `?? []` keeps degraded clients from 500ing.
  const redactedReportsTargetingUser = (reportsTargetingUser ?? []).map(
    ({ id, targetType, category, status, resolvedAt, createdAt }) => ({
      id,
      targetType,
      category,
      status,
      resolvedAt,
      createdAt,
    }),
  );
  return {
    generatedAt: new Date().toISOString(),
    inventoryVersion: '2026-05-06',
    inventory: GDPR_USER_DATA_INVENTORY,
    account: { ...user, functionalProfile, onboardingState, onboardingJourneySteps: extendedDomains.onboardingJourneySteps, skills, values, interests },
    communications: {
      directMessages: { sent: decryptedSentMessages, received: decryptedReceivedMessages },
      notifications: { received: notifications, sent: sentNotifications },
      invitations: { created: createdInvites, received: receivedInvites, revoked: revokedInvites },
    },
    social: {
      connections: { sent: sentConnections, received: receivedConnections },
      feed: { posts: feedPosts, comments: feedComments, reactions: { posts: feedPostReactions, comments: feedCommentReactions }, annotations: { rdgs: feedRdgAnnotations, tags: feedTagAnnotations }, mentions: feedMentions, authoredMentions },
    },
    projects: { pitches, pitchEndorsements, ...extendedDomains.projects },
    support: { coachMeConsent, coachMeSessions },
    memberships,
    events: { rsvps: eventRsvps, hosted: extendedDomains.events.hosted, organizerRoles: extendedDomains.events.organizerRoles },
    scheduling: { polls: schedulingPolls, responses: schedulingResponses },
    trust: { reportsFiled, reportsTargetingUser: redactedReportsTargetingUser },
    operations: { auditLogs, pageVisits, refreshTokenSessions, experimentalFeatureAssignments: extendedDomains.experimentalFeatureAssignments, campaigns: extendedDomains.campaigns, matchRejectionLogs: extendedDomains.matchRejectionLogs },
    commons: extendedDomains.commons,
    modalities: extendedDomains.modalities,
    feedback: extendedDomains.feedback,
    learning: extendedDomains.learning,
    announcementAcks: extendedDomains.announcementAcks,
    reciprocity: extendedDomains.reciprocity,
    community: extendedDomains.community,
  };
}
