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

  it('never lets an unrelated song title outrank a matching title', () => {
    const missing: PlaylistTrack = {
      index: 93,
      title: 'Something Super Sweet',
      artist: 'Rory Webley',
      durationSeconds: 173,
      isUnavailable: true,
    };

    const candidates: SearchCandidate[] = [
      {
        videoId: 'wrong1',
        title: 'Your Favorite Mistake',
        artist: 'Rory Blake',
        durationSeconds: 168,
      },
      {
        videoId: 'acoustic1',
        title: 'Something Super Sweet (Acoustic)',
        artist: 'Rory Webley',
        durationSeconds: 193,
      },
    ];

    const ranked = rankCandidates(missing, candidates);
    expect(ranked[0]?.candidate.videoId).toBe('acoustic1');
    expect((ranked[1]?.score ?? 100) <= 5).toBe(true);
  });

  it('requires an exact artist name instead of partial word overlap', () => {
    const missing: PlaylistTrack = {
      index: 93,
      title: 'Something Super Sweet',
      artist: 'Rory Webley',
      durationSeconds: 173,
      isUnavailable: true,
    };

    const candidates: SearchCandidate[] = [
      {
        videoId: 'wrong-artist',
        title: 'Something Super Sweet',
        artist: 'Rory Blake',
        durationSeconds: 173,
      },
      {
        videoId: 'exact-artist',
        title: 'Something Super Sweet',
        artist: 'Rory Webley - Topic',
        durationSeconds: 173,
      },
    ];

    const ranked = rankCandidates(missing, candidates);
    expect(ranked[0]?.candidate.videoId).toBe('exact-artist');
    expect(ranked[0]?.score).toBe(100);
    expect(ranked[1]?.score).toBe(70);
    expect(ranked[1]?.reasons).toContain('Artist does not match');
  });
});