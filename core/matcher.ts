import type { MatchResult, PlaylistTrack, SearchCandidate } from './types';
import {
  getVariantFlags,
  normalizeArtist,
  normalizeText,
  tokenize,
} from './normalizer';

/** Measures overlap between two word sets (0.0 = no overlap, 1.0 = identical) */
function jaccardSimilarity(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 || b.size === 0) return 0;
  let overlap = 0;
  for (const word of a) {
    if (b.has(word)) overlap++;
  }
  const union = a.size + b.size - overlap;
  return union === 0 ? 0 : overlap / union;
}

/** Scores one search candidate against the unavailable playlist track (0–100) */
export function scoreCandidate(
  target: PlaylistTrack,
  candidate: SearchCandidate,
): MatchResult {
  let score = 0;
  const reasons: string[] = [];

  // 1. Title similarity (up to 45 pts)
  const targetTitle = normalizeText(target.title);
  const candTitle = normalizeText(candidate.title);
  if (targetTitle && targetTitle === candTitle) {
    score += 45;
    reasons.push('Exact title match');
  } else {
    const sim = jaccardSimilarity(
      tokenize(target.title),
      tokenize(candidate.title),
    );
    const pts = Math.round(sim * 45);
    score += pts;
    if (pts > 0) reasons.push(`Title match (${Math.round(sim * 100)}%)`);
  }

  // 2. Artist similarity (up to 30 pts)
  const targetArtist = normalizeArtist(target.artist);
  const candArtist = normalizeArtist(candidate.artist);
  if (
    targetArtist &&
    candArtist &&
    (targetArtist === candArtist ||
      candArtist.includes(targetArtist) ||
      targetArtist.includes(candArtist))
  ) {
    score += 30;
    reasons.push('Artist match');
  } else {
    const sim = jaccardSimilarity(
      tokenize(targetArtist),
      tokenize(candArtist),
    );
    const pts = Math.round(sim * 30);
    score += pts;
    if (pts > 0) reasons.push(`Artist overlap (${Math.round(sim * 100)}%)`);
  }

  // 3. Duration closeness (up to 25 pts)
  if (
    target.durationSeconds !== undefined &&
    candidate.durationSeconds !== undefined
  ) {
    const diff = Math.abs(target.durationSeconds - candidate.durationSeconds);
    if (diff <= 2) {
      score += 25;
      reasons.push(`Duration within ${diff}s`);
    } else if (diff <= 5) {
      score += 20;
      reasons.push(`Duration within ${diff}s`);
    } else if (diff <= 15) {
      score += 10;
      reasons.push(`Duration off by ${diff}s`);
    } else if (diff > 30) {
      score -= 15;
      reasons.push(`Duration mismatch (${diff}s off)`);
    }
  }

  // 4. Version mismatch penalty (slowed, remix, live, cover, etc.)
  const targetFlags = new Set(getVariantFlags(target.title));
  const candFlags = new Set(getVariantFlags(candidate.title));
  const mismatch =
    [...candFlags].some((f) => !targetFlags.has(f)) ||
    [...targetFlags].some((f) => !candFlags.has(f));

  if (mismatch) {
    score -= 35;
    reasons.push('Different version (remix/live/slowed/etc.)');
  }

  return {
    candidate,
    score: Math.max(0, Math.min(100, score)),
    reasons,
  };
}

/** Returns all candidates sorted from best match to worst */
export function rankCandidates(
  target: PlaylistTrack,
  candidates: SearchCandidate[],
): MatchResult[] {
  return candidates
    .map((candidate) => scoreCandidate(target, candidate))
    .sort((a, b) => b.score - a.score);
}