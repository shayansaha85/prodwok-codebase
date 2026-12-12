import { describe, expect, it } from 'vitest';
import {
  buildSolarTerminator,
  getAllTimezones,
  getZoneMapPoint,
  getZoneUtcOffsetMinutes,
} from '@/lib/worldClock';
import { WORLD_COUNTRY_PATHS } from '@/lib/worldMapPaths';

describe('worldClock helpers', () => {
  it('returns the full list of IANA timezones including Asia/Kolkata and formatted offset labels', () => {
    const zones = getAllTimezones(new Date('2026-06-15T12:00:00Z'));
    expect(zones.length).toBeGreaterThan(550);
    expect(zones.some((z) => z.zone === 'UTC')).toBe(true);
    expect(zones.some((z) => z.zone === 'Asia/Kolkata')).toBe(true);
    expect(zones.some((z) => z.zone === 'Asia/Calcutta')).toBe(true);
    expect(zones.some((z) => z.zone === 'Europe/Kyiv')).toBe(true);
    expect(zones.some((z) => z.zone === 'Asia/Tokyo')).toBe(true);
    expect(zones.every((z) => z.offsetLabel.startsWith('UTC'))).toBe(true);
  });

  it('computes UTC offset minutes and projected map coordinates', () => {
    const ref = new Date('2026-01-15T12:00:00Z');
    expect(getZoneUtcOffsetMinutes('UTC', ref)).toBe(0);
    expect(getZoneUtcOffsetMinutes('Asia/Kolkata', ref)).toBe(330);
    expect(getZoneUtcOffsetMinutes('Asia/Tokyo', ref)).toBe(540);

    const utcPt = getZoneMapPoint('UTC', ref);
    const kolkataPt = getZoneMapPoint('Asia/Kolkata', ref);
    const tokyoPt = getZoneMapPoint('Asia/Tokyo', ref);
    expect(utcPt.x).toBeGreaterThanOrEqual(0);
    expect(utcPt.x).toBeLessThanOrEqual(720);
    expect(kolkataPt.x).toBeGreaterThan(utcPt.x);
    expect(tokyoPt.x).toBeGreaterThan(kolkataPt.x);
    expect(tokyoPt.y).toBeGreaterThanOrEqual(0);
    expect(tokyoPt.y).toBeLessThanOrEqual(360);
  });

  it('builds valid solar terminator SVG path, sun meridian, and Natural Earth country outlines', () => {
    const noonUtc = new Date('2026-03-21T12:00:00Z');
    const terminator = buildSolarTerminator(noonUtc);
    expect(terminator.nightPath.startsWith('M ')).toBe(true);
    expect(terminator.nightPath.endsWith(' Z')).toBe(true);
    expect(terminator.sunX).toBeGreaterThanOrEqual(0);
    expect(terminator.sunX).toBeLessThanOrEqual(720);
    expect(WORLD_COUNTRY_PATHS.length).toBeGreaterThan(150);
  });
});
