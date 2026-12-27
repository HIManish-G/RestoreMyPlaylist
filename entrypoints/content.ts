import {
  loadAllPlaylistRows,
  scanPlaylistPage,
} from '../adapters/ytmusic/scanner';
import { searchSongs } from '../adapters/ytmusic/search';
import { rankCandidates } from '../core/matcher';
import type { MatchResult, PlaylistTrack, ScanResult } from '../core/types';

let isScanning = false;

async function handleScanRequest(): Promise<ScanResult> {
  if (!window.location.pathname.startsWith('/playlist')) {
    throw new Error('Open a YouTube Music playlist page first.');
  }
  if (isScanning) {
    throw new Error('A scan is already running. Please wait.');
  }

  isScanning = true;
  try {
    await loadAllPlaylistRows();
    return scanPlaylistPage();
  } finally {
    isScanning = false;
  }
}

async function handleFindMatches(track: PlaylistTrack): Promise<MatchResult[]> {
  const query = `${track.title} ${track.artist}`.trim();

  // Pass 1: clean official "Songs" (Art Tracks)
  const songCandidates = await searchSongs(query, 10, true);
  let ranked = rankCandidates(track, songCandidates);

  // Pass 2: if no strong match (< 80%), also search unfiltered (Videos + Top Result!)
  if ((ranked[0]?.score ?? 0) < 80) {
    const allCandidates = await searchSongs(query, 15, false);
    const merged = new Map(songCandidates.map((c) => [c.videoId, c]));
    for (const candidate of allCandidates) {
      if (!merged.has(candidate.videoId)) {
        merged.set(candidate.videoId, candidate);
      }
    }
    ranked = rankCandidates(track, Array.from(merged.values()));
  }

  return ranked.slice(0, 3);
}

export default defineContentScript({
  matches: ['https://music.youtube.com/*'],
  main() {
    browser.runtime.onMessage.addListener((message, _sender, sendResponse) => {
      if (message?.type === 'SCAN_PLAYLIST') {
        handleScanRequest()
          .then((data) => sendResponse({ ok: true, data }))
          .catch((err) => sendResponse({ ok: false, error: String(err) }));
        return true;
      }

      if (message?.type === 'FIND_MATCHES' && message.track) {
        handleFindMatches(message.track as PlaylistTrack)
          .then((data) => sendResponse({ ok: true, data }))
          .catch((err) => sendResponse({ ok: false, error: String(err) }));
        return true;
      }
    });
  },
});