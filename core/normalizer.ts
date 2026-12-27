// Words that indicate a different recording/version of the same song
const VARIANT_KEYWORDS = [
  'slowed',
  'reverb',
  'nightcore',
  'sped up',
  'speed up',
  'live',
  'acoustic',
  'remix',
  'cover',
  'karaoke',
  'instrumental',
  'lo-fi',
  'lofi',
];

/**
 * Removes generic YouTube noise like "(Official Audio)" or "[Lyrics]".
 * Keeps meaningful version info like "(But It hits different)".
 */
export function normalizeText(text: string): string {
  return text
    .toLowerCase()
    .replace(
      /[\(\[]\s*(official\s*(music\s*)?(video|audio|lyric\s*video|visualizer)|lyrics?|hd|hq|4k)\s*[\)\]]/g,
      '',
    )
    .replace(/[^\p{L}\p{N}\s]+/gu, ' ') // keep letters (including Japanese/etc.) & digits
    .replace(/\s+/g, ' ')
    .trim();
}

/** Removes YouTube's auto-generated "- Topic" suffix from artist names */
export function normalizeArtist(artist: string): string {
  return normalizeText(artist.replace(/\s*-\s*topic\s*$/i, ''));
}

/**
 * Splits "Artist A, Artist B & Artist C" into exact normalized artist names.
 * Leaves "- Topic" out and keeps names like "Lil Nas X" intact.
 */
export function splitArtists(raw: string): string[] {
  return raw
    .replace(/\s*-\s*topic\s*$/i, '')
    .split(/,|&|\s+(?:feat\.?|ft\.?|x)\s+/i)
    .map((name) => normalizeText(name))
    .filter((name) => name.length > 0);
}

/** Splits normalized text into a set of unique words (like set(text.split()) in Python) */
export function tokenize(text: string): Set<string> {
  const cleaned = normalizeText(text);
  if (!cleaned) return new Set();
  return new Set(cleaned.split(' '));
}

/**
 * Returns version keywords found as whole words in a title.
 * Uses \b word boundaries so "live" does NOT falsely match "Alive"
 * and "cover" does NOT falsely match "Discover".
 */
export function getVariantFlags(title: string): string[] {
  const lower = title.toLowerCase();
  return VARIANT_KEYWORDS.filter((keyword) =>
    new RegExp(`\\b${keyword}\\b`).test(lower),
  );
}