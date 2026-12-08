'use client';

import { useState, useActionState, useEffect, useRef, useId } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useTranslation } from 'react-i18next';
import { createPitchAction, updatePitchAction, listRegenerativeGoalsAction, publishPitchAction } from '@/app/actions/pitch';
import RDGMultiSelect from './RDGMultiSelect';
import { CityAutocomplete, type CityAutocompleteValue } from '@/components/ui/CityAutocomplete';
import type { PitchStage } from '@/lib/prisma-shared';
import type { ApiResponse } from '@/types/common';
import { DEFAULT_COMMONS_LICENSE, TEMPORAL_CLASS_PRESETS, TK_BC_PROTOCOL_LABELS } from '@/lib/cmap2';
import { useUncontrolledFormDraft } from '@/hooks/useFormDraft';
import { withStaleActionRecovery } from '@/lib/run-resilient-action';
import RestoreDraftBanner from '@/components/shared/RestoreDraftBanner';

/** Draft snapshot of the pitch form: one entry per named input (multi-value for
 * checkbox groups like protocolLabels). Phantom reducer-only fields are never
 * present because they have no rendered input. */
type PitchDraft = Record<string, string | string[]>;

/** Single (non-group) checkboxes — restored by presence in the draft. */
const PITCH_SINGLE_CHECKBOXES = new Set([
  'casesWithProvenance',
  'needsFunding',
  'needsPartners',
  'needsVolunteers',
  'usePlatformMessaging',
]);
/** Controlled fields mirrored to hidden inputs — restored via setState, not DOM writes. */
const PITCH_CONTROLLED_MIRRORS = new Set(['rdgTags', 'location']);

function snapshotPitchFormData(fd: FormData): PitchDraft {
  const out: PitchDraft = {};
  for (const key of new Set(fd.keys())) {
    const all = fd.getAll(key).filter((v): v is string => typeof v === 'string');
    out[key] = all.length > 1 ? all : (all[0] ?? '');
  }
  return out;
}

function toLabelList(raw: string | string[] | undefined): string[] {
  if (Array.isArray(raw)) return raw;
  return raw ? [raw] : [];
}

function restoreCheckbox(el: HTMLInputElement, draft: PitchDraft): void {
  if (el.name === 'protocolLabels') {
    const labels = toLabelList(draft.protocolLabels);
    el.checked = labels.includes(el.value);
  } else if (PITCH_SINGLE_CHECKBOXES.has(el.name)) {
    el.checked = draft[el.name] !== undefined;
  }
}

function isDraftableFormField(
  el: Element
): el is HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement {
  return el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement || el instanceof HTMLSelectElement;
}

function restoreFieldValue(
  el: HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement,
  draft: PitchDraft
): void {
  const v = draft[el.name];
  el.value = Array.isArray(v) ? (v[0] ?? '') : v;
}

/** Write a draft snapshot back into the uncontrolled inputs of a pitch form. */
function applyPitchDraftToDom(form: HTMLFormElement, draft: PitchDraft): void {
  for (const el of Array.from(form.elements)) {
    if (!isDraftableFormField(el) || !el.name || PITCH_CONTROLLED_MIRRORS.has(el.name)) continue;
    if (el instanceof HTMLInputElement && el.type === 'checkbox') {
      restoreCheckbox(el, draft);
    } else if (el.name in draft) {
      restoreFieldValue(el, draft);
    }
  }
}

/** Single JSON-encoded string-array pitch field: missing maps to []. */
function readPitchStringArrayField(formData: FormData, field: string): string[] {
  const raw = formData.get(field);
  return raw ? (JSON.parse(raw as string) as string[]) : [];
}

/** Checkbox pitch field: present in the submission maps to true. */
function readPitchChecked(formData: FormData, field: string): boolean {
  return formData.get(field) !== null;
}

/** Optional free-text pitch fields: empty string maps to undefined. */
function readPitchOptionalFields(formData: FormData): {
  website: string | undefined;
  experience: string | undefined;
  fundingCurrency: string | undefined;
  needsKnowledge: string | undefined;
  needsOther: string | undefined;
  contactEmail: string | undefined;
  contactVisibility: 'PUBLIC' | 'MEMBERS_ONLY' | 'HIDDEN';
  license: string;
} {
  return {
    website: (formData.get('website') as string) || undefined,
    experience: (formData.get('experience') as string) || undefined,
    fundingCurrency: (formData.get('fundingCurrency') as string) || undefined,
    needsKnowledge: (formData.get('needsKnowledge') as string) || undefined,
    needsOther: (formData.get('needsOther') as string) || undefined,
    contactEmail: (formData.get('contactEmail') as string) || undefined,
    contactVisibility: (formData.get('contactVisibility') as 'PUBLIC' | 'MEMBERS_ONLY' | 'HIDDEN') || undefined,
    license: (formData.get('license') as string) || DEFAULT_COMMONS_LICENSE,
  };
}

