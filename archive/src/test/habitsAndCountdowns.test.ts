import { describe, expect, it } from 'vitest';
import { computeHabitStats } from '@/components/habits/HabitsView';
import { computeCountdownBreakdown } from '@/components/countdowns/CountdownsView';

describe('computeHabitStats', () => {
  it('computes current streak, best streak, and weekly completions accurately', () => {
    const stats = computeHabitStats(
      ['2026-12-01', '2026-12-02', '2026-12-03', '2026-12-06', '2026-12-07', '2026-12-08'],
      '2026-12-08',
    );
    expect(stats.currentStreak).toBe(3);
    expect(stats.bestStreak).toBe(3);
    expect(stats.doneThisWeek).toBe(5);
    expect(stats.totalCompletions).toBe(6);
  });

  it('keeps streak alive when completed yesterday even if today is not yet checked', () => {
    const stats = computeHabitStats(['2026-12-06', '2026-12-07'], '2026-12-08');
    expect(stats.currentStreak).toBe(2);
  });
});

describe('computeCountdownBreakdown', () => {
  it('computes future breakdown in days, hours, minutes, seconds', () => {
    const now = new Date(2026, 11, 8, 12, 0, 0).getTime();
    const res = computeCountdownBreakdown('2026-12-10', '15:30', now);
    expect(res.isPast).toBe(false);
    expect(res.isToday).toBe(false);
    expect(res.calendarDays).toBe(2);
    expect(res.days).toBe(2);
    expect(res.hours).toBe(3);
    expect(res.minutes).toBe(30);
    expect(res.seconds).toBe(0);
  });

  it('marks past events accurately', () => {
    const now = new Date(2026, 11, 8, 12, 0, 0).getTime();
    const res = computeCountdownBreakdown('2026-12-05', null, now);
    expect(res.isPast).toBe(true);
    expect(res.calendarDays).toBe(-3);
  });
});
