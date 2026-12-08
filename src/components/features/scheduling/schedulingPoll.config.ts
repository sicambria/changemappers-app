export type SlotMode = 'single' | 'range';

export interface TimeSlot {
  id: string;
  date: string;
  endDate?: string;
  mode: SlotMode;
  times: { id: string; start: string; end: string }[];
  isFullDay: boolean;
}

export const TIME_PRESETS = {
  morning: { start: '09:00', end: '12:00' },
  afternoon: { start: '14:00', end: '17:00' },
  evening: { start: '18:00', end: '21:00' },
  'full-day': { start: '09:00', end: '18:00' },
};

export const DATE_PRESETS = [
  { label: 'Today', days: 0 },
  { label: '+3 days', days: 3 },
  { label: '+7 days', days: 7 },
  { label: '+14 days', days: 14 },
  { label: '+21 days', days: 21 },
  { label: '+30 days', days: 30 },
];

export const INITIAL_SLOTS: TimeSlot[] = [
  { id: 'initial-slot-1', date: '', mode: 'single', times: [], isFullDay: true },
  { id: 'initial-slot-2', date: '', mode: 'single', times: [], isFullDay: true },
];

/**
 * Format a Date as a local-calendar `YYYY-MM-DD` string (no timezone shift).
 * `toISOString()` renders UTC, which moves the calendar day for UTC+ zones and
 * breaks day iteration across DST transitions (20261019-scheduling-batch-dst-drop).
 */
export function formatLocalDate(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function getDatesInRange(startDate: string, endDate: string): string[] {
  const dates: string[] = [];
  // Parse as LOCAL midnight: date-only strings otherwise parse as UTC midnight,
  // and mixing that with local stepping + UTC serialization drops (fall-back)
  // or duplicates (spring-forward) the transition day.
  const [startYear, startMonth, startDay] = startDate.split('-').map(Number);
  const current = new Date(startYear, startMonth - 1, startDay);
  while (formatLocalDate(current) <= endDate) {
    dates.push(formatLocalDate(current));
    current.setDate(current.getDate() + 1);
  }

  return dates;
}

export function formatDateForInput(days: number): string {
  const date = new Date();
  date.setDate(date.getDate() + days);
  return formatLocalDate(date);
}
