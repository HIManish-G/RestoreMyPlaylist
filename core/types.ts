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

export interface SearchCandidate {
  videoId: string;
  title: string;
  artist: string;
  album?: string;
  durationText?: string;
  durationSeconds?: number;
}

export interface MatchResult {
  candidate: SearchCandidate;
  score: number;
  reasons: string[];
}

export type FindMatchesResponse =
  | { ok: true; data: MatchResult[] }
  | { ok: false; error: string };

export type ReplaceTrackResponse =
  | { ok: true; data: { oldVideoId?: string; moved: boolean } }
  | { ok: false; error: string };

export interface ReplacementLogEntry {
  playlistId?: string;
  oldTitle: string;
  oldArtist: string;
  oldVideoId?: string;
  newTitle: string;
  newVideoId: string;
  replacedAt: string;
}