/** Initial RDG tag keys from an existing pitch draft (edit mode). */
function resolveInitialRdgTags(pitch: PitchFormProps['pitch']): string[] {
  return pitch?.rdgTags?.map((rdgT) => rdgT.rdg.key) ?? [];
}

/** Funding amount: present maps to a number, missing maps to undefined. */
function readPitchFundingAmount(formData: FormData): number | undefined {
  const raw = formData.get('fundingAmount');
  return raw ? Number.parseInt(raw as string) : undefined;
}

type PitchSubmitNavigation =
  | { kind: 'reload' }
  | { kind: 'published'; id: string }
  | { kind: 'draft'; id: string }
  | { kind: 'failed' };

/** Pure routing decision for a pitch submit outcome; side effects stay with the caller. */
function decidePitchSubmitNavigation(
  result: { success: boolean; data?: { id: string } | null } | null | undefined,
  actionType: string,
): PitchSubmitNavigation {
  if (!result) return { kind: 'reload' };
  if (result.success && result.data) {
    if (actionType === 'publish') return { kind: 'published', id: result.data.id };
    return { kind: 'draft', id: result.data.id };
  }
  return { kind: 'failed' };
}

/** Regenerative-goal option shape (mirrors RDGMultiSelect's internal RDGOption). */
interface PitchRdgOption {
  id: string;
  key: string;
  label: string;
  labelHu: string | null;
  category: string;
}

interface PitchFormProps {
  pitch?: {
    id: string;
    name: string;
    summary: string;
    location: string;
    website: string | null;
    language: string;
    localContext: string;
    systemicChallenge: string;
    vision: string;
    expectedOutcomes: string;
    teamDescription: string;
    experience: string | null;
    evidenceLinks: string[];
    temporalClass?: string;
    license?: string;
    protocolLabels?: string[];
    casesWithProvenance?: boolean;
    notInRoomAck?: string | null;
    stage: PitchStage;
    mainObstacles: string;
    needsSkills: string[];
    needsFunding: boolean;
    fundingAmount: number | null;
    fundingCurrency: string | null;
    needsPartners: boolean;
    needsVolunteers: boolean;
    needsKnowledge: string | null;
    needsOther: string | null;
    callToAction: string;
    contactEmail: string | null;
    contactVisibility?: string | null;
    usePlatformMessaging: boolean;
    topicTags: string[];
    communityId: string | null;
    initiativeId: string | null;
    rdgTags: Array<{ rdg: { key: string } }>;
  };
  isEdit?: boolean;
}

const STAGE_VALUES: PitchStage[] = ['IDEA', 'RESEARCH', 'PROTOTYPE', 'PILOT', 'OPERATING', 'SCALING'];

function CharCounter({ value, max }: Readonly<{ value: string; max: number }>) {
  const remaining = max - value.length;
  const isNearLimit = remaining < max * 0.1;
  const isOverLimit = remaining < 0;
  let counterColor: string;
  if (isOverLimit) { counterColor = 'text-red-500'; }
  else if (isNearLimit) { counterColor = 'text-orange-500'; }
  else { counterColor = 'text-gray-400'; }
  return (
    <span
      className={`text-xs ${counterColor}`}
    >
      {remaining}
    </span>
  );
}

