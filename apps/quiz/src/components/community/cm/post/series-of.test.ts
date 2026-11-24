import { describe, expect, it } from 'vitest';

import { seriesFor } from './series-of';

const op = { slug: 'one-piece', groupId: 7, arcs: [{ ord: 1, name: 'Romance Dawn' }] };
const fr = { slug: 'frieren', groupId: 9, arcs: [{ ord: 1, name: 'Journey' }] };

describe('seriesFor', () => {
  it('a series space post uses the series of the space', () => {
    expect(seriesFor({ series_group_id: null }, op)).toBe(op);
    expect(seriesFor({}, op)).toBe(op);
  });
  it('a Lounge post uses its own series from the map', () => {
    expect(seriesFor({ series_group_id: 9 }, null, { 9: fr })).toBe(fr);
  });
  it('a Lounge post whose series could not be read has none (the post stays covered)', () => {
    expect(seriesFor({ series_group_id: 9 }, null, {})).toBeNull();
    expect(seriesFor({ series_group_id: 9 }, op, { 7: op })).toBeNull();
  });
  it('the series of the space is not looked up twice', () => {
    expect(seriesFor({ series_group_id: 7 }, op)).toBe(op);
  });
});
