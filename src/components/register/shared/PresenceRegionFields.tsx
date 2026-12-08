'use client';

import { useTranslation } from 'react-i18next';
import { Input, CityAutocomplete } from '@/components/ui';
import type { CityAutocompleteValue } from '@/components/ui/CityAutocomplete';
import { MapPinIcon } from 'lucide-react';

export type LocationPrecisionChoice = 'COUNTRY' | 'CITY' | 'EXACT';

const LOCATION_PRECISION_CHOICES: LocationPrecisionChoice[] = ['COUNTRY', 'CITY', 'EXACT'];

export interface PresenceRegionFieldsProps {
  readonly city: string;
  readonly country: string;
  readonly cityCoords: { lat: number; lng: number } | null;
  readonly locationPrecision: LocationPrecisionChoice;
  readonly showCityNudge: boolean;
  readonly onCityChange: (val: CityAutocompleteValue) => void;
  readonly onCountryChange: (country: string) => void;
  readonly onLocationPrecisionChange: (choice: LocationPrecisionChoice) => void;
  readonly onCitySkip: () => void;
}

/**
 * Shared region editor (Wave 4 profile-missing-editors): city autocomplete + country +
 * location-precision selector. Extracted presentation-identical from Stage3Presence so the
 * registration presence step and (later) the profile edit form share one region widget.
 * Testids, classNames and i18n keys are preserved exactly for Stage3Presence.test.tsx.
 */
export function PresenceRegionFields({
  city,
  country,
  cityCoords,
  locationPrecision,
  showCityNudge,
  onCityChange,
  onCountryChange,
  onLocationPrecisionChange,
  onCitySkip,
}: PresenceRegionFieldsProps) {
  const { t } = useTranslation(['auth', 'common', 'validation']);

  return (
    <>
      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-1">
          <CityAutocomplete
            value={cityCoords ? { name: city, country: '', lat: cityCoords.lat, lng: cityCoords.lng } : null}
            onChange={onCityChange}
            placeholder={t('onboarding.stage3.cityPlaceholder')}
          />
          {showCityNudge && (
            <div className="p-2 bg-emerald-50 dark:bg-emerald-900/20 border border-emerald-100 dark:border-emerald-800 rounded-lg">
              <p className="text-[10px] text-emerald-800 dark:text-emerald-300 leading-tight">
                {t('onboarding.stage3.cityNudge')}
              </p>
              <button
                type="button"
                data-testid="onboarding-stage3-city-skip"
                onClick={onCitySkip}
                className="text-[10px] font-bold text-emerald-600 dark:text-emerald-400 underline mt-1 block"
              >
                {t('onboarding.stage3.citySkip')}
              </button>
            </div>
          )}
        </div>
        <div className="space-y-1">
          <div className="relative">
            <Input
              value={country}
              onChange={(e) => onCountryChange(e.target.value)}
              placeholder={t('onboarding.stage3.countryPlaceholder')}
            />
            <span className="absolute right-3 top-1/2 -translate-y-1/2 text-red-500">*</span>
          </div>
        </div>
      </div>

      <div className="space-y-2" data-testid="onboarding-stage3-location-precision">
        <div className="flex items-center gap-2 text-sm font-medium text-gray-700 dark:text-gray-300">
          <MapPinIcon className="h-4 w-4 text-emerald-600" />
          {t('onboarding.stage3.locationPrecision.label')}
        </div>
        <div className="grid gap-2 sm:grid-cols-3">
          {LOCATION_PRECISION_CHOICES.map((choice) => (
            <button
              key={choice}
              type="button"
              data-testid={`onboarding-stage3-location-precision-${choice.toLowerCase()}`}
              onClick={() => onLocationPrecisionChange(choice)}
              className={`rounded-lg border px-3 py-2 text-left text-xs transition-colors ${locationPrecision === choice
                ? 'border-emerald-500 bg-emerald-50 text-emerald-900 dark:border-emerald-400 dark:bg-emerald-950/40 dark:text-emerald-100'
                : 'border-gray-200 bg-white text-gray-600 hover:bg-gray-50 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-300'}`}
              aria-pressed={locationPrecision === choice}
            >
              <span className="block font-semibold">{t(`onboarding.stage3.locationPrecision.${choice.toLowerCase()}.label`)}</span>
              <span className="mt-1 block leading-snug">{t(`onboarding.stage3.locationPrecision.${choice.toLowerCase()}.example`)}</span>
            </button>
          ))}
        </div>
      </div>
    </>
  );
}
