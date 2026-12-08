'use client';

import { useState, useEffect, useRef, useId } from 'react';
import { useTranslation } from 'react-i18next';
import type { TFunction } from 'i18next';
import { CheckIcon, SearchIcon, ChevronDownIcon } from 'lucide-react';

interface RDGOption {
  id: string;
  key: string;
  label: string;
  labelHu: string | null;
  category: string;
}

interface RDGMultiSelectProps {
  options: RDGOption[];
  value: string[];
  onChange: (keys: string[]) => void;
  max?: number;
  language?: 'hu' | 'en' | 'es';
  error?: string;
  disabled?: boolean;
  /** Optional visible field label text; composes the trigger name as `label: selected…`. */
  fieldLabel?: string;
}

/** Compose the trigger accessible name: the visible field label (when the caller
 * passes one) followed by the current selection summary. Kept out of the
 * component body so it stays under the complexity budget. */
function triggerName(fieldLabel: string | undefined, selectedText: string): string {
  if (!fieldLabel) return selectedText;
  return `${fieldLabel}: ${selectedText}`;
}

/** Escape closes the open list and returns focus to the trigger. */
function closeOnEscape(
  e: React.KeyboardEvent,
  open: boolean,
  setOpen: (value: boolean) => void,
  triggerRef: React.RefObject<HTMLButtonElement | null>,
): boolean {
  if (e.key !== 'Escape' || !open) return false;
  e.stopPropagation();
  setOpen(false);
  triggerRef.current?.focus();
  return true;
}

/** ARIA state for the listbox trigger (kept out of the component body for complexity). */
function triggerAriaProps(open: boolean, listId: string, disabled?: boolean) {
  return {
    'aria-haspopup': 'listbox' as const,
    'aria-expanded': open,
    'aria-controls': open ? listId : undefined,
    'aria-disabled': disabled ? true : undefined,
  };
}

interface RDGDropdownProps {
  listId: string;
  groupedOptions: Record<string, RDGOption[]>;
  filteredOptions: RDGOption[];
  value: string[];
  max: number;
  activeKey: string | null;
  search: string;
  setSearch: (value: string) => void;
  optionRefs: React.RefObject<Map<string, HTMLButtonElement>>;
  handleToggle: (key: string) => void;
  setActiveKey: (key: string) => void;
  getLabel: (option: RDGOption) => string;
  t: TFunction<'pitch'>;
  handleKeyDown: React.KeyboardEventHandler;
}

function RDGDropdown({
  listId,
  groupedOptions,
  filteredOptions,
  value,
  max,
  activeKey,
  search,
  setSearch,
  optionRefs,
  handleToggle,
  setActiveKey,
  getLabel,
  t,
  handleKeyDown,
}: Readonly<RDGDropdownProps>) {
  return (
    <div
      data-testid="rdg-dropdown"
      className="absolute z-50 mt-1 w-full rounded-lg border border-gray-200 bg-white shadow-lg dark:border-gray-700 dark:bg-gray-800"
    >
      <div className="border-b border-gray-100 p-2 dark:border-gray-700">
        <div className="relative">
          <SearchIcon className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
          <input
            type="text"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            onKeyDown={handleKeyDown}
            onClick={(event) => event.stopPropagation()}
            placeholder={t('rdg.searchPlaceholder')}
            aria-label={t('rdg.searchPlaceholder')}
            className="w-full rounded-md border-none bg-gray-50 py-1.5 pl-9 pr-3 text-sm focus:ring-1 focus:ring-emerald-500 dark:bg-gray-900"
            autoFocus
          />
        </div>
      </div>

      <div // NOSONAR(S6819) — Searchable multi-select needs a listbox role because native select cannot filter category groups.
        id={listId}
        role="listbox"
        aria-multiselectable="true"
        aria-label={t('rdg.searchPlaceholder')}
        className="max-h-80 overflow-y-auto p-1"
      >
        {Object.entries(groupedOptions).map(([category, opts]) => (
          <div // NOSONAR(S6819) — Category grouping inside the searchable listbox uses the corresponding ARIA group role.
            key={category}
            role="group"
            aria-label={t(`category.${category}`, category)}
          >
            <div aria-hidden="true" className="px-3 py-1.5 text-xs font-semibold uppercase text-gray-500 dark:text-gray-400">
              {t(`category.${category}`, category)}
            </div>
            {opts.map((opt) => (
              <button // NOSONAR(S6819) — Rich searchable listbox options use ARIA option semantics; native options require a select.
                key={opt.key}
                ref={(element) => {
                  if (element) optionRefs.current.set(opt.key, element);
                  else optionRefs.current.delete(opt.key);
                }}
                type="button"
                role="option"
                aria-selected={value.includes(opt.key)}
                tabIndex={activeKey === opt.key ? 0 : -1}
                onFocus={() => setActiveKey(opt.key)}
                onKeyDown={handleKeyDown}
                onClick={() => handleToggle(opt.key)}
                disabled={!value.includes(opt.key) && value.length >= max}
                className={`flex w-full items-center justify-between rounded-md px-3 py-2 text-sm transition-colors ${(() => {
                  if (value.includes(opt.key)) return 'bg-emerald-50 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300';
                  if (value.length >= max) return 'cursor-not-allowed opacity-50';
                  return 'hover:bg-gray-100 dark:hover:bg-gray-700';
                })()}`}
              >
                <span>{getLabel(opt)}</span>
                {value.includes(opt.key) && <CheckIcon className="h-4 w-4 text-emerald-600" />}
              </button>
            ))}
          </div>
        ))}

        {filteredOptions.length === 0 && (
          <div className="p-3 text-center text-sm text-gray-500">
            {t('rdg.noResults')}
          </div>
        )}
      </div>

      {max ? (
        <div className="border-t border-gray-100 px-3 py-2 text-xs text-gray-500 dark:border-gray-700 dark:text-gray-400">
          {value.length}/{max} {t('rdg.selected')}
        </div>
      ) : null}
    </div>
  );
}

