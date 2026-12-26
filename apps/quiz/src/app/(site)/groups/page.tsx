import Link from 'next/link';

import { getDirectoryGroups, alphaKey } from '@/lib/db/queries/group-directory';
import { compareGroupNames } from '@/lib/groups/sort-key';
import { GroupLogo } from '@/components/ui/group-logo';
import { Breadcrumbs } from '@/components/ui/breadcrumbs';
import { safeFetch } from '@/lib/error-handling';
import { formatCount } from '@/lib/utils';
import { UX_V1 } from '@/lib/ux-v1';
import { GroupsIndexV11 } from '@/components/group/ux-v1/groups-index';
import { DEFAULT_OG_IMAGE } from '@/lib/seo/og';
import { groupsIndexMeta } from '@/lib/seo/index-pages-meta';
import { getGroupsDirectoryIndex } from '@/lib/ux-v1/p3/data';

// Imported here, not added to the UX sheet: every page links that one sheet, and this A to Z belongs to this page (CR-015).
import '@/styles/kpop/groups-az.css';
// UX-1 T5: the values of prototype C for the "Find a group" field, the chips and Most played (every rule under .kq-c).
import '@/styles/kpop/proto-c.css';

import type { Metadata } from 'next';
import type { DirectoryGroup } from '@/lib/db/queries/group-directory';

// COUTS-1: 3 hours (10 minutes in fact before, because of the caches underneath). A quiz published or removed refreshes it at once ('groups', 'quizzes').
export const revalidate = 10800;

// The root layout already appends " | KpopQuiz", so the suffix must NOT be repeated
// here (it renders doubled otherwise, and check:metadata-dupes catches it).
// Audit 04 P1-3: "K-pop Groups A to Z: N Groups with Quizzes". N is the row count of the directory read below, the number the
// page intro prints, so the title, the description and the body agree.
// UX-1 T5 (rulebook 4.2, one counter): with UX v11 the page intro counts the groups with a quiz without the General K-pop
// category (lib/ux-v1/p3/data.ts), so the title reads that same number; the legacy page keeps its own row count.
async function titleCount(): Promise<number | null> {
  if (UX_V1) {
    const n = await safeFetch(getGroupsDirectoryIndex().then((i) => i.directory.withQuizzes), 0, '[groups-directory] metadata count');
    return n > 0 ? n : null;
  }
  const rows = await safeFetch(getDirectoryGroups(), [] as DirectoryGroup[], '[groups-directory] metadata count');
  return rows.length > 0 ? rows.length : null;
}

export async function generateMetadata(): Promise<Metadata> {
  const { title, description } = groupsIndexMeta(await titleCount());
  return {
    title,
    description,
    alternates: { canonical: '/groups' },
    openGraph: {
      title: `${title} | KpopQuiz`,
      description: 'Browse every K-pop group with quizzes, A to Z.',
      url: 'https://kpopquiz.org/groups',
      siteName: 'KpopQuiz',
      type: 'website',
      images: [DEFAULT_OG_IMAGE],
    },
  };
}

const GENERATION_ORDER = ['1st Gen', '2nd Gen', '3rd Gen', '4th Gen', '5th Gen'];

/** A recorded generation, or null. Never guessed from a debut date or a neighbour. */
function knownGeneration(g: string | null | undefined): string | null {
  const v = (g ?? '').trim();
  return v && GENERATION_ORDER.includes(v) ? v : null;
}

function GroupRow({ row }: { row: DirectoryGroup }): React.ReactElement {
  const { group, quizzes } = row;
  const gen = knownGeneration(group.generation);
  return (
    <li className="gdir-item">
      <Link href={`/${group.slug}-quiz`} className="gdir-card">
        <GroupLogo
          groupName={group.name}
          displayColor={group.display_color}
          textColor={group.text_color}
          size={40}
        />
        <span className="gdir-text">
          <span className="gdir-name">{group.name}</span>
          <span className="gdir-meta">
            {quizzes} {quizzes === 1 ? 'quiz' : 'quizzes'}
            {group.total_plays > 0 && <> · {formatCount(group.total_plays)} plays</>}
          </span>
        </span>
        {/* Shown only when the generation is actually recorded. A group with no
            generation shows no tag rather than a guessed or filler one. */}
        {gen && <span className="gdir-gen">{gen}</span>}
      </Link>
    </li>
  );
}

export default async function GroupsDirectoryPage(): Promise<React.ReactElement> {
  // UX v11 (NEXT_PUBLIC_UX_V1, default off): same metadata, H1, intro and
  // BreadcrumbList; every group of this list plus the groups without a quiz yet,
  // read fail-closed. Flag off renders exactly the page below.
  if (UX_V1) return GroupsIndexV11();

  const rows = await safeFetch(
    getDirectoryGroups(),
    [] as DirectoryGroup[],
    '[groups-directory] getDirectoryGroups',
  );

  // A to Z. Letters with no group simply do not appear.
  const letters = new Map<string, DirectoryGroup[]>();
  // UX-1 IA12: the letter and the order inside it read the name without its punctuation.
  for (const row of [...rows].sort((a, b) => compareGroupNames(a.group.name, b.group.name))) {
    const k = alphaKey(row.group.name);
    letters.set(k, [...(letters.get(k) ?? []), row]);
  }
  const letterKeys = [...letters.keys()].sort((a, b) =>
    a === '#' ? 1 : b === '#' ? -1 : a.localeCompare(b),
  );

  // Generation counts for the summary line. Counts only, because every group is
  // already linked once in the A-Z list and linking all 37 a second time would
  // double the page without adding a single new destination.
  const genCounts = GENERATION_ORDER
    .map(g => ({ gen: g, n: rows.filter(r => knownGeneration(r.group.generation) === g).length }))
    .filter(x => x.n > 0);
  const noGen = rows.filter(r => !knownGeneration(r.group.generation)).length;

  return (
    <div className="gdir">
      <Breadcrumbs items={[{ label: 'Home', href: '/' }, { label: 'All groups' }]} />

      <header className="gdir-head">
        <h1 className="gdir-title">All K-pop groups</h1>
        <p className="gdir-intro">
          Every group with at least one quiz on KpopQuiz. {rows.length} groups, A to Z, each
          with its number of quizzes and its generation where we have one recorded.
        </p>
        {genCounts.length > 0 && (
          <p className="gdir-genline">
            {genCounts.map(x => `${x.n} ${x.gen}`).join(' · ')}
            {noGen > 0 && ` · ${noGen} with no generation recorded`}
          </p>
        )}
      </header>

      {rows.length === 0 ? (
        // Fail-soft: say the list could not load rather than render an empty page that
        // reads as "this site has no groups".
        <p className="gdir-empty">The group list could not be loaded right now.</p>
      ) : (
        <>
          <nav className="gdir-jump" aria-label="Jump to letter">
            {letterKeys.map(l => (
              <a key={l} href={`#letter-${l === '#' ? 'other' : l}`} className="gdir-jump-link">
                {l}
              </a>
            ))}
          </nav>

          {letterKeys.map(l => (
            <section key={l} className="gdir-letter-block" aria-labelledby={`letter-${l === '#' ? 'other' : l}`}>
              <h2 id={`letter-${l === '#' ? 'other' : l}`} className="gdir-letter">{l}</h2>
              <ul className="gdir-grid">
                {letters.get(l)!.map(row => <GroupRow key={row.group.id} row={row} />)}
              </ul>
            </section>
          ))}
        </>
      )}
    </div>
  );
}
