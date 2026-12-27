import type {
  FindMatchesResponse,
  MatchResult,
  PlaylistTrack,
  ReplacementLogEntry,
  ReplaceTrackResponse,
  ScanResponse,
  ScanResult,
} from '../../core/types';

const scanBtn = document.getElementById('scan-btn') as HTMLButtonElement;
const backupBtn = document.getElementById('backup-btn') as HTMLButtonElement;
const statusEl = document.getElementById('status') as HTMLParagraphElement;
const summaryEl = document.getElementById('summary') as HTMLElement;
const listEl = document.getElementById('track-list') as HTMLUListElement;

let latestScan: ScanResult | null = null;

async function getActiveYtMusicTabId(): Promise<number | null> {
  const [tab] = await browser.tabs.query({
    active: true,
    currentWindow: true,
  });
  if (!tab?.id || !tab.url?.includes('music.youtube.com/')) {
    return null;
  }
  return tab.id;
}

async function logReplacement(entry: ReplacementLogEntry) {
  const stored = await browser.storage.local.get('replacementHistory');
  const history = Array.isArray(stored.replacementHistory)
    ? (stored.replacementHistory as ReplacementLogEntry[])
    : [];
  history.unshift(entry);
  await browser.storage.local.set({ replacementHistory: history.slice(0, 200) });
}

function renderMatches(
  container: HTMLElement,
  matches: MatchResult[],
  track: PlaylistTrack,
  cardEl: HTMLElement,
) {
  container.hidden = false;
  container.replaceChildren();

  if (matches.length === 0) {
    const empty = document.createElement('div');
    empty.className = 'match-meta';
    empty.textContent = 'No playable song matches found.';
    container.append(empty);
    return;
  }

  for (const match of matches) {
    const row = document.createElement('div');
    row.className = 'match-row';

    const top = document.createElement('div');
    top.className = 'match-top';

    const name = document.createElement('span');
    name.textContent = match.candidate.title;

    const badge = document.createElement('span');
    badge.className =
      match.score >= 85
        ? 'score-badge score-high'
        : match.score >= 60
          ? 'score-badge score-mid'
          : 'score-badge score-low';
    badge.textContent = `${match.score}%`;

    top.append(name, badge);

    const meta = document.createElement('div');
    meta.className = 'match-meta';
    meta.textContent = [
      match.candidate.artist,
      match.candidate.album,
      match.candidate.durationText,
    ]
      .filter(Boolean)
      .join(' • ');

    const reasons = document.createElement('div');
    reasons.className = 'match-meta';
    reasons.textContent = match.reasons.join(' · ');

    const preview = document.createElement('a');
    preview.className = 'match-link';
    preview.href = `https://music.youtube.com/watch?v=${encodeURIComponent(match.candidate.videoId)}`;
    preview.target = '_blank';
    preview.rel = 'noopener noreferrer';
    preview.textContent = 'Preview song ↗';

    const actionsRow = document.createElement('div');
    actionsRow.className = 'match-actions';

    const replaceBtn = document.createElement('button');
    replaceBtn.className = 'btn replace';
    replaceBtn.textContent = 'Replace';

    replaceBtn.addEventListener('click', async () => {
      replaceBtn.disabled = true;
      replaceBtn.textContent = 'Replacing...';
      try {
        const tabId = await getActiveYtMusicTabId();
        if (!tabId) {
          statusEl.textContent =
            'Switch to your YouTube Music playlist tab first.';
          replaceBtn.disabled = false;
          replaceBtn.textContent = 'Replace';
          return;
        }

        const res = (await browser.tabs.sendMessage(tabId, {
          type: 'REPLACE_TRACK',
          track,
          newVideoId: match.candidate.videoId,
        })) as ReplaceTrackResponse | undefined;

        if (!res || !res.ok) {
          statusEl.textContent =
            res?.error ?? 'Replace failed. Refresh YT Music and retry.';
          replaceBtn.disabled = false;
          replaceBtn.textContent = 'Replace';
          return;
        }

        await logReplacement({
          oldTitle: track.title,
          oldArtist: track.artist,
          oldVideoId: res.data.oldVideoId,
          newTitle: match.candidate.title,
          newVideoId: match.candidate.videoId,
          replacedAt: new Date().toISOString(),
        });

        statusEl.textContent = res.data.moved
          ? `Replaced "${track.title}" in place! Refresh the playlist to verify.`
          : `Replaced "${track.title}" (added at bottom). Refresh to verify.`;

        container.replaceChildren();
        const done = document.createElement('div');
        done.className = 'replaced-badge';
        done.textContent = `✓ Replaced with "${match.candidate.title}"`;
        container.append(done);

        // Disable the card's Find Match button so it can't be replaced twice
        const findButton = cardEl.querySelector('button');
        if (findButton) {
          findButton.disabled = true;
          findButton.textContent = 'Replaced';
        }
      } catch {
        statusEl.textContent =
          'Could not reach YT Music. Refresh the tab and retry.';
        replaceBtn.disabled = false;
        replaceBtn.textContent = 'Replace';
      }
    });

    actionsRow.append(preview, replaceBtn);
    row.append(top, meta, reasons, actionsRow);
    container.append(row);
  }
}

