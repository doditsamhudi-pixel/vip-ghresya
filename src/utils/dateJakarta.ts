import type { ApiFixtureItem } from '../types/football';

const JAKARTA_TZ = 'Asia/Jakarta';

/**
 * Menghasilkan tanggal YYYY-MM-DD berdasarkan zona waktu UTC (wajib untuk batas H-1 s/d H+1 akun gratis API-Football).
 */
export function getUtcDateString(offsetDays = 0): string {
  const now = new Date();
  const utcBase = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + offsetDays)
  );
  const y = utcBase.getUTCFullYear();
  const m = String(utcBase.getUTCMonth() + 1).padStart(2, '0');
  const d = String(utcBase.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getJakartaDateString(offsetDays = 0): string {
  const now = new Date();
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: JAKARTA_TZ,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now);

  const year = Number(parts.find((p) => p.type === 'year')?.value ?? '2026');
  const month = Number(parts.find((p) => p.type === 'month')?.value ?? '01');
  const day = Number(parts.find((p) => p.type === 'day')?.value ?? '01');

  const utcBase = new Date(Date.UTC(year, month - 1, day + offsetDays));
  const y = utcBase.getUTCFullYear();
  const m = String(utcBase.getUTCMonth() + 1).padStart(2, '0');
  const d = String(utcBase.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function formatJakartaKickoff(isoDate: string): string {
  try {
    const date = new Date(isoDate);
    return new Intl.DateTimeFormat('id-ID', {
      timeZone: JAKARTA_TZ,
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).format(date);
  } catch {
    return '--:--';
  }
}

export function formatJakartaShortDate(isoDate: string): string {
  try {
    const date = new Date(isoDate);
    return new Intl.DateTimeFormat('id-ID', {
      timeZone: JAKARTA_TZ,
      day: '2-digit',
      month: 'short',
      year: '2-digit',
    }).format(date);
  } catch {
    return isoDate.slice(0, 10);
  }
}

export function formatJakartaReadableDate(yyyyMmDd: string): string {
  try {
    const [y, m, d] = yyyyMmDd.split('-').map(Number);
    const utcDate = new Date(Date.UTC(y, m - 1, d, 12, 0, 0));
    return new Intl.DateTimeFormat('id-ID', {
      timeZone: JAKARTA_TZ,
      weekday: 'short',
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    }).format(utcDate);
  } catch {
    return yyyyMmDd;
  }
}

export function isFixtureLive(statusShort: string): boolean {
  return ['1H', 'HT', '2H', 'ET', 'BT', 'P', 'LIVE'].includes(statusShort);
}

export function isFixtureFinished(statusShort: string): boolean {
  return ['FT', 'AET', 'PEN', 'CANC', 'PST', 'ABD', 'AWD', 'WO'].includes(statusShort);
}

/**
 * Filter ketat untuk tab Live & BOJAL:
 * Hanya meloloskan pertandingan yang benar-benar sedang berlangsung (1H, HT, 2H, ET, BT, P, LIVE)
 * dan kick-off bukan di masa depan.
 */
export function isStrictlyLiveFixture(fixture: ApiFixtureItem): boolean {
  const shortStatus = fixture.fixture.status.short;
  if (!isFixtureLive(shortStatus)) return false;
  if (['FT', 'AET', 'PEN', 'CANC', 'PST', 'NS', 'TBD', 'ABD', 'SUSP', 'INT'].includes(shortStatus)) {
    return false;
  }
  const nowSec = Math.floor(Date.now() / 1000);
  if (fixture.fixture.timestamp && fixture.fixture.timestamp > nowSec + 180) {
    return false;
  }
  return true;
}
