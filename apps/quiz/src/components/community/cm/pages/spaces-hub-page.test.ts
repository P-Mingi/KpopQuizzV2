// CM-4: the server page of the Spaces screen. A failed read of the spaces is an error state; a failed board is said by the row, not hidden.
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const reads = vi.hoisted(() => ({ readSpaces: vi.fn(), readBoard: vi.fn() }));
vi.mock('@/lib/community/server/reads', () => reads);
vi.mock('../spaces/hub-island', () => ({ HubIsland: (p: unknown) => ({ type: 'pre', props: { 'data-testid': 'island', children: JSON.stringify(p) }, key: null, ref: null, $$typeof: Symbol.for('react.transitional.element') }) }));
vi.mock('../viewer', () => ({ CmViewerProvider: ({ children }: { children: unknown }) => children }));
vi.mock('@/components/community/ux-v1/viewer', () => ({ P8ViewerProvider: ({ children }: { children: unknown }) => children }));

import { SpacesHubPage } from './spaces-hub-page';

const space = (id: number, slug: string, over: Record<string, unknown> = {}) => ({ id, slug, name: slug, kind: 'lounge', status: 'open', access: 'open', tagline: null, fandom_name: null, chat_channel_id: id, last_message_at: null, recent_writers_10m: 0, opened_at: null, ...over });
const island = (el: React.ReactElement): { spaces: Array<{ slug: string; board: { failed: boolean } }>; hot: unknown[]; hotFailed: boolean; dayOne: { on: boolean } } => {
  const out = renderToStaticMarkup(el);
  const m = /data-testid="island">([\s\S]*?)<\/pre>/.exec(out)!;
  return JSON.parse(m[1]!.replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/&#x27;/g, "'"));
};

beforeEach(() => { reads.readSpaces.mockReset(); reads.readBoard.mockReset(); });

describe('SpacesHubPage', () => {
  it('shows an error state when the spaces cannot be read', async () => {
    reads.readSpaces.mockResolvedValue(null);
    const out = renderToStaticMarkup(await SpacesHubPage());
    expect(out).toContain('We could not load the spaces. Try again.');
    expect(out).toContain('role="alert"');
  });

  it('keeps open spaces only, in the order of the prototype', async () => {
    reads.readSpaces.mockResolvedValue([space(5, 'bts'), space(1, 'lounge'), space(9, 'planned-one', { status: 'planned' }), space(3, 'news')]);
    reads.readBoard.mockResolvedValue({ posts: [], next_cursor: null });
    const p = island(await SpacesHubPage());
    expect(p.spaces.map((s) => s.slug)).toEqual(['lounge', 'news', 'bts']);
    expect(p.hot).toEqual([]);
    expect(p.hotFailed).toBe(false);
  });

  it('marks a board that failed and reports a failed hot list only when every board failed', async () => {
    reads.readSpaces.mockResolvedValue([space(1, 'lounge'), space(2, 'news')]);
    reads.readBoard.mockResolvedValueOnce(null).mockResolvedValueOnce({ posts: [], next_cursor: null });
    const some = island(await SpacesHubPage());
    expect(some.spaces.map((s) => s.board.failed)).toEqual([true, false]);
    expect(some.hotFailed).toBe(false);
    reads.readBoard.mockResolvedValue(null);
    expect(island(await SpacesHubPage()).hotFailed).toBe(true);
  });

  it('turns day one on from the opening date of the Lounge in the database', async () => {
    reads.readSpaces.mockResolvedValue([space(1, 'lounge', { opened_at: new Date(Date.now() - 3600_000).toISOString() })]);
    reads.readBoard.mockResolvedValue({ posts: [], next_cursor: null });
    expect(island(await SpacesHubPage()).dayOne.on).toBe(true);
  });
});
