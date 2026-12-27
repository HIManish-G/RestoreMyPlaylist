# RestoreMyPlaylist

A browser extension for Chrome, Edge, Firefox, and Zen that finds greyed-out (unavailable) tracks in YouTube Music playlists and helps you replace them in place.

## Why

YouTube Music playlists store pointers to specific `videoId` uploads. When a distributor re-uploads a track, moves a single to an album, or pulls an older Art Track, the old entry goes dark in your playlist even though the exact same song is still playable via search.

## What it does

- **Scans the full playlist:** Automatically scrolls through lazy-loaded playlists on `music.youtube.com` and detects rows marked `unplayable`.
- **Backs up to JSON:** Exports the metadata of every scanned track locally so you keep a record even if YouTube later wipes a track's title.
- **Searches and ranks replacements:** Queries YouTube Music using the track's exact title and artist (checking official Songs first, then falling back to unfiltered results including videos and top results if no strong match is found). Scores candidates by title overlap, exact artist/collab match, duration closeness, and version mismatches (remix, live, slowed, cover, etc.).
- **Safe replacement:** Never deletes automatically. You preview candidates in the side panel and click **Replace**, which adds the new track first, moves it to the old position, removes the dead entry, and logs the swap in local storage.

## Limitations

- You can only edit playlists you own (or have edit access to).
- Songs that YouTube Music completely hides from the playlist page (deleted/private entries with no rendered row) cannot be scanned from the DOM—exporting backups ahead of time helps track those.
- Depends on YouTube Music's current web DOM and internal endpoints, which can change without notice. If something breaks, please open an issue.

## Development

Requires Node.js and npm.

```bash
npm install
npm test          # run Vitest unit tests for matching logic
npm run compile   # TypeScript type-check
npm run dev       # run dev build in Chrome
npm run build     # production build for Chrome/Edge (.output/chrome-mv3)
npm run build:firefox  # production build for Firefox/Zen (.output/firefox-mv2)