export default function PitchForm({ pitch, isEdit = false }: Readonly<PitchFormProps>) {
  const router = useRouter();
  const { t } = useTranslation('pitch');
  const [rdgOptions, setRdgOptions] = useState<PitchRdgOption[]>([]);

  const formRef = useRef<HTMLFormElement>(null);
  const {
    restored: restoredDraft,
    hasDraft,
    dismissed,
    save: saveDraft,
    flush: flushDraft,
    clear: clearDraft,
    dismiss: dismissDraft,
  } = useUncontrolledFormDraft<PitchDraft>(`pitch:${pitch?.id ?? 'new'}`);

  const [formState, formAction, isPending] = useActionState(
    async (_prevState: unknown, formData: FormData) => {
      // Persist-before-dispatch: snapshot the exact submitted values before any
      // await, so a stale-action failure never loses the user's work.
      flushDraft(snapshotPitchFormData(formData));
      const isChecked = (field: string) => readPitchChecked(formData, field);
      const actionType = formData.get('action') as string;
      const optionals = readPitchOptionalFields(formData);
      const data = {
        name: formData.get('name') as string,
        summary: formData.get('summary') as string,
        location: formData.get('location') as string,
        website: optionals.website,
        language: formData.get('language') as 'hu' | 'en',
        localContext: formData.get('localContext') as string,
        systemicChallenge: formData.get('systemicChallenge') as string,
        vision: formData.get('vision') as string,
        rdgTags: readPitchStringArrayField(formData, 'rdgTags'),
        expectedOutcomes: formData.get('expectedOutcomes') as string,
        teamDescription: formData.get('teamDescription') as string,
        experience: optionals.experience,
        evidenceLinks: readPitchStringArrayField(formData, 'evidenceLinks'),
        temporalClass: formData.get('temporalClass') as 'PROJECT' | 'SEASONAL' | 'GENERATIONAL',
        license: optionals.license,
        protocolLabels: formData.getAll('protocolLabels') as Array<'TK_NOTICE' | 'TK_ATTRIBUTION' | 'BC_NOTICE' | 'BC_PROVENANCE'>,
        casesWithProvenance: isChecked('casesWithProvenance'),
        notInRoomAck: formData.get('notInRoomAck') as string || undefined,
        stage: formData.get('stage') as PitchStage,
        mainObstacles: formData.get('mainObstacles') as string,
        needsSkills: readPitchStringArrayField(formData, 'needsSkills'),
        needsFunding: isChecked('needsFunding'),
        fundingAmount: readPitchFundingAmount(formData),
        fundingCurrency: optionals.fundingCurrency,
        needsPartners: isChecked('needsPartners'),
        needsVolunteers: isChecked('needsVolunteers'),
        needsKnowledge: optionals.needsKnowledge,
        needsOther: optionals.needsOther,
        callToAction: formData.get('callToAction') as string,
        contactEmail: optionals.contactEmail,
        contactVisibility: optionals.contactVisibility,
        usePlatformMessaging: isChecked('usePlatformMessaging'),
      };

      const result = await withStaleActionRecovery(
        () => (isEdit && pitch ? updatePitchAction(pitch.id, data) : createPitchAction(data)),
        { flushDraft: () => flushDraft(snapshotPitchFormData(formData)) },
      );
      const nav = decidePitchSubmitNavigation(result, actionType);
      if (nav.kind === 'reload') return null; // stale-action reload path — page is reloading

      if (nav.kind === 'published') {
        clearDraft();
        await publishPitchAction(nav.id);
        router.push(`/pitch/${nav.id}`);
      } else if (nav.kind === 'draft') {
        clearDraft();
        router.push(`/pitch/${nav.id}/edit`);
      }
      return result;
    },
    null,
  );

  const [rdgTags, setRdgTags] = useState<string[]>(resolveInitialRdgTags(pitch));

  useEffect(() => {
    listRegenerativeGoalsAction().then((result) => {
      if (result.success && result.data) {
        setRdgOptions(result.data);
      }
    });
  }, []);

  const [locationValue, setLocationValue] = useState<{name: string, country: string, lat: number, lng: number} | null>(
    pitch?.location ? { name: pitch.location, country: '', lat: 0, lng: 0 } : null
  );

  // Autosave: form-level onInput snapshots the whole FormData (captures the
  // location/rdgTags hidden-input mirrors too) and debounce-persists it.
  function handleFormInput() {
    if (formRef.current) saveDraft(snapshotPitchFormData(new FormData(formRef.current)));
  }

  // Restore: write the draft back into the uncontrolled inputs, and setState the
  // two controlled fields whose hidden inputs mirror React state.
  function restoreDraft() {
    const form = formRef.current;
    if (form && restoredDraft) {
      applyPitchDraftToDom(form, restoredDraft);
      // Controlled mirrors: restore via state so their hidden inputs re-render.
      const rdg = restoredDraft.rdgTags;
      if (typeof rdg === 'string') {
        try {
          setRdgTags(JSON.parse(rdg) as string[]);
        } catch {
          /* ignore malformed draft */
        }
      }
      const loc = restoredDraft.location;
      if (typeof loc === 'string' && loc) {
        setLocationValue({ name: loc, country: '', lat: 0, lng: 0 });
      }
    }
    dismissDraft();
  }

  return (
    <div className="w-full">
      <h1 className="text-3xl font-bold text-gray-900 dark:text-gray-100 mb-2">
        {isEdit ? t('form.editTitle') : t('form.pageTitle')}
      </h1>
      <p className="text-gray-600 dark:text-gray-400 mb-8">
        {isEdit ? t('form.editSubtitle') : t('form.pageSubtitle')}
      </p>

      {hasDraft && !dismissed && (
        <RestoreDraftBanner onRestore={restoreDraft} onDiscard={clearDraft} />
      )}

      <form ref={formRef} action={formAction} onInput={handleFormInput} className="space-y-8">
        <PitchBasicsSection pitch={pitch} locationValue={locationValue} onLocationChange={setLocationValue} />

        <PitchContextSection pitch={pitch} />

        <PitchImpactSection pitch={pitch} rdgTags={rdgTags} rdgOptions={rdgOptions} onRdgChange={setRdgTags} />

        <PitchCredibilitySection pitch={pitch} />

        <PitchStewardshipSection pitch={pitch} />

        <PitchStageSection pitch={pitch} />

        <PitchChallengesSection pitch={pitch} />

        <PitchNeedsSection pitch={pitch} />

        <PitchCallToActionSection pitch={pitch} />

        <PitchContactSection pitch={pitch} />

        <PitchFormActions isEdit={isEdit} isPending={isPending} formState={formState} />
      </form>
    </div>
  );
}

