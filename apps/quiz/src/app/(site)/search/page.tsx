import Image from 'next/image';
import Link from 'next/link';

import { createServerClient, createPublicReadClient } from '@/lib/supabase/server';
import { UserAvatar } from '@/components/ui/user-avatar';
import { FollowButton } from '@/components/profile/follow-button';
import { TeamTag } from '@/components/ux-v1/team';
import { CIcon } from '@/components/ux-v1/c-icon';
import { getTeamIds } from '@/lib/editorial/accounts';
import { forSite } from '@/lib/site/scope';
import { formatCount } from '@/lib/utils';
import { getLevelInfo } from '@/lib/constants';
import { getTitleForLevel } from '@/lib/level-titles';
import { getSearchGroups } from '@/lib/search/group-search';
import { bestSubline, groupRowLine, groupsToRead, peopleLine, playsLabel, searchView, thumbLabel } from '@/lib/search/search-view';
import { findGroups } from '@/lib/search/group-match';
import { getPlayableSongs } from '@/lib/ux-v1/p3/data';
import { initials, mostPlayed } from '@/lib/ux-v1/p3/model';
import { isNextInternalError } from '@/lib/error-handling';
import { SearchForm } from './search-form';

import '@/styles/kpop/proto-c.css';

import type { Metadata } from 'next';
import type { SearchGroup } from '@/lib/search/group-search';
import type { SearchQuiz } from '@/lib/search/search-view';

interface SearchPageProps {
  searchParams: Promise<{ q?: string }>;
}

export async function generateMetadata({ searchParams }: SearchPageProps): Promise<Metadata> {
  const { q } = await searchParams;
  return {
    title: q ? `Search: ${q}` : 'Search',
    robots: { index: false, follow: true },
  };
}

// UX-1 T1 (prototype C, "Recherche avec surnoms"): the groups come from one shared matcher (lib/search/group-match.ts) over the
// cached group list with its aliases (lib/search/group-search.ts), so "bangtan", "방탄소년단" and "svt" find their group; the
// quizzes are the top 3 of the matched group plus the title matches, drawn as rows. Order: Best match, Groups, Quizzes, People.
const QUIZ_SELECT = 'id, title, slug, play_count, group_id, groups!inner (name, slug, display_color, text_color)';

interface RawQuizRow {
  id: string; title: string; slug: string; play_count: number | null;
  groups: { name: string; slug: string; display_color: string; text_color: string };
}

function toSearchQuiz(r: RawQuizRow): SearchQuiz {
  return {
    id: r.id, title: r.title, slug: r.slug, playCount: r.play_count ?? 0,
    groupSlug: r.groups.slug, groupName: r.groups.name, color: r.groups.display_color, textColor: r.groups.text_color,
  };
}

/** A group's round picture: its photo, else its initials on its colours. */
function GroupAvatar({ g, size = 44 }: { g: SearchGroup; size?: number }): React.ReactElement {
  return (
    <span className="kqc-av" aria-hidden="true" style={g.photo ? undefined : { background: g.color, color: g.textColor }}>
      {g.photo ? <Image src={g.photo} alt="" width={size} height={size} sizes={`${size}px`} /> : initials(g.name)}
    </span>
  );
}

async function playableSongs(slug: string): Promise<number> {
  try {
    return (await getPlayableSongs())[slug] ?? 0;
  } catch (err) {
    if (isNextInternalError(err)) throw err;
    return 0;
  }
}

function PopularGroups({ groups }: { groups: readonly SearchGroup[] }): React.ReactElement {
  return (
    <>
      <p className="kqc-seclab">Popular groups</p>
      <div className="kqc-chips">
        {mostPlayed(groups, 8).map((g) => <Link key={g.slug} className="kqc-chip" href={`/${g.slug}-quiz`}>{g.name}</Link>)}
      </div>
      <Link className="kqc-more" href="/groups" style={{ marginTop: 16 }}>Browse all groups<CIcon name="chev" /></Link>
    </>
  );
}

