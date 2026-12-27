/**
 * One row read from a YouTube Music playlist page.
 * "?" means optional (similar to Optional[...] in Python).
 */
export interface PlaylistTrack {
  /** Position in the playlist (0, 1, 2, ...) */
  index: number;
  title: string;
  artist: string;
  album?: string;
  /** Raw text shown on the page, e.g. "3:42" */
  durationText?: string;
  /** Parsed duration in seconds, e.g. 222 (easier for matching math!) */
  durationSeconds?: number;
  /** YouTube's 11-character video ID if present */
  videoId?: string;
  /** True when the track is greyed out / unplayable */
  isUnavailable: boolean;
}

/**
 * Summary returned after scanning a playlist page.
 */
export interface ScanResult {
  playlistTitle: string;
  totalTracks: number;
  unavailableTracks: PlaylistTrack[];
  scannedAt: string;
}