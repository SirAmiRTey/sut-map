const WINDOW_MS = 15 * 60 * 1000; // 15 minutes
const PER_PAIR_MAX_FAILS = 8; // (ip, username) NAT-safe limit
const PER_IP_BURST_MAX_FAILS = 60; // high IP burst cap across distinct usernames

interface BucketEntry {
  timestamps: number[];
}

declare global {
  var __mapchePairBuckets: Map<string, BucketEntry> | undefined;
  var __mapcheIpBuckets: Map<string, BucketEntry> | undefined;
}

const pairBuckets = globalThis.__mapchePairBuckets ?? new Map<string, BucketEntry>();
const ipBuckets = globalThis.__mapcheIpBuckets ?? new Map<string, BucketEntry>();

if (process.env.NODE_ENV !== 'production') {
  globalThis.__mapchePairBuckets = pairBuckets;
  globalThis.__mapcheIpBuckets = ipBuckets;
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

export function recordLoginFailure(ip: string, normalizedUsername: string, now = Date.now()): void {
  const pairKey = `${ip}::${normalizedUsername}`;

  const pairEntry = pairBuckets.get(pairKey) ?? { timestamps: [] };
  pairEntry.timestamps = prune(pairEntry.timestamps, now);
  pairEntry.timestamps.push(now);
  pairBuckets.set(pairKey, pairEntry);

  const ipEntry = ipBuckets.get(ip) ?? { timestamps: [] };
  ipEntry.timestamps = prune(ipEntry.timestamps, now);
  ipEntry.timestamps.push(now);
  ipBuckets.set(ip, ipEntry);

  if (pairBuckets.size > 5000) {
    for (const [k, v] of pairBuckets.entries()) {
      const pruned = prune(v.timestamps, now);
      if (pruned.length === 0) pairBuckets.delete(k);
    }
  }
  if (ipBuckets.size > 2000) {
    for (const [k, v] of ipBuckets.entries()) {
      const pruned = prune(v.timestamps, now);
      if (pruned.length === 0) ipBuckets.delete(k);
    }
  }
}

export function clearLoginPairFailures(ip: string, normalizedUsername: string): void {
  pairBuckets.delete(`${ip}::${normalizedUsername}`);
}

export function resetAllRateLimitsForTests(): void {
  pairBuckets.clear();
  ipBuckets.clear();
}
