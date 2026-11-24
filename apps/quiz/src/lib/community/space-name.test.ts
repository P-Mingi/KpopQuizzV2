import { describe, expect, it } from 'vitest';

import { spaceTitle } from './console-view';
import { labelOfSpace } from './space-name';
import { spaceLabelOf } from './server/transparency';
import { spaceTitle as modTitle } from '@/components/community/cm/mod/mod-space';
import { buildStatement } from './server/notices';

import type { CmNotice } from './contract.types';

describe('one label for a space, never "space space"', () => {
  it('a fandom_name that is the full label is kept (LC01 stores "STAY space")', () => {
    expect(labelOfSpace({ kind: 'fandom', name: 'Stray Kids', fandom_name: 'STAY space' })).toBe('STAY space');
    expect(modTitle({ kind: 'fandom', name: 'Stray Kids', fandom_name: 'STAY space' })).toBe('STAY space');
    expect(spaceTitle({ kind: 'fandom', name: 'Stray Kids', fandom_name: 'STAY space' })).toBe('STAY space');
  });
  it('a fandom_name that is only the fan name, or no fandom_name, gets one "space"', () => {
    expect(labelOfSpace({ kind: 'fandom', name: 'Stray Kids', fandom_name: 'STAY' })).toBe('STAY space');
    expect(labelOfSpace({ kind: 'fandom', name: 'Stray Kids', fandom_name: null })).toBe('Stray Kids space');
    expect(spaceTitle({ kind: 'fandom', name: 'Stray Kids' })).toBe('Stray Kids space');
  });
  it('a name that already ends with space is not given a second one', () => {
    expect(labelOfSpace({ kind: 'fandom', name: 'STAY space' })).toBe('STAY space');
    expect(spaceLabelOf({ kind: 'fandom', name: 'STAY space' })).toBe('STAY space');
  });
  it('a lounge is its name', () => {
    expect(labelOfSpace({ kind: 'lounge', name: 'K-pop Lounge' })).toBe('K-pop Lounge');
    expect(spaceLabelOf({ kind: 'lounge', name: 'K-pop Lounge' })).toBe('K-pop Lounge');
  });
  it('the public rules page and the statement of reasons use it too', () => {
    expect(spaceLabelOf({ kind: 'fandom', name: 'Stray Kids', fandom_name: 'STAY space' })).toBe('STAY space');
    const n = { id: 1, at: '2026-11-23T18:40:00.000Z', site_id: 'kpop', space: { id: 1, slug: 'stray-kids', name: 'STAY space' }, channel: { id: 2, slug: 'general' }, what: [{ action: 'hide', duration_s: null, ends_at: null }], rule: 'R5', reason: 'x', how: 'moderator', content: { kind: 'message', text: 't', gif: null }, appeal: { state: 'open', can_appeal: true, until: '2027-05-23T00:00:00.000Z', appeal_id: null, sent_at: null, decided_at: null, note: null }, active_until: null, lifted: false, automated: false } as CmNotice;
    expect(buildStatement(n).title).toBe('We removed your message in #general of STAY space.');
  });
});
