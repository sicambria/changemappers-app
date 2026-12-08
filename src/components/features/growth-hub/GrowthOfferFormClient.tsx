'use client';

import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useRouter } from 'next/navigation';
import { createGrowthOfferAction } from '@/app/actions/growth-hub';
import type { GrowthModality } from '@/types/growth-hub';
import { TrainingFormatValues, TrainingLevelValues, DeliveryModeValues } from '@/types/modalities';
import { DomainCombobox, type DomainOption } from '@/components/ui/DomainCombobox';
import { CityAutocomplete } from '@/components/ui/CityAutocomplete';
import { useValidationErrors } from '@/hooks/useValidationErrors';

interface GrowthOfferFormClientProps {
  initialModality?: GrowthModality;
}

const TIME_COMMITMENT_PRESETS = [
  { value: '1-2 hours/week', key: '1-2h' },
  { value: '3-5 hours/week', key: '3-5h' },
  { value: 'Weekend intensive', key: 'weekend' },
  { value: 'Self-paced', key: 'selfPaced' },
];

function getTranslatedList(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : [];
}

export function GrowthOfferFormClient({ initialModality }: Readonly<GrowthOfferFormClientProps>) {
  const { t } = useTranslation('growth');
  const router = useRouter();
  const { formError, setErrors, clearErrors } = useValidationErrors();
  const [modality, setModality] = useState<GrowthModality>(initialModality ?? 'TRAINING');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [selectedDomain, setSelectedDomain] = useState<DomainOption | null>(null);
  const [deliveryMode, setDeliveryMode] = useState<string>('ONLINE');
  const [selectedCity, setSelectedCity] = useState<{ name: string; country: string; lat: number; lng: number } | null>(null);
  const [timeCommitment, setTimeCommitment] = useState<string>('');
  const [customTimeCommitment, setCustomTimeCommitment] = useState<string>('');
  // AUDIT-20260613-038: controlled state for the suggestion-chip fields
  // (was imperative document.querySelector(...).value assignment, which
  // bypassed React's render cycle and could silently drop a selection on
  // re-render). Only one modality renders at a time, so `format` is shared.
  const [style, setStyle] = useState<string>('');
  const [situationType, setSituationType] = useState<string>('');
  const trainingFormatId = useId();
  const trainingLevelId = useId();
  const customTimeId = useId();
  const styleId = useId();
  const coachFormatId = useId();
  const situationTypeId = useId();
  const peerFormatId = useId();
  const maxConcurrentId = useId();
  const yearsExperienceId = useId();
  const professionalUrlId = useId();
  const descriptionId = useId();
  const [format, setFormat] = useState<string>('');
  const coachingFormats = getTranslatedList(t('form.coachingFormats', { returnObjects: true }));
  const peerSituations = getTranslatedList(t('form.peerSituations', { returnObjects: true }));
  const peerFormats = getTranslatedList(t('form.peerFormats', { returnObjects: true }));

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setIsSubmitting(true);
    clearErrors();

    const formData = new FormData(e.currentTarget);
    const data: Record<string, unknown> = {};

    formData.forEach((value, key) => {
      if (key === 'isSync' || key === 'isGroupFormat') {
        data[key] = value === 'true';
      } else if (key === 'capacity' || key === 'maxConcurrent' || key === 'yearsExperience') {
        data[key] = Number.parseInt(value as string) || undefined;
      } else {
        data[key] = value;
      }
    });

    if (selectedDomain) {
      data.domain = selectedDomain.name;
    }

    data.deliveryMode = deliveryMode;
    if (selectedCity && deliveryMode !== 'ONLINE') {
      data.city = selectedCity.name;
      data.cityLat = selectedCity.lat;
      data.cityLng = selectedCity.lng;
    }

    const finalTimeCommitment = timeCommitment === 'custom' ? customTimeCommitment : timeCommitment;
    if (finalTimeCommitment) {
      data.timeCommitment = finalTimeCommitment;
    }

    const result = await createGrowthOfferAction(modality, data);
    setIsSubmitting(false);

    if (result.success) {
      router.push('/growth/my-offers');
    } else {
      setErrors(result);
    }
  };

  const modalityOptions: GrowthModality[] = ['MENTOR', 'COACH', 'TRAINING', 'PEER'];

  return (
    <form onSubmit={handleSubmit} className="space-y-6 max-w-2xl mx-auto">
      <div>
        <span className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
          {t('form.selectModality')}
        </span>
        <fieldset className="flex flex-wrap gap-2 min-w-0 border-0 p-0 m-0" aria-label={t('form.selectModality')}>
          <legend className="sr-only">{t('form.selectModality')}</legend>
          {modalityOptions.map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => setModality(m)}
              aria-pressed={modality === m}
              className={`px-4 py-2 min-h-11 inline-flex items-center rounded-lg text-sm font-medium transition-colors ${
                modality === m
                  ? 'bg-emerald-700 text-white'
                  : 'bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-700'
              }`}
            >
              {t(`modality.${m.toLowerCase()}`)}
            </button>
          ))}
        </fieldset>
      </div>

      {(modality === 'MENTOR' || modality === 'TRAINING') && (
        <div>
          <span className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
            {t('form.domainLabel')}
          </span>
          <DomainCombobox
            value={selectedDomain}
            onChange={setSelectedDomain}
            placeholder={t('form.domainPlaceholder')}
            label={t('form.domainLabel')}
          />
        </div>
      )}

      {modality === 'TRAINING' && (
        <>
          <div>
            <label htmlFor={trainingFormatId} className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
              {t('form.formatLabel')}
            </label>
            <select
              id={trainingFormatId}
              name="format"
              className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100"
              required
            >
              {Object.keys(TrainingFormatValues).map((f) => (
                <option key={f} value={f}>
                  {f.replaceAll('_', ' ')}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor={trainingLevelId} className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
              {t('form.levelLabel')}
            </label>
            <select
              id={trainingLevelId}
              name="level"
              className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100"
              required
            >
              {Object.keys(TrainingLevelValues).map((l) => (
                <option key={l} value={l}>
                  {t(`levels.${l}`)}
                </option>
              ))}
            </select>
          </div>

          <div>
            <span className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
              {t('form.deliveryModeLabel')}
            </span>
            <fieldset className="flex flex-wrap gap-2 min-w-0 border-0 p-0 m-0" aria-label={t('form.deliveryModeLabel')}>
              <legend className="sr-only">{t('form.deliveryModeLabel')}</legend>
              {Object.keys(DeliveryModeValues).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setDeliveryMode(mode)}
                  aria-pressed={deliveryMode === mode}
                  className={`px-4 py-2 min-h-11 inline-flex items-center rounded-lg text-sm font-medium transition-colors ${
                    deliveryMode === mode
                      ? 'bg-emerald-700 text-white'
                      : 'bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-700'
                  }`}
                >
                  {t(`deliveryMode.${mode}`)}
                </button>
              ))}
            </fieldset>
          </div>

          {deliveryMode !== 'ONLINE' && (
            <div>
              <span className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                {t('form.cityLabel')}
              </span>
              <CityAutocomplete
                value={selectedCity}
                onChange={setSelectedCity}
                placeholder={t('form.cityPlaceholder')}
                ariaLabel={t('form.cityLabel')}
              />
            </div>
          )}

          <div>
            <span className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
              {t('form.timeCommitmentLabel')}
            </span>
            <div className="space-y-2">
              <fieldset className="flex flex-wrap gap-2 min-w-0 border-0 p-0 m-0" aria-label={t('form.timeCommitmentLabel')}>
                <legend className="sr-only">{t('form.timeCommitmentLabel')}</legend>
                {TIME_COMMITMENT_PRESETS.map((preset) => (
                  <button
                    key={preset.key}
                    type="button"
                    onClick={() => setTimeCommitment(preset.value)}
                    aria-pressed={timeCommitment === preset.value}
                    className={`px-3 py-1.5 min-h-11 inline-flex items-center rounded-lg text-sm font-medium transition-colors ${
                      timeCommitment === preset.value
                        ? 'bg-emerald-700 text-white'
                        : 'bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-700'
                    }`}
                  >
                    {t(`form.timeCommitmentPresets.${preset.key}`)}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => setTimeCommitment('custom')}
                  aria-pressed={timeCommitment === 'custom'}
                  className={`px-3 py-1.5 min-h-11 inline-flex items-center rounded-lg text-sm font-medium transition-colors ${
                    timeCommitment === 'custom'
                      ? 'bg-emerald-700 text-white'
                      : 'bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-700'
                  }`}
                >
                  {t('form.timeCommitmentPresets.custom')}
                </button>
              </fieldset>
              {timeCommitment === 'custom' && (
                <input
                  id={customTimeId}
                  type="text"
                  value={customTimeCommitment}
                  onChange={(e) => setCustomTimeCommitment(e.target.value)}
                  placeholder={t('form.customTimePlaceholder')}
                  aria-label={t('form.customTimePlaceholder')}
                  className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100"
                  required
                />
              )}
            </div>
          </div>
        </>
      )}

      {modality === 'COACH' && (
        <>
          <div>
            <label htmlFor={styleId} className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
              {t('form.styleLabel')}
            </label>
            <fieldset className="flex flex-wrap gap-2 mb-2 min-w-0 border-0 p-0" aria-label={t('form.styleLabel')}>
              <legend className="sr-only">{t('form.styleLabel')}</legend>
              {['Art-based', 'Somatic', 'Gestalt', 'Psychosynthesis', 'Narrative', 'Emotionally Focused'].map((styleOption) => (
                <button
                  key={styleOption}
                  type="button"
                  onClick={() => setStyle(styleOption)}
                  aria-pressed={style === styleOption}
                  className="px-3 py-1.5 rounded-lg text-sm font-medium bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-300 hover:bg-emerald-100 dark:hover:bg-emerald-900 transition-colors"
                >
                  {styleOption}
                </button>
              ))}
            </fieldset>
            <input
              id={styleId}
              type="text"
              name="style"
              value={style}
              onChange={(e) => setStyle(e.target.value)}
              placeholder={t('form.stylePlaceholder')}
              className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100"
              required
            />
          </div>
          <div>
            <label htmlFor={coachFormatId} className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
              {t('form.formatLabel')}
            </label>
            <fieldset className="flex flex-wrap gap-2 mb-2 min-w-0 border-0 p-0" aria-label={t('form.formatLabel')}>
              <legend className="sr-only">{t('form.formatLabel')}</legend>
              {coachingFormats.map((formatOption) => (
                <button
                  key={formatOption}
                  type="button"
                  onClick={() => setFormat(formatOption)}
                  aria-pressed={format === formatOption}
                  className="px-3 py-1.5 rounded-lg text-sm font-medium bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-300 hover:bg-emerald-100 dark:hover:bg-emerald-900 transition-colors"
                >
                  {formatOption}
                </button>
              ))}
            </fieldset>
            <input
              id={coachFormatId}
              type="text"
              name="format"
              value={format}
              onChange={(e) => setFormat(e.target.value)}
              placeholder={t('form.formatPlaceholder')}
              className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100"
              required
            />
          </div>
        </>
      )}

      {modality === 'PEER' && (
        <>
          <div>
            <label htmlFor={situationTypeId} className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
              {t('form.situationTypeLabel')}
            </label>
            <fieldset className="flex flex-wrap gap-2 mb-2 min-w-0 border-0 p-0" aria-label={t('form.situationTypeLabel')}>
              <legend className="sr-only">{t('form.situationTypeLabel')}</legend>
              {peerSituations.map((situationOption) => (
                <button
                  key={situationOption}
                  type="button"
                  onClick={() => setSituationType(situationOption)}
                  aria-pressed={situationType === situationOption}
                  className="px-3 py-1.5 rounded-lg text-sm font-medium bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-300 hover:bg-emerald-100 dark:hover:bg-emerald-900 transition-colors"
                >
                  {situationOption}
                </button>
              ))}
            </fieldset>
            <input
              id={situationTypeId}
              type="text"
              name="situationType"
              value={situationType}
              onChange={(e) => setSituationType(e.target.value)}
              placeholder={t('form.situationTypePlaceholder')}
              className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100"
              required
            />
          </div>
          <div>
            <label htmlFor={peerFormatId} className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
              {t('form.formatLabel')}
            </label>
            <fieldset className="flex flex-wrap gap-2 mb-2 min-w-0 border-0 p-0" aria-label={t('form.formatLabel')}>
              <legend className="sr-only">{t('form.formatLabel')}</legend>
              {peerFormats.map((formatOption) => (
                <button
                  key={formatOption}
                  type="button"
                  onClick={() => setFormat(formatOption)}
                  aria-pressed={format === formatOption}
                  className="px-3 py-1.5 rounded-lg text-sm font-medium bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-300 hover:bg-emerald-100 dark:hover:bg-emerald-900 transition-colors"
                >
                  {formatOption}
                </button>
              ))}
            </fieldset>
            <input
              id={peerFormatId}
              type="text"
              name="format"
              value={format}
              onChange={(e) => setFormat(e.target.value)}
              placeholder={t('form.peerFormatPlaceholder')}
              className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100"
              required
            />
          </div>
        </>
      )}

      {modality === 'MENTOR' && (
        <>
          <div>
            <label htmlFor={maxConcurrentId} className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
              {t('form.maxConcurrentLabel')}
            </label>
            <input
              id={maxConcurrentId}
              type="number"
              name="maxConcurrent"
              min={1}
              max={10}
              defaultValue={2}
              className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100"
            />
          </div>
          <div>
            <label htmlFor={yearsExperienceId} className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
              {t('form.yearsExperienceLabel', 'Years of Experience')}
            </label>
            <input
              id={yearsExperienceId}
              type="number"
              name="yearsExperience"
              min={0}
              max={60}
              defaultValue={1}
              className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100"
            />
          </div>
        </>
      )}

      {(modality === 'MENTOR' || modality === 'TRAINING') && (
        <div>
          <label htmlFor={professionalUrlId} className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
            {t('form.urlLabel')}
          </label>
          <input
            id={professionalUrlId}
            type="url"
            name="professionalUrl"
            placeholder={t('form.urlPlaceholder')}
            className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100"
          />
        </div>
      )}

      <div>
        <label htmlFor={descriptionId} className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
          {t('form.descriptionLabel')}
        </label>
        <textarea
          id={descriptionId}
          name="description"
          rows={4}
          placeholder={t('form.descriptionPlaceholder')}
          className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100"
          required
        />
      </div>

      {formError && <div role="alert" className="text-red-600 dark:text-red-400 text-sm">{formError}</div>}

      <button
        type="submit"
        disabled={isSubmitting}
        className="w-full py-2 px-4 min-h-11 bg-emerald-700 hover:bg-emerald-800 disabled:bg-emerald-400 text-white font-medium rounded-lg transition-colors"
      >
        {isSubmitting ? t('actions.create') + '...' : t('actions.create')}
      </button>
    </form>
  );
}
