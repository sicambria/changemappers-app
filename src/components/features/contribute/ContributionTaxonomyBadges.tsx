'use client';

import { useTranslation } from 'react-i18next';
import type { ContributionImpactType, ContributionTargetAudience } from '@/lib/prisma-shared';

interface ContributionTaxonomyBadgesProps {
  targetAudience: ContributionTargetAudience | null;
  impactType: ContributionImpactType | null;
  className?: string;
}

export default function ContributionTaxonomyBadges({
  targetAudience,
  impactType,
  className,
}: Readonly<ContributionTaxonomyBadgesProps>) {
  const { t } = useTranslation('contribute');

  if (!targetAudience && !impactType) return null;

  return (
    <p className={className}>
      {targetAudience ? t(`targetAudience.${targetAudience}`) : null}
      {targetAudience && impactType ? ' · ' : null}
      {impactType ? t(`impactType.${impactType}`) : null}
    </p>
  );
}
