'use client';

import { useCallback, useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { CheckIcon, ChevronDownIcon, SearchIcon } from 'lucide-react';
import { useOnClickOutside } from '@/hooks/useOnClickOutside';

export interface EntityComboboxContext {
  close: () => void;
}

const DEFAULT_LIST_CLASS = 'max-h-60 overflow-y-auto p-1';
const DEFAULT_VALUE_CLASS = 'text-gray-900 dark:text-white line-clamp-1 text-left';
const DEFAULT_PLACEHOLDER_CLASS = 'text-gray-500 dark:text-gray-400 line-clamp-1 text-left';
const DEFAULT_CHEVRON_CLASS = 'h-4 w-4 text-gray-400 flex-shrink-0 ml-2';
const DEFAULT_SELECTED_ROW =
  'bg-emerald-50 dark:bg-emerald-900/40 text-emerald-700 dark:text-emerald-300';
const DEFAULT_UNSELECTED_ROW =
  'hover:bg-gray-100 dark:hover:bg-gray-700 text-gray-700 dark:text-gray-300';
const DEFAULT_CHECK_CLASS = 'h-4 w-4 text-emerald-600';

interface EntityComboboxShellProps {
  displayValue: ReactNode;
  hasValue: boolean;
  error?: string;
  disabled?: boolean;
  /** Optional accessible name for the trigger button (usually the visible field
   * label). When omitted the button keeps its content-derived name. */
  triggerAriaLabel?: string;
  searchValue: string;
  onSearchChange: (value: string) => void;
  searchPlaceholder: string;
  searchAutoFocus?: boolean;
  pending?: boolean;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  listClassName?: string;
  showErrorText?: boolean;
  valueTextClassName?: string;
  placeholderTextClassName?: string;
  chevronClassName?: string;
  children: (ctx: EntityComboboxContext) => ReactNode;
}

/**
 * Shared searchable single-select dropdown shell extracted from the combobox
 * family (Community / Initiative / Domain / RDG / Language). It owns the trigger
 * button, the search field, the dropdown panel, and outside-click close — the
 * one behavior every member shares. Option sourcing, filtering, create-new
 * affordances, and per-entity rendering stay in each thin wrapper.
 */
export function EntityComboboxShell(props: Readonly<EntityComboboxShellProps>) {
  const { open: controlledOpen, onOpenChange } = props;
  const [internalOpen, setInternalOpen] = useState(false);
  const open = controlledOpen ?? internalOpen;
  const containerRef = useRef<HTMLDivElement>(null);
  const setOpen = useCallback(
    (next: boolean) => {
      if (controlledOpen === undefined) setInternalOpen(next);
      onOpenChange?.(next);
    },
    [controlledOpen, onOpenChange],
  );
  const handleOutside = useCallback(() => setOpen(false), [setOpen]);
  useOnClickOutside(containerRef, handleOutside);
  const close = useCallback(() => setOpen(false), [setOpen]);
  const listId = useId();
  const triggerRef = useRef<HTMLButtonElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const focusOption = (from: 'first' | 'last' | 'next' | 'prev') => {
    const rows = Array.from(
      containerRef.current?.querySelectorAll<HTMLElement>('[role="option"]') ?? [],
    );
    if (rows.length === 0) return;
    const idx = rows.indexOf(document.activeElement as HTMLElement);
    const map = { first: 0, last: rows.length - 1, next: idx + 1, prev: idx - 1 };
    const target = map[from];
    if (target < 0) searchRef.current?.focus();
    else rows[Math.min(target, rows.length - 1)].focus();
  };
  const handleKeyDown = (e: KeyboardEvent<HTMLElement>) => {
    if (!open) return;
    if (e.key === 'Escape') {
      e.stopPropagation();
      setOpen(false);
      triggerRef.current?.focus();
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      focusOption(e.target === searchRef.current ? 'first' : 'next');
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      focusOption(e.target === searchRef.current ? 'last' : 'prev');
    } else if (e.key === 'Home') {
      e.preventDefault();
      focusOption('first');
    } else if (e.key === 'End') {
      e.preventDefault();
      focusOption('last');
    }
  };
  return (
    <div className="relative w-full" ref={containerRef}>
      <button
        ref={triggerRef}
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        aria-label={props.triggerAriaLabel}
        onClick={() => !props.disabled && setOpen(!open)}
        disabled={props.disabled}
        className={`w-full flex items-center justify-between p-2.5 rounded-lg border bg-white dark:bg-gray-800 text-sm ${props.error ? 'border-red-500' : 'border-gray-300 dark:border-gray-700'} ${open ? 'ring-2 ring-emerald-500 border-transparent' : ''}${props.disabled ? ' opacity-50 cursor-not-allowed' : ''}`}
      >
        <span
          className={
            props.hasValue
              ? (props.valueTextClassName ?? DEFAULT_VALUE_CLASS)
              : (props.placeholderTextClassName ?? DEFAULT_PLACEHOLDER_CLASS)
          }
        >
          {props.displayValue}
        </span>
        <ChevronDownIcon className={props.chevronClassName ?? DEFAULT_CHEVRON_CLASS} />
      </button>
      {open && (
        <div className="absolute z-50 w-full mt-1 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg shadow-lg overflow-hidden">
          <div className="p-2 border-b border-gray-100 dark:border-gray-700 relative">
            {props.pending ? (
              <div className="absolute left-4 top-1/2 -translate-y-1/2 h-4 w-4 border-2 border-emerald-500 border-t-transparent rounded-full animate-spin" />
            ) : (
              <SearchIcon className="absolute left-4 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
            )}
            <input
              type="text"
              ref={searchRef}
              onKeyDown={handleKeyDown}
              value={props.searchValue}
              aria-label={props.searchPlaceholder}
              onChange={(e) => props.onSearchChange(e.target.value)}
              onClick={(e) => e.stopPropagation()}
              placeholder={props.searchPlaceholder}
              className="w-full pl-8 pr-3 py-1.5 text-sm bg-gray-50 dark:bg-gray-900 border-none rounded focus:ring-1 focus:ring-emerald-500 outline-none"
              autoFocus={props.searchAutoFocus ?? true}
            />
          </div>
          <div // NOSONAR(S6819) — Searchable entity options support typed filtering and dynamic actions beyond native select behavior.
            id={listId} role="listbox" tabIndex={-1} onKeyDown={handleKeyDown} aria-label={props.searchPlaceholder} className={props.listClassName ?? DEFAULT_LIST_CLASS}>
            {props.children({ close })}
          </div>
        </div>
      )}
      {props.showErrorText && props.error && (
        <p className="mt-1 text-sm text-red-500">{props.error}</p>
      )}
    </div>
  );
}

interface EntityOptionButtonProps {
  selected: boolean;
  onSelect: () => void;
  selectedClassName?: string;
  checkClassName?: string;
  children: ReactNode;
}

/**
 * Standard option row: full-width button with selected-highlight + check mark.
 * Wrappers with bespoke rows (create-new affordances, section headers) keep
 * their own markup and use only the shell above.
 */
export function EntityOptionButton(props: Readonly<EntityOptionButtonProps>) {
  return (
    <button // NOSONAR(S6819) — Custom searchable combobox rows use ARIA option semantics; native options require a select.
      type="button"
      role="option"
      tabIndex={-1}
      aria-selected={props.selected}
      onClick={props.onSelect}
      className={`w-full flex items-center justify-between px-3 py-2 text-sm rounded-md transition-colors ${props.selected ? (props.selectedClassName ?? DEFAULT_SELECTED_ROW) : DEFAULT_UNSELECTED_ROW}`}
    >
      {props.children}
      {props.selected && (
        <CheckIcon className={props.checkClassName ?? DEFAULT_CHECK_CLASS} />
      )}
    </button>
  );
}

interface EntityStaticOptionListProps<T extends { id: string }> {
  options: readonly T[];
  valueId: string | null;
  onSelect: (opt: T) => void;
  renderLabel: (opt: T) => ReactNode;
  /** Empty-state text; when omitted, an empty list renders nothing (for use
   * inside sectioned dropdowns that own their own global empty state). */
  emptyMessage?: string;
  selectedClassName?: string;
  checkClassName?: string;
}

/**
 * Flat static-list renderer: maps pre-filtered options to standard
 * `EntityOptionButton` rows plus a shared empty state. Used by the static
 * single-select wrappers (RDG, initiative-type, domain sections) whose only
 * differences are the option source, the label renderer, and (for the domain
 * RDG section) the highlight style — passed through as props, not flattened.
 * Async wrappers with create-new affordances (community, language
 * multi-select) keep their bespoke rows.
 */
export function EntityStaticOptionList<T extends { id: string }>(
  props: Readonly<EntityStaticOptionListProps<T>>,
) {
  if (props.options.length === 0) {
    if (!props.emptyMessage) return null;
    return (
      <div className="p-3 text-center text-sm text-gray-500">{props.emptyMessage}</div>
    );
  }
  return props.options.map((opt) => (
    <EntityOptionButton
      key={opt.id}
      selected={props.valueId === opt.id}
      onSelect={() => props.onSelect(opt)}
      selectedClassName={props.selectedClassName}
      checkClassName={props.checkClassName}
    >
      {props.renderLabel(opt)}
    </EntityOptionButton>
  ));
}
