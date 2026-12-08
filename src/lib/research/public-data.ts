import prisma from '@/lib/prisma';

export async function getPublicResearchMission(slug: string) {
  const mission = await prisma.researchMission.findFirst({
    where: { publicSlug: slug, publishedAt: { not: null } },
    select: {
      publicSlug: true, question: true, status: true,
      consentConfirmed: true, privacyRisk: true, harmRisk: true, powerPressureRisk: true, riskResolution: true,
      capabilityGained: true, capabilityGainedPublishedAt: true,
      whatShouldContinue: true, whatShouldContinuePublishedAt: true,
      adaptationForOthers: true, adaptationForOthersPublishedAt: true,
      initiative: { select: { updates: { where: { publishedAt: { not: null }, publicConsentAt: { not: null } }, orderBy: { publishedAt: 'desc' }, take: 50, select: { narrative: true, publishedAt: true, allowPublicAttribution: true, author: { select: { displayName: true, name: true } } } } } },
      findings: { where: { status: 'PUBLISHED', publishedAt: { not: null } }, orderBy: { publishedAt: 'desc' }, take: 50, select: { claim: true, claimType: true, scope: true, confidence: true, limitations: true, publishedAt: true, links: { where: { isPublic: true, targetType: 'EXTERNAL', targetUrl: { not: null } }, select: { title: true, targetUrl: true } } } },
    },
  });
  if (!mission) return null;
  // Fail closed: publication is only valid while the consent/safety predicate still holds.
  const anyRisk = mission.privacyRisk || mission.harmRisk || mission.powerPressureRisk;
  if (mission.consentConfirmed !== true || mission.privacyRisk === null || mission.harmRisk === null || mission.powerPressureRisk === null || (anyRisk && !mission.riskResolution)) return null;
  return {
    slug: mission.publicSlug!, question: mission.question, status: mission.status,
    updates: mission.initiative.updates.map((update) => ({ narrative: update.narrative, publishedAt: update.publishedAt, author: update.allowPublicAttribution ? update.author.displayName ?? update.author.name : null })),
    findings: mission.findings.map((finding) => ({ claim: finding.claim, claimType: finding.claimType, scope: finding.scope, confidence: finding.confidence, limitations: finding.limitations, publishedAt: finding.publishedAt, links: finding.links })),
    generativeAnswers: ([
      ['capabilityGained', 'Capability gained', mission.capabilityGained, mission.capabilityGainedPublishedAt],
      ['whatShouldContinue', 'What should continue', mission.whatShouldContinue, mission.whatShouldContinuePublishedAt],
      ['adaptationForOthers', 'What another group could adapt', mission.adaptationForOthers, mission.adaptationForOthersPublishedAt],
    ] as Array<[string, string, string | null, Date | null]>).flatMap(([key, label, body, publishedAt]) => body && publishedAt ? [{ key, label, body, publishedAt }] : []),
  };
}
