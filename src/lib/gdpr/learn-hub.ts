import type prisma from '@/lib/prisma';
import type { Prisma } from '@/lib/prisma';

type GdprPrismaClient = typeof prisma;

/**
 * Learn Hub learner-data operations (AUDIT-20261108-001, Art. 17/15).
 * Split out of `user-data.ts` so that file stays under the 1000-LOC
 * god-file ratchet. Direct typed client calls so sensitive selects are
 * enforced by the compiler; the untyped string-dispatch helper stays
 * private to `user-data.ts` (no new module cycle).
 *
 * Erasure is child-first so it survives even where DB cascades are
 * absent; the User row is anonymized, not deleted, so User-level
 * cascades never fire (tombstone erasure). Course catalog rows are
 * shared content: scrub-retained in place (mirrors Pitch/Initiative),
 * keeping creatorId → tombstone User and the required unique slug
 * (accepted retention — slugs may embed creator-chosen text).
 *
 * §9 learn-hub-nested-content-scrub: the scrub reaches the 2–3-hop nested
 * creator-authored free text below Course (modules → lessons → resources /
 * assignments) via to-one relation filters, all in the same transaction.
 * Slugs stay (required unique identifiers, same accepted retention as the
 * course slug). LessonResource.url stays: it is a structural link, not free
 * text (same treatment as render-time URL hardening) — a future PII-in-URL
 * finding overturns this marked decision.
 */
export function buildLearnHubErasureOperations(
  client: GdprPrismaClient,
  userId: string,
): Prisma.PrismaPromise<unknown>[] {
  return [
    client.lessonProgress.deleteMany({ where: { enrollment: { userId } } }),
    client.submission.deleteMany({ where: { enrollment: { userId } } }),
    client.enrollment.deleteMany({ where: { userId } }),
    client.certificate.deleteMany({ where: { userId } }),
    client.course.updateMany({
      where: { creatorId: userId },
      data: { title: 'Deleted course', description: null, coverImage: null, status: 'ARCHIVED', isArchived: true },
    }),
    // §9 learn-hub-nested-content-scrub: nested creator-authored free text.
    client.courseModule.updateMany({
      where: { course: { creatorId: userId } },
      data: { title: 'Deleted module' },
    }),
    client.lesson.updateMany({
      where: { module: { course: { creatorId: userId } } },
      data: { title: 'Deleted lesson', content: null },
    }),
    // url kept by marked decision (see module doc comment).
    client.lessonResource.updateMany({
      where: { lesson: { module: { course: { creatorId: userId } } } },
      data: { title: 'Deleted resource' },
    }),
    client.assignment.updateMany({
      where: { lesson: { module: { course: { creatorId: userId } } } },
      data: { title: 'Deleted assignment', description: null, rubric: null },
    }),
  ];
}

/**
 * Art. 15 export reads for the relations the erasure path covers.
 * Match logs strip both userIds (Art. 15(4) rights-of-others —
 * candidate/target linkage is third-party data); import runs drop
 * BigInt sourceBytes (not JSON-serializable). Both enforced by typed
 * selects, not by convention.
 */
export async function buildLearnHubExportDomains(client: GdprPrismaClient, userId: string) {
  const [
    courses,
    enrollments,
    lessonProgress,
    submissions,
    certificates,
    networkMemberships,
    matchRejectionLogs,
    onboardingJourneySteps,
    campaigns,
    phenomenaDatasets,
    phenomenaImportRuns,
  ] = await Promise.all([
    client.course.findMany({
      where: { creatorId: userId },
      select: { id: true, slug: true, title: true, description: true, coverImage: true, status: true, isArchived: true, createdAt: true, updatedAt: true },
    }),
    client.enrollment.findMany({
      where: { userId },
      select: { id: true, courseId: true, cohortId: true, enrolledAt: true, completedAt: true },
    }),
    client.lessonProgress.findMany({
      where: { enrollment: { userId } },
      select: { id: true, enrollmentId: true, lessonId: true, completedAt: true, lastViewedAt: true },
    }),
    client.submission.findMany({
      where: { enrollment: { userId } },
      select: { id: true, assignmentId: true, enrollmentId: true, content: true, status: true, feedback: true, score: true, submittedAt: true, reviewedAt: true, createdAt: true, updatedAt: true },
    }),
    client.certificate.findMany({
      where: { userId },
      select: { id: true, courseId: true, issuedAt: true },
    }),
    client.networkMembership.findMany({
      where: { requestedById: userId },
      select: { id: true, networkId: true, communityId: true, childNetworkId: true, role: true, status: true, createdAt: true, updatedAt: true },
    }),
    client.matchRejectionLog.findMany({
      where: { OR: [{ targetUserId: userId }, { candidateUserId: userId }] },
      select: { id: true, targetUserArchetype: true, candidateArchetype: true, createdAt: true },
    }),
    client.userOnboardingJourneyStep.findMany({
      where: { userId },
      select: { id: true, stepId: true, completedAt: true, createdAt: true, updatedAt: true },
    }),
    client.campaign.findMany({
      where: { createdById: userId },
      select: { id: true, name: true, description: true, targetProfileType: true, status: true, startsAt: true, endsAt: true, createdAt: true, updatedAt: true },
    }),
    client.phenomenaDataset.findMany({
      where: { stewardId: userId },
      select: { id: true, slug: true, name: true, description: true, publisher: true, canonicalUrl: true, licenseId: true, licenseUrl: true, attribution: true, classification: true, visibility: true, createdAt: true, updatedAt: true },
    }),
    client.phenomenaImportRun.findMany({
      where: { initiatedById: userId },
      select: { id: true, adapterKind: true, parserVersion: true, status: true, rowsSeen: true, rowsAccepted: true, rowsRejected: true, createdAt: true },
    }),
  ]);

  const ownerReached = await buildOwnerReachedExportDomains(client, userId);

  return {
    researchMissions: ownerReached.researchMissions,
    energySnapshots: ownerReached.energySnapshots,
    learning: { courses, courseModules: ownerReached.courseModules, lessons: ownerReached.lessons, lessonResources: ownerReached.lessonResources, assignments: ownerReached.assignments, enrollments, progress: lessonProgress, submissions, certificates },
    networkMemberships,
    matchRejectionLogs,
    onboardingJourneySteps,
    campaigns,
    phenomena: { datasetsStewarded: phenomenaDatasets, importRunsInitiated: phenomenaImportRuns },
  };
}

