import type { ReactNode } from 'react';
import type { BaseTimeOption } from './pollShared';
import { formatDateTime, formatTime } from './pollShared';

interface PollSlotGridProps {
  timeOptions: BaseTimeOption[];
  timezone: string;
  locale: string;
  bestOptionIds: string[];
  cornerLabel: ReactNode;
  compactHeaders?: boolean;
  columnClassName?: string;
  containerClassName?: string;
  children: ReactNode;
}

/**
 * Shared slot-availability table: scrollable container plus the time-option
 * column headers (date + time, best-option highlight). Row content differs by
 * role (organizer tallies, participant voting, read-only responses), so rows
 * are supplied by each client as children. Header text shape is shared
 * meaning — every poll view reads the same slot columns.
 */
export function PollSlotGrid(props: Readonly<PollSlotGridProps>) {
  const { timeOptions, timezone, locale, bestOptionIds } = props;
  return (
    <div className={props.containerClassName ?? 'overflow-x-auto'}>
      <table className="w-full">
        <thead>
          <tr>
            <th className="text-left text-xs text-gray-500 pb-2 pr-4">
              {props.cornerLabel}
            </th>
            {timeOptions.map((opt) => (
              <th
                key={opt.id}
                className={`text-center text-xs pb-2 px-2 ${props.columnClassName ?? ''} ${
                  bestOptionIds.includes(opt.id)
                    ? 'text-emerald-700 font-semibold'
                    : 'text-gray-500'
                }`}
              >
                {!props.compactHeaders && (
                  <div>
                    {formatDateTime(opt.startTime, timezone, locale).split(',')[0]}
                  </div>
                )}
                <div className="text-[10px]">
                  {formatTime(opt.startTime, timezone, locale)}
                  {opt.endTime &&
                    `–${formatTime(opt.endTime, timezone, locale)}`}
                </div>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>{props.children}</tbody>
      </table>
    </div>
  );
}
