/**
 * Converts a duration string like "2:53" or "1:04:12" into total seconds.
 * Returns undefined if the text is missing or invalid.
 */
export function parseDurationToSeconds(
  text: string | undefined,
): number | undefined {
  if (!text) return undefined;

  const parts = text.trim().split(':').map(Number);
  if (parts.some((n) => Number.isNaN(n))) return undefined;

  if (parts.length === 2) {
    const [minutes, seconds] = parts;
    if (minutes === undefined || seconds === undefined) return undefined;
    return minutes * 60 + seconds;
  }

  if (parts.length === 3) {
    const [hours, minutes, seconds] = parts;
    if (hours === undefined || minutes === undefined || seconds === undefined) {
      return undefined;
    }
    return hours * 3600 + minutes * 60 + seconds;
  }

  return undefined;
}