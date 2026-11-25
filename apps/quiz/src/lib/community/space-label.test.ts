import { describe, expect, it } from 'vitest';

import { spaceLabel } from './space-label';

describe('spaceLabel', () => {
  it('keeps a full label', () => expect(spaceLabel({ kind: 'fandom', name: 'Stray Kids', fandom_name: 'STAY space' })).toBe('STAY space'));
  it('keeps the case of a full label', () => expect(spaceLabel({ kind: 'fandom', name: 'BTS', fandom_name: 'ARMY Space' })).toBe('ARMY Space'));
  it('adds space to a bare fandom name', () => expect(spaceLabel({ kind: 'fandom', name: 'Stray Kids', fandom_name: 'STAY' })).toBe('STAY space'));
  it('falls back to the name when there is no fandom name', () => expect(spaceLabel({ kind: 'fandom', name: 'BTS', fandom_name: null })).toBe('BTS space'));
  it('a lounge is its name', () => expect(spaceLabel({ kind: 'lounge', name: 'K-pop Lounge', fandom_name: null })).toBe('K-pop Lounge'));
});

import { fandomWord } from './space-label';

describe('fandomWord', () => {
  it('drops the space of a full label', () => expect(fandomWord({ name: 'Stray Kids', fandom_name: 'STAY space' })).toBe('STAY'));
  it('keeps a bare fandom name', () => expect(fandomWord({ name: 'Stray Kids', fandom_name: 'STAY' })).toBe('STAY'));
  it('falls back to the name', () => expect(fandomWord({ name: 'BTS', fandom_name: null })).toBe('BTS'));
});
