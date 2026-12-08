'use client';

import { useState } from 'react';
import { PlusIcon } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { EntityComboboxShell, EntityStaticOptionList } from './EntityCombobox';

export interface DomainOption {
  id: string;
  name: string;
  category?: string;
  isNew?: boolean;
}

const PREDEFINED_DOMAINS: DomainOption[] = [
  { id: 'permaculture', name: 'Permaculture Design', category: 'skills' },
  { id: 'community', name: 'Community Building', category: 'skills' },
  { id: 'psychology', name: 'Psychological Resilience', category: 'skills' },
  { id: 'facilitation', name: 'Facilitation', category: 'skills' },
  { id: 'regen-ag', name: 'Regenerative Agriculture', category: 'skills' },
  { id: 'systems', name: 'Systems Thinking', category: 'skills' },
  { id: 'ecology', name: 'Ecological Restoration', category: 'skills' },
  { id: 'architecture', name: 'Sustainable Architecture', category: 'skills' },
  { id: 'economics', name: 'Local Economics', category: 'skills' },
  { id: 'climate', name: 'Climate Adaptation', category: 'skills' },
  { id: 'conflict', name: 'Conflict Resolution', category: 'skills' },
  { id: 'leadership', name: 'Collaborative Leadership', category: 'skills' },
  { id: 'communication', name: 'Nonviolent Communication', category: 'skills' },
  { id: 'education', name: 'Transformative Education', category: 'skills' },
  { id: 'wellbeing', name: 'Holistic Wellbeing', category: 'skills' },
  { id: 'rdg-1', name: 'Human Development & Inner Capacity', category: 'rdg' },
  { id: 'rdg-2', name: 'Living Systems Regeneration', category: 'rdg' },
  { id: 'rdg-3', name: 'Regenerative Economy & Infrastructure', category: 'rdg' },
  { id: 'rdg-4', name: 'Governance & Collective Intelligence', category: 'rdg' },
  { id: 'rdg-5', name: 'Long-term Stewardship & Civilizational Resilience', category: 'rdg' },
];

const RDG_SELECTED_ROW =
  'bg-amber-50 dark:bg-amber-900/40 text-amber-700 dark:text-amber-300';
const RDG_CHECK_CLASS = 'h-4 w-4 text-amber-600';

interface DomainComboboxProps {
  value: DomainOption | null;
  onChange: (val: DomainOption | null) => void;
  placeholder?: string;
  /** Optional accessible name for the trigger button (usually the visible field label). */
  label?: string;
  error?: string;
  disabled?: boolean;
}

export function DomainCombobox({
  value,
  onChange,
  placeholder,
  label,
  error,
  disabled,
}: Readonly<DomainComboboxProps>) {
  const { t } = useTranslation('common');
  const [search, setSearch] = useState('');

  const filteredOptions = PREDEFINED_DOMAINS.filter((domain) =>
    domain.name.toLowerCase().includes(search.toLowerCase())
  );

  const exactMatch = filteredOptions.some(
    (o) => o.name.toLowerCase() === search.trim().toLowerCase()
  );

  if (search.trim().length > 1 && !exactMatch) {
    filteredOptions.push({
      id: 'NEW',
      name: search.trim(),
      isNew: true,
    });
  }

  const regenerativeSkills = filteredOptions.filter((d) => d.category === 'skills');
  const rdgDomains = filteredOptions.filter((d) => d.category === 'rdg');
  const customOption = filteredOptions.find((d) => d.isNew);

  return (
    <EntityComboboxShell
      displayValue={value ? value.name : (placeholder ?? t('domainCombobox.placeholder'))}
      hasValue={!!value}
      error={error}
      disabled={disabled}
      triggerAriaLabel={label}
      searchValue={search}
      onSearchChange={setSearch}
      searchPlaceholder={t('domainCombobox.searchPlaceholder')}
      listClassName="max-h-80 overflow-y-auto p-1"
      showErrorText
    >
      {({ close }) => (
        <>
          {customOption && (
            <button
              type="button"
              key="custom"
              onClick={() => {
                onChange(customOption);
                close();
                setSearch('');
              }}
              className="w-full flex items-center justify-between px-3 py-2 text-sm rounded-md hover:bg-gray-100 dark:hover:bg-gray-700 text-gray-700 dark:text-gray-300"
            >
              <span className="flex items-center gap-2">
                <PlusIcon className="h-3 w-3 text-emerald-600" />
              <span className="font-medium text-emerald-600 dark:text-emerald-400">
                {t('domainCombobox.addCustom', { name: customOption.name })}
              </span>
              </span>
            </button>
          )}

          {rdgDomains.length > 0 && (
            <div className="px-2 py-1.5 text-xs font-semibold text-amber-600 dark:text-amber-400 uppercase tracking-wider mt-2 flex items-center gap-1">
              <span>🌍</span>
              <span>{t('domainCombobox.rdgDomains')}</span>
            </div>
          )}
          <EntityStaticOptionList
            options={rdgDomains}
            valueId={value?.id ?? null}
            onSelect={(opt) => {
              onChange(opt);
              close();
              setSearch('');
            }}
            renderLabel={(opt) => <span>{opt.name}</span>}
            selectedClassName={RDG_SELECTED_ROW}
            checkClassName={RDG_CHECK_CLASS}
          />

          {regenerativeSkills.length > 0 && (
            <div className="px-2 py-1.5 text-xs font-semibold text-emerald-600 dark:text-emerald-400 uppercase tracking-wider mt-2 flex items-center gap-1">
              <span>🌱</span>
              <span>{t('domainCombobox.skillsPractices')}</span>
            </div>
          )}
          <EntityStaticOptionList
            options={regenerativeSkills}
            valueId={value?.id ?? null}
            onSelect={(opt) => {
              onChange(opt);
              close();
              setSearch('');
            }}
            renderLabel={(opt) => <span>{opt.name}</span>}
          />

          {filteredOptions.length === 0 && !customOption && (
      <div className="p-3 text-center text-sm text-gray-500">
        {t('domainCombobox.noResults')}
      </div>
          )}
        </>
      )}
    </EntityComboboxShell>
  );
}
