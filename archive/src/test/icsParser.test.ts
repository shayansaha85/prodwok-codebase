import { describe, expect, it } from 'vitest';
import { parseIcsContent } from '@/lib/icsParser';

describe('parseIcsContent', () => {
  it('parses all-day and timed VEVENT blocks with folded lines and escaped text', () => {
    const sample = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'BEGIN:VEVENT',
      'UID:ev-1@impstuff',
      'DTSTART;VALUE=DATE:20261220',
      'DTEND;VALUE=DATE:20261221',
      'SUMMARY:Company Offsite\\, Day 1',
      'END:VEVENT',
      'BEGIN:VEVENT',
      'UID:ev-2@impstuff',
      'DTSTART;TZID=Asia/Kolkata:20261215T093000',
      'DTEND;TZID=Asia/Kolkata:20261215T104500',
      'SUMMARY:Product Sprint',
      ' Review',
      'LOCATION:Room B\\; Floor 3',
      'DESCRIPTION:Review Q1 roadmap\\nPrepare demos',
      'END:VEVENT',
      'END:VCALENDAR',
    ].join('\r\n');

    const events = parseIcsContent(sample);
    expect(events).toHaveLength(2);

    expect(events[0]).toMatchObject({
      uid: 'ev-2@impstuff',
      title: 'Product SprintReview',
      date: '2026-12-15',
      allDay: false,
      startTime: '09:30',
      endTime: '10:45',
      location: 'Room B; Floor 3',
    });
    expect(events[0].notes).toContain('Location: Room B; Floor 3');
    expect(events[0].notes).toContain('Prepare demos');

    expect(events[1]).toMatchObject({
      uid: 'ev-1@impstuff',
      title: 'Company Offsite, Day 1',
      date: '2026-12-20',
      allDay: true,
      startTime: null,
      endTime: null,
    });
  });

  it('returns empty array when no VEVENT blocks are present', () => {
    expect(parseIcsContent('BEGIN:VCALENDAR\r\nEND:VCALENDAR')).toEqual([]);
  });
});
