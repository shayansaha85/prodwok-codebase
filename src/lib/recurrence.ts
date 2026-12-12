import type { RecurrenceRule } from '@/types/models';
import { addDaysToDateKey, toLocalDateKey } from './utils';

/**
 * Computes the next due date key (YYYY-MM-DD) when a recurring task is completed.
 */
export function getNextDueDate(currentDueDate: string | null, rule: RecurrenceRule): string | null {
  if (rule === 'none') return null;
  const baseKey = currentDueDate ?? toLocalDateKey();
  if (rule === 'daily') return addDaysToDateKey(baseKey, 1);
  if (rule === 'weekly') return addDaysToDateKey(baseKey, 7);

  // monthly: preserve day of month where possible, clamping to month length
  const [y, m, d] = baseKey.split('-').map(Number);
  const nextMonthDate = new Date(y, m, 1); // first day of next month
  const maxDay = new Date(nextMonthDate.getFullYear(), nextMonthDate.getMonth() + 1, 0).getDate();
  const clampedDay = Math.min(d, maxDay);
  return toLocalDateKey(new Date(nextMonthDate.getFullYear(), nextMonthDate.getMonth(), clampedDay));
}
