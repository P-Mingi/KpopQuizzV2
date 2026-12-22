'use client';

import { useIsClient } from '@/components/ux-v1/use-is-client';

import { formatDateTime, formatDay, formatDayMonth, formatTime, splitUtcStamps } from './time';

export type LocalFormat = 'time' | 'datetime' | 'day' | 'daymonth';

const FORMAT: Record<LocalFormat, (iso: string, tz?: string) => string> = { time: formatTime, datetime: formatDateTime, day: formatDay, daymonth: formatDayMonth };

/**
 * A moment in the reader's time zone, inside a real `<time dateTime>`. The server and the first client render use UTC (so the HTML
 * agrees with itself); the browser's own zone replaces it right after hydration. `timeZone` forces a zone (tests, previews).
 */
export function LocalTime({ iso, format = 'datetime', timeZone }: { iso: string; format?: LocalFormat; timeZone?: string | undefined }): React.ReactElement {
  const client = useIsClient();
  const tz = timeZone ?? (client ? undefined : 'UTC');
  return <time dateTime={iso} suppressHydrationWarning>{FORMAT[format](iso, tz)}</time>;
}

/**
 * One line of the statement of reasons. Every UTC stamp stays as the server wrote it, in a `<time>`, and the reader's own time follows it
 * ("your time: 24 Nov, 18:40") once the browser knows its zone (or at once with `timeZone`).
 */
export function StatementLine({ line, timeZone }: { line: string; timeZone?: string | undefined }): React.ReactElement {
  const client = useIsClient();
  const showLocal = timeZone !== undefined || client;
  const tz = timeZone;
  return (
    <>
      {splitUtcStamps(line).map((seg, i) =>
        'utc' in seg ? (
          <span key={i}>
            <time dateTime={seg.iso}>{seg.utc}</time>
            {showLocal ? (
              <span className="text-[var(--ux-muted)]">{' (your time: '}<time dateTime={seg.iso}>{formatDateTime(seg.iso, tz)}</time>{')'}</span>
            ) : null}
          </span>
        ) : (
          <span key={i}>{seg.text}</span>
        ),
      )}
    </>
  );
}
