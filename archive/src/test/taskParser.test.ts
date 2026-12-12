import { describe, expect, it } from 'vitest';
import { parseQuickTaskInput } from '@/lib/taskParser';
import { getNextDueDate } from '@/lib/recurrence';

describe('parseQuickTaskInput', () => {
  // Reference: Tuesday, 2026-12-08
  const ref = new Date(2026, 11, 8, 9, 0, 0);

  it('parses title, tomorrow, 12-hour time, tags, priority, and recurrence', () => {
    const parsed = parseQuickTaskInput('Submit report tomorrow 5pm #work !high *weekly', ref);
    expect(parsed.title).toBe('Submit report');
    expect(parsed.dueDate).toBe('2026-12-09');
    expect(parsed.dueTime).toBe('17:00');
    expect(parsed.tags).toEqual(['work']);
    expect(parsed.priority).toBe('high');
    expect(parsed.recurring).toBe('weekly');
  });

  it('parses explicit ISO date, 24-hour time, multiple tags, and urgent priority', () => {
    const parsed = parseQuickTaskInput('Deploy release 2026-12-15 14:30 #ops #release !urgent', ref);
    expect(parsed.title).toBe('Deploy release');
    expect(parsed.dueDate).toBe('2026-12-15');
    expect(parsed.dueTime).toBe('14:30');
    expect(parsed.tags).toEqual(['ops', 'release']);
    expect(parsed.priority).toBe('urgent');
  });

  it('defaults dueDate to today when only time is given', () => {
    const parsed = parseQuickTaskInput('Call Alex at 9:30am', ref);
    expect(parsed.title).toBe('Call Alex');
    expect(parsed.dueDate).toBe('2026-12-08');
    expect(parsed.dueTime).toBe('09:30');
    expect(parsed.priority).toBe('medium');
  });

  it('parses weekday names relative to reference date', () => {
    const parsed = parseQuickTaskInput('Design review friday !low', ref);
    expect(parsed.title).toBe('Design review');
    expect(parsed.dueDate).toBe('2026-12-11');
    expect(parsed.priority).toBe('low');
  });
});

describe('getNextDueDate', () => {
  it('computes daily, weekly, and monthly recurrences cleanly', () => {
    expect(getNextDueDate('2026-12-08', 'daily')).toBe('2026-12-09');
    expect(getNextDueDate('2026-12-08', 'weekly')).toBe('2026-12-15');
    expect(getNextDueDate('2026-01-31', 'monthly')).toBe('2026-02-28');
  });
});
