import "server-only";

// In-memory login throttle (one dashboard container, so memory is enough).
// Counts FAILED sign-ins per IP+email and per IP inside a sliding window.

const WINDOW_MS = 15 * 60 * 1000;
const MAX_PER_IP_EMAIL = 5;
const MAX_PER_IP = 20;
const MAX_KEYS = 10_000;

const failures = new Map<string, number[]>();

function recent(key: string, now: number): number[] {
  const list = (failures.get(key) ?? []).filter((t) => now - t < WINDOW_MS);
  if (list.length) failures.set(key, list);
  else failures.delete(key);
  return list;
}

/** Seconds to wait before trying again, or 0 when allowed. */
export function loginBlockedFor(ip: string, email: string, now = Date.now()): number {
  const pair = recent(`e:${ip}|${email}`, now);
  const all = recent(`i:${ip}`, now);
  const blocked = [pair.length >= MAX_PER_IP_EMAIL ? pair : null, all.length >= MAX_PER_IP ? all : null].filter(Boolean) as number[][];
  if (!blocked.length) return 0;
  const oldest = Math.max(...blocked.map((list) => list[0]));
  return Math.max(1, Math.ceil((oldest + WINDOW_MS - now) / 1000));
}

export function recordLoginFailure(ip: string, email: string, now = Date.now()) {
  if (failures.size > MAX_KEYS) failures.clear(); // crude cap so a flood cannot grow memory forever
  for (const key of [`e:${ip}|${email}`, `i:${ip}`]) failures.set(key, [...recent(key, now), now]);
}

export function clearLoginFailures(ip: string, email: string) {
  failures.delete(`e:${ip}|${email}`);
}
