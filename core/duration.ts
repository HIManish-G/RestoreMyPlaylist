/**
 * Converts a duration string like "2:53" or "1:04:12" into total seconds.
 * Returns undefined if the text is missing or invalid.
 */
export function parseDurationToSeconds(
  text: string | undefined,
): number | undefined {
  if (!text) return undefined;

  // Python equivalent: parts = [int(x) for x in text.strip().split(":")]
  const parts = text.trim().split(':').map(Number);

  // If any piece wasn't a real number (NaN = "Not a Number"), bail out
  if (parts.some((n) => Number.isNaN(n))) return undefined;

  if (parts.length === 2) {
    return parts[0] * 60 + parts[1]; // minutes:seconds
  }
  if (parts.length === 3) {
    return parts[0] * 3600 + parts[1] * 60 + parts[2]; // hours:minutes:seconds
  }
  return undefined;
}