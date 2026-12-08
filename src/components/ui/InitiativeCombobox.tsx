'use client';

import { useState, useEffect, useTransition } from 'react';
import { useTranslation } from 'react-i18next';
import { listContributableInitiativesAction } from '@/app/actions/weak-signal-links';
import { EntityComboboxShell, EntityOptionButton } from './EntityCombobox';

export interface InitiativeOption {
  id: string;
  name: string;
}

/**
 * AUDIT-20260613-023: searchable picker for initiatives the current user may
 * contribute to. Modeled on CommunityCombobox but deliberately has no
 * "add new" affordance — you can only link to an existing initiative you are
 * authorized for (the backing action enforces the contributable scope).
 */
export function InitiativeCombobox({
  value,
  onChange,
  placeholder,
  error,
}: Readonly<{
  value: InitiativeOption | null;
  onChange: (val: InitiativeOption | null) => void;
  placeholder?: string;
  error?: string;
}>) {
  const { t } = useTranslation('common');
  const displayPlaceholder = placeholder || t('initiativeCombobox.search');
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [options, setOptions] = useState<InitiativeOption[]>([]);
  const [isPending, startTransition] = useTransition();

  useEffect(() => {
    if (!open) return;

    startTransition(async () => {
      try {
        const res = await listContributableInitiativesAction({ query: search, limit: 10 });
        if (res.success && res.data) {
          setOptions(res.data);
        } else {
          setOptions([]);
        }
      } catch (err) {
        console.error('Initiative combobox search failed:', err);
        setOptions([]);
      }
    });
  }, [search, open]);

  return (
    <EntityComboboxShell
      displayValue={value ? value.name : displayPlaceholder}
      hasValue={!!value}
      error={error}
      searchValue={search}
      onSearchChange={setSearch}
      searchPlaceholder={t('initiativeCombobox.searchByName')}
      pending={isPending}
      open={open}
      onOpenChange={setOpen}
    >
      {() => (
          options.length === 0 && !isPending ? (
            <div className="p-3 text-center text-sm text-gray-500">{t('initiativeCombobox.noResults')}</div>
          ) : (
            options.map((opt) => (
              <EntityOptionButton
                key={opt.id}
                selected={value?.id === opt.id}
                onSelect={() => {
                  onChange(opt);
                  setOpen(false);
                  setSearch('');
                }}
                checkClassName="h-4 w-4 text-emerald-600 flex-shrink-0"
              >
                <span className="line-clamp-1 text-left">{opt.name}</span>
              </EntityOptionButton>
            ))
          ))}
    </EntityComboboxShell>
  );
}
