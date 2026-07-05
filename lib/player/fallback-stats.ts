/**
 * Shared mutable counters for player-strategy observability.
 * Kept in a dedicated module so the route file only exports HTTP handlers
 * (Next.js 16 rejects any non-handler named export from route files).
 */

let fallbackCount = 0;
let primarySuccessCount = 0;

export function incrementFallback() {
  fallbackCount++;
}

export function incrementPrimarySuccess() {
  primarySuccessCount++;
}

export function getFallbackStats() {
  return { fallbackCount, primarySuccessCount };
}
