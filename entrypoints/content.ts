import { loadAllPlaylistRows, scanPlaylistPage } from '../adapters/ytmusic/scanner';
import type { ScanResult } from '../core/types';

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

export default defineContentScript({
  matches: ['https://music.youtube.com/*'],
  main() {
    browser.runtime.onMessage.addListener((message, _sender, sendResponse) => {
      if (message?.type === 'SCAN_PLAYLIST') {
        handleScanRequest()
          .then((data) => sendResponse({ ok: true, data }))
          .catch((err) => sendResponse({ ok: false, error: String(err) }));

        // Crucial! Tells Chrome & Firefox to wait for our async sendResponse()
        return true;
      }
    });
  },
});