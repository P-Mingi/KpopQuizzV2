import Link from 'next/link';

import { GroupLogo } from '@/components/ui/group-logo';
import { ScrollRow } from '@/components/ui/scroll-row';
import type { Group } from '@/lib/db/types';

const SEE_ALL: React.CSSProperties = {
  fontSize: 12, fontWeight: 600, color: 'var(--brand)', textDecoration: 'none', whiteSpace: 'nowrap',
};
const HEAD: React.CSSProperties = {
  display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', marginBottom: 14,
};

// §2e - spec display order. SEO PR-I2: the rail now carries every Tier A/B head-term
// hub so the home page links directly to all of them (crawl-path + authority flow).
// The high-impression rookies (cortis 3410i, illit 2347i, babymonster) are surfaced
// near the front - they were the biggest hubs missing from the home rail.
const ORDER = [
  'general-kpop', 'illit', 'cortis', 'stray-kids', 'bts', 'babymonster', 'seventeen',
  'newjeans', 'ateez', 'enhypen', 'twice', 'blackpink', 'aespa', 'ive',
  'lngshot', 'le-sserafim', 'katseye', 'hearts2hearts', 'tuide', 'exo', 'red-velvet',
  'bigbang', 'loona', 'tws', 'txt', 'itzy', 'kickflip',
];

/** §2e + §10f - circle group coins (logo only, no label) in a horizontal scroll rail.
 * SEO: link straight to the group quiz HUB (/<slug>-quiz), not /quizzes?group=<slug>
 * which only canonicals there. This flows the home page's authority directly to the
 * pages that rank for "<group> quiz", tightens the internal-link graph, and lands the
 * user on the dedicated group hub instead of a filtered browse view. */
export function HomeGroupPills({ groups }: { groups: Group[] }): React.ReactElement | null {
  const bySlug = new Map(groups.map((g) => [g.slug, g]));
  const ordered = ORDER.map((s) => bySlug.get(s)).filter((g): g is Group => Boolean(g));
  const pills = ordered.length > 0 ? ordered : groups.filter((g) => g.quiz_count > 0).slice(0, 17);
  if (pills.length === 0) return null;

  return (
    <section className="home-section">
      <div style={HEAD}>
        <p className="sec-label" style={{ marginBottom: 0 }}>Browse by group</p>
        {/* W7b: the pills show the priority hubs; the directory is the surface that
            reaches the rest, so the rail's own "see all" points there. */}
        <Link href="/groups" style={SEE_ALL}>All K-pop groups &rarr;</Link>
      </div>

      <ScrollRow scrollerClassName="home-group-rail" scrollerRole="list" ariaLabel="Browse quizzes by group">
        {pills.map((g) => (
          <Link key={g.slug} href={`/${g.slug}-quiz`} className="home-group-coin" role="listitem" aria-label={`${g.name} quiz`}>
            <GroupLogo
              groupName={g.name}
              logoUrl={g.logo_url}
              displayColor={g.display_color}
              textColor={g.text_color}
              size={60}
            />
          </Link>
        ))}
      </ScrollRow>
    </section>
  );
}
