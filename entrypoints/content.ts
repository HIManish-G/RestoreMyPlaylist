import { loadAllPlaylistRows, scanPlaylistPage } from '../adapters/ytmusic/scanner';

// Prevent overlapping scans if YouTube Music fires navigation events twice
let isScanning = false;

async function runScanIfOnPlaylist() {
  if (!window.location.pathname.startsWith('/playlist')) return;
  if (isScanning) return;

  isScanning = true;
  try {
    console.log('[RestoreMyPlaylist] Loading full playlist...');
    await loadAllPlaylistRows();

    const result = scanPlaylistPage();
    console.log(
      `[RestoreMyPlaylist] "${result.playlistTitle}": found ${result.unavailableTracks.length} unavailable out of ${result.totalTracks} tracks.`,
    );
    if (result.unavailableTracks.length > 0) {
      console.table(result.unavailableTracks);
    }
  } finally {
    // Runs even if something throws an error (just like Python's try/finally!)
    isScanning = false;
  }
}

export default defineContentScript({
  matches: ['https://music.youtube.com/*'],
  main() {
    console.log('[RestoreMyPlaylist] Content script active!');
    window.setTimeout(runScanIfOnPlaylist, 1500);
    window.addEventListener('yt-navigate-finish', () => {
      window.setTimeout(runScanIfOnPlaylist, 1000);
    });
  },
});