/** Location sub-field: hidden mirror input + city autocomplete. */
function PitchLocationField({ locationValue, onLocationChange }: Readonly<{
  locationValue: CityAutocompleteValue;
  onLocationChange: (val: CityAutocompleteValue) => void;
}>) {
  const { t } = useTranslation('pitch');
  return (
        <div>
          <label className="mb-1 block text-sm font-medium text-gray-700 dark:text-gray-300">
            {t('form.location')} *
          </label>
          <div className="flex items-center gap-2">
            <input type="hidden" name="location" value={locationValue?.name || ''} required />
            <div className="w-full">
              <CityAutocomplete
                value={locationValue}
                onChange={onLocationChange}
                placeholder={t('form.locationPlaceholder')}
                ariaLabel={t('form.location')}
              />
            </div>
          </div>
        </div>
  );
}


/** Pitch name field: text input + character counter. */
function PitchNameField({ pitch }: Readonly<{ pitch: PitchFormProps['pitch'] }>) {
  const { t } = useTranslation('pitch');
  const nameId = useId();
  return (
            <div>
              <label htmlFor={nameId} className="mb-1 block text-sm font-medium text-gray-700 dark:text-gray-300">
                {t('form.name')} *
              </label>
              <div className="flex items-center gap-2">
                <input
                  id={nameId}
                  type="text"
                  name="name"
                  defaultValue={pitch?.name ?? ''}
                  maxLength={80}
                  required
                  className="w-full rounded-lg border border-gray-300 px-3 py-2 dark:border-gray-700 dark:bg-gray-800"
                  placeholder={t('form.namePlaceholder')}
                />
                <CharCounter value={pitch?.name ?? ''} max={80} />
              </div>
            </div>
  );
}

/** Pitch summary field: textarea + character counter. */
function PitchSummaryField({ pitch }: Readonly<{ pitch: PitchFormProps['pitch'] }>) {
  const { t } = useTranslation('pitch');
  const summaryId = useId();
  return (
            <div>
              <label htmlFor={summaryId} className="mb-1 block text-sm font-medium text-gray-700 dark:text-gray-300">
                {t('form.summary')} *
              </label>
              <div className="flex items-start gap-2">
                <textarea
                  id={summaryId}
                  name="summary"
                  defaultValue={pitch?.summary ?? ''}
                  maxLength={200}
                  required
                  rows={2}
                  className="w-full rounded-lg border border-gray-300 px-3 py-2 dark:border-gray-700 dark:bg-gray-800"
                  placeholder={t('form.summaryPlaceholder')}
                />
                <CharCounter value={pitch?.summary ?? ''} max={200} />
              </div>
            </div>
  );
}

/** Pitch basics section: name, summary, location, website, language. */
function PitchBasicsSection({ pitch, locationValue, onLocationChange }: Readonly<{
  pitch: PitchFormProps['pitch'];
  locationValue: CityAutocompleteValue;
  onLocationChange: (val: CityAutocompleteValue) => void;
}>) {
  const { t } = useTranslation('pitch');
  const websiteId = useId();
  const languageId = useId();
  return (
    <section>
      <h2 className="mb-4 text-xl font-semibold text-gray-900 dark:text-gray-100">
        {t('form.basics')}
      </h2>
      <div className="space-y-4">
        <PitchNameField pitch={pitch} />

        <PitchSummaryField pitch={pitch} />

        <PitchLocationField locationValue={locationValue} onLocationChange={onLocationChange} />
        <div>
          <label htmlFor={websiteId} className="mb-1 block text-sm font-medium text-gray-700 dark:text-gray-300">
            {t('form.website')}
          </label>
          <input
            id={websiteId}
            type="url"
            name="website"
            defaultValue={pitch?.website ?? ''}
            maxLength={500}
            className="w-full rounded-lg border border-gray-300 px-3 py-2 dark:border-gray-700 dark:bg-gray-800"
          />
        </div>

        <div>
          <label htmlFor={languageId} className="mb-1 block text-sm font-medium text-gray-700 dark:text-gray-300">
            {t('form.language')} *
          </label>
          <select
            id={languageId}
            name="language"
            defaultValue={pitch?.language ?? 'en'}
            className="w-full rounded-lg border border-gray-300 px-3 py-2 dark:border-gray-700 dark:bg-gray-800"
          >
            <option value="hu">{t('languageHu')}</option>
            <option value="en">{t('languageEn')}</option>
          </select>
        </div>
      </div>
    </section>
  );
}

