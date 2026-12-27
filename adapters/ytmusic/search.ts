import { parseDurationToSeconds } from '../../core/duration';
import type { SearchCandidate } from '../../core/types';

// Tells YT Music to filter to "Songs" (clean Art Tracks with album & duration)
const SONGS_FILTER_PARAM = 'Eg-KAQwIARAAGAAgACgAMABqChAEEAMQCRAFEAo%3D';
const FALLBACK_CLIENT_VERSION = '1.20260701.01.00';

const DURATION_REGEX = /^\d{1,2}:\d{2}(:\d{2})?$/;
const STATS_REGEX = /^[\d,.]+[kmb]?\s+(views?|plays?)$/i;

type JsonObj = Record<string, unknown>;

function asObj(value: unknown): JsonObj | undefined {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    ? (value as JsonObj)
    : undefined;
}

function asArr(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

function getClientVersion(): string {
  for (const script of Array.from(document.scripts)) {
    const match = script.textContent?.match(
      /"INNERTUBE_CLIENT_VERSION":"([^"]+)"/,
    );
    if (match?.[1]) return match[1];
  }
  return FALLBACK_CLIENT_VERSION;
}

function readRunsText(textNode: unknown): string {
  return asArr(asObj(textNode)?.runs)
    .map((r) => {
      const t = asObj(r)?.text;
      return typeof t === 'string' ? t : '';
    })
    .join('')
    .trim();
}

function parseDetailsLine(detailsRaw: string): {
  artist: string;
  album?: string;
  durationText?: string;
} {
  const parts = detailsRaw
    .split('•')
    .map((p) => p.trim())
    .filter((p) => p.length > 0);

  // Drop leading type label (e.g. "Song • ...", "Video • ...")
  if (parts[0] === 'Song' || parts[0] === 'Video') {
    parts.shift();
  }

  let durationText: string | undefined;
  const remaining: string[] = [];

  for (const part of parts) {
    if (!durationText && DURATION_REGEX.test(part)) {
      durationText = part;
    } else if (STATS_REGEX.test(part)) {
      // Skip "1.3M views" / "6.1K plays"
      continue;
    } else {
      remaining.push(part);
    }
  }

  return {
    artist: remaining[0] ?? 'Unknown Artist',
    album: remaining[1],
    durationText,
  };
}

function readFlexColumnText(row: JsonObj, index: number): string {
  const col = asObj(asArr(row.flexColumns)[index]);
  const renderer = asObj(col?.musicResponsiveListItemFlexColumnRenderer);
  return readRunsText(renderer?.text);
}

function extractListItemVideoId(row: JsonObj): string | undefined {
  const pId = asObj(row.playlistItemData)?.videoId;
  if (typeof pId === 'string') return pId;

  const col0 = asObj(asArr(row.flexColumns)[0]);
  const runs = asArr(
    asObj(asObj(col0?.musicResponsiveListItemFlexColumnRenderer)?.text)?.runs,
  );
  const navId = asObj(
    asObj(asObj(runs[0])?.navigationEndpoint)?.watchEndpoint,
  )?.videoId;
  if (typeof navId === 'string') return navId;

  const overlay = asObj(row.overlay);
  const thumbOverlay = asObj(overlay?.musicItemThumbnailOverlayRenderer);
  const playBtn = asObj(asObj(thumbOverlay?.content)?.musicPlayButtonRenderer);
  const playId = asObj(
    asObj(playBtn?.playNavigationEndpoint)?.watchEndpoint,
  )?.videoId;
  if (typeof playId === 'string') return playId;

  return undefined;
}

function parseListItem(row: JsonObj): SearchCandidate | undefined {
  const videoId = extractListItemVideoId(row);
  if (!videoId) return undefined;

  const title = readFlexColumnText(row, 0);
  if (!title) return undefined;

  const details = parseDetailsLine(readFlexColumnText(row, 1));
  return {
    videoId,
    title,
    artist: details.artist,
    album: details.album,
    durationText: details.durationText,
    durationSeconds: parseDurationToSeconds(details.durationText),
  };
}

/** Parses the big "Top Result" card shown in unfiltered YT Music searches */
function parseTopResultCard(card: JsonObj): SearchCandidate | undefined {
  const titleRuns = asArr(asObj(card.title)?.runs);
  const title = readRunsText(card.title);
  if (!title) return undefined;

  const titleVideoId = asObj(
    asObj(asObj(titleRuns[0])?.navigationEndpoint)?.watchEndpoint,
  )?.videoId;
  const onTapVideoId = asObj(asObj(card.onTap)?.watchEndpoint)?.videoId;
  const firstBtn = asObj(asArr(card.buttons)[0]);
  const btnVideoId = asObj(
    asObj(asObj(firstBtn?.buttonRenderer)?.command)?.watchEndpoint,
  )?.videoId;

  const videoId =
    typeof titleVideoId === 'string'
      ? titleVideoId
      : typeof onTapVideoId === 'string'
        ? onTapVideoId
        : typeof btnVideoId === 'string'
          ? btnVideoId
          : undefined;

  if (!videoId) return undefined;

  const details = parseDetailsLine(readRunsText(card.subtitle));
  return {
    videoId,
    title,
    artist: details.artist,
    album: details.album,
    durationText: details.durationText,
    durationSeconds: parseDurationToSeconds(details.durationText),
  };
}

function collectCandidates(root: unknown): SearchCandidate[] {
  const results: SearchCandidate[] = [];
  const seen = new Set<string>();

  function add(candidate: SearchCandidate | undefined) {
    if (!candidate || seen.has(candidate.videoId)) return;
    seen.add(candidate.videoId);
    results.push(candidate);
  }

  function walk(node: unknown) {
    if (Array.isArray(node)) {
      for (const item of node) walk(item);
      return;
    }
    const obj = asObj(node);
    if (!obj) return;

    const card = asObj(obj.musicCardShelfRenderer);
    if (card) {
      add(parseTopResultCard(card));
      walk(card.contents);
      return;
    }

    const row = asObj(obj.musicResponsiveListItemRenderer);
    if (row) {
      add(parseListItem(row));
      return;
    }

    for (const value of Object.values(obj)) {
      walk(value);
    }
  }

  walk(asObj(root)?.contents);
  return results;
}

/**
 * Searches YouTube Music using the exact query string.
 * filterSongs = true returns clean Art Tracks; false includes Videos & Top Result card.
 */
export async function searchSongs(
  query: string,
  limit = 10,
  filterSongs = true,
): Promise<SearchCandidate[]> {
  const body: Record<string, unknown> = {
    context: {
      client: {
        clientName: 'WEB_REMIX',
        clientVersion: getClientVersion(),
        hl: 'en',
      },
    },
    query,
  };

  if (filterSongs) {
    body.params = SONGS_FILTER_PARAM;
  }

  const response = await fetch(
    'https://music.youtube.com/youtubei/v1/search?prettyPrint=false',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    },
  );

  if (!response.ok) {
    throw new Error(`YouTube Music search failed (HTTP ${response.status}).`);
  }

  const json: unknown = await response.json();
  return collectCandidates(json).slice(0, limit);
}