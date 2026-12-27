import type { ScanResponse, ScanResult } from '../../core/types';

// Grab HTML elements by their id (like selectors in CSS)
const scanBtn = document.getElementById('scan-btn') as HTMLButtonElement;
const backupBtn = document.getElementById('backup-btn') as HTMLButtonElement;
const statusEl = document.getElementById('status') as HTMLParagraphElement;
const summaryEl = document.getElementById('summary') as HTMLElement;
const listEl = document.getElementById('track-list') as HTMLUListElement;

let latestScan: ScanResult | null = null;

/**
 * Renders the scan summary and unavailable tracks.
 * Note: We use textContent (NOT innerHTML!) so weird song titles can never run code.
 * Both Chrome and Firefox store reviewers strictly check for this!
 */
function renderScan(result: ScanResult) {
  latestScan = result;
  backupBtn.disabled = false;

  summaryEl.hidden = false;
  summaryEl.textContent = `${result.playlistTitle} — ${result.unavailableTracks.length} unavailable out of ${result.totalTracks} tracks`;

  listEl.replaceChildren();

  if (result.unavailableTracks.length === 0) {
    statusEl.textContent = 'Every track in this playlist looks playable!';
    return;
  }

  for (const track of result.unavailableTracks) {
    const li = document.createElement('li');
    li.className = 'track-card';

    const title = document.createElement('div');
    title.className = 'track-title';
    title.textContent = `#${track.index + 1} · ${track.title}`;

    const meta = document.createElement('div');
    meta.className = 'track-meta';
    const pieces = [track.artist, track.album, track.durationText].filter(Boolean);
    meta.textContent = pieces.join(' • ');

    li.append(title, meta);
    listEl.append(li);
  }
}

/**
 * Downloads the full playlist snapshot as a .json file (zero extra permissions!).
 */
function downloadBackup(result: ScanResult) {
  const json = JSON.stringify(result, null, 2);
  const blob = new Blob([json], { type: 'application/json' });
  const url = URL.createObjectURL(blob);

  const safeName = result.playlistTitle
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

  const link = document.createElement('a');
  link.href = url;
  link.download = `backup-${safeName || 'playlist'}.json`;
  link.click();
  URL.revokeObjectURL(url);
}

scanBtn.addEventListener('click', async () => {
  scanBtn.disabled = true;
  statusEl.textContent = 'Scanning playlist (scrolling to load all tracks)...';

  try {
    const [tab] = await browser.tabs.query({
      active: true,
      currentWindow: true,
    });

    if (!tab?.id || !tab.url?.includes('music.youtube.com/playlist')) {
      statusEl.textContent = 'Please switch to a YouTube Music playlist tab first.';
      return;
    }

    const response = (await browser.tabs.sendMessage(tab.id, {
      type: 'SCAN_PLAYLIST',
    })) as ScanResponse | undefined;

    if (!response) {
      statusEl.textContent = 'Could not reach the page. Refresh the YT Music tab and retry.';
      return;
    }

    if (!response.ok) {
      statusEl.textContent = response.error;
      return;
    }

    statusEl.textContent = 'Scan complete!';
    renderScan(response.data);

    // Save locally so reopening the panel keeps your last scan
    await browser.storage.local.set({ lastScan: response.data });
  } catch {
    statusEl.textContent = 'Could not connect to YT Music. Refresh the tab and try again.';
  } finally {
    scanBtn.disabled = false;
  }
});

backupBtn.addEventListener('click', () => {
  if (latestScan) {
    downloadBackup(latestScan);
  }
});

// Restore last saved scan automatically when opening the panel
browser.storage.local.get('lastScan').then((stored) => {
  const saved = stored.lastScan as ScanResult | undefined;
  if (saved) {
    statusEl.textContent = `Showing saved scan from ${new Date(saved.scannedAt).toLocaleString()}`;
    renderScan(saved);
  }
});