/** Pitch context section: local context + systemic challenge. */
function PitchContextSection({ pitch }: Readonly<{ pitch: PitchFormProps['pitch'] }>) {
  const { t } = useTranslation('pitch');
  const localContextId = useId();
  const systemicChallengeId = useId();
  return (
    <section>
      <h2 className="mb-4 text-xl font-semibold text-gray-900 dark:text-gray-100">
        {t('form.contextSection')}
      </h2>
      <div className="space-y-4">
        <div>
          <label htmlFor={localContextId} className="mb-1 block text-sm font-medium text-gray-700 dark:text-gray-300">
            {t('form.localContext')} *
          </label>
          <div className="flex items-start gap-2">
            <textarea
              id={localContextId}
              name="localContext"
              defaultValue={pitch?.localContext ?? ''}
              maxLength={500}
              required
              rows={3}
              className="w-full rounded-lg border border-gray-300 px-3 py-2 dark:border-gray-700 dark:bg-gray-800"
              placeholder={t('form.localContextPlaceholder')}
            />
            <CharCounter value={pitch?.localContext ?? ''} max={500} />
          </div>
        </div>

        <div>
          <label htmlFor={systemicChallengeId} className="mb-1 block text-sm font-medium text-gray-700 dark:text-gray-300">
            {t('form.systemicChallenge')} *
          </label>
          <div className="flex items-start gap-2">
            <textarea
              id={systemicChallengeId}
              name="systemicChallenge"
              defaultValue={pitch?.systemicChallenge ?? ''}
              maxLength={300}
              required
              rows={2}
              className="w-full rounded-lg border border-gray-300 px-3 py-2 dark:border-gray-700 dark:bg-gray-800"
              placeholder={t('form.systemicChallengePlaceholder')}
            />
            <CharCounter value={pitch?.systemicChallenge ?? ''} max={300} />
          </div>
        </div>
      </div>
    </section>
  );
}

/** Pitch impact section: vision, RDG tags, expected outcomes. */
function PitchImpactSection({ pitch, rdgTags, rdgOptions, onRdgChange }: Readonly<{
  pitch: PitchFormProps['pitch'];
  rdgTags: string[];
  rdgOptions: PitchRdgOption[];
  onRdgChange: (keys: string[]) => void;
}>) {
  const { t, i18n } = useTranslation('pitch');
  const visionId = useId();
  const expectedOutcomesId = useId();
  return (
    <section>
      <h2 className="mb-4 text-xl font-semibold text-gray-900 dark:text-gray-100">
        {t('form.impactSection')}
      </h2>
      <div className="space-y-4">
        <div>
          <label htmlFor={visionId} className="mb-1 block text-sm font-medium text-gray-700 dark:text-gray-300">
            {t('form.vision')} *
          </label>
          <div className="flex items-start gap-2">
            <textarea
              id={visionId}
              name="vision"
              defaultValue={pitch?.vision ?? ''}
              maxLength={300}
              required
              rows={2}
              className="w-full rounded-lg border border-gray-300 px-3 py-2 dark:border-gray-700 dark:bg-gray-800"
              placeholder={t('form.visionPlaceholder')}
            />
            <CharCounter value={pitch?.vision ?? ''} max={300} />
          </div>
        </div>

        <div data-testid="selected-rdg-tags">
          <label className="mb-1 block text-sm font-medium text-gray-700 dark:text-gray-300">
            {t('form.rdgTags')} *
          </label>
          <input type="hidden" name="rdgTags" value={JSON.stringify(rdgTags)} />
          <RDGMultiSelect
            options={rdgOptions}
            value={rdgTags}
            onChange={onRdgChange}
            max={5}
            fieldLabel={t('form.rdgTags')}
            language={i18n.language as 'hu' | 'en' | 'es'}
          />
        </div>


        <div>
          <label htmlFor={expectedOutcomesId} className="mb-1 block text-sm font-medium text-gray-700 dark:text-gray-300">
            {t('form.expectedOutcomes')} *
          </label>
          <div className="flex items-start gap-2">
            <textarea
              id={expectedOutcomesId}
              name="expectedOutcomes"
              defaultValue={pitch?.expectedOutcomes ?? ''}
              maxLength={400}
              required
              rows={2}
              className="w-full rounded-lg border border-gray-300 px-3 py-2 dark:border-gray-700 dark:bg-gray-800"
              placeholder={t('form.expectedOutcomesPlaceholder')}
            />
            <CharCounter value={pitch?.expectedOutcomes ?? ''} max={400} />
          </div>
        </div>
      </div>
    </section>
  );
}

