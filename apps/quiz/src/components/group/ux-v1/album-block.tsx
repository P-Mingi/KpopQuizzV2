// ADS-READY-1, part C: the "Get the album" block of a group page of kpopquiz.org. A server component with no client code and no stylesheet import: its rules
// travel with it in one inline style tag. Placed once, under the quiz list of components/group/ux-v1/hub.tsx, never in the hero, never in a quiz. It adds no
// heading, no JSON-LD and no metadata. Every link is rel="sponsored nofollow noopener" target="_blank" with the disclosure sentence beside it.
import { AFFILIATE_DISCLOSURE, AFFILIATE_REL } from '@/lib/affiliate/affiliate';

import type { AlbumLink } from '@/lib/affiliate/album-links';

const CSS = `
.ads-album { display: flex; flex-direction: column; gap: 10px; margin-top: 28px; padding: 18px 22px; border: 1px solid var(--ux-line); border-radius: 22px; background: var(--ux-raised); color: var(--ux-ink); }
.ads-album-label { font-size: 15px; line-height: 1.3; font-weight: 800; }
.ads-album-row { display: flex; flex-wrap: wrap; align-items: baseline; gap: 4px 12px; }
.ads-album-link { font-size: 15px; font-weight: 700; color: var(--ux-ink); text-decoration: underline; }
.ads-album-note { font-size: 13px; line-height: 1.4; color: var(--ux-muted); }
`;

export function AlbumBlock({ links }: { links: readonly AlbumLink[] }): React.ReactElement | null {
  if (links.length === 0) return null;
  return (
    <section className="ads-album" aria-label="Get the album">
      <style dangerouslySetInnerHTML={{ __html: CSS }} />
      <p className="ads-album-label">Get the album</p>
      {links.map((l) => (
        <div key={l.url} className="ads-album-row">
          <a className="ads-album-link" href={l.url} rel={AFFILIATE_REL} target="_blank">{l.title} on {l.shop}</a>
          <span className="ads-album-note">{AFFILIATE_DISCLOSURE}</span>
        </div>
      ))}
    </section>
  );
}
