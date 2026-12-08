'use client';

import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { EntityComboboxShell, EntityOptionButton } from '@/components/ui/EntityCombobox';

/**
 * Generic searchable single-select combobox for a fixed list of options whose
 * labels come from i18n keys. Extracted from the byte-identical
 * `ImpactTypeCombobox` / `TargetAudienceCombobox` (true duplication — see
 * docs/testing/reports/2026-06/2026-06-20-code-duplication-analysis.md). Each
 * domain keeps its own option-data module and exposes a thin wrapper around this
 * component, so the public API (`ImpactTypeCombobox`, `IMPACT_TYPE_OPTIONS`, …)
 * is unchanged; the dropdown shell and option rows are shared with the rest of
 * the combobox family via `EntityComboboxShell` / `EntityOptionButton`.
 */
export interface LabelKeyOption {
  id: string;
  labelKey: string;
}

interface LabelKeyComboboxProps {
  value: string | null;
  onChange: (value: string) => void;
  options: readonly LabelKeyOption[];
  /** i18n key for the field label, e.g. `offer.impactType`. */
  fieldLabelKey: string;
  /** Default value if the field-label key is missing, e.g. `Impact Type`. */
  fieldLabelDefault: string;
  /** i18n key for the empty-state placeholder, e.g. `form.impactTypePlaceholder`. */
  placeholderKey: string;
  placeholder?: string;
  error?: string;
  disabled?: boolean;
  optional?: boolean;
}

export function LabelKeyCombobox({
  value,
  onChange,
  options,
  fieldLabelKey,
  fieldLabelDefault,
  placeholderKey,
  placeholder,
  error,
  disabled,
  optional,
}: Readonly<LabelKeyComboboxProps>) {
  // Namespace is fixed to 'contribute' (a literal, not a prop) so the i18n
  // static checker can resolve the chrome keys below; both current consumers
  // (Impact/TargetAudience) are contribute-form selects. Generalize only if a
  // non-contribute caller ever appears.
  const { t, i18n } = useTranslation('contribute');
  const [search, setSearch] = useState('');

  const getLabel = (opt: LabelKeyOption) => {
    return i18n.t(opt.labelKey, { ns: 'contribute', defaultValue: opt.id });
  };

  const filteredOptions = options.filter((opt) =>
    getLabel(opt).toLowerCase().includes(search.toLowerCase()) ||
    opt.id.toLowerCase().includes(search.toLowerCase())
  );

  const selectedOption = options.find(opt => opt.id === value);

  return (
    <div className="relative w-full">
      <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
        {t(fieldLabelKey, fieldLabelDefault)}
        {optional && <span className="text-gray-400 font-normal ml-1">({t('common.optional')})</span>}
      </label>
      <EntityComboboxShell
        displayValue={selectedOption ? getLabel(selectedOption) : (placeholder ?? t(placeholderKey))}
        hasValue={!!value}
        error={error}
        disabled={disabled}
        searchValue={search}
        onSearchChange={setSearch}
        searchPlaceholder={t('form.searchPlaceholder')}
        showErrorText
      >
        {({ close }) => (
          <>
            {filteredOptions.map((opt) => (
              <EntityOptionButton
                key={opt.id}
                selected={value === opt.id}
                onSelect={() => {
                  onChange(opt.id);
                  close();
                  setSearch('');
                }}
              >
                <span>{getLabel(opt)}</span>
              </EntityOptionButton>
            ))}

            {filteredOptions.length === 0 && (
              <div className="p-3 text-center text-sm text-gray-500">
                {t('form.noOptionsFound')}
              </div>
            )}
          </>
        )}
      </EntityComboboxShell>
    </div>
  );
}