/** Pitch credibility section: team description + experience. */
function PitchCredibilitySection({ pitch }: Readonly<{ pitch: PitchFormProps['pitch'] }>) {
  const { t } = useTranslation('pitch');
  const teamDescriptionId = useId();
  const experienceId = useId();
  return (
    <section>
      <h2 className="mb-4 text-xl font-semibold text-gray-900 dark:text-gray-100">
        {t('form.credibilitySection')}
      </h2>
      <div className="space-y-4">
        <div>
          <label htmlFor={teamDescriptionId} className="mb-1 block text-sm font-medium text-gray-700 dark:text-gray-300">
            {t('form.teamDescription')} *
          </label>
          <div className="flex items-start gap-2">
            <textarea
              id={teamDescriptionId}
              name="teamDescription"
              defaultValue={pitch?.teamDescription ?? ''}
              maxLength={300}
              required
              rows={2}
              className="w-full rounded-lg border border-gray-300 px-3 py-2 dark:border-gray-700 dark:bg-gray-800"
              placeholder={t('form.teamDescriptionPlaceholder')}
            />
            <CharCounter value={pitch?.teamDescription ?? ''} max={300} />
          </div>
        </div>

        <div>
          <label htmlFor={experienceId} className="mb-1 block text-sm font-medium text-gray-700 dark:text-gray-300">
            {t('form.experience')}
          </label>
          <div className="flex items-start gap-2">
            <textarea
              id={experienceId}
              name="experience"
              defaultValue={pitch?.experience ?? ''}
              maxLength={300}
              rows={2}
              className="w-full rounded-lg border border-gray-300 px-3 py-2 dark:border-gray-700 dark:bg-gray-800"
              placeholder={t('form.experiencePlaceholder')}
            />
            <CharCounter value={pitch?.experience ?? ''} max={300} />
          </div>
        </div>
      </div>
    </section>
  );
}

/** TK/BC protocol-label checkboxes + provenance opt-in. */
function PitchProtocolLabelsField({ pitch }: Readonly<{ pitch: PitchFormProps['pitch'] }>) {
  const { t } = useTranslation('pitch');
  return (
    <>
        <div className="grid gap-2 sm:grid-cols-2">
          {TK_BC_PROTOCOL_LABELS.map((label) => (
            <label // NOSONAR(S6853) — implicit label/control association; the accessible name is computed from descendant text per the accname spec, which Sonar's depth-2 traversal misses
              key={label.value} className="flex items-start gap-2 rounded-lg border border-gray-200 p-3 text-sm dark:border-gray-700">
              <input type="checkbox" name="protocolLabels" value={label.value} defaultChecked={pitch?.protocolLabels?.includes(label.value)} className="mt-1" />
              <span><span className="block font-medium">{label.label}</span><span className="block text-xs text-gray-500">{label.description}</span></span>
            </label>
          ))}
        </div>
        <label className="flex items-start gap-2 rounded-lg border border-gray-200 p-3 text-sm dark:border-gray-700">
          <input type="checkbox" name="casesWithProvenance" defaultChecked={pitch?.casesWithProvenance} className="mt-1" />
          <span>{t('form.casesWithProvenanceOptIn')}</span>
        </label>
    </>
  );
}

/** Pitch stewardship section: temporal class, license, protocol labels, acknowledgment. */
function PitchStewardshipSection({ pitch }: Readonly<{ pitch: PitchFormProps['pitch'] }>) {
  const { t } = useTranslation('pitch');
  const temporalClassId = useId();
  const notInRoomAckId = useId();
  return (
    <section>
      <h2 className="mb-4 text-xl font-semibold text-gray-900 dark:text-gray-100">{t('form.stewardshipSection')}</h2>
      <div className="space-y-4">
        <div>
          <label htmlFor={temporalClassId} className="mb-1 block text-sm font-medium text-gray-700 dark:text-gray-300">{t('form.temporalClass')}</label>
          <select id={temporalClassId} name="temporalClass" defaultValue={pitch?.temporalClass ?? 'PROJECT'} className="w-full rounded-lg border border-gray-300 px-3 py-2 dark:border-gray-700 dark:bg-gray-800">
            {TEMPORAL_CLASS_PRESETS.map((preset) => <option key={preset.value} value={preset.value}>{preset.label}</option>)}
          </select>
        </div>
        <div data-testid="pitch-license-group">
          <label htmlFor="pitch-license" className="mb-1 block text-sm font-medium text-gray-700 dark:text-gray-300">{t('form.commonsLicense')}</label>
          <input id="pitch-license" name="license" defaultValue={pitch?.license ?? DEFAULT_COMMONS_LICENSE} className="w-full rounded-lg border border-gray-300 px-3 py-2 dark:border-gray-700 dark:bg-gray-800" />
          <p className="mt-1 text-xs text-gray-500">{t('form.protocolHelp')} <Link href="/about/governance/tk-bc-labels" className="text-emerald-700 underline">{t('form.readExplainer')}</Link>.</p>
        </div>
        <PitchProtocolLabelsField pitch={pitch} />
        <div>
          <label htmlFor={notInRoomAckId} className="mb-1 block text-sm font-medium text-gray-700 dark:text-gray-300">{t('form.notInRoomAck')}</label>
          <textarea id={notInRoomAckId} name="notInRoomAck" defaultValue={pitch?.notInRoomAck ?? ''} rows={2} maxLength={500} className="w-full rounded-lg border border-gray-300 px-3 py-2 dark:border-gray-700 dark:bg-gray-800" />
        </div>
      </div>
    </section>
  );
}

