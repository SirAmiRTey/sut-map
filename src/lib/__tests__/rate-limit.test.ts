import { describe, it, expect, beforeEach } from 'vitest';
import {
  checkLoginRateLimit,
  recordLoginFailure,
  clearLoginPairFailures,
  resetAllRateLimitsForTests,
} from '../rate-limit';

describe('NAT-safe login rate limiter', () => {
  beforeEach(() => {
    resetAllRateLimitsForTests();
  });

  it('locks (ip, usernameA) after 8 failures without locking (ip, usernameB)', () => {
    const ip = '172.16.1.10';
    for (let i = 0; i < 8; i++) {
      expect(checkLoginRateLimit(ip, 'user_a').allowed).toBe(true);
      recordLoginFailure(ip, 'user_a');
    }

    const lockedA = checkLoginRateLimit(ip, 'user_a');
    expect(lockedA.allowed).toBe(false);
    expect(lockedA.reason).toBe('pair');

    // Different user on same campus NAT IP stays allowed
    expect(checkLoginRateLimit(ip, 'user_b').allowed).toBe(true);

    clearLoginPairFailures(ip, 'user_a');
    expect(checkLoginRateLimit(ip, 'user_a').allowed).toBe(true);
  });

  it('enforces high IP burst cap across distinct usernames', () => {
    const ip = '172.16.1.99';
    for (let i = 0; i < 60; i++) {
      recordLoginFailure(ip, `spray_${i}`);
    }
    const res = checkLoginRateLimit(ip, 'fresh_user');
    expect(res.allowed).toBe(false);
    expect(res.reason).toBe('ip_burst');
  });
});
