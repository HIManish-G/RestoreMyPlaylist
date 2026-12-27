import { postYtMusicAuth } from './client';
import type { PlaylistTrack } from '../../core/types';

type JsonObj = Record<string, unknown>;

function asObj(value: unknown): JsonObj | undefined {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    ? (value as JsonObj)
    : undefined;
}

function asArr(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

export function getPlaylistIdFromUrl(): string | undefined {
  const list = new URL(window.location.href).searchParams.get('list');
  if (!list) return undefined;
  return list.startsWith('VL') ? list.slice(2) : list;
}

interface PlaylistEntryId {
  title: string;
  videoId?: string;
  setVideoId?: string;
}

function readTitleFromItem(item: JsonObj): string {
  const col0 = asObj(asArr(item.flexColumns)[0]);
  const runs = asArr(
    asObj(asObj(col0?.musicResponsiveListItemFlexColumnRenderer)?.text)?.runs,
  );
  return runs
    .map((r) => {
      const t = asObj(r)?.text;
      return typeof t === 'string' ? t : '';
    })
    .join('')
    .trim();
}

function readSetVideoIdFromItem(item: JsonObj): string | undefined {
  const direct = asObj(item.playlistItemData)?.playlistSetVideoId;
  if (typeof direct === 'string') return direct;

  // Fallback: look inside the item's menu for the "Remove from playlist" edit action
  const menuItems = asArr(asObj(asObj(item.menu)?.menuRenderer)?.items);
  for (const entry of menuItems) {
    const endpoint = asObj(
      asObj(asObj(entry)?.menuServiceItemRenderer)?.serviceEndpoint,
    );
    const actions = asArr(asObj(endpoint?.playlistEditEndpoint)?.actions);
    for (const action of actions) {
      const obj = asObj(action);
      if (
        obj?.action === 'ACTION_REMOVE_VIDEO' &&
        typeof obj.setVideoId === 'string'
      ) {
        return obj.setVideoId;
      }
    }
  }
  return undefined;
}

function readEntriesAndContinuation(root: unknown): {
  entries: PlaylistEntryId[];
  continuation?: string;
} {
  const entries: PlaylistEntryId[] = [];
  let continuation: string | undefined;

  function walk(node: unknown) {
    if (Array.isArray(node)) {
      for (const item of node) walk(item);
      return;
    }
    const obj = asObj(node);
    if (!obj) return;

    const renderer = asObj(obj.musicResponsiveListItemRenderer);
    if (renderer) {
      const pData = asObj(renderer.playlistItemData);
      const videoId =
        typeof pData?.videoId === 'string' ? pData.videoId : undefined;
      entries.push({
        title: readTitleFromItem(renderer),
        videoId,
        setVideoId: readSetVideoIdFromItem(renderer),
      });
      return;
    }

    // Grab the first continuation token for the next page of 100 tracks
    if (!continuation) {
      const nextToken = asObj(obj.nextContinuationData)?.continuation;
      const cmdToken = asObj(obj.continuationCommand)?.token;
      if (typeof nextToken === 'string') continuation = nextToken;
      else if (typeof cmdToken === 'string') continuation = cmdToken;
    }

    for (const value of Object.values(obj)) {
      walk(value);
    }
  }

  walk(root);
  return { entries, continuation };
}

async function fetchPlaylistEntries(
  playlistId: string,
): Promise<PlaylistEntryId[]> {
  const allEntries: PlaylistEntryId[] = [];
  const seenTokens = new Set<string>();
  let continuation: string | undefined;

  for (let page = 0; page < 40; page++) {
    const payload: Record<string, unknown> = continuation
      ? { continuation }
      : { browseId: `VL${playlistId}` };

    const json = await postYtMusicAuth('/youtubei/v1/browse', payload);
    const parsed = readEntriesAndContinuation(json);
    allEntries.push(...parsed.entries);

    if (!parsed.continuation || seenTokens.has(parsed.continuation)) {
      break;
    }
    seenTokens.add(parsed.continuation);
    continuation = parsed.continuation;
  }

  return allEntries;
}

function findMatchingEntry(
  entries: PlaylistEntryId[],
  target: PlaylistTrack,
): PlaylistEntryId | undefined {
  // Best case: exact index matches the title
  const atIndex = entries[target.index];
  if (
    atIndex &&
    atIndex.title.toLowerCase() === target.title.toLowerCase() &&
    atIndex.setVideoId
  ) {
    return atIndex;
  }

  // Fallback: match by exact title among entries that have a setVideoId
  const lower = target.title.toLowerCase();
  return entries.find(
    (entry) => entry.title.toLowerCase() === lower && Boolean(entry.setVideoId),
  );
}

/**
 * Safely replaces an unavailable playlist track:
 *   1. Add new video (abort before deleting anything if this fails!)
 *   2. Move new video right before the old track's position
 *   3. Remove the old unavailable entry
 */
export async function replaceTrackInPlaylist(
  playlistId: string,
  oldTrack: PlaylistTrack,
  newVideoId: string,
): Promise<{ oldVideoId?: string; moved: boolean }> {
  const cleanPlaylistId = playlistId.startsWith('VL')
    ? playlistId.slice(2)
    : playlistId;

  const entries = await fetchPlaylistEntries(cleanPlaylistId);
  const targetEntry = findMatchingEntry(entries, oldTrack);

  if (!targetEntry?.setVideoId) {
    throw new Error(
      'Could not locate this playlist entry (make sure you own/can edit this playlist).',
    );
  }

  // Step 1: Add the replacement song
  const addJson = asObj(
    await postYtMusicAuth('/youtubei/v1/browse/edit_playlist', {
      playlistId: cleanPlaylistId,
      actions: [{ action: 'ACTION_ADD_VIDEO', addedVideoId: newVideoId }],
    }),
  );

  if (addJson?.status !== 'STATUS_SUCCEEDED') {
    throw new Error('YouTube Music refused to add the replacement song.');
  }

  // Read the newly created setVideoId so we can move it into place
  let newSetVideoId: string | undefined;
  for (const res of asArr(addJson.playlistEditResults)) {
    const added = asObj(asObj(res)?.playlistEditVideoAddedResultData);
    if (added?.videoId === newVideoId && typeof added.setVideoId === 'string') {
      newSetVideoId = added.setVideoId;
      break;
    }
  }

  // Step 2: Move replacement right before the old entry (preserves order!)
  let moved = false;
  if (newSetVideoId) {
    try {
      const moveJson = asObj(
        await postYtMusicAuth('/youtubei/v1/browse/edit_playlist', {
          playlistId: cleanPlaylistId,
          actions: [
            {
              action: 'ACTION_MOVE_VIDEO_BEFORE',
              setVideoId: newSetVideoId,
              movedSetVideoIdSuccessor: targetEntry.setVideoId,
            },
          ],
        }),
      );
      moved = moveJson?.status === 'STATUS_SUCCEEDED';
    } catch {
      // Non-fatal: the song is still safely added to the playlist
      moved = false;
    }
  }

  // Step 3: Remove the old unavailable entry
  const removeAction: Record<string, unknown> = {
    action: 'ACTION_REMOVE_VIDEO',
    setVideoId: targetEntry.setVideoId,
  };
  if (targetEntry.videoId) {
    removeAction.removedVideoId = targetEntry.videoId;
  }

  const removeJson = asObj(
    await postYtMusicAuth('/youtubei/v1/browse/edit_playlist', {
      playlistId: cleanPlaylistId,
      actions: [removeAction],
    }),
  );

  if (removeJson?.status !== 'STATUS_SUCCEEDED') {
    throw new Error(
      'Added the new song, but failed to remove the old unavailable row. Remove the old row manually.',
    );
  }

  return { oldVideoId: targetEntry.videoId, moved };
}