/** Pitch stage section: stage select. */
function PitchStageSection({ pitch }: Readonly<{ pitch: PitchFormProps['pitch'] }>) {
  const { t } = useTranslation('pitch');
  const stageId = useId();
  return (
    <section>
      <h2 className="mb-4 text-xl font-semibold text-gray-900 dark:text-gray-100">
        {t('form.stageSection')}
      </h2>
      <div>
        <label htmlFor={stageId} className="mb-1 block text-sm font-medium text-gray-700 dark:text-gray-300">
          {t('form.stage')} *
        </label>
        <select
          id={stageId}
          name="stage"
          defaultValue={pitch?.stage ?? 'IDEA'}
          required
          className="w-full rounded-lg border border-gray-300 px-3 py-2 dark:border-gray-700 dark:bg-gray-800"
        >
          {STAGE_VALUES.map((stageVal) => (
            <option key={stageVal} value={stageVal}>
              {t(`stages.${stageVal}`)}
            </option>
          ))}
        </select>
      </div>
    </section>
  );
}

/** Pitch challenges section: main obstacles. */
function PitchChallengesSection({ pitch }: Readonly<{ pitch: PitchFormProps['pitch'] }>) {
  const { t } = useTranslation('pitch');
  const mainObstaclesId = useId();
  return (
    <section>
      <h2 className="mb-4 text-xl font-semibold text-gray-900 dark:text-gray-100">
        {t('form.challengesSection')}
      </h2>
      <div>
        <label htmlFor={mainObstaclesId} className="mb-1 block text-sm font-medium text-gray-700 dark:text-gray-300">
          {t('form.mainObstacles')} *
        </label>
        <div className="flex items-start gap-2">
          <textarea
            id={mainObstaclesId}
            name="mainObstacles"
            defaultValue={pitch?.mainObstacles ?? ''}
            maxLength={400}
            required
            rows={2}
            className="w-full rounded-lg border border-gray-300 px-3 py-2 dark:border-gray-700 dark:bg-gray-800"
            placeholder={t('form.mainObstaclesPlaceholder')}
          />
          <CharCounter value={pitch?.mainObstacles ?? ''} max={400} />
        </div>
      </div>
    </section>
  );
}

/** Pitch needs section: funding/partners/volunteers checkboxes. */
function PitchNeedsSection({ pitch }: Readonly<{ pitch: PitchFormProps['pitch'] }>) {
  const { t } = useTranslation('pitch');
  return (
    <section>
      <h2 className="mb-4 text-xl font-semibold text-gray-900 dark:text-gray-100">
        {t('form.needsSection')}
      </h2>
      <div className="space-y-3">
        <div className="flex items-center gap-2">
          <input
            type="checkbox"
            id="needsFunding"
            name="needsFunding"
            defaultChecked={pitch?.needsFunding}
            className="h-4 w-4 rounded border-gray-300"
          />
          <label htmlFor="needsFunding" className="text-sm text-gray-700 dark:text-gray-300">
            {t('form.needsFunding')}
          </label>
        </div>

        <div className="flex items-center gap-2">
          <input
            type="checkbox"
            id="needsPartners"
            name="needsPartners"
            defaultChecked={pitch?.needsPartners}
            className="h-4 w-4 rounded border-gray-300"
          />
          <label htmlFor="needsPartners" className="text-sm text-gray-700 dark:text-gray-300">
            {t('form.needsPartners')}
          </label>
        </div>

        <div className="flex items-center gap-2">
          <input
            type="checkbox"
            id="needsVolunteers"
            name="needsVolunteers"
            defaultChecked={pitch?.needsVolunteers}
            className="h-4 w-4 rounded border-gray-300"
          />
          <label htmlFor="needsVolunteers" className="text-sm text-gray-700 dark:text-gray-300">
            {t('form.needsVolunteers')}
          </label>
        </div>
      </div>
    </section>
  );
}

