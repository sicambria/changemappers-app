'use client';

import { useEffect, useRef, useState } from 'react';
import type {
  ChangeEvent,
  Dispatch,
  Ref,
  RefObject,
  SelectHTMLAttributes,
  SetStateAction,
} from 'react';

export interface FilterableSelectProps extends Omit<SelectHTMLAttributes<HTMLSelectElement>, 'children'> {
  /** Full option list (e.g. the ~250 ISO countries). */
  options: readonly string[];
  /** Label of the disabled placeholder option (first row). */
  placeholderOption: string;
  /** aria-label + placeholder of the filter input. */
  filterPlaceholder: string;
  /** Text shown when the filter matches nothing. */
  noResultsText: string;
  /** Test id of the filter input (defaults to `<select testid>-filter`). */
  filterTestId?: string;
  /**
   * Max options rendered at once (default 50). The filter narrows from the
   * full list, so no value becomes unreachable; this only bounds the initial
   * DOM (and axe/AT walk cost) for ~250-country / ~400-timezone lists.
   */
  maxVisibleOptions?: number;
  ref?: Ref<HTMLSelectElement>;
}

function computeShown(
  options: readonly string[],
  visible: readonly string[],
  pinned: string | null,
  maxVisible: number,
): readonly string[] {
  const windowed = visible.length > maxVisible ? visible.slice(0, maxVisible) : visible;
  if (!pinned || pinned === '' || windowed.includes(pinned)) return windowed;
  return [pinned, ...windowed];
}

function resolveSelectAriaLabel(
  selectProps: { 'aria-label'?: string; 'aria-labelledby'?: string },
  placeholderOption: string,
): string | undefined {
  if (selectProps['aria-label']) return selectProps['aria-label'];
  if (selectProps['aria-labelledby']) return undefined;
  return placeholderOption;
}

function resolveFilterTestId(filterTestId: string | undefined, selectTestId: unknown): string | undefined {
  if (filterTestId) return filterTestId;
  return typeof selectTestId === 'string' ? `${selectTestId}-filter` : undefined;
}

function assignRef(ref: Ref<HTMLSelectElement> | undefined, el: HTMLSelectElement | null): void {
  if (typeof ref === 'function') {
    ref(el);
  } else if (ref) {
    ref.current = el;
  }
}

/**
 * Pins the live DOM value on mount for the uncontrolled case. react-hook-form
 * `register()` applies defaultValues imperatively to the DOM node, so a
 * default outside the initial window (e.g. Hungary at index ~111 of 250)
 * would have no matching <option> until the user interacts. User edits keep
 * re-syncing through handleSelectChange as before.
 */
function useUncontrolledDefaultPin(
  innerRef: RefObject<HTMLSelectElement | null>,
  isControlled: boolean,
  setPinnedValue: Dispatch<SetStateAction<string | null>>,
): void {
  useEffect(() => {
    if (isControlled) return;
    const current = innerRef.current?.value;
    if (current && current !== '') setPinnedValue((prev) => prev ?? current);
  }, [innerRef, isControlled, setPinnedValue]);
}

/**
 * Searchable filter over a native select. Keeps the native select (and any
 * react-hook-form `register()` spread, testids, and submit semantics) intact:
 * the filter only narrows the visible options. The currently selected value is
 * always kept visible so filtering can never silently reset the submission.
 */
export function FilterableSelect({
  options,
  placeholderOption,
  filterPlaceholder,
  noResultsText,
  filterTestId,
  maxVisibleOptions = 50,
  ref,
  onChange,
  ...selectProps
}: Readonly<FilterableSelectProps>) {
  const innerRef = useRef<HTMLSelectElement | null>(null);
  const [filter, setFilter] = useState('');
  const [pinnedValue, setPinnedValue] = useState<string | null>(null);

  const query = filter.trim().toLowerCase();
  const visible = query ? options.filter((option) => option.toLowerCase().includes(query)) : options;
  const isControlled = typeof selectProps.value === 'string';
  const controlledValue = typeof selectProps.value === 'string' ? selectProps.value : null;
  const defaultPinned = typeof selectProps.defaultValue === 'string' ? selectProps.defaultValue : null;
  const pinned = pinnedValue ?? controlledValue ?? defaultPinned;
  const shown = computeShown(options, visible, pinned, maxVisibleOptions);
  useUncontrolledDefaultPin(innerRef, isControlled, setPinnedValue);

  const handleFilterChange = (event: ChangeEvent<HTMLInputElement>): void => {
    const current = innerRef.current?.value ?? null;
    setPinnedValue(current && current !== '' ? current : null);
    setFilter(event.target.value);
  };

  const handleSelectChange = (event: ChangeEvent<HTMLSelectElement>): void => {
    setPinnedValue(event.target.value === '' ? null : event.target.value);
    onChange?.(event);
  };

  const selectTestId = (selectProps as { 'data-testid'?: unknown })['data-testid'];
  const selectAria = selectProps as { 'aria-label'?: string; 'aria-labelledby'?: string };
  // A bare select with no accessible name fails axe select-name; fall back to
  // the placeholder label so the control is named even when the caller passes
  // no aria-label/aria-labelledby (explicit labels always win).
  const selectAriaLabel = resolveSelectAriaLabel(selectAria, placeholderOption);
  const resolvedFilterTestId = resolveFilterTestId(filterTestId, selectTestId);

  return (
    <div className="space-y-1">
      <input
        type="search"
        value={filter}
        onChange={handleFilterChange}
        placeholder={filterPlaceholder}
        aria-label={filterPlaceholder}
        data-testid={resolvedFilterTestId}
        className="w-full rounded-lg border border-gray-300 bg-white p-2 text-xs text-gray-900 dark:border-gray-700 dark:bg-gray-800 dark:text-white"
      />
      <select
        {...selectProps}
        aria-label={selectAriaLabel}
        onChange={handleSelectChange}
        ref={(el) => {
          innerRef.current = el;
          assignRef(ref, el);
        }}
      >
        <option value="" disabled>
          {placeholderOption}
        </option>
        {shown.map((option) => (
          <option key={option} value={option}>
            {option}
          </option>
        ))}
      </select>
      {query !== '' && shown.length === 0 && (
        <p className="text-xs text-gray-500 dark:text-gray-400">{noResultsText}</p>
      )}
    </div>
  );
}
