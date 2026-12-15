export const SCHEDULE_CACHE_TTL_MS = 30 * 60 * 1000; // 30 menit
export const LIVE_CACHE_TTL_MS = 2 * 60 * 1000; // 2 menit
export const TEAM_HISTORY_CACHE_TTL_MS = 12 * 60 * 60 * 1000; // 12 jam (riwayat 5 laga tim)
export const TEAM_STATS_CACHE_TTL_MS = 12 * 60 * 60 * 1000; // 12 jam (analisis & statistik tim)
export const STANDINGS_CACHE_TTL_MS = 12 * 60 * 60 * 1000; // 12 jam

const PREFIX = 'vip_ghresya_cache_v1_';
const PERM_PREFIX = 'vip_ghresya_perm_ft_v1_';

interface CacheEnvelope<T> {
  data: T;
  timestamp: number;
  ttl: number;
}

export function getCachedData<T>(key: string): { data: T; ageMs: number; expiresInMs: number } | null {
  try {
    const raw = localStorage.getItem(PREFIX + key);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CacheEnvelope<T>;
    if (!parsed || typeof parsed.timestamp !== 'number' || typeof parsed.ttl !== 'number') {
      return null;
    }
    const ageMs = Date.now() - parsed.timestamp;
    if (ageMs > parsed.ttl) {
      localStorage.removeItem(PREFIX + key);
      return null;
    }
    return {
      data: parsed.data,
      ageMs,
      expiresInMs: Math.max(0, parsed.ttl - ageMs),
    };
  } catch {
    return null;
  }
}

export function setCachedData<T>(key: string, data: T, ttl: number): void {
  try {
    const payload: CacheEnvelope<T> = {
      data,
      timestamp: Date.now(),
      ttl,
    };
    localStorage.setItem(PREFIX + key, JSON.stringify(payload));
  } catch {
    // Ignore storage quota errors cleanly
  }
}

export function getPermanentFtData<T>(key: string): T | null {
  try {
    const raw = localStorage.getItem(PERM_PREFIX + key);
    if (!raw) return null;
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

export function setPermanentFtData<T>(key: string, data: T): void {
  try {
    localStorage.setItem(PERM_PREFIX + key, JSON.stringify(data));
  } catch {
    // Ignore storage quota errors cleanly
  }
}

export function clearAllApiCache(): number {
  let removed = 0;
  try {
    const keysToDelete: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key && (key.startsWith(PREFIX) || key.startsWith(PERM_PREFIX))) {
        keysToDelete.push(key);
      }
    }
    for (const k of keysToDelete) {
      localStorage.removeItem(k);
      removed++;
    }
  } catch {
    // Ignore
  }
  return removed;
}

export function getCacheStats(): { entries: number } {
  let entries = 0;
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key && (key.startsWith(PREFIX) || key.startsWith(PERM_PREFIX))) {
        entries++;
      }
    }
  } catch {
    // Ignore
  }
  return { entries };
}