/** Pitch call-to-action section. */
function PitchCallToActionSection({ pitch }: Readonly<{ pitch: PitchFormProps['pitch'] }>) {
  const { t } = useTranslation('pitch');
  const callToActionId = useId();
  return (
    <section>
      <h2 className="mb-4 text-xl font-semibold text-gray-900 dark:text-gray-100">
        {t('form.callToActionSection')}
      </h2>
      <div>
        <label htmlFor={callToActionId} className="mb-1 block text-sm font-medium text-gray-700 dark:text-gray-300">
          {t('form.callToAction')} *
        </label>
        <div className="flex items-start gap-2">
          <textarea
            id={callToActionId}
            name="callToAction"
            defaultValue={pitch?.callToAction ?? ''}
            maxLength={200}
            required
            rows={2}
            className="w-full rounded-lg border border-gray-300 px-3 py-2 dark:border-gray-700 dark:bg-gray-800"
            placeholder={t('form.callToActionPlaceholder')}
          />
          <CharCounter value={pitch?.callToAction ?? ''} max={200} />
        </div>
      </div>
    </section>
  );
}

/** Pitch contact section: email, visibility, platform messaging. */
function PitchContactSection({ pitch }: Readonly<{ pitch: PitchFormProps['pitch'] }>) {
  const { t } = useTranslation('pitch');
  const contactEmailId = useId();
  const contactVisibilityId = useId();
  return (
    <section>
      <h2 className="mb-4 text-xl font-semibold text-gray-900 dark:text-gray-100">
        {t('form.contactSection')}
      </h2>
      <div className="space-y-3">
        <div>
          <label htmlFor={contactEmailId} className="mb-1 block text-sm font-medium text-gray-700 dark:text-gray-300">
            {t('form.contactEmail')}
          </label>
          <input
            id={contactEmailId}
            type="email"
            name="contactEmail"
            defaultValue={pitch?.contactEmail ?? ''}
            className="w-full rounded-lg border border-gray-300 px-3 py-2 dark:border-gray-700 dark:bg-gray-800"
          />
        </div>

        <div>
          <label htmlFor={contactVisibilityId} className="mb-1 block text-sm font-medium text-gray-700 dark:text-gray-300">
            {t('form.contactVisibility')}
          </label>
          <select
            id={contactVisibilityId}
            name="contactVisibility"
            defaultValue={pitch?.contactVisibility ?? 'MEMBERS_ONLY'}
            className="w-full rounded-lg border border-gray-300 px-3 py-2 dark:border-gray-700 dark:bg-gray-800"
          >
            <option value="PUBLIC">{t('form.contactVisibilityPublic')}</option>
            <option value="MEMBERS_ONLY">{t('form.contactVisibilityMembersOnly')}</option>
            <option value="HIDDEN">{t('form.contactVisibilityHidden')}</option>
          </select>
        </div>

        <div className="flex items-center gap-2">
          <input
            type="checkbox"
            id="usePlatformMessaging"
            name="usePlatformMessaging"
            defaultChecked={pitch?.usePlatformMessaging ?? true}
            className="h-4 w-4 rounded border-gray-300"
          />
          <label htmlFor="usePlatformMessaging" className="text-sm text-gray-700 dark:text-gray-300">
            {t('form.usePlatformMessaging')}
          </label>
        </div>
      </div>
    </section>
  );
}

/** Pitch form actions: draft/publish buttons + submission error. */
function PitchFormActions({ isEdit, isPending, formState }: Readonly<{
  isEdit: boolean;
  isPending: boolean;
  formState: ApiResponse<{ id: string }> | null | undefined;
}>) {
  const { t } = useTranslation('pitch');
  return (
    <>
      <div className="flex justify-end gap-3">
        <button
          type="submit"
          name="action"
          value="draft"
          data-testid="pitch-submit-draft"
          disabled={isPending}
          className="rounded-lg border border-gray-300 bg-white px-6 py-2.5 font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-300 dark:hover:bg-gray-700"
        >
          {isPending ? t('form.saving') : t('form.submitDraft')}
        </button>
        <button
          type="submit"
          name="action"
          value="publish"
          data-testid="pitch-submit-publish"
          disabled={isPending}
          className="rounded-lg bg-emerald-600 px-6 py-2.5 font-medium text-white hover:bg-emerald-700 disabled:opacity-50"
        >
          {(() => {
            if (isPending) return t('form.saving');
            if (isEdit) return t('form.submit');
            return t('form.publish');
          })()}
        </button>
      </div>


      {formState && !formState.success && (
        <div role="alert" className="rounded-lg bg-red-50 p-4 text-sm text-red-800 dark:bg-red-900/20 dark:text-red-200">
          {formState.error ?? t('form.errorOccurred')}
        </div>
      )}
    </>
  );
}
