import { describe, expect, it } from 'vitest';
import { rankCandidates } from './matcher';
import type { PlaylistTrack, SearchCandidate } from './types';

describe('rankCandidates', () => {
  it('picks the original upload over slowed/reverb and cover versions', () => {
    const missing: PlaylistTrack = {
      index: 93,
      title: 'Something Super Sweet',
      artist: 'Rory Webley',
      durationText: '2:53',
      durationSeconds: 173,
      isUnavailable: true,
    };

    const candidates: SearchCandidate[] = [
      {
        videoId: 'slowed123',
        title: 'Something Super Sweet (Slowed + Reverb)',
        artist: 'Rory Webley',
        durationSeconds: 205,
      },
      {
        videoId: 'cover456',
        title: 'Something Super Sweet (Acoustic Cover)',
        artist: 'Random Singer',
        durationSeconds: 175,
      },
      {
        videoId: 'real789',
        title: 'Something Super Sweet (Official Audio)',
        artist: 'Rory Webley - Topic',
        durationSeconds: 173,
      },
    ];

    const ranked = rankCandidates(missing, candidates);
    expect(ranked[0]?.candidate.videoId).toBe('real789');
    expect(ranked[0]?.score).toBe(100);
    expect((ranked[1]?.score ?? 100) < 70).toBe(true);
  });

  it('preserves distinctive subtitle text like "(But It hits different)"', () => {
    const missing: PlaylistTrack = {
      index: 382,
      title: 'Everytime We Touch (But It hits different)',
      artist: 'Eiden XII',
      durationText: '3:21',
      durationSeconds: 201,
      isUnavailable: true,
    };

    const candidates: SearchCandidate[] = [
      {
        videoId: 'orig111',
        title: 'Everytime We Touch',
        artist: 'Cascada',
        durationSeconds: 199,
      },
      {
        videoId: 'exact222',
        title: 'Everytime We Touch (But It hits different)',
        artist: 'Eiden XII',
        durationSeconds: 202,
      },
    ];

    const ranked = rankCandidates(missing, candidates);
    expect(ranked[0]?.candidate.videoId).toBe('exact222');
    expect(ranked[0]?.score).toBe(100);
  });

  it('does not confuse "Alive" with a "(Live)" recording', () => {
    const missing: PlaylistTrack = {
      index: 0,
      title: 'Alive',
      artist: 'Pearl Jam',
      durationSeconds: 340,
      isUnavailable: true,
    };

    const candidates: SearchCandidate[] = [
      {
        videoId: 'live1',
        title: 'Alive (Live)',
        artist: 'Pearl Jam',
        durationSeconds: 340,
      },
      {
        videoId: 'studio1',
        title: 'Alive',
        artist: 'Pearl Jam',
        durationSeconds: 340,
      },
    ];

    const ranked = rankCandidates(missing, candidates);
    expect(ranked[0]?.candidate.videoId).toBe('studio1');
    expect(ranked[0]?.score).toBe(100);
    expect((ranked[1]?.score ?? 100) < 70).toBe(true);
  });
});