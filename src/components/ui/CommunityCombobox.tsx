'use client';

import { useState, useEffect, useTransition } from 'react';
import { PlusIcon } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { searchCommunitiesAction } from '@/app/actions/community';
import { EntityComboboxShell, EntityOptionButton } from './EntityCombobox';

export interface CommunityOption {
    id: string;
    name: string;
    isNew?: boolean;
}

function CommunityOptionRow({
    opt,
    selected,
    onSelect,
    addNewLabel,
}: Readonly<{
    opt: CommunityOption;
    selected: boolean;
    onSelect: (opt: CommunityOption) => void;
    addNewLabel: (name: string) => string;
}>) {
    if (opt.isNew) {
        return (
            <button
                type="button"
                onClick={() => onSelect(opt)}
                className="w-full flex items-center justify-between px-3 py-2 text-sm rounded-md transition-colors hover:bg-gray-100 dark:hover:bg-gray-700 text-gray-700 dark:text-gray-300"
            >
                <span className="flex items-center gap-2">
                    <PlusIcon className="h-3 w-3 text-emerald-600" />
                    <span className="font-medium text-emerald-600 dark:text-emerald-400">
                        {addNewLabel(opt.name)}
                    </span>
                </span>
            </button>
        );
    }
    return (
        <EntityOptionButton
            selected={selected}
            onSelect={() => onSelect(opt)}
        >
            <span className="flex items-center gap-2">
                <span className="">{opt.name}</span>
            </span>
        </EntityOptionButton>
    );
}

function CommunityOptionsContent({
    options,
    isPending,
    search,
    selectedValue,
    onSelect,
    startTypingLabel,
    noResultsLabel,
    addNewLabel,
}: Readonly<{
    options: CommunityOption[];
    isPending: boolean;
    search: string;
    selectedValue: CommunityOption | null;
    onSelect: (opt: CommunityOption) => void;
    startTypingLabel: string;
    noResultsLabel: string;
    addNewLabel: (name: string) => string;
}>) {
    if ((!options || options.length === 0) && !isPending && search.trim() === '') return (
        <div className="p-3 text-center text-sm text-gray-500">{startTypingLabel}</div>
    );
    if ((!options || options.length === 0) && !isPending) return (
        <div className="p-3 text-center text-sm text-gray-500">{noResultsLabel}</div>
    );
    return options.map((opt, idx) => (
        <CommunityOptionRow
            key={opt.id === 'NEW' ? `new-${idx}` : opt.id}
            opt={opt}
            selected={selectedValue?.id === opt.id}
            onSelect={onSelect}
            addNewLabel={addNewLabel}
        />
    ));
}

export function CommunityCombobox({
  value,
  onChange,
  placeholder,
  error,
}: Readonly<{
  value: CommunityOption | null;
  onChange: (val: CommunityOption | null) => void;
  placeholder?: string;
  error?: string;
}>) {
  const { t } = useTranslation('common');
  const displayPlaceholder = placeholder || t('communityCombobox.searchOrAdd');
  const [open, setOpen] = useState(false);
    const [search, setSearch] = useState('');
    const [options, setOptions] = useState<CommunityOption[]>([]);
    const [isPending, startTransition] = useTransition();

    // Perform search whenever the search string changes
    useEffect(() => {
        if (!open) return;

        startTransition(async () => {
            try {
                // Fetch existing communities matching query
                const res = await searchCommunitiesAction({ query: search, page: 1, pageSize: 10 });
                let fetchedOps: CommunityOption[] = [];
                if (res.success && res.data) {
                    fetchedOps = res.data.data.map(c => ({
                        id: c.id,
                        name: c.name
                    }));
                }

                // Append "AddNew" option if there's text and it doesn't exactly match an existing name
                const exactMatch = fetchedOps.some(o => o.name.toLowerCase() === search.trim().toLowerCase());
                if (search.trim().length > 1 && !exactMatch) {
                    fetchedOps.push({
                        id: 'NEW',
                        name: search.trim(),
                        isNew: true
                    });
                }

                setOptions(fetchedOps);
            } catch (error) {
                console.error('Combobox search failed:', error);
            }
        });
    }, [search, open]);

    const selectOption = (opt: CommunityOption) => {
        onChange(opt);
        setOpen(false);
        setSearch('');
    };

    return (
        <EntityComboboxShell
            displayValue={value ? value.name : displayPlaceholder}
            hasValue={!!value}
            error={error}
            searchValue={search}
            onSearchChange={setSearch}
            searchPlaceholder={t('communityCombobox.searchByName')}
            pending={isPending}
            open={open}
            onOpenChange={setOpen}
        >
            {() => (
                <CommunityOptionsContent
                    options={options}
                    isPending={isPending}
                    search={search}
                    selectedValue={value}
                    onSelect={selectOption}
                    startTypingLabel={t('communityCombobox.startTyping')}
                    noResultsLabel={t('communityCombobox.noResults')}
                    addNewLabel={(name: string) => t('communityCombobox.addNew', { name })}
                />
            )}
        </EntityComboboxShell>
    );
}
