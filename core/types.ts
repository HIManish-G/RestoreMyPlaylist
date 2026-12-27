export interface PlaylistTrack {
  index: number;
  title: string;
  artist: string;
  album?: string;
  durationText?: string;
  durationSeconds?: number;
  videoId?: string;
  isUnavailable: boolean;
}

export interface ScanResult {
  playlistTitle: string;
  totalTracks: number;
  allTracks: PlaylistTrack[];
  unavailableTracks: PlaylistTrack[];
  scannedAt: string;
}

export type ScanResponse =
  | { ok: true; data: ScanResult }
  | { ok: false; error: string };