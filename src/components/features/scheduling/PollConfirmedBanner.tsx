import type { ReactNode } from 'react';
import { Calendar, MapPin } from 'lucide-react';
import { buildCalendarDataUri, formatDateTime, formatTime } from './pollShared';

interface PollCalendarDownloadProps {
  title: string;
  startTime: Date;
  endTime: Date | null;
  location: string | null;
  className?: string;
  children: ReactNode;
}

/**
 * Shared calendar-download anchor: the ICS data-URI + download filename are
 * byte-identical everywhere a confirmed time is shown, so they live here once.
 * Each client keeps its own button styling and placement around it.
 */
export function PollCalendarDownload(props: Readonly<PollCalendarDownloadProps>) {
  const fileName = `${props.title.replaceAll(/[^a-z0-9]/gi, '_')}.ics`;
  return (
    /* SAFE: data:text/calendar download URI from a static ICS template (inputs encodeURIComponent'd / ISO digits). */
    <a
      href={buildCalendarDataUri(
        props.title,
        props.startTime,
        props.endTime,
        props.location,
      )}
      download={fileName}
      className={props.className}
    >
      {props.children}
    </a>
  );
}

interface PollConfirmedBannerProps {
  title: string;
  startTime: Date;
  endTime: Date | null;
  timezone: string;
  locale: string;
  header?: ReactNode;
  locationText?: string | null;
  detailsClassName?: string;
  locationRowClassName?: string;
  actions?: ReactNode;
}

/**
 * Shared confirmed-time summary card: title + formatted time + location.
 * Role chrome differs, so the header row and the action row are slots, and
 * the calendar-download anchor is a sibling component — the organizer renders
 * actions inside the card while the participant renders its download row
 * outside it, exactly as before. Server-action wiring stays in each client.
 */
export function PollConfirmedBanner(props: Readonly<PollConfirmedBannerProps>) {
  return (
    <div className="bg-emerald-50 rounded-xl p-4 mb-4">
      {props.header}
      <div className={props.detailsClassName ?? 'flex items-center gap-3'}>
        <Calendar className="h-5 w-5 text-emerald-600" />
        <div>
          <p className="font-medium text-emerald-900">{props.title}</p>
          <p className="text-sm text-emerald-700">
            {formatDateTime(props.startTime, props.timezone, props.locale)}
            {props.endTime && (
              <> — {formatTime(props.endTime, props.timezone, props.locale)}</>
            )}
          </p>
        </div>
      </div>
      {props.locationText && (
        <div className={props.locationRowClassName ?? 'flex items-center gap-3'}>
          <MapPin className="h-5 w-5 text-emerald-600" />
          <p className="text-sm text-emerald-700">{props.locationText}</p>
        </div>
      )}
      {props.actions && <div className="flex gap-3 mt-4">{props.actions}</div>}
    </div>
  );
}
