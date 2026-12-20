/** Parse a song duration to seconds. Accepts "225", "3:45" and "1:03:45". */
export function parseDuration(duration?: string): number {
  if (!duration) return 0;
  const seconds = duration.split(":").reduce((total, part) => total * 60 + Number(part), 0);
  return Number.isFinite(seconds) ? seconds : 0;
}
