import { IANA_TIMEZONES } from '@/lib/ianaTimezones';

const FALLBACK_TIMEZONES = IANA_TIMEZONES;

const KNOWN_COORDS: Record<string, { lat: number; lon: number }> = {
  UTC: { lat: 51.48, lon: 0 },
  'Etc/UTC': { lat: 51.48, lon: 0 },
  'Etc/GMT': { lat: 51.48, lon: 0 },
  'Pacific/Honolulu': { lat: 21.3, lon: -157.85 },
  'America/Anchorage': { lat: 61.22, lon: -149.9 },
  'America/Los_Angeles': { lat: 34.05, lon: -118.24 },
  'America/Vancouver': { lat: 49.28, lon: -123.12 },
  'America/Phoenix': { lat: 33.45, lon: -112.07 },
  'America/Denver': { lat: 39.74, lon: -104.99 },
  'America/Mexico_City': { lat: 19.43, lon: -99.13 },
  'America/Chicago': { lat: 41.88, lon: -87.63 },
  'America/Bogota': { lat: 4.71, lon: -74.07 },
  'America/Lima': { lat: -12.05, lon: -77.04 },
  'America/Toronto': { lat: 43.65, lon: -79.38 },
  'America/New_York': { lat: 40.71, lon: -74.01 },
  'America/Santiago': { lat: -33.45, lon: -70.67 },
  'America/Sao_Paulo': { lat: -23.55, lon: -46.63 },
  'America/Argentina/Buenos_Aires': { lat: -34.6, lon: -58.38 },
  'Atlantic/Reykjavik': { lat: 64.15, lon: -21.94 },
  'Europe/Lisbon': { lat: 38.72, lon: -9.14 },
  'Europe/Dublin': { lat: 53.35, lon: -6.26 },
  'Europe/London': { lat: 51.51, lon: -0.13 },
  'Europe/Madrid': { lat: 40.42, lon: -3.7 },
  'Europe/Paris': { lat: 48.86, lon: 2.35 },
  'Europe/Amsterdam': { lat: 52.37, lon: 4.9 },
  'Europe/Brussels': { lat: 50.85, lon: 4.35 },
  'Europe/Zurich': { lat: 47.37, lon: 8.54 },
  'Europe/Berlin': { lat: 52.52, lon: 13.4 },
  'Europe/Rome': { lat: 41.9, lon: 12.5 },
  'Europe/Stockholm': { lat: 59.33, lon: 18.07 },
  'Europe/Warsaw': { lat: 52.23, lon: 21.01 },
  'Europe/Athens': { lat: 37.98, lon: 23.73 },
  'Europe/Istanbul': { lat: 41.01, lon: 28.98 },
  'Europe/Kyiv': { lat: 50.45, lon: 30.52 },
  'Europe/Kiev': { lat: 50.45, lon: 30.52 },
  'Europe/Moscow': { lat: 55.76, lon: 37.62 },
  'Africa/Lagos': { lat: 6.52, lon: 3.38 },
  'Africa/Cairo': { lat: 30.04, lon: 31.24 },
  'Africa/Johannesburg': { lat: -26.2, lon: 28.05 },
  'Africa/Nairobi': { lat: -1.29, lon: 36.82 },
  'Asia/Jerusalem': { lat: 31.77, lon: 35.21 },
  'Asia/Baghdad': { lat: 33.31, lon: 44.36 },
  'Asia/Tehran': { lat: 35.69, lon: 51.39 },
  'Asia/Riyadh': { lat: 24.71, lon: 46.68 },
  'Asia/Dubai': { lat: 25.2, lon: 55.27 },
  'Asia/Karachi': { lat: 24.86, lon: 67.0 },
  'Asia/Colombo': { lat: 6.93, lon: 79.86 },
  'Asia/Kolkata': { lat: 22.57, lon: 88.36 },
  'Asia/Calcutta': { lat: 22.57, lon: 88.36 },
  'Asia/Kathmandu': { lat: 27.72, lon: 85.32 },
  'Asia/Dhaka': { lat: 23.81, lon: 90.41 },
  'Asia/Yangon': { lat: 16.84, lon: 96.17 },
  'Asia/Bangkok': { lat: 13.76, lon: 100.5 },
  'Asia/Ho_Chi_Minh': { lat: 10.82, lon: 106.63 },
  'Asia/Saigon': { lat: 10.82, lon: 106.63 },
  'Asia/Jakarta': { lat: -6.21, lon: 106.85 },
  'Asia/Singapore': { lat: 1.35, lon: 103.82 },
  'Asia/Kuala_Lumpur': { lat: 3.14, lon: 101.69 },
  'Asia/Hong_Kong': { lat: 22.32, lon: 114.17 },
  'Asia/Shanghai': { lat: 31.23, lon: 121.47 },
  'Asia/Taipei': { lat: 25.03, lon: 121.57 },
  'Asia/Manila': { lat: 14.6, lon: 120.98 },
  'Asia/Seoul': { lat: 37.57, lon: 126.98 },
  'Asia/Tokyo': { lat: 35.68, lon: 139.77 },
  'Australia/Perth': { lat: -31.95, lon: 115.86 },
  'Australia/Adelaide': { lat: -34.93, lon: 138.6 },
  'Australia/Brisbane': { lat: -27.47, lon: 153.03 },
  'Australia/Sydney': { lat: -33.87, lon: 151.21 },
  'Australia/Melbourne': { lat: -37.81, lon: 144.96 },
  'Pacific/Fiji': { lat: -18.14, lon: 178.44 },
  'Pacific/Auckland': { lat: -36.85, lon: 174.76 },
};

