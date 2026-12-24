import { describe, expect, it } from 'vitest';

import { bareCover, coverToSend } from './covers';

describe('coverToSend (H1: an edit never echoes the author view of the cover)', () => {
  it('a new post sends the cover, bare', () => {
    expect(coverToSend(false, undefined, { kind: 'generated' })).toEqual({ kind: 'generated' });
    expect(coverToSend(false, undefined, { kind: 'upload', upload_id: 4 })).toEqual({ kind: 'upload', upload_id: 4 });
  });
  it('an edit with an unchanged cover sends nothing, whatever review state the author view carried', () => {
    for (const review of ['pending', 'refused', 'expired'] as const) expect(coverToSend(true, { kind: 'generated', review }, { kind: 'generated', review })).toBeUndefined();
    expect(coverToSend(true, { kind: 'upload', upload_id: 4, path: 'community/covers/a.jpg' }, { kind: 'upload', upload_id: 4, path: 'community/covers/a.jpg' })).toBeUndefined();
  });
  it('an edit that changes the cover sends the bare new one, never the review or the path', () => {
    expect(coverToSend(true, { kind: 'generated', review: 'refused' }, { kind: 'upload', upload_id: 9 })).toEqual({ kind: 'upload', upload_id: 9 });
    expect(coverToSend(true, { kind: 'upload', upload_id: 4, path: 'x.jpg' }, { kind: 'generated', review: 'pending' })).toEqual({ kind: 'generated' });
  });
  it('bareCover drops the extra keys', () => {
    expect(bareCover({ kind: 'generated', review: 'expired' })).toEqual({ kind: 'generated' });
    expect(bareCover({ kind: 'upload', upload_id: 1, path: 'p' })).toEqual({ kind: 'upload', upload_id: 1 });
    expect(bareCover(null)).toBeNull();
  });
});
