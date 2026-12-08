'use client';

import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { EntityComboboxShell, EntityStaticOptionList } from './EntityCombobox';

export interface RDGOption {
  id: string;
  name: string;
  code: string;
}

export const RDG_OPTIONS: RDGOption[] = [
  { id: 'RDG1', name: 'Human Development & Inner Capacity', code: 'RDG1' },
  { id: 'RDG2', name: 'Living Systems Regeneration', code: 'RDG2' },
  { id: 'RDG3', name: 'Regenerative Economy & Infrastructure', code: 'RDG3' },
  { id: 'RDG4', name: 'Governance & Collective Intelligence', code: 'RDG4' },
  { id: 'RDG5', name: 'Long-term Stewardship & Civilizational Resilience', code: 'RDG5' },
  { id: 'OTHER', name: 'Other (I don\'t know yet)', code: 'OTHER' },
];

interface RDGComboboxProps {
  value: RDGOption | null;
  onChange: (val: RDGOption | null) => void;
  placeholder?: string;
  error?: string;
  disabled?: boolean;
}

export function RDGCombobox({
  value,
  onChange,
  placeholder,
  error,
  disabled,
}: Readonly<RDGComboboxProps>) {
  const { t } = useTranslation('coordinate');
  const [search, setSearch] = useState('');

  const filteredOptions = RDG_OPTIONS.filter((rdg) =>
    rdg.name.toLowerCase().includes(search.toLowerCase()) ||
    rdg.code.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <EntityComboboxShell
      displayValue={value ? `${value.code}: ${value.name}` : (placeholder || t('form.rdgPlaceholder'))}
      hasValue={!!value}
      error={error}
      disabled={disabled}
      searchValue={search}
      onSearchChange={setSearch}
      searchPlaceholder={t('form.rdgSearchPlaceholder')}
      listClassName="max-h-80 overflow-y-auto p-1"
      showErrorText
    >
      {({ close }) => (
        <EntityStaticOptionList
          options={filteredOptions}
          valueId={value?.id ?? null}
          onSelect={(opt) => {
            onChange(opt);
            close();
            setSearch('');
          }}
          renderLabel={(opt) => (
            <span>
              <span className="font-medium">{opt.code}</span>: {opt.name}
            </span>
          )}
          emptyMessage={t('form.rdgNoResults')}
        />
      )}
    </EntityComboboxShell>
  );
}

export interface InitiativeTypeOption {
  id: string;
  name: string;
}

export const INITIATIVE_TYPE_OPTIONS: InitiativeTypeOption[] = [
  { id: 'COMMUNITY_BUILDING', name: 'Community Building' },
  { id: 'RESEARCH_DEVELOPMENT', name: 'Research & Development' },
  { id: 'ADVOCACY_CAMPAIGN', name: 'Advocacy Campaign' },
  { id: 'EDUCATION_TRAINING', name: 'Education & Training' },
  { id: 'SYSTEMS_CHANGE', name: 'Systems Change' },
  { id: 'ECOLOGICAL_RESTORATION', name: 'Ecological Restoration' },
  { id: 'ECONOMIC_INNOVATION', name: 'Economic Innovation' },
  { id: 'CULTURAL_ARTS', name: 'Cultural & Arts' },
  { id: 'HEALTH_WELLBEING', name: 'Health & Wellbeing' },
  { id: 'GOVERNANCE_POLITICS', name: 'Governance & Politics' },
  { id: 'TECHNOLOGY_INFRASTRUCTURE', name: 'Technology & Infrastructure' },
  { id: 'OTHER', name: 'Other' },
];

interface InitiativeTypeComboboxProps {
  value: InitiativeTypeOption | null;
  onChange: (val: InitiativeTypeOption | null) => void;
  placeholder?: string;
  error?: string;
  disabled?: boolean;
}

export function InitiativeTypeCombobox({
  value,
  onChange,
  placeholder,
  error,
  disabled,
}: Readonly<InitiativeTypeComboboxProps>) {
  const { t } = useTranslation('coordinate');
  const [search, setSearch] = useState('');

  const filteredOptions = INITIATIVE_TYPE_OPTIONS.filter((type) =>
    type.name.toLowerCase().includes(search.toLowerCase()) ||
    type.id.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <EntityComboboxShell
      displayValue={value ? value.name : (placeholder || t('form.typePlaceholder'))}
      hasValue={!!value}
      error={error}
      disabled={disabled}
      searchValue={search}
      onSearchChange={setSearch}
      searchPlaceholder={t('form.typeSearchPlaceholder')}
      listClassName="max-h-80 overflow-y-auto p-1"
      showErrorText
    >
      {({ close }) => (
        <EntityStaticOptionList
          options={filteredOptions}
          valueId={value?.id ?? null}
          onSelect={(opt) => {
            onChange(opt);
            close();
            setSearch('');
          }}
          renderLabel={(opt) => <span>{opt.name}</span>}
          emptyMessage={t('form.typeNoResults')}
        />
      )}
    </EntityComboboxShell>
  );
}