export function getAllTimezones(referenceDate: Date = new Date()): Array<{
  zone: string;
  label: string;
  offsetLabel: string;
}> {
  let supportedZones: string[] = [];
  try {
    const intl = Intl as typeof Intl & {
      supportedValuesOf?: (key: string) => string[];
    };
    supportedZones = intl.supportedValuesOf?.('timeZone') ?? [];
  } catch {
    supportedZones = [];
  }

  // Merge runtime canonical zones with complete IANA list (captures Asia/Kolkata, Europe/Kyiv, etc.)
  const zones = Array.from(new Set(['UTC', ...FALLBACK_TIMEZONES, ...supportedZones])).sort((a, b) =>
    a.localeCompare(b),
  );
  return zones.flatMap((zone) => {
    try {
      const offsetLabel =
        (
          new Intl.DateTimeFormat('en-US', {
            timeZone: zone,
            timeZoneName: 'shortOffset',
          })
            .formatToParts(referenceDate)
            .find((p) => p.type === 'timeZoneName')?.value ?? ''
        ).replace(/^GMT/, 'UTC');
      const pretty = zone.replace(/_/g, ' ');
      return [
        {
          zone,
          label: offsetLabel ? `${pretty} (${offsetLabel})` : pretty,
          offsetLabel,
        },
      ];
    } catch {
      return [];
    }
  });
}

export function getZoneUtcOffsetMinutes(zone: string, date: Date): number {
  try {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone: zone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
    }).formatToParts(date);

    const get = (type: string) => Number(parts.find((p) => p.type === type)?.value ?? 0);
    const localAsUtc = Date.UTC(
      get('year'),
      get('month') - 1,
      get('day'),
      get('hour') % 24,
      get('minute'),
      get('second'),
    );
    return Math.round((localAsUtc - date.getTime()) / 60_000);
  } catch {
    return 0;
  }
}

export function getZoneMapPoint(zone: string, date: Date): { x: number; y: number } {
  const exact = KNOWN_COORDS[zone];
  if (exact) {
    return {
      x: Math.max(8, Math.min(712, (exact.lon + 180) * 2)),
      y: Math.max(12, Math.min(348, (90 - exact.lat) * 2)),
    };
  }

  const offsetHours = getZoneUtcOffsetMinutes(zone, date) / 60;
  const estLon = Math.max(-175, Math.min(175, offsetHours * 15));
  const region = zone.split('/')[0];
  const estLat =
    region === 'Europe'
      ? 48
      : region === 'Africa'
        ? 4
        : region === 'Australia' || region === 'Antarctica'
          ? -28
          : region === 'America'
            ? 24
            : 26;

  return {
    x: (estLon + 180) * 2,
    y: (90 - estLat) * 2,
  };
}

/**
 * Computes an SVG path for the night shadow on a 720x360 equirectangular map
 * and the current subsolar X coordinate (where solar noon is).
 */
export function buildSolarTerminator(date: Date): { nightPath: string; sunX: number } {
  const utcHours =
    date.getUTCHours() + date.getUTCMinutes() / 60 + date.getUTCSeconds() / 3600;
  let subSolarLon = (12 - utcHours) * 15;
  while (subSolarLon > 180) subSolarLon -= 360;
  while (subSolarLon < -180) subSolarLon += 360;

  const startOfYear = Date.UTC(date.getUTCFullYear(), 0, 1);
  const dayOfYear = Math.floor((date.getTime() - startOfYear) / 86_400_000) + 1;
  const declDeg = -23.44 * Math.cos(((2 * Math.PI) / 365) * (dayOfYear + 10));
  const declRad = (declDeg * Math.PI) / 180;
  const tanDecl = Math.tan(declRad);

  const curvePts: Array<{ x: number; y: number }> = [];
  for (let lon = -180; lon <= 180; lon += 6) {
    const hourAngleRad = ((lon - subSolarLon) * Math.PI) / 180;
    let latDeg: number;
    if (Math.abs(tanDecl) < 0.01) {
      latDeg = Math.cos(hourAngleRad) >= 0 ? -85 : 85;
    } else {
      latDeg = (Math.atan(-Math.cos(hourAngleRad) / tanDecl) * 180) / Math.PI;
    }
    const x = (lon + 180) * 2;
    const y = (90 - latDeg) * 2;
    curvePts.push({ x, y });
  }

  // Northern hemisphere winter (decl < 0) puts night toward North Pole (y=0); summer toward South (y=360)
  const capY = declDeg < 0 ? 0 : 360;
  const dParts = curvePts.map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`);
  dParts.push(`L 720 ${capY} L 0 ${capY} Z`);

  return {
    nightPath: dParts.join(' '),
    sunX: (subSolarLon + 180) * 2,
  };
}
