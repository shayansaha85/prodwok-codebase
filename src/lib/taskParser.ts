import type { Priority, RecurrenceRule } from '@/types/models';
import { addDaysToDateKey, toLocalDateKey } from './utils';

export interface ParsedQuickTask {
  title: string;
  dueDate: string | null;
  dueTime: string | null;
  priority: Priority;
  tags: string[];
  recurring: RecurrenceRule;
}

const WEEKDAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];

function nextWeekdayDateKey(targetDay: number, baseDate: Date): string {
  const current = baseDate.getDay();
  let diff = targetDay - current;
  if (diff <= 0) diff += 7;
  return addDaysToDateKey(toLocalDateKey(baseDate), diff);
}

function normalizeTime24(hours: number, minutes: number, meridiem?: string): string | null {
  let h = hours;
  if (meridiem) {
    const m = meridiem.toLowerCase();
    if (m === 'pm' && h < 12) h += 12;
    if (m === 'am' && h === 12) h = 0;
  }
  if (h < 0 || h > 23 || minutes < 0 || minutes > 59) return null;
  return `${String(h).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
}

/**
 * Parses natural-language task strings such as:
 * "Submit report tomorrow 5pm #work !high *weekly"
 */
export function parseQuickTaskInput(raw: string, referenceDate: Date = new Date()): ParsedQuickTask {
  let text = raw.trim();
  const tags: string[] = [];
  let priority: Priority = 'medium';
  let recurring: RecurrenceRule = 'none';
  let dueDate: string | null = null;
  let dueTime: string | null = null;

  // 1. Extract #tags
  text = text.replace(/(^|\s)#([a-zA-Z0-9_-]+)/g, (_, lead: string, tag: string) => {
    const clean = tag.toLowerCase();
    if (!tags.includes(clean)) tags.push(clean);
    return lead;
  });

  // 2. Extract !priority (!low, !medium, !med, !high, !urgent)
  text = text.replace(/(^|\s)!(urgent|high|medium|med|low)\b/gi, (_, lead: string, p: string) => {
    const norm = p.toLowerCase();
    priority = norm === 'med' ? 'medium' : (norm as Priority);
    return lead;
  });

  // 3. Extract *recurrence (*daily, *weekly, *monthly)
  text = text.replace(/(^|\s)\*(daily|weekly|monthly)\b/gi, (_, lead: string, r: string) => {
    recurring = r.toLowerCase() as RecurrenceRule;
    return lead;
  });

  // 4. Extract explicit ISO date YYYY-MM-DD
  text = text.replace(/(^|\s)(\d{4}-\d{2}-\d{2})\b/, (_, lead: string, iso: string) => {
    dueDate = iso;
    return lead;
  });

  // 5. Extract relative date words (today, tomorrow, next week, weekdays)
  if (!dueDate) {
    text = text.replace(
      /(^|\s)(today|tomorrow|tod|tmr|next week|sunday|monday|tuesday|wednesday|thursday|friday|saturday)\b/i,
      (_, lead: string, word: string) => {
        const lower = word.toLowerCase();
        const todayKey = toLocalDateKey(referenceDate);
        if (lower === 'today' || lower === 'tod') {
          dueDate = todayKey;
        } else if (lower === 'tomorrow' || lower === 'tmr') {
          dueDate = addDaysToDateKey(todayKey, 1);
        } else if (lower === 'next week') {
          dueDate = addDaysToDateKey(todayKey, 7);
        } else {
          const dayIdx = WEEKDAYS.indexOf(lower);
          if (dayIdx >= 0) dueDate = nextWeekdayDateKey(dayIdx, referenceDate);
        }
        return lead;
      },
    );
  }

  // 6. Extract time (e.g. 5pm, 5:30pm, 17:00, 9am)
  text = text.replace(
    /(^|\s)(?:at\s+)?(\d{1,2})(?::(\d{2}))?\s*(am|pm)\b/i,
    (match: string, lead: string, hStr: string, mStr: string | undefined, mer: string) => {
      const parsed = normalizeTime24(Number(hStr), mStr ? Number(mStr) : 0, mer);
      if (!parsed) return match;
      dueTime = parsed;
      return lead;
    },
  );

  if (!dueTime) {
    text = text.replace(/(^|\s)(?:at\s+)?([01]?\d|2[0-3]):([0-5]\d)\b/, (_, lead: string, hStr: string, mStr: string) => {
      dueTime = normalizeTime24(Number(hStr), Number(mStr));
      return lead;
    });
  }

  // If user gave a time without a date, default due date to today
  if (dueTime && !dueDate) {
    dueDate = toLocalDateKey(referenceDate);
  }

  const title = text.replace(/\s+/g, ' ').trim();
  return {
    title,
    dueDate,
    dueTime,
    priority,
    tags,
    recurring,
  };
}
