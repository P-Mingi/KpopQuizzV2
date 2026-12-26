import { describe, expect, it } from 'vitest';

import { computePicks } from './picks';

import type { PickQuestion } from './picks';
import type { FansPickedVote } from '@/lib/duel/fans-picked';

const AT = Date.parse('2026-12-10T00:00:00Z');
const vote = (a: string, b: string, winner: string, over: Partial<FansPickedVote> = {}): FansPickedVote => ({ a, b, winner, voterHash: 'fan', at: AT, ...over });
const votes = (n: number, a: string, b: string, winner: string, over: Partial<FansPickedVote> = {}): FansPickedVote[] => Array.from({ length: n }, () => vote(a, b, winner, over));
const songs = ['x', 'y', 'z', 'w'].map((id) => ({ id, title: `Song ${id}` }));
const q = (v: FansPickedVote[], over: Partial<PickQuestion> = {}): PickQuestion => ({ groupSlug: 'bts', group: 'BTS', songs, votes: v, ...over });
const run = (questions: PickQuestion[], over: Partial<Parameters<typeof computePicks>[0]> = {}) => computePicks({
  questions, start: Date.parse('2026-12-01T00:00:00Z'), end: Date.parse('2027-01-01T00:00:00Z'), excludedVoters: new Set(['team']), heldIds: new Set(), heldKeys: new Set(), ...over,
});

describe('computePicks', () => {
  it('needs 500 valid votes of the month on the question', () => {
    const base = votes(499, 'x', 'y', 'x');
    expect(run([q(base)])).toEqual([]);
    expect(run([q([...base, ...votes(20, 'x', 'y', 'x', { at: Date.parse('2026-11-30T23:00:00Z') })])])).toEqual([]);
    expect(run([q([...base, vote('x', 'y', 'x')])])).toEqual([{ group: 'BTS', groupSlug: 'bts', title: 'Song x', share: 1, duels: 500, wins: 500, votes: 500 }]);
  });

  it('needs 60 duels for a song', () => {
    const lucky = votes(59, 'z', 'w', 'z');
    const rest = [...votes(300, 'x', 'y', 'x'), ...votes(200, 'x', 'y', 'y')];
    expect(run([q([...rest, ...lucky])])[0]).toMatchObject({ title: 'Song x', share: 0.6 });
    expect(run([q([...rest, ...lucky, vote('z', 'w', 'z')])])[0]).toMatchObject({ title: 'Song z', duels: 60, share: 1 });
  });

  it('never counts the team accounts', () => {
    const fans = votes(500, 'x', 'y', 'x');
    const team = votes(900, 'x', 'y', 'y', { voterHash: 'team' });
    expect(run([q([...fans, ...team])])[0]).toMatchObject({ title: 'Song x', share: 1, votes: 500 });
    expect(run([q([...votes(499, 'x', 'y', 'x'), ...team])])).toEqual([]);
  });

  it('keeps held and excluded songs out, whatever entry they are', () => {
    const v = votes(500, 'x', 'y', 'x');
    expect(run([q(v)], { heldIds: new Set(['x']) })[0]?.title).toBe('Song y');
    expect(run([q(v)], { heldKeys: new Set(['bts|song x']) })[0]?.title).toBe('Song y');
    const katseye = q(v, { group: 'KATSEYE', groupSlug: 'katseye', songs: [{ id: 'x', title: 'That Way' }, { id: 'y', title: 'Hootie Frutti' }] });
    expect(run([katseye])).toEqual([]);
  });
});
