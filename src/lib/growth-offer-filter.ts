import type { GrowthOfferCardProps } from '@/components/features/growth-hub/GrowthOfferCard';
import type { GrowthModality } from '@/types/growth-hub';

/**
 * Shared growth-offer list filtering (modality + free-text domain).
 * Extracted from GrowthHubClient/GrowthFindClient, which carried byte-identical
 * filter blocks (duplicate-blocks ratchet). Pure: returns a new array.
 */
export function filterGrowthOffers(
  offers: readonly GrowthOfferCardProps[],
  selectedModality: GrowthModality | undefined,
  domainFilter: string,
): GrowthOfferCardProps[] {
  const query = domainFilter.trim().toLowerCase();
  return offers.filter((offer) => {
    if (selectedModality && offer.modality !== selectedModality) return false;
    if (query && !offer.domain.toLowerCase().includes(query)) return false;
    return true;
  });
}
