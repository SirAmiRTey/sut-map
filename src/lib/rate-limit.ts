const WINDOW_MS = 15 * 60 * 1000; // 15 minutes
const PER_PAIR_MAX_FAILS = 8; // (ip, username) NAT-safe limit
const PER_IP_BURST_MAX_FAILS = 60; // high IP burst cap across distinct usernames
const PER_PW_CHANGE_MAX_FAILS = 5; // password-change failure limit per (adminId, ip)
const MAX_PAIR_BUCKETS = 5000;
const MAX_IP_BUCKETS = 2000;
const MAX_PW_BUCKETS = 2000;

interface BucketEntry {
  timestamps: number[];
}

declare global {
  var __mapchePairBuckets: Map<string, BucketEntry> | undefined;
  var __mapcheIpBuckets: Map<string, BucketEntry> | undefined;
  var __mapchePwBuckets: Map<string, BucketEntry> | undefined;
}

const pairBuckets = globalThis.__mapchePairBuckets ?? new Map<string, BucketEntry>();
const ipBuckets = globalThis.__mapcheIpBuckets ?? new Map<string, BucketEntry>();
const pwBuckets = globalThis.__mapchePwBuckets ?? new Map<string, BucketEntry>();

if (process.env.NODE_ENV !== 'production') {
  globalThis.__mapchePairBuckets = pairBuckets;
  globalThis.__mapcheIpBuckets = ipBuckets;
  globalThis.__mapchePwBuckets = pwBuckets;
}

function prune(timestamps: number[], now: number): number[] {
  const cutoff = now - WINDOW_MS;
  let idx = 0;
  while (idx < timestamps.length && timestamps[idx] <= cutoff) {
    idx++;
  }
  return idx > 0 ? timestamps.slice(idx) : timestamps;
}

export function checkLoginRateLimit(
  ip: string,
  normalizedUsername: string,
  now = Date.now(),
): { allowed: boolean; retryAfterSec: number; reason?: 'pair' | 'ip_burst' } {
  const pairKey = `${ip}::${normalizedUsername}`;

  const ipEntry = ipBuckets.get(ip);
  if (ipEntry) {
    ipEntry.timestamps = prune(ipEntry.timestamps, now);
    if (ipEntry.timestamps.length >= PER_IP_BURST_MAX_FAILS) {
      const oldest = ipEntry.timestamps[0];
      const retryAfterSec = Math.max(1, Math.ceil((oldest + WINDOW_MS - now) / 1000));
      return { allowed: false, retryAfterSec, reason: 'ip_burst' };
    }
  }

  const pairEntry = pairBuckets.get(pairKey);
  if (pairEntry) {
    pairEntry.timestamps = prune(pairEntry.timestamps, now);
    if (pairEntry.timestamps.length >= PER_PAIR_MAX_FAILS) {
      const oldest = pairEntry.timestamps[0];
      const retryAfterSec = Math.max(1, Math.ceil((oldest + WINDOW_MS - now) / 1000));
      return { allowed: false, retryAfterSec, reason: 'pair' };
    }
  }

  return { allowed: true, retryAfterSec: 0 };
}

function recordBucketFailure(
  map: Map<string, BucketEntry>,
  key: string,
  maxEntries: number,
  now: number,
): void {
  const existing = map.get(key);
  const timestamps = existing ? prune(existing.timestamps, now) : [];
  timestamps.push(now);
  // Delete and re-insert to maintain insertion/LRU order
  if (existing) map.delete(key);
  map.set(key, { timestamps });

  if (map.size > maxEntries) {
    for (const [k, v] of map.entries()) {
      const pruned = prune(v.timestamps, now);
      if (pruned.length === 0) map.delete(k);
    }
    // Hard FIFO/LRU eviction if unexpired entries still exceed cap
    if (map.size > maxEntries) {
      for (const k of map.keys()) {
        if (map.size <= maxEntries) break;
        map.delete(k);
      }
    }
  }
}

export function recordLoginFailure(ip: string, normalizedUsername: string, now = Date.now()): void {
  const pairKey = `${ip}::${normalizedUsername}`;
  recordBucketFailure(pairBuckets, pairKey, MAX_PAIR_BUCKETS, now);
  recordBucketFailure(ipBuckets, ip, MAX_IP_BUCKETS, now);
}

export function clearLoginPairFailures(ip: string, normalizedUsername: string): void {
  pairBuckets.delete(`${ip}::${normalizedUsername}`);
}

export function checkPasswordChangeRateLimit(
  key: string,
  now = Date.now(),
): { allowed: boolean; retryAfterSec: number } {
  const entry = pwBuckets.get(key);
  if (entry) {
    entry.timestamps = prune(entry.timestamps, now);
    if (entry.timestamps.length >= PER_PW_CHANGE_MAX_FAILS) {
      const oldest = entry.timestamps[0];
      const retryAfterSec = Math.max(1, Math.ceil((oldest + WINDOW_MS - now) / 1000));
      return { allowed: false, retryAfterSec };
    }
  }
  return { allowed: true, retryAfterSec: 0 };
}

export function recordPasswordChangeFailure(key: string, now = Date.now()): void {
  recordBucketFailure(pwBuckets, key, MAX_PW_BUCKETS, now);
}

export function clearPasswordChangeFailures(key: string): void {
  pwBuckets.delete(key);
}

export function resetAllRateLimitsForTests(): void {
  pairBuckets.clear();
  ipBuckets.clear();
  pwBuckets.clear();
}