async function findMatchesForTrack(
  track: PlaylistTrack,
  btn: HTMLButtonElement,
  container: HTMLElement,
  cardEl: HTMLElement,
) {
  btn.disabled = true;
  btn.textContent = 'Searching...';

  try {
    const tabId = await getActiveYtMusicTabId();
    if (!tabId) {
      statusEl.textContent = 'Switch to a YouTube Music tab first.';
      return;
    }

    const response = (await browser.tabs.sendMessage(tabId, {
      type: 'FIND_MATCHES',
      track,
    })) as FindMatchesResponse | undefined;

    if (!response || !response.ok) {
      container.hidden = false;
      container.replaceChildren();
      const err = document.createElement('div');
      err.className = 'match-meta';
      err.textContent =
        response?.error ?? 'Search failed. Refresh YT Music and retry.';
      container.append(err);
      return;
    }

    renderMatches(container, response.data, track, cardEl);
  } catch {
    statusEl.textContent =
      'Could not reach YT Music. Refresh the tab and retry.';
  } finally {
    if (btn.textContent !== 'Replaced') {
      btn.disabled = false;
      btn.textContent = 'Find Match';
    }
  }
}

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

    const header = document.createElement('div');
    header.className = 'track-header';

    const info = document.createElement('div');
    const title = document.createElement('div');
    title.className = 'track-title';
    title.textContent = `#${track.index + 1} · ${track.title}`;

    const meta = document.createElement('div');
    meta.className = 'track-meta';
    meta.textContent = [track.artist, track.album, track.durationText]
      .filter(Boolean)
      .join(' • ');

    info.append(title, meta);

    const findBtn = document.createElement('button');
    findBtn.className = 'btn secondary small';
    findBtn.textContent = 'Find Match';

    const matchesBox = document.createElement('div');
    matchesBox.className = 'matches';
    matchesBox.hidden = true;

    findBtn.addEventListener('click', () => {
      findMatchesForTrack(track, findBtn, matchesBox, li);
    });

    header.append(info, findBtn);
    li.append(header, matchesBox);
    listEl.append(li);
  }
}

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
      statusEl.textContent =
        'Please switch to a YouTube Music playlist tab first.';
      return;
    }

    const response = (await browser.tabs.sendMessage(tab.id, {
      type: 'SCAN_PLAYLIST',
    })) as ScanResponse | undefined;

    if (!response) {
      statusEl.textContent =
        'Could not reach the page. Refresh the YT Music tab and retry.';
      return;
    }

    if (!response.ok) {
      statusEl.textContent = response.error;
      return;
    }

    statusEl.textContent = 'Scan complete!';
    renderScan(response.data);
    await browser.storage.local.set({ lastScan: response.data });
  } catch {
    statusEl.textContent =
      'Could not connect to YT Music. Refresh the tab and try again.';
  } finally {
    scanBtn.disabled = false;
  }
});

backupBtn.addEventListener('click', () => {
  if (latestScan) {
    downloadBackup(latestScan);
  }
});

browser.storage.local.get('lastScan').then((stored) => {
  const saved = stored.lastScan as ScanResult | undefined;
  if (saved) {
    statusEl.textContent = `Showing saved scan from ${new Date(saved.scannedAt).toLocaleString()}`;
    renderScan(saved);
  }
});