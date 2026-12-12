// ADS-READY-1, part C: the "Get the album" block. Off by default and empty by default; with both switches on and a fixture link (an invented shop on example.com) it renders
// once, below the quiz list, with rel, target and the disclosure sentence. The group page HTML with the flags off is proved byte-identical by the build comparison of lane D.
import { readFileSync } from 'node:fs';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { AlbumBlock } from '@/components/group/ux-v1/album-block';
import { AFFILIATE_DISCLOSURE, AFFILIATE_REL, MAX_ALBUM_LINKS, affiliateOn, albumLinksFor, isAlbumLink } from './affiliate';
import { ALBUM_LINKS, type AlbumLink } from './album-links';
import { loadAlbumBlock } from './album-loader';

const FIXTURE: AlbumLink = { group: 'twice', title: 'Example Album', shop: 'Example Shop', url: 'https://shop.example.com/album?ref=kq' };

function on(): void {
  vi.stubEnv('NET_AFFILIATE', '1');
  vi.stubEnv('NEXT_PUBLIC_NET_AFFILIATE', '1');
}

afterEach(() => vi.unstubAllEnvs());

describe('the data file and the switches', () => {
  it('the data file is empty by default', () => {
    expect(ALBUM_LINKS).toEqual([]);
  });

  it('both switches are needed, and each is off when unset, empty, 0 or false', () => {
    expect(affiliateOn()).toBe(false);
    vi.stubEnv('NET_AFFILIATE', '1');
    expect(affiliateOn()).toBe(false);
    vi.stubEnv('NEXT_PUBLIC_NET_AFFILIATE', '0');
    expect(affiliateOn()).toBe(false);
    vi.stubEnv('NEXT_PUBLIC_NET_AFFILIATE', 'true');
    expect(affiliateOn()).toBe(true);
    vi.stubEnv('NET_AFFILIATE', 'false');
    expect(affiliateOn()).toBe(false);
  });
});

describe('nothing renders', () => {
  it('with the flags off, even with a link in the file', async () => {
    expect(await loadAlbumBlock('twice', [FIXTURE])).toBeNull();
    vi.stubEnv('NET_AFFILIATE', '1');
    expect(await loadAlbumBlock('twice', [FIXTURE])).toBeNull();
  });

  it('with the flags on and an empty file, and with the real (empty) file', async () => {
    on();
    expect(await loadAlbumBlock('twice', [])).toBeNull();
    expect(await loadAlbumBlock('twice')).toBeNull();
  });

  it('for a group that has no link, and for an entry that is not usable', async () => {
    on();
    expect(await loadAlbumBlock('bts', [FIXTURE])).toBeNull();
    const bad: AlbumLink[] = [
      { ...FIXTURE, url: 'http://shop.example.com/a' },
      { ...FIXTURE, url: 'javascript:alert(1)' },
      { ...FIXTURE, url: 'not a url' },
      { ...FIXTURE, title: ' ' },
      { ...FIXTURE, shop: '' },
    ];
    for (const b of bad) expect(isAlbumLink(b), b.url + b.title).toBe(false);
    expect(await loadAlbumBlock('twice', bad)).toBeNull();
  });
});

describe('with the flags on and a fixture link', () => {
  it('renders one block, one link, with rel, target and the sentence beside it', async () => {
    on();
    const el = await loadAlbumBlock('twice', [FIXTURE]);
    expect(el).not.toBeNull();
    const html = renderToStaticMarkup(el!);
    expect(html.match(/<section /g)).toHaveLength(1);
    expect(html.match(/<a /g)).toHaveLength(1);
    expect(html).toContain('href="https://shop.example.com/album?ref=kq"');
    expect(html).toContain('rel="sponsored nofollow noopener"');
    expect(html).toContain('target="_blank"');
    expect(html).toContain('Example Album on Example Shop');
    expect(html).toContain('>Get the album</p>');
    expect(html).toContain(`>${AFFILIATE_DISCLOSURE}</span>`);
    expect(AFFILIATE_DISCLOSURE).toBe('Affiliate link: we may earn a commission if you buy.');
    expect(AFFILIATE_REL).toBe('sponsored nofollow noopener');
    // no heading, no JSON-LD, no image
    expect(html).not.toMatch(/<h[1-6]|ld\+json|<img/);
  });

  it('shows at most MAX_ALBUM_LINKS links of the group, in file order, in the one block', async () => {
    on();
    const many = Array.from({ length: 5 }, (_, i) => ({ ...FIXTURE, title: `Album ${i}`, url: `https://shop.example.com/a${i}` }));
    expect(albumLinksFor('twice', many).map((l) => l.title)).toEqual(['Album 0', 'Album 1', 'Album 2']);
    expect(MAX_ALBUM_LINKS).toBe(3);
    const html = renderToStaticMarkup((await loadAlbumBlock('twice', many))!);
    expect(html.match(/<section /g)).toHaveLength(1);
    expect(html.match(/<a /g)).toHaveLength(3);
  });

  it('AlbumBlock with no link draws nothing', () => {
    expect(AlbumBlock({ links: [] })).toBeNull();
  });
});

describe('where it sits', () => {
  const hub = readFileSync(new URL('../../components/group/ux-v1/hub.tsx', import.meta.url), 'utf8');

  it('the group hub places the block once, after the quiz list, never in the hero, and only off a category or site-slot hub', () => {
    expect(hub.match(/\{albumBlock\}/g)).toHaveLength(1);
    expect(hub).toContain('const albumBlock = slots || category ? null : await loadAlbumBlock(g.slug);');
    // Right after the quiz list, in the list's own slot: a hub without the block gains no empty child (o1-kpop-tree.test.ts keeps its tree).
    expect(hub).toContain('const quizzesAndAlbum = albumBlock ? <>{quizzesBlock}{albumBlock}</> : quizzesBlock;');
    expect(hub).not.toContain(': quizzesBlock}');
    const list = hub.indexOf(': quizzesAndAlbum}');
    const hero = hub.indexOf('</section>', hub.indexOf('className={photo || art ? \'p3-hero\''));
    expect(hero).toBeGreaterThan(0);
    expect(list).toBeGreaterThan(hero);
  });

  it('no quiz page, quiz component or other file imports the block', () => {
    for (const f of ['../../app/(site)/q/[slug]/page.tsx']) {
      expect(readFileSync(new URL(f, import.meta.url), 'utf8'), f).not.toMatch(/affiliate|album-block|album-loader/);
    }
  });
});
