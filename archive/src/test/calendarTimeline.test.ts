import { describe, expect, it } from 'vitest';
import { buildDayTimelineBlocks } from '@/components/calendar/CalendarView';
import type { CalendarPlan } from '@/types/models';

const makePlan = (overrides: Partial<CalendarPlan>): CalendarPlan => ({
  id: 'plan_1',
  title: 'Sprint Planning',
  date: '2026-12-08',
  allDay: false,
  startTime: '06:00',
  endTime: '09:30',
  notes: '',
  color: '#0071E3',
  linkedTaskId: null,
  linkedBoardId: null,
  linkedNoteId: null,
  linkedQuickNoteId: null,
  createdAt: '2026-12-08T00:00:00.000Z',
  updatedAt: '2026-12-08T00:00:00.000Z',
  ...overrides,
});

describe('buildDayTimelineBlocks', () => {
  it('spans 06:00 to 09:30 (210 minutes) across multiple hour rows', () => {
    const { timedBlocks, earlyOrAllDayPlanIds } = buildDayTimelineBlocks(
      [makePlan({ startTime: '06:00', endTime: '09:30' })],
      [],
      [],
    );

    expect(earlyOrAllDayPlanIds.size).toBe(0);
    expect(timedBlocks).toHaveLength(1);
    expect(timedBlocks[0].startMin).toBe(360);
    expect(timedBlocks[0].endMin).toBe(570);
    expect(timedBlocks[0].clampedStart).toBe(360);
    expect(timedBlocks[0].clampedEnd).toBe(570);
    expect(timedBlocks[0].totalCols).toBe(1);
  });

  it('places overlapping plans side-by-side without overlap', () => {
    const { timedBlocks } = buildDayTimelineBlocks(
      [
        makePlan({ id: 'p1', startTime: '06:00', endTime: '09:30' }),
        makePlan({ id: 'p2', startTime: '07:00', endTime: '08:00' }),
        makePlan({ id: 'p3', startTime: '11:00', endTime: '12:00' }),
      ],
      [],
      [],
    );

    expect(timedBlocks).toHaveLength(3);
    expect(timedBlocks[0]).toMatchObject({ id: 'p1', col: 0, totalCols: 2 });
    expect(timedBlocks[1]).toMatchObject({ id: 'p2', col: 1, totalCols: 2 });
    expect(timedBlocks[2]).toMatchObject({ id: 'p3', col: 0, totalCols: 1 });
  });
});