export default function RDGMultiSelect({
  options,
  value,
  onChange,
  max = 5,
  language = 'hu',
  error,
  disabled,
  fieldLabel,
}: Readonly<RDGMultiSelectProps>) {
  const { t, i18n } = useTranslation('pitch');
  const effectiveLang = language || i18n.language;
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const optionRefs = useRef(new Map<string, HTMLButtonElement>());
  const [activeKey, setActiveKey] = useState<string | null>(null);
  const listId = useId();

  useEffect(() => {
    const handleOutsideClick = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, []);

  const filteredOptions = options.filter((opt) => {
    const searchText = search.toLowerCase();
    const optLabel = effectiveLang === 'hu' && opt.labelHu ? opt.labelHu : opt.label;
    return (
      optLabel.toLowerCase().includes(searchText) ||
      opt.key.toLowerCase().includes(searchText) ||
      opt.category.toLowerCase().includes(searchText)
    );
  });

  const groupedOptions = filteredOptions.reduce(
    (acc, opt) => {
      if (!acc[opt.category]) acc[opt.category] = [];
      acc[opt.category].push(opt);
      return acc;
    },
    {} as Record<string, RDGOption[]>,
  );

  const getLabel = (opt: RDGOption) =>
    effectiveLang === 'hu' && opt.labelHu ? opt.labelHu : opt.label;

  const handleToggle = (key: string) => {
    if (value.includes(key)) {
      onChange(value.filter((k) => k !== key));
    } else if (value.length < max) {
      onChange([...value, key]);
    }
  };

  const moveOptionFocus = (direction: 'first' | 'last' | 'next' | 'previous') => {
    const focusableOptions = filteredOptions.filter(
      (option) => value.includes(option.key) || value.length < max,
    );
    if (focusableOptions.length === 0) return;
    const currentIndex = focusableOptions.findIndex((option) => option.key === activeKey);
    let targetIndex: number;
    if (direction === 'first') targetIndex = 0;
    else if (direction === 'last') targetIndex = focusableOptions.length - 1;
    else {
      const step = direction === 'next' ? 1 : -1;
      targetIndex = Math.max(0, Math.min(focusableOptions.length - 1, currentIndex + step));
    }
    const target = focusableOptions[targetIndex];
    setActiveKey(target.key);
    optionRefs.current.get(target.key)?.focus();
  };

  const handleKeyDown: React.KeyboardEventHandler<HTMLElement> = (e) => {
    if (closeOnEscape(e, open, setOpen, triggerRef)) return;
    if (!open) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      moveOptionFocus(e.currentTarget instanceof HTMLInputElement ? 'first' : 'next');
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      moveOptionFocus(e.currentTarget instanceof HTMLInputElement ? 'last' : 'previous');
    } else if (e.key === 'Home') {
      e.preventDefault();
      moveOptionFocus('first');
    } else if (e.key === 'End') {
      e.preventDefault();
      moveOptionFocus('last');
    }
  };

  const selectedOptions = options.filter((opt) => value.includes(opt.key));
  const selectedText = selectedOptions.length > 0
    ? `${t('rdg.selectPlaceholder')}: ${selectedOptions.map(getLabel).join(', ')}`
    : t('rdg.selectPlaceholder');
  const triggerLabel = triggerName(fieldLabel, selectedText);

  return (
    <div className="relative w-full" ref={containerRef}>
      <button
        ref={triggerRef}
        type="button"
        aria-label={triggerLabel}
        {...triggerAriaProps(open, listId, disabled)}
        onClick={() => !disabled && setOpen(!open)}
        onKeyDown={handleKeyDown}
        disabled={disabled}
        className={`w-full rounded-lg border bg-white p-2.5 text-left text-sm dark:bg-gray-800 ${(() => {
          if (error) return 'border-red-500';
          if (open) return 'ring-2 ring-emerald-500 border-transparent';
          return 'border-gray-300 dark:border-gray-700';
        })()} ${disabled ? 'cursor-not-allowed opacity-50' : ''}`}
      >
        {selectedOptions.length === 0 ? (
            <span className="text-gray-500 dark:text-gray-400">
              {t('rdg.selectPlaceholder')}
            </span>
          ) : <span className="flex flex-wrap gap-1">{selectedOptions.map(getLabel).join(', ')}</span>}
        <ChevronDownIcon className="absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
      </button>

      {selectedOptions.length > 0 && (
        <div className="mt-1 flex flex-wrap gap-1" data-testid="rdg-selected-chips">
          {selectedOptions.map((opt) => (
            <span key={opt.key} className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-xs text-emerald-800 dark:bg-emerald-900 dark:text-emerald-200">
              {getLabel(opt)}
              <button type="button" onClick={() => handleToggle(opt.key)} onKeyDown={handleKeyDown} aria-label={t('rdg.removeSelected', { label: getLabel(opt) })} className="hover:text-emerald-600">×</button>
            </span>
          ))}
        </div>
      )}

      {open && (
        <RDGDropdown
          listId={listId}
          groupedOptions={groupedOptions}
          filteredOptions={filteredOptions}
          value={value}
          max={max}
          activeKey={activeKey}
          search={search}
          setSearch={setSearch}
          optionRefs={optionRefs}
          handleToggle={handleToggle}
          setActiveKey={setActiveKey}
          getLabel={getLabel}
          t={t}
          handleKeyDown={handleKeyDown}
        />
      )}

      {error && <p role="alert" className="mt-1 text-sm text-red-500">{error}</p>}
    </div>
  );
}
