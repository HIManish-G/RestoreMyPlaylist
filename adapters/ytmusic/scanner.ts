import type { PlaylistTrack, ScanResult } from '../../core/types';
import { parseDurationToSeconds } from '../../core/duration';

// Only match rows inside the actual playlist (ignores "Suggestions" below it)
const PLAYLIST_ROW_SELECTOR =
  'ytmusic-playlist-shelf-renderer #contents ytmusic-responsive-list-item-renderer';

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}

/**
 * YouTube Music lazy-loads ~100 tracks at a time.
 * This scrolls the last loaded row into view repeatedly until no new rows arrive.
 */
export async function loadAllPlaylistRows(maxRounds = 30): Promise<number> {
  let prevCount = 0;

  for (let round = 0; round < maxRounds; round++) {
    const rows = document.querySelectorAll(PLAYLIST_ROW_SELECTOR);
    const currentCount = rows.length;

    // Wait a moment for the first batch to appear if playlist just opened
    if (currentCount === 0) {
      await sleep(500);
      continue;
    }

    // No new rows loaded after the last scroll -> we hit the bottom!
    if (round > 0 && currentCount === prevCount) {
      break;
    }

    prevCount = currentCount;

    // Scroll the last row into view (works even inside custom scroll containers)
    rows[currentCount - 1]?.scrollIntoView({ behavior: 'instant', block: 'end' });

    // Poll briefly so we move on as soon as the next batch loads (up to ~3s wait)
    for (let attempt = 0; attempt < 10; attempt++) {
      await sleep(300);
      if (document.querySelectorAll(PLAYLIST_ROW_SELECTOR).length > currentCount) {
        break;
      }
    }
  }

  // Return neatly to the top of the playlist
  window.scrollTo({ top: 0, behavior: 'instant' });
  return document.querySelectorAll(PLAYLIST_ROW_SELECTOR).length;
}

/**
 * Reads all currently loaded rows on a YouTube Music playlist page.
 */
export function scanPlaylistPage(): ScanResult {
  const playlistTitle =
    document
      .querySelector(
        'ytmusic-editable-playlist-detail-header-renderer h1, ytmusic-detail-header-renderer h1, ytmusic-responsive-header-renderer h1',
      )
      ?.textContent?.trim() ?? 'Unknown Playlist';

  const rows = Array.from(document.querySelectorAll(PLAYLIST_ROW_SELECTOR));

  const tracks: PlaylistTrack[] = rows.map((row, index) => {
    const title =
      row.querySelector('.title-column')?.textContent?.trim() ?? 'Unknown Title';

    // Secondary line looks like "Rory Webley • Something Super Sweet (TikTok)"
    const secondaryRaw = Array.from(
      row.querySelectorAll('.secondary-flex-columns .flex-column'),
    )
      .map((el) => el.textContent?.trim() ?? '')
      .filter((t) => t.length > 0)
      .join(' • ');

    const secondaryParts = secondaryRaw
      .split('•')
      .map((part) => part.trim())
      .filter((part) => part.length > 0);

    const artist = secondaryParts[0] ?? 'Unknown Artist';
    const album = secondaryParts[1];

    const durationText =
      row.querySelector('.fixed-column')?.textContent?.trim() || undefined;

    const link = row.querySelector<HTMLAnchorElement>(
      '.title-column a[href*="watch?v="]',
    );
    const videoId = link
      ? (new URL(link.href).searchParams.get('v') ?? undefined)
      : undefined;

    // Verified directly against YouTube Music's live DOM!
    const isUnavailable = row.hasAttribute('unplayable');

    return {
      index,
      title,
      artist,
      album,
      durationText,
      durationSeconds: parseDurationToSeconds(durationText),
      videoId,
      isUnavailable,
    };
  });

  return {
    playlistTitle,
    totalTracks: tracks.length,
    allTracks: tracks,
    unavailableTracks: tracks.filter((t) => t.isUnavailable),
    scannedAt: new Date().toISOString(),
  };
}