export default async function SearchPage({ searchParams }: SearchPageProps): Promise<React.ReactElement> {
  const { q } = await searchParams;
  const query = q?.trim() ?? '';
  const allGroups = await getSearchGroups();

  if (query.length < 2) {
    return (
      <div className="kq-c py-6">
        <h1 className="kqc-h1">Search</h1>
        <SearchForm initial="" />
        <PopularGroups groups={allGroups} />
      </div>
    );
  }

  const supabase = await createServerClient();
  const publicDb = createPublicReadClient();
  // ILIKE wildcards and the PostgREST list separators stay out of the title pattern; the parentheses are kept ("f(x)").
  const pattern = `%${query.replace(/[%_,\\]/g, ' ').trim()}%`;
  // Stricter term for the PostgREST .or() string filter (M1.9 people search).
  const orTerm = query.replace(/[^a-zA-Z0-9 _-]/g, '').trim();

  const read = groupsToRead(findGroups(allGroups, query));
  const [qTitle, qGroup, peopleRes] = await Promise.all([
    forSite(supabase.from('quizzes').select(QUIZ_SELECT)).eq('status', 'published').ilike('title', pattern).order('play_count', { ascending: false }).limit(12),
    read.length > 0
      ? forSite(supabase.from('quizzes').select(QUIZ_SELECT)).eq('status', 'published').in('group_id', read.map((g) => g.id)).order('play_count', { ascending: false }).limit(12)
      : Promise.resolve({ data: [] as unknown[] }),
    // M1.9 people search: username OR display_name, banned excluded, index-backed
    // (mig 094 trigram GIN). Cookie-free public read, NANO-cheap, limit 20.
    orTerm.length >= 2
      ? publicDb.from('profiles')
          .select('id, username, display_name, avatar_url, avatar_bg, avatar_text, xp, follower_count')
          .or(`username.ilike.*${orTerm}*,display_name.ilike.*${orTerm}*`)
          .is('banned_at', null)
          .order('follower_count', { ascending: false })
          .limit(20)
      : Promise.resolve({ data: [] as unknown[] }),
  ]);

  const view = searchView(
    allGroups,
    query,
    ((qGroup.data ?? []) as unknown as RawQuizRow[]).map(toSearchQuiz),
    ((qTitle.data ?? []) as unknown as RawQuizRow[]).map(toSearchQuiz),
  );

  interface PersonRow { id: string; username: string; display_name: string | null; avatar_url: string | null; avatar_bg: string; avatar_text: string; xp: number; follower_count: number }
  const people = (peopleRes.data ?? []) as PersonRow[];
  // V12: editorial (team) accounts carry the Team pill, never a fan level or title
  // (SYSTEM.md 5.6). Nobody is one with the v12 flag off or before the accounts exist.
  const teamIds = people.length > 0 ? await getTeamIds() : new Set<string>();

  // "KARA blind test" only when the group has a playable blind test (the one playlist rule, getPlayableSongs).
  const noQuizSongs = view.noQuizYet ? await playableSongs(view.noQuizYet.slug) : 0;
  const bySlug = new Map(allGroups.map((g) => [g.slug, g]));
  const hasGroupAnswer = view.best !== null || view.groups.length > 0;
  const hasResults = hasGroupAnswer || view.quizzes.length > 0 || people.length > 0;
  const dym = view.match.didYouMean;

  return (
    <div className="kq-c py-6">
      <h1 className="kqc-h1">Search</h1>
      <SearchForm initial={query} />

      {!hasResults ? (
        <>
          <p className="kqc-empty-t">No result for &quot;{query}&quot;</p>
          <p className="kqc-lead">Try a group name, like BTS or SEVENTEEN.</p>
          <PopularGroups groups={allGroups} />
        </>
      ) : (
        <>
          {view.best?.viaAlias ? <p className="kqc-hint">Showing <b>{view.best.group.name}</b> for &quot;{query}&quot;</p> : null}
          {dym ? <p className="kqc-dym">Did you mean <Link href={`/search?q=${encodeURIComponent(dym.name)}`}>{dym.name}</Link>?</p> : null}

          {view.best ? (
            <section className="kqc-best" aria-label="Best match" style={view.best.viaAlias ? undefined : { marginTop: 12 }}>
              <div className="kqc-eb">Best match</div>
              <div className="kqc-hd">
                <GroupAvatar g={view.best.group} size={56} />
                <div>
                  <div className="kqc-nm">{view.best.group.name}</div>
                  <div className="kqc-sub">{bestSubline(view.best.group)}</div>
                  {view.best.aka.length > 0 ? (
                    <div className="kqc-sub">Also known as {view.best.aka.map((a, i) => (
                      <span key={a}>{i > 0 ? ', ' : ''}<span style={/\p{Script=Hangul}/u.test(a) ? { whiteSpace: 'nowrap' } : undefined}>{a}</span></span>
                    ))}</div>
                  ) : null}
                </div>
              </div>
              <Link className="kqc-btn kqc-btn-p" href={`/${view.best.group.slug}-quiz`}>Play the {view.best.group.name} quiz<CIcon name="chev" /></Link>
            </section>
          ) : null}

          {view.groups.length > 0 ? (
            <section>
              <p className="kqc-seclab">Groups</p>
              {view.groups.map((g) => (
                <Link key={g.slug} className="kqc-row" href={`/${g.slug}-quiz`}>
                  <GroupAvatar g={g} />
                  <span className="kqc-grow"><span className="kqc-t1">{g.name}</span><span className="kqc-sub">{groupRowLine(g)}</span></span>
                  <CIcon name="chev" className="kqc-chev" />
                </Link>
              ))}
            </section>
          ) : null}

          {view.noQuizYet ? (
            <div className="kqc-empty-card">
              <p className="kqc-empty-t">No {view.noQuizYet.name} quiz yet</p>
              <p className="kqc-lead" style={{ fontSize: 14.5 }}>Be the first fan to make one. It takes a few minutes, and it is free.</p>
              <div className="kqc-stack" style={{ marginTop: 14 }}>
                <Link className="kqc-btn kqc-btn-p h48" href={`/create?group=${view.noQuizYet.slug}`}><CIcon name="plus" />Make the first one</Link>
                {noQuizSongs > 0 ? <Link className="kqc-btn kqc-btn-g" href={`/blindtest/group-${view.noQuizYet.slug}`}><CIcon name="music" />{view.noQuizYet.name} blind test</Link> : null}
              </div>
            </div>
          ) : null}

          {view.quizzes.length > 0 ? (
            <section>
              <p className="kqc-seclab">Quizzes</p>
              <div>
                {view.quizzes.map((qz) => (
                  <Link key={qz.id} className="kqc-qrow" href={`/q/${qz.slug}`}>
                    <span className="kqc-qth" aria-hidden="true" style={{ background: qz.color, color: qz.textColor }}>{thumbLabel(bySlug.get(qz.groupSlug) ?? { name: qz.groupName })}</span>
                    <span className="kqc-grow"><span className="kqc-qt">{qz.title}</span><span className="kqc-sub">{playsLabel(qz.playCount)}</span></span>
                  </Link>
                ))}
              </div>
              {view.seeAll ? (
                <Link className="kqc-more" href={`/${view.seeAll.group.slug}-quiz`}>See all {view.seeAll.count.toLocaleString('en-US')} {view.seeAll.group.name} quizzes<CIcon name="chev" /></Link>
              ) : null}
            </section>
          ) : null}

          {people.length > 0 ? (
            <section>
              <p className="kqc-seclab">People</p>
              {/* Folded (prototype C): a nickname search is for a group first. Open when people are the only answer. */}
              <details className="kqc-fold" open={!hasGroupAnswer && view.quizzes.length === 0}>
                <summary>
                  <CIcon name="user" className="kqc-chev" />
                  <span className="kqc-grow">{peopleLine(people.length, query)}</span>
                  <b className="kqc-show">Show</b><b className="kqc-hide">Hide</b>
                </summary>
                <div className="kqc-fold-body">
                  {people.map((p) => {
                    const level = getLevelInfo(p.xp).level;
                    const title = getTitleForLevel(level).en;
                    const followers = <>{formatCount(p.follower_count)} {p.follower_count === 1 ? 'follower' : 'followers'}</>;
                    if (teamIds.has(p.id)) {
                      return (
                        <div key={p.username} data-team="true"
                          className="flex items-center gap-3 p-3 rounded-xl border border-default">
                          <Link href={`/u/${p.username}`} className="flex items-center gap-3 flex-1 min-w-0 hover:opacity-90 transition-opacity">
                            <UserAvatar username={p.username} avatarUrl={p.avatar_url} bgColor={p.avatar_bg} textColor={p.avatar_text} size={40} />
                            <div className="min-w-0">
                              <p className="text-sm font-semibold text-primary truncate">{p.display_name ?? p.username}<TeamTag /></p>
                              <p className="text-xs text-secondary truncate">{followers}</p>
                            </div>
                          </Link>
                          <FollowButton profileUsername={p.username} />
                        </div>
                      );
                    }
                    return (
                      <div key={p.username}
                        className="flex items-center gap-3 p-3 rounded-xl border border-default">
                        <Link href={`/u/${p.username}`} className="flex items-center gap-3 flex-1 min-w-0 hover:opacity-90 transition-opacity">
                          <UserAvatar username={p.username} avatarUrl={p.avatar_url} bgColor={p.avatar_bg} textColor={p.avatar_text} size={40} />
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-primary truncate">{p.display_name ?? p.username}</p>
                            <p className="text-xs text-secondary truncate">Lv {level} {'·'} {title} {'·'} {formatCount(p.follower_count)} {p.follower_count === 1 ? 'follower' : 'followers'}</p>
                          </div>
                        </Link>
                        <FollowButton profileUsername={p.username} />
                      </div>
                    );
                  })}
                </div>
              </details>
            </section>
          ) : null}
        </>
      )}
    </div>
  );
}