/** Own-row scalar columns of ResearchMission; relations (other members' memberships, findings) stay out. */
export const RESEARCH_MISSION_EXPORT_SELECT = {
  id: true,
  initiativeId: true,
  publicSlug: true,
  question: true,
  whyItMatters: true,
  whoKnows: true,
  whoIsAffected: true,
  whoMayBeMissing: true,
  askedBy: true,
  supportAndResources: true,
  decisionAuthority: true,
  responseCommitment: true,
  priorKnowledge: true,
  learningMethods: true,
  observations: true,
  surprises: true,
  currentConclusion: true,
  confidence: true,
  confidenceRationale: true,
  nextStep: true,
  decision: true,
  decisionMaker: true,
  decisionRationale: true,
  consentConfirmed: true,
  privacyRisk: true,
  harmRisk: true,
  powerPressureRisk: true,
  riskResolution: true,
  riskReviewedAt: true,
  capabilityGained: true,
  capabilityGainedPublishedAt: true,
  whatShouldContinue: true,
  whatShouldContinuePublishedAt: true,
  adaptationForOthers: true,
  adaptationForOthersPublishedAt: true,
  status: true,
  closureReason: true,
  publishedAt: true,
  createdAt: true,
  updatedAt: true,
} as const;

/**
 * Art. 15 export reads for rows reached through an owner relation rather than
 * a direct User FK (member-authored course content, research missions, energy
 * snapshots). Filters mirror the erasure operations; typed selects keep other
 * members' data out.
 */
async function buildOwnerReachedExportDomains(client: GdprPrismaClient, userId: string) {
  const [courseModules, lessons, lessonResources, assignments, researchMissions, energySnapshots] = await Promise.all([
    // Member-authored course content below Course; none of these rows reference another member.
    client.courseModule.findMany({
      where: { course: { creatorId: userId } },
      select: { id: true, courseId: true, title: true, order: true, createdAt: true, updatedAt: true },
    }),
    client.lesson.findMany({
      where: { module: { course: { creatorId: userId } } },
      select: { id: true, moduleId: true, title: true, slug: true, content: true, order: true, videoLinks: true, rdgSlugs: true, createdAt: true, updatedAt: true },
    }),
    client.lessonResource.findMany({
      where: { lesson: { module: { course: { creatorId: userId } } } },
      select: { id: true, lessonId: true, title: true, url: true, type: true, order: true, createdAt: true },
    }),
    client.assignment.findMany({
      where: { lesson: { module: { course: { creatorId: userId } } } },
      select: { id: true, lessonId: true, title: true, description: true, type: true, rubric: true, createdAt: true, updatedAt: true },
    }),
    // Owner-reached rows with no User FK; filters mirror the erasure in user-data.ts.
    client.researchMission.findMany({ where: { initiative: { createdById: userId } }, select: RESEARCH_MISSION_EXPORT_SELECT }),
    // `data` is a copy of the whole canvas and can hold other members' entities (Art. 15(4)); export metadata only.
    client.energySnapshot.findMany({
      where: { createdBy: userId },
      select: { id: true, canvasId: true, name: true, timestamp: true, createdAt: true },
    }),
  ]);
  return { courseModules, lessons, lessonResources, assignments, researchMissions, energySnapshots };
}
