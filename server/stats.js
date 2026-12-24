// Counters for the tests and for the cost figures in the report: wake-ups, alarms, storage rows. They live in the memory of
// the running Worker, are shown only under the test hooks (GET /api/debug/stats) and say nothing about anybody.
export const STATS = new Map();
export function bump(name, key, n = 1) { let o = STATS.get(name); if (!o) STATS.set(name, o = {}); o[key] = (o[key] || 0) + n; }
