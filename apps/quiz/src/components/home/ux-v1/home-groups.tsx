import Image from 'next/image';
import Link from 'next/link';

import { Icon } from '@/components/ux-v1/icon';
import { withBasePath } from '@/lib/site/base-path';

import { GroupPick } from './islands';

import type { RailGroup } from '@/lib/ux-v1/p1/home-data';

/** Photos in the phone rail (the 8 first groups); the others are in the folded grid. */
export const RAIL_COUNT = 8;
/** Photos on desktop: the 12 first groups; the others are chips. */
export const PHOTO_COUNT = 12;

const countLabel = (g: RailGroup): string => (g.isNew ? 'New quiz' : `${g.quizzes} ${g.quizzes === 1 ? 'quiz' : 'quizzes'}`);

function Avatar({ g, size }: { g: RailGroup; size: number }): React.ReactElement {
  return (
    <span className={`kqh-av${g.photo ? '' : ' is-ini'}`} aria-hidden="true">
      {g.photo ? <Image src={g.photo} alt="" width={size} height={size} className="kqh-av-img" /> : g.initials}
      <i className="kqh-ck"><Icon name="check" /></i>
    </span>
  );
}

/**
 * Pick your group (UX-2 section E, mockup 4.4 E). Every group is one real link to its hub, once, in the served HTML. On a phone the 8 first are a rail of
 * photos and the others a grid inside a closed <details> (a native fold: the links stay in the HTML, rule 3.4 of the kpopquiz-seo skill); on desktop the
 * same links are 12 photos and then chips. The field above them is a plain GET form to /search (nicknames and hangul, UX-1 T1), no script needed.
 * The tap on a group is remembered on this device (island GroupPick, lib/home/group-memory.ts); the saved ring is CSS on html[data-kq-group].
 */
export function HomeGroups({ groups, visibleGroups }: { groups: RailGroup[]; visibleGroups: number }): React.ReactElement | null {
  if (groups.length === 0) return null;
  const rail = groups.slice(0, RAIL_COUNT);
  const more = groups.slice(RAIL_COUNT);
  const morePhotos = more.slice(0, PHOTO_COUNT - RAIL_COUNT);
  const moreChips = more.slice(PHOTO_COUNT - RAIL_COUNT);
  const item = (g: RailGroup, cls: string, size: number, withCount: boolean): React.ReactElement => (
    <Link key={g.slug} href={`/${g.slug}-quiz`} className={cls} data-kq-gslug={g.slug} data-kq-gname={g.name} prefetch={false}>
      <Avatar g={g} size={size} />
      <b className="kqh-gn">{g.name}</b>
      {withCount ? <small className={`kqh-gc ux-num${g.isNew ? ' is-new' : ''}`}>{countLabel(g)}</small> : null}
    </Link>
  );
  return (
    <section className="ux-sec ux-sec-lg kqh-groups" aria-labelledby="p1-groups-h">
      <div className="kqh-gh">
        <h2 id="p1-groups-h"><Icon name="users" className="ux-si" />Pick your group</h2>
        <form className="kqh-gsearch" action={withBasePath('/search')} role="search">
          <Icon name="search" />
          <input type="search" name="q" aria-label="Search for a group" placeholder="Try BTS, Bangtan, 방탄, SVT..." autoComplete="off" spellCheck={false} />
        </form>
        <Link className="kqh-gall" href="/groups">{visibleGroups > 0 ? `All ${visibleGroups} groups` : 'All groups'}</Link>
      </div>
      <div className="kqh-gwrap">
        <div className="kqh-grail">{rail.map((g) => item(g, 'kqh-gi', 80, true))}</div>
        {more.length > 0 ? (
          <details className="kqh-more">
            <summary><span className="kqh-lbl-c">Show {more.length} more groups</span><span className="kqh-lbl-o">Show fewer</span><Icon name="right" /></summary>
            <div className="kqh-mwrap">
              <div className="kqh-ma">{morePhotos.map((g) => item(g, 'kqh-gi kqh-gm', 80, true))}</div>
              <div className="kqh-mb">{moreChips.map((g) => item(g, 'kqh-gm kqh-chip-g', 56, false))}</div>
            </div>
          </details>
        ) : null}
      </div>
      <GroupPick groups={groups.map((g) => ({ slug: g.slug, name: g.name }))} />
    </section>
  );
}
