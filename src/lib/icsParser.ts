import { toLocalDateKey } from './utils';

export interface ParsedIcsEvent {
  uid: string;
  title: string;
  date: string; // YYYY-MM-DD
  allDay: boolean;
  startTime: string | null; // HH:mm
  endTime: string | null; // HH:mm
  notes: string;
  location: string;
}

function unescapeIcsText(value: string): string {
  return value
    .replace(/\\n/gi, '\n')
    .replace(/\\,/g, ',')
    .replace(/\\;/g, ';')
    .replace(/\\\\/g, '\\')
    .trim();
}

function parseIcsDateTime(
  rawValue: string,
  params: string[],
): { date: string; time: string | null; allDay: boolean } | null {
  const val = rawValue.trim();
  const isValueDate = params.some((p) => p.toUpperCase() === 'VALUE=DATE');

  // Pure date: YYYYMMDD
  const dateOnlyMatch = /^(\d{4})(\d{2})(\d{2})$/.exec(val);
  if (dateOnlyMatch || (isValueDate && /^\d{8}/.test(val))) {
    const m = /^(\d{4})(\d{2})(\d{2})/.exec(val);
    if (!m) return null;
    return { date: `${m[1]}-${m[2]}-${m[3]}`, time: null, allDay: true };
  }

  // Date-time: YYYYMMDDTHHMMSS(Z?)
  const dtMatch = /^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})?(Z)?$/i.exec(val);
  if (!dtMatch) return null;

  const year = Number(dtMatch[1]);
  const month = Number(dtMatch[2]);
  const day = Number(dtMatch[3]);
  const hour = Number(dtMatch[4]);
  const minute = Number(dtMatch[5]);
  const second = Number(dtMatch[6] ?? '0');
  const isUtc = Boolean(dtMatch[7]);

  if (isUtc) {
    const dt = new Date(Date.UTC(year, month - 1, day, hour, minute, second));
    return {
      date: toLocalDateKey(dt),
      time: `${String(dt.getHours()).padStart(2, '0')}:${String(dt.getMinutes()).padStart(2, '0')}`,
      allDay: false,
    };
  }

  return {
    date: `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`,
    time: `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`,
    allDay: false,
  };
}

/**
 * Parses an RFC 5545 `.ics` string into flat CalendarPlan-compatible VEVENT objects.
 */
export function parseIcsContent(icsText: string): ParsedIcsEvent[] {
  const unfolded = icsText.replace(/\r?\n[ \t]/g, '');
  const lines = unfolded.split(/\r?\n/);

  const events: ParsedIcsEvent[] = [];
  let inEvent = false;
  let current: {
    uid: string;
    summary: string;
    description: string;
    location: string;
    dtStartRaw: string;
    dtStartParams: string[];
    dtEndRaw: string;
    dtEndParams: string[];
  } | null = null;

  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) continue;

    if (trimmed.toUpperCase() === 'BEGIN:VEVENT') {
      inEvent = true;
      current = {
        uid: '',
        summary: '',
        description: '',
        location: '',
        dtStartRaw: '',
        dtStartParams: [],
        dtEndRaw: '',
        dtEndParams: [],
      };
      continue;
    }

    if (trimmed.toUpperCase() === 'END:VEVENT') {
      if (inEvent && current && current.dtStartRaw) {
        const start = parseIcsDateTime(current.dtStartRaw, current.dtStartParams);
        if (start) {
          const end = current.dtEndRaw
            ? parseIcsDateTime(current.dtEndRaw, current.dtEndParams)
            : null;
          const noteParts: string[] = [];
          if (current.location) noteParts.push(`Location: ${current.location}`);
          if (current.description) noteParts.push(current.description);

          events.push({
            uid: current.uid || `${start.date}-${current.summary || events.length}`,
            title: current.summary || 'Untitled Event',
            date: start.date,
            allDay: start.allDay,
            startTime: start.allDay ? null : start.time,
            endTime:
              start.allDay || !end || end.allDay || end.date !== start.date ? null : end.time,
            notes: noteParts.join('\n\n'),
            location: current.location,
          });
        }
      }
      inEvent = false;
      current = null;
      continue;
    }

    if (!inEvent || !current) continue;

    const colonIdx = line.indexOf(':');
    if (colonIdx === -1) continue;

    const left = line.slice(0, colonIdx);
    const value = line.slice(colonIdx + 1);
    const [rawProp, ...params] = left.split(';');
    const prop = rawProp.trim().toUpperCase();

    if (prop === 'UID') current.uid = value.trim();
    else if (prop === 'SUMMARY') current.summary = unescapeIcsText(value);
    else if (prop === 'DESCRIPTION') current.description = unescapeIcsText(value);
    else if (prop === 'LOCATION') current.location = unescapeIcsText(value);
    else if (prop === 'DTSTART') {
      current.dtStartRaw = value;
      current.dtStartParams = params;
    } else if (prop === 'DTEND') {
      current.dtEndRaw = value;
      current.dtEndParams = params;
    }
  }

  return events.sort((a, b) => a.date.localeCompare(b.date) || (a.startTime ?? '').localeCompare(b.startTime ?? ''));
}
