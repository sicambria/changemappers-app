import { Check, Minus, X } from 'lucide-react';

export type VoteState = 'AVAILABLE' | 'IF_NEEDED' | 'UNAVAILABLE';

export interface BaseTimeOption {
  id: string;
  startTime: Date;
  endTime: Date | null;
  sortOrder: number;
}

export interface PollResponse {
  id: string;
  participantName: string;
  votes: Array<{
    timeOptionId: string;
    vote: string;
  }>;
}

export interface BasePollData {
  id: string;
  title: string;
  description: string | null;
  organizerName: string;
  location: string | null;
  timezone: string;
  confirmedTimeOptionId: string | null;
  confirmedAt: Date | null;
  timeOptions: BaseTimeOption[];
  responses: PollResponse[];
}

export const SCHEDULING_POLL_REFRESH_INTERVAL_MS = 30000;

export const voteColors: Record<VoteState, string> = {
  AVAILABLE: 'bg-emerald-100 border-emerald-400 text-emerald-700',
  IF_NEEDED: 'bg-amber-100 border-amber-400 text-amber-700',
  UNAVAILABLE: 'bg-gray-100 border-gray-300 text-gray-500',
};

export const voteIcons: Record<VoteState, React.ReactNode> = {
  AVAILABLE: <Check className="h-4 w-4" />,
  IF_NEEDED: <Minus className="h-4 w-4" />,
  UNAVAILABLE: <X className="h-4 w-4" />,
};

export function formatDateTime(date: Date, timezone: string, locale: string): string {
  return new Intl.DateTimeFormat(locale, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    timeZone: timezone,
  }).format(new Date(date));
}

export function formatTime(date: Date, timezone: string, locale: string): string {
  return new Intl.DateTimeFormat(locale, {
    hour: 'numeric',
    minute: '2-digit',
    timeZone: timezone,
  }).format(new Date(date));
}

export function findConfirmedOption<T extends { id: string }>(
  timeOptions: T[],
  confirmedTimeOptionId: string | null,
): T | null {
  if (!confirmedTimeOptionId) return null;
  return timeOptions.find((opt) => opt.id === confirmedTimeOptionId) ?? null;
}

export interface VoteTally {
  countsByOption: Record<string, { available: number; ifNeeded: number }>;
  maxAvailable: number;
  bestOptionIds: string[];
}

export function computeVoteTally(
  timeOptions: Array<{ id: string }>,
  responses: Array<{ votes: Array<{ timeOptionId: string; vote: string }> }>,
): VoteTally {
  const countsByOption: Record<string, { available: number; ifNeeded: number }> = {};
  timeOptions.forEach((opt) => {
    countsByOption[opt.id] = { available: 0, ifNeeded: 0 };
  });

  responses.forEach((response) => {
    response.votes.forEach((vote) => {
      if (countsByOption[vote.timeOptionId]) {
        if (vote.vote === 'AVAILABLE') {
          countsByOption[vote.timeOptionId].available++;
        } else if (vote.vote === 'IF_NEEDED') {
          countsByOption[vote.timeOptionId].ifNeeded++;
        }
      }
    });
  });

  const maxAvailable = Math.max(
    ...Object.values(countsByOption).map((c) => c.available),
    0,
  );

  const bestOptionIds = Object.entries(countsByOption)
    .filter(([, counts]) => counts.available === maxAvailable && maxAvailable > 0)
    .map(([id]) => id);

  return { countsByOption, maxAvailable, bestOptionIds };
}

function toIcsDate(date: Date): string {
  return new Date(date)
    .toISOString()
    .replaceAll(/[-:]/g, '')
    .replace(/\.\d{3}/, '');
}

export function buildCalendarDataUri(
  title: string,
  startTime: Date,
  endTime: Date | null,
  location: string | null,
): string {
  const end = endTime ?? new Date(new Date(startTime).getTime() + 3600000);
  return `data:text/calendar;charset=utf8,BEGIN:VCALENDAR%0AVERSION:2.0%0ABEGIN:VEVENT%0ASUMMARY:${encodeURIComponent(title)}%0ADTSTART:${toIcsDate(startTime)}%0ADTEND:${toIcsDate(end)}%0ALOCATION:${encodeURIComponent(location || '')}%0AEND:VEVENT%0AEND:VCALENDAR`;
}
