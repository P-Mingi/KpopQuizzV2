import Image from 'next/image';
import { hubTopSlug } from '@/lib/quiz/mini-quiz';
import Link from 'next/link';
import { isKoreanCourseOn } from '@/lib/learn/korean/flag';

import { UxAvatar } from '@/components/ux-v1/avatar';
import { UxButton, UxLink } from '@/components/ux-v1/button';
import { Icon } from '@/components/ux-v1/icon';
import { UxPage } from '@/components/ux-v1/page';
import { UxRow } from '@/components/ux-v1/panel';
import { PersonName } from '@/components/ux-v1/person-name';
import { SectionHeader } from '@/components/ux-v1/section-header';
import { buildGroupFaqs, generateDefaultIntro } from '@/app/(site)/[slug]/group-quiz-page';
import { getGroupArticleLinks } from '@/lib/articles/group-links';
import { getLevelInfo } from '@/lib/constants';
import { formatContentMonth, getGroupContentDate } from '@/lib/db/queries/group-freshness';
import {
  getGroupActiveComeback,
  getGroupBlindtestInfo,
  getGroupFanKnowledge,
  getGroupMvPulse,
  getGroupNameAllGame,
  getGroupWarRank,
} from '@/lib/db/queries/group-hub';
import { getQuizzesByGroup } from '@/lib/db/queries/quizzes';
import { getRelatedQuizzes } from '@/lib/db/queries/related-quizzes';
import { hasTriviaPage } from '@/lib/db/queries/trivia';
import { flagshipSlug, hubPlus, hubPlusAnswer } from '@/lib/hubs/hub-plus';
import { GENERAL_THEMES } from '@/lib/hubs/general-themes';
import { themeCounts, topicList } from '@/lib/hubs/theme-view';
import { monthYear, pooledScore, rankByMeasuredScore } from '@/lib/hubs/hub-scores';
import { getTitleForLevel } from '@/lib/level-titles';
import { loadCardsGroup } from '@/lib/cards-bridge/group';
import { playRowFormats } from '@/lib/groups/play-formats';
import { groupCardsDoor } from '@/lib/groups/play-formats-server';
import { loadAlbumBlock } from '@/lib/affiliate/album-loader';
import { loadKpopdleGroup } from '@/lib/passerelles/group-line';
import { getPulseGroupLink } from '@/lib/pulse/group-link';
import { joinSiteUrl } from '@/lib/site/base-path';
import { RELATED_GROUPS } from '@/lib/related-groups';
import { buildAnswerChunks, buildAnswerFirst, sourcedDebutYear } from '@/lib/seo/answer-first';
import { cardAnchorOf, cardAnchorTitle } from '@/lib/seo/card-title';
import { gamesSectionProps } from '@/lib/seo/games-lead';
import { activeHubEvents } from '@/lib/seo/hub-events';
import { groupNameWithFormer } from '@/lib/groups/renamed';
import { buildHubIntro, introLinksWhichMember } from '@/lib/seo/hub-intro';
import { SONGS_SECTION_ID, songsSection } from '@/lib/seo/hub-songs';
import { musicGroupEntity } from '@/lib/seo/wikidata';
import { atLeast } from '@/lib/stats/site-stats';
import { getSourcedTrivia } from '@/lib/trivia/sourced/store';
import { getWmaGroupSlugs } from '@/lib/personality/data';
import { whichMemberPath } from '@/lib/personality/view';
import { generationShort, groupGeneration } from '@/lib/generations/generations';
import { groupPhotoUrl } from '@/lib/ux-v1/a0/group-photos';
import { typeArt } from '@/lib/ux-v1/a0/home-art';
import { QUIZ_TYPE_ICON } from '@/lib/ux-v1/a0/icons';
import { IS_KPOP } from '@/lib/site/genre';
import { getGroupCommentsWithTeam, getGroupsIndex, getHubQuizzes, getPlayableSongs } from '@/lib/ux-v1/p3/data';
import { getHubGrowth } from '@/lib/ux-v1/p3/growth-data';
import { mergeHubFaqs } from '@/lib/ux-v1/p3/faq';
import { READ_FAILED, failClosed, failedReads, read, readAll } from '@/lib/ux-v1/p3/reads';
import { verseSpaceOpen } from '@/lib/ux-v1/p3/verse';
import {
  categoryTexts,
  commentLine,
  coarseAge,
  hubCommunityDoor,
  hubEyebrow,
  hubFacts,
  isCategoryGroup,
  knowSubject,
  quizzesLabel,
  realFandomName,
} from '@/lib/ux-v1/p3/model';
import { isUxV12 } from '@/lib/ux-v12';
import { jsonLdScript } from '@/lib/verse/jsonld';

import { GenerationAnswer } from '../generation-answer';
import { GroupAvatar } from './group-avatar';
import { HubGrowth } from './hub-growth';
import { CommunityHubBlocks } from '@/components/community/cm/entry/hub-blocks';
import { communityOn } from '@/lib/community/flags';
import { SITE_ID } from '@/lib/site/registry';

import { HubPlusFacts, HubPlusTop } from './hub-plus';
import { HubNotifyLoader, HubQuizzesLoader } from './loader';
import { MemberTiles } from './member-tiles';
import { PlayRow } from './play-row';
import { ThemeTopics } from './theme-topics';

import type { Group } from '@/lib/db/types';

import type { HubSlots } from './hub-slots';

type GroupRow = Group & { inception_date?: string | null; record_label?: string | null };

/** The origin of the kpop site: what the JSON-LD of today's hub prints. A site that passes slots passes its own. */
const KPOP_ORIGIN = 'https://kpopquiz.org';

const PHOTO_SIZES = '(max-width: 760px) calc(100vw - 40px), (max-width: 1100px) 50vw, 520px';

/**
 * The v11 group hub, /<slug>-quiz (prototype #hub, DESIGN-SPEC 16.7 group hub +
 * 17.3, 15.1 where 16/17 point). Server component: the route stays ISR and
 * everything a crawler reads is in the HTML.
 *
 * SEO lock (brief + 16.10): metadata (shared generateGroupQuizMetadata), the H1
 * text, the intro, the answer-first block, the FAQ questions and answers, and the
 * BreadcrumbList / FAQPage / CollectionPage / ItemList JSON-LD are today's, built
 * by today's functions from today's reads. Every <a href> of today's hub is here
 * too (quizzes, trivia, blindtest, related groups and their top quizzes, articles,
 * top fans, the Verse space, create, the war link). Counts shown in the new UI
 * come from published quizzes (getHubQuizzes), never groups.quiz_count.
 *
 * `slots` (rule 18): the optional slots another site fills from its own page (the
 * anime series hub: its header facts, title card, spoiler shield, quizzes grouped by
 * arc, characters, openings, FAQ). Without it every line below is today's kpop hub:
 * the kpop-only reads are skipped only when slots are given, and each slot replaces
 * or adds exactly one node at a place that keeps the kpop tree (and its useId values)
 * as it was.
 *
 * Exception, SEO Mission 2 part B (owner, 2026-10-14): a strengthened hub listed in
 * lib/hubs/hub-plus.ts (BTS) has its own H1 and subtitle, an answer block as its lead, the
 * extra sections of ./hub-plus.tsx, one quiz count everywhere (the published one, FAQ and
 * JSON-LD included) and a MusicGroup `about` in its CollectionPage. Every other hub renders
 * exactly as described above.
 */
export async function GroupHubV11({ group, slots }: { group: Group; slots?: HubSlots }): Promise<React.ReactElement> {
  const g = group as GroupRow;
  const relatedSlugs = RELATED_GROUPS[g.slug] ?? [];
  const origin = slots?.origin ?? KPOP_ORIGIN;

  // Every read goes through reads.ts: a read that failed or timed out is tried once
  // more, and if it still fails the hub is served without that block with a 60 s
  // revalidate (never a 500, never cached for an hour as the truth).
  const r = {
    // Today's reads (same functions, same args): they feed the locked SEO parts.
    initialQuizzes: () => read(getQuizzesByGroup(g.id, 'popular', 0, 10, 'hub'), '[group-hub v11] getQuizzesByGroup'),
    newestQuizzes: () => read(getQuizzesByGroup(g.id, 'newest', 0, 5, 'hub'), '[group-hub v11] getNewestByGroup'),
    relatedQuizzes: () => read(getRelatedQuizzes(relatedSlugs, 'hub'), '[group-hub v11] getRelatedQuizzes'),
    triviaAvailable: () => read(slots ? Promise.resolve(slots.triviaAvailable) : hasTriviaPage(g.id, g.slug), '[group-hub v11] hasTriviaPage'),
    nameAllGame: () => read(slots ? Promise.resolve(null) : getGroupNameAllGame(g.id, g.slug), '[group-hub v11] getGroupNameAllGame'),
    blindtest: () => read(slots ? Promise.resolve({ qualifies: false, songs: 0 }) : getGroupBlindtestInfo(g.id), '[group-hub v11] getGroupBlindtestInfo'),
    warRank: () => read(slots ? Promise.resolve(null) : getGroupWarRank(g.slug), '[group-hub v11] getGroupWarRank'),
    fanKnowledge: () => read(getGroupFanKnowledge(g.id, g.slug), '[group-hub v11] getGroupFanKnowledge'),
    comeback: () => read(slots ? Promise.resolve(null) : getGroupActiveComeback(g.id), '[group-hub v11] getGroupActiveComeback'),
    mvPulse: () => read(slots ? Promise.resolve(null) : getGroupMvPulse(g.id), '[group-hub v11] getGroupMvPulse'),
    contentDate: () => read(getGroupContentDate(g.id, 'hub'), '[group-hub v11] getGroupContentDate'),
    // v11 reads (lib/ux-v1/p3/data.ts).
    quizzes: () => read(getHubQuizzes(g.id, 'hub'), '[group-hub v11] getHubQuizzes'),
    index: () => read(slots ? Promise.resolve([]) : getGroupsIndex('hub'), '[group-hub v11] getGroupsIndex'),
    playable: () => read(slots ? Promise.resolve({} as Record<string, number>) : getPlayableSongs(), '[group-hub v11] getPlayableSongs'),
    comments: () => read(getGroupCommentsWithTeam(g.id), '[group-hub v11] getGroupComments'),
    // SEO-2B, A4-04 (check S2B-G6): the SEVENTEEN opening ends on its A4 draft's "Find out which SEVENTEEN member you are" when that page is
    // served; read only for such a hub with no curated seo_intro (getWmaGroupSlugs never throws: an empty list keeps the other closer).
    wmaSlugs: () => read(!slots && !g.seo_intro && introLinksWhichMember(g.slug) ? getWmaGroupSlugs() : Promise.resolve([] as string[]), '[group-hub v11] getWmaGroupSlugs'),
  };
  // SEO-2 T-02: the launch blocks (the Kpopdle card, the Cards block) start with the hub reads and are awaited together with them, instead of one after the other behind them.
  // Neither is a health read: a card that is down is no card, never a lost page (the loaders catch their own errors). The Kpopdle line needs the member count the hub reads
  // (name-all game): it is given as a promise, settled below, and awaited only after the card's own pool read.
  const promos = slots || isCategoryGroup(g.slug) ? null : (() => {
    let settle: (n: number | null) => void = () => undefined;
    const roster = new Promise<number | null>((resolve) => { settle = resolve; });
    return { settle, kpopdle: loadKpopdleGroup(g, roster), cards: loadCardsGroup(g) };
  })();
  const got = await readAll(r).catch((err: unknown) => { promos?.settle(null); throw err; });
  await failClosed(`/${g.slug}-quiz`, failedReads(got));
  // A read that still failed after its retry: the block is left out (the fallbacks
  // below), and failClosed() has set the 60 s revalidate.
  const ok = <T,>(v: T | typeof READ_FAILED, fallback: T): T => (v === READ_FAILED ? fallback : v);
  const initialQuizzes = ok(got.initialQuizzes, []);
  const newestQuizzes = ok(got.newestQuizzes, []);
  const relatedQuizzes = ok(got.relatedQuizzes, []);
  const triviaAvailable = ok(got.triviaAvailable, false);
  // General K-pop is a category, not a group (owner, 2026-10-06): no members, no
  // group texts. The six name-all games once filed under it now belong to their groups.
  const category = isCategoryGroup(g.slug);
  const nameAllGame = category ? null : ok(got.nameAllGame, null);
  const blindtest = ok(got.blindtest, { qualifies: false, songs: 0 });
  const warRank = ok(got.warRank, null);
  const fanKnowledge = ok(got.fanKnowledge, { masteredCount: 0, avgAccuracy: null, trackedPlays: 0, topFans: [] });
  const comeback = ok(got.comeback, null);
  const mvPulse = ok(got.mvPulse, null);
  const contentDate = ok(got.contentDate, null);
  const quizzes = ok(got.quizzes, []);
  const index = ok(got.index, []);
  const playable = ok(got.playable, {} as Record<string, number>);
  const comments = ok(got.comments, []);

  const memberCount = nameAllGame?.count ?? null;
  promos?.settle(memberCount);
  // P5 (CR-025), link 3: the Kpopdle card of the group (kpopquiz.org only, NET_KPOPDLE_GROUP, off by default). Not a health read: a Kpopdle that is down hides the card, never costs the page.
  const kpopdleCard = promos ? await promos.kpopdle : null;
  // Bunnyverse Cards (lane B, NET_CARDS_BRIDGES, off by default): "<group> cards". Null while off: the tree below is today's.
  const cardsCard = promos ? await promos.cards : null;
  // ADS-READY-1 part C (NET_AFFILIATE, off, and an empty data file): the "Get the album" block, under the quiz list. Null while off: the tree below is today's.
  const albumBlock = slots || category ? null : await loadAlbumBlock(g.slug);
  // PU-1: kpopquiz.org only, and only when the latest monthly Pulse has this group. Null = the tree below is today's.
  const pulseLink = slots || category ? null : await getPulseGroupLink(g.slug, g.name);
  // The full published list (read fail-closed): its length is the real count.
  const published = quizzes.length;
  // SEO phase 1 (PR 15): the category hub links its 10 theme pages, each with its count of listed quizzes.
  const topicCounts = category ? themeCounts(new Set(quizzes.map((q) => q.slug))) : null;
  const topics = topicCounts ? GENERAL_THEMES.filter((t) => (topicCounts.get(t.slug) ?? 0) > 0) : [];
  const cat = category ? categoryTexts(g.name, published, { count: topics.length, list: topicList(topics) }) : null;
  const songs = playable[g.slug] ?? 0;
  // SEO Mission 2 part B: a strengthened hub (lib/hubs/hub-plus.ts; BTS today). Null for every
  // other hub, which renders exactly as before. On a strengthened hub one count is used
  // everywhere on the page (rulebook 4.2): the published quizzes read here, not the
  // groups.quiz_count counter, and the playable songs, not the blindtest info read.
  const plus = category || slots ? null : hubPlus(g.slug);
  // SEO-2 S5 (rulebook 4.2, one number per page): every hub, not only the strengthened ones, counts what the page lists (the published quizzes read above), never the groups.quiz_count
  // counter: the facts line, the visible FAQ answer, the FAQPage text and the numberOfItems of the CollectionPage then read one value.
  const gc: GroupRow = { ...g, quiz_count: published };
  const asOf = new Date().toISOString();
  const scored = plus ? rankByMeasuredScore(quizzes) : null;
  const pooled = plus ? pooledScore(quizzes) : null;
  // SEO-2B, A4-04 (rulebook 1.4, 5.4): a group hub with no curated seo_intro opens with its own paragraph (lib/seo/hub-intro.ts): what the act is,
  // in a sentence its Wikipedia article and its Wikidata item agree on, with both linked; what its published quizzes cover; where to start.
  // Read only when the published list was read (a failed read keeps today's default sentence on the counter).
  const hubIntro = slots || cat || plus || g.seo_intro || got.quizzes === READ_FAILED
    ? null
    : buildHubIntro({
      slug: g.slug, name: g.name, actName: groupNameWithFormer(g.slug, g.name), quizzes, blindtest: songs > 0 || blindtest.qualifies, sourcedTrivia: triviaAvailable && getSourcedTrivia(g.slug) !== null,
      whichMember: ok(got.wmaSlugs, []).includes(g.slug) ? whichMemberPath(g.slug) : null, asOfMonth: monthYear(asOf),
    });
  const intro = slots
    ? slots.intro
    : cat
    ? cat.intro
    : plus && pooled
      ? hubPlusAnswer({ name: g.name, scope: plus.scope, published, pooledAvg: pooled.avg, attempts: pooled.attempts, songs, asOfMonth: monthYear(asOf) })
      // SEO-2 R1-G3 (rule 4.2): the default intro of a hub with no curated one counts the published list too (gc), like the lead and the FAQ; only a failed read keeps the counter.
      : g.seo_intro || hubIntro?.text || generateDefaultIntro(got.quizzes === READ_FAILED ? g : gc);
  // The sources of the opening sentence, linked right after it (rulebook 3.8); none for a curated or default intro.
  const introSources = slots ? slots.introSources ?? [] : hubIntro && intro === hubIntro.text ? hubIntro.sources : [];
  // SEO-2B, A4-04 (check S2B-G6): a page the opening names (SEVENTEEN's Which member page) is linked on its words; the text stays the same.
  const introLink = hubIntro && intro === hubIntro.text ? hubIntro.link ?? null : null;
  const introNode = introLink && intro.includes(introLink.anchor)
    ? <>{intro.slice(0, intro.indexOf(introLink.anchor))}<Link href={introLink.href} prefetch={false}>{introLink.anchor}</Link>{intro.slice(intro.indexOf(introLink.anchor) + introLink.anchor.length)}</>
    : intro;
  // SEO-2B, A6-06: the dated, sourced lines of the year-end shows the group is announced for (lib/seo/hub-events.ts), until each show's day.
  const events = slots || cat ? [] : activeHubEvents(g.slug, new Date());
  const hasQuizzes = published > 0;
  const isEmptyGroup = !hasQuizzes;
  // KQ-FIX-1 P4: the top quiz is the most played one of 7 or more questions, else the most played one (lib/quiz/mini-quiz.ts).
  const mostPlayedSlug = hubTopSlug(initialQuizzes) ?? quizzes[0]?.slug ?? null;
  const topSlug = plus ? flagshipSlug(plus, new Set(quizzes.map((q) => q.slug)), mostPlayedSlug) : mostPlayedSlug;
  const photo = groupPhotoUrl(g.slug);
  const fandom = realFandomName(g.fandom_name);

  // The generation from the generation file, the field the generations hub reads (SEO
  // Mission 2, part C; owner, 2026-10-15). A group the file does not cover keeps
  // groups.generation; a group it covers without a label (a solo artist) shows none.
  const genRec = category ? null : groupGeneration(g.slug);
  const genShort = genRec ? (genRec.label ? generationShort(genRec.label) : null) : (g.generation ?? null);
  // No label until it is sourced (see lib/seo/answer-first.ts; owner, 2026-10-14).
  const eyebrow = slots ? slots.eyebrow : hubEyebrow({ fandom: g.fandom_name, generation: genShort, label: null, quizzes: published });
  // SEO-2B, check S2B-ADV-01 (A4-06, rulebook 5.4): the facts strip states the debut year only where Wikidata and the generations file agree, as the About answer and the FAQ do.
  const facts = hubFacts({ members: memberCount, debutYear: sourcedDebutYear(g), quizzes: published, songs });

  // Today's locked texts, from today's builders.
  // The category hub has its own lead and FAQ (the same array feeds the FAQPage JSON-LD).
  const groupFaqs = slots ? slots.faqs : cat ? cat.faqs : buildGroupFaqs(gc, memberCount, blindtest.qualifies);
  const answerFacts = { memberCount, songCount: plus ? songs : blindtest.songs, quizzesRead: got.quizzes !== READ_FAILED };
  const chunks = cat || slots ? [] : buildAnswerChunks(gc, answerFacts);
  const answerLead = cat ? cat.about : chunks.length > 0 ? buildAnswerFirst(gc, answerFacts) : '';
  // The generation answer shows its sources as links (the chunk text stays the plain version).
  const genQuestion = `What generation is ${g.name}?`;
  const faqChunks = chunks.map((c) => (c.question === genQuestion && genRec?.label ? { ...c, a: <GenerationAnswer name={g.name} label={genRec.label} /> } : c));
  const faqItems = mergeHubFaqs(groupFaqs.length >= 2 ? groupFaqs : [], faqChunks);
  const updated = formatContentMonth(contentDate);
  // A page with its own dated text (slots.published) gives that day, the one it shows; every other hub the day of its newest quiz.
  const modified = slots?.published ?? contentDate?.slice(0, 10);
  // Articles are a kpop feature: a site that passes slots has none (the links are kpop articles).
  const articles = slots ? [] : getGroupArticleLinks(g.slug);

  // G2 play surfaces (ItemList JSON-LD), unchanged.
  const playSurfaces: Array<{ name: string; url: string }> = [
    { name: `${g.name} quizzes`, url: `${origin}/${g.slug}-quiz` },
  ];
  if (slots?.blindtest) playSurfaces.push({ name: `${g.name} blind test`, url: `${origin}${slots.blindtest.href}` });
  else if (blindtest.qualifies) playSurfaces.push({ name: `${g.name} blind test`, url: `${origin}/blindtest/group-${g.slug}` });

  // Fans also play: the related groups of today's hub, with their real counts and
  // today's top quiz of each (both links kept).
  const bySlug = new Map(index.map((x) => [x.slug, x]));
  const fans: Array<{ slug: string; name: string; photo: string | null; quizzes: number; top: (typeof relatedQuizzes)[number] | null; art?: React.ReactNode }> = relatedSlugs
    .map((slug) => {
      const x = bySlug.get(slug);
      if (!x) return null;
      const top = relatedQuizzes.find((q) => q.group_slug === slug) ?? null;
      return { ...x, top };
    })
    .filter((x): x is NonNullable<typeof x> => x !== null);
  // A site with its own related list (slots.related) shows it in the same rows, its title card in place of the avatar.
  for (const rel of slots?.related ?? []) fans.push({ slug: rel.slug, name: rel.name, photo: null, quizzes: rel.quizzes, top: null, art: rel.art });

  // SEO-3 U7 (today's hub): the 5 newest quizzes with their dates, a crawlable
  // freshness signal, shown only when they differ from the popular top 10.
  const popularSlugs = new Set(initialQuizzes.map((q) => q.slug));
  // A strengthened hub shows its newest quizzes in the main column (HubPlusTop), not here.
  const newestDistinct = plus ? [] : newestQuizzes.filter((q) => !popularSlugs.has(q.slug)).slice(0, 5);

  const fk = fanKnowledge;
  const showMastered = fk.masteredCount >= 3;
  // A strengthened hub states how fans score in its own section (quiz points, pooled); the
  // blind test accuracy here is another measure, so it is not printed beside it as a second average.
  const showAccuracy = fk.avgAccuracy != null && !plus;
  const showFans = fk.topFans.length >= 3;
  const masteredNoun = fandom ? `${fandom}s` : 'fans';
  const showBlindtest = slots ? Boolean(slots.blindtest) : songs > 0 || blindtest.qualifies;

  // UX-1 Q9 (prototype C, "Play BTS"): a row of tiles right after the answer block, one per format the group has (lib/groups/play-formats.ts),
  // built from the reads of the "Ways to play" section (getHubGrowth, read here once and handed to HubGrowth) and of the Cards block. Its
  // blind test tile replaces the ghost "Blindtest" button. A kpop group hub with quizzes under V12 only (the prototype's case): the category
  // hub, an empty hub, a site that passes slots and the v11-only page keep the hero they had, node for node.
  const growth = isUxV12() && !slots && !category && hasQuizzes ? await getHubGrowth(g, published, songs) : null;
  const playTiles = growth ? playRowFormats({
    slug: g.slug, name: g.name, quizzes: published, blindtest: showBlindtest, songs,
    nameAll: growth.ways.nameAll ? { href: growth.ways.nameAll.href, members: growth.ways.nameAll.members } : null,
    whichMember: growth.ways.whichMember ? { href: growth.ways.whichMember.href } : null,
    cards: cardsCard ? await groupCardsDoor(g.slug, true) : null,
  }) : [];
  const playRow = playTiles.length > 0 ? <PlayRow name={g.name} formats={playTiles} /> : null;

  // C2-006 / C2-007: the group's Verse space is a working door only when it is
  // open (lib/ux-v1/p3/verse.ts). A parked space answers 404, so the hub neither
  // links it nor sends fans to the community editor, which only offers threads
  // for open spaces.
  const verseOpen = verseSpaceOpen(g.slug);
  const verseLink = Boolean(nameAllGame) && verseOpen;
  const communityDoor = hubCommunityDoor(verseOpen, topSlug);

  const aboutLinks = Boolean(triviaAvailable || verseLink || hasQuizzes);
  const hasMembers = Boolean(nameAllGame && nameAllGame.members.length > 0);
  // One date per page: a hub that shows the day of its own text prints no "Updated" month beside it.
  const showUpdated = !slots?.published;
  const hasAbout = Boolean(answerLead || hasMembers || (showUpdated && updated) || aboutLinks);
  const art = slots?.heroArt ?? null;
  // Only a given grouping becomes a prop: without it the client island receives (and the RSC payload carries) today's props.
  const groupingProp = slots?.grouping ? { grouping: slots.grouping } : {};
  // Same rule for the words of the growth blocks (Run O1): a given set becomes a prop, kpop passes none.
  const growthWordsProp = slots?.growthWords ? { words: slots.growthWords } : {};
  // SEO-2B (lib/seo/games-lead.ts, check S2B-G7): A6-15 option A, the audit's default pending the owner's choice, moves the "{Group} games" section
  // first on ILLIT and CORTIS; A6-09 only opens it with its formats, so on Stray Kids it keeps its place.
  const gamesLeadProp = slots ? {} : gamesSectionProps(g.slug);
  // SEO-2B, A1-08, A4-05 and A4-14 (lib/seo/hub-songs.ts): the "{Group} songs and albums quizzes" section, right after the quiz list, the place on the
  // hub of the "{group} discography quiz" cluster (TARGETS.md, #songs; check S2B-ADV-02). Each quiz is linked by its own card title, never by the
  // cluster words (rulebook 15); the sentence names an album quiz only when one names its albums or discography. Only on a group hub with two song or
  // album quizzes or more. The count goes through atLeast, the shared rounding of every count of the hub (rulebook 4.2, check S2B-ADV-12); the
  // singular or plural form reads the raw value.
  const songsSec = slots || category || plus ? null : songsSection(g.name, quizzes);
  const songsBlock = songsSec ? (
    <section className="ux-sec p3-songs" id={SONGS_SECTION_ID} aria-labelledby="p3-songs-h">
      <SectionHeader id="p3-songs-h" title={songsSec.title} icon="music" />
      <p>
        {`${atLeast(songsSec.total)} ${g.name} ${songsSec.total === 1 ? 'quiz is' : 'quizzes are'} about songs, albums and music videos`}
        {songsSec.discography ? (
          <>
            {'. For the discography, start with '}
            <Link href={`/q/${songsSec.discography.slug}`} prefetch={false}>{cardAnchorTitle({ title: songsSec.discography.title, groupName: g.name, groupSlug: g.slug, fandomName: g.fandom_name ?? undefined, quizType: songsSec.discography.quiz_type, difficulty: songsSec.discography.difficulty })}</Link>
            {'.'}
          </>
        ) : ', most played first.'}
      </p>
      <ul className="p3-songs-list">
        {songsSec.quizzes.map((q) => (
          <li key={q.slug}>
            <Link href={`/q/${q.slug}`} prefetch={false}>{cardAnchorTitle({ title: q.title, groupName: g.name, groupSlug: g.slug, fandomName: g.fandom_name ?? undefined, quizType: q.quiz_type, difficulty: q.difficulty })}</Link>
          </li>
        ))}
      </ul>
    </section>
  ) : null;
  // The quizzes list with, above it, whatever the slots put there. Built here and mounted at the same place as before.
  const quizzesBlock = isUxV12() ? (
    // V12 (G8): the additions take the slot of the quizzes list, which passes
    // through untouched; the v11-only branch below is the tree as it was.
    <HubGrowth group={g} published={published} songs={songs} {...growthWordsProp} {...gamesLeadProp} {...(growth ? { data: growth } : {})}>
      {hasQuizzes ? <HubQuizzesLoader groupName={g.name} groupSlug={g.slug} fandomName={g.fandom_name ?? undefined} quizzes={quizzes} {...groupingProp} /> : null}
    </HubGrowth>
  ) : hasQuizzes ? <HubQuizzesLoader groupName={g.name} groupSlug={g.slug} fandomName={g.fandom_name ?? undefined} quizzes={quizzes} {...groupingProp} /> : null;
  // ADS-READY-1 part C: the album block joins the quizzes list only when it exists, so the tree without it gains no empty slot (o1-kpop-tree.test.ts).
  const quizzesWithAlbum = albumBlock ? <>{quizzesBlock}{albumBlock}</> : quizzesBlock;
  // The Korean course (kpopquiz.org, its switch on): "{Group} in Korean" under the quizzes, for the groups it teaches. Else the tree as it was.
  // The env is read as a literal so that, with the switch off, the build takes neither the block nor its CSS.
  const course = (process.env.NEXT_PUBLIC_KOREAN_COURSE === '1' || process.env.NEXT_PUBLIC_KOREAN_COURSE === 'true') && !slots && !category && isKoreanCourseOn()
    ? await import('@/components/learn-korean/group-korean')
    : null;
  const quizzesAndAlbum = course ? <>{quizzesWithAlbum}<course.GroupKoreanBlock slug={g.slug} /></> : quizzesWithAlbum;
  const hasFk = showMastered || showAccuracy || showFans;
  // "From the community" is a group-with-quizzes block (the prototype's empty hub
  // hides the lower band; what stays there on an empty hub is today's SEO text and
  // links only).
  const hasSide = hasQuizzes || fans.length > 0 || Boolean(warRank) || newestDistinct.length > 0 || articles.length > 0 || hasFk || Boolean(mvPulse);
  const hasLow = hasAbout || faqItems.length > 0 || hasSide || Boolean(slots?.main);

  // The two blocks of the main column of the lower band. They are built here, unchanged, so that a site's own block
  // (slots.main) can come first without a slot that is undefined on the kpop page (the tree keeps today's two children).
  // A site that passes slots can be left with links alone here: no heading over them.
  const aboutHead = !slots || Boolean(answerLead || hasMembers);
  const aboutSection = hasAbout ? (
    <section {...(aboutHead ? { 'aria-labelledby': 'p3-about-h' } : {})}>
      {aboutHead ? <h2 id="p3-about-h" className="ux-h2">About {g.name}</h2> : null}
      {answerLead && events.length > 0 ? (
        <div className="p3-prose">
          <p>{answerLead}</p>
          {g.seo_intro && !category ? <p>{g.seo_intro}</p> : null}
          {events.map((e) => (
            <p key={e.until} className="p3-event">
              {e.line(g.name)}{' '}
              <SourceLinks sources={e.sources} />
            </p>
          ))}
        </div>
      ) : answerLead ? (
        <div className="p3-prose">
          <p>{answerLead}</p>
          {g.seo_intro && !category ? <p>{g.seo_intro}</p> : null}
        </div>
      ) : null}
      {nameAllGame && nameAllGame.members.length > 0 ? (
        <MemberTiles label={`${g.name} members`} groupName={g.name} tiles={nameAllGame.members} />
      ) : null}
      {showUpdated && updated && contentDate ? (
        <p className="p3-updated">Updated <time dateTime={contentDate.slice(0, 10)}>{updated}</time></p>
      ) : null}
      {aboutLinks ? (
        <div className="p3-links">
          {triviaAvailable ? <UxLink href={`/${g.slug}-trivia`}><Icon name="book" />Learn before you play: {g.name} trivia</UxLink> : null}
          {verseLink ? <UxLink href={`/verse/${g.slug}`}><Icon name="globe" />Explore the {g.fandom_name} space on Verse</UxLink> : null}
          {pulseLink ? (
            <>
              {hasQuizzes ? <UxLink href={`/create?group=${g.slug}`}><Icon name="plus" />Make your own {g.name} quiz</UxLink> : null}
              <UxLink href={pulseLink.href}><Icon name="music" />{pulseLink.label}</UxLink>
            </>
          ) : hasQuizzes ? <UxLink href={`/create?group=${g.slug}`}><Icon name="plus" />Make your own {g.name} quiz</UxLink> : null}
        </div>
      ) : null}
    </section>
  ) : null;

  // Rendered with the quiz list, in the same child slot, so a group hub's tree is unchanged.
  const topicsSection = topics.length > 0 && topicCounts ? (
        <ThemeTopics id="p3-topics-h" topics={topics} counts={topicCounts}>
          {jsonLdScript({
            '@context': 'https://schema.org',
            '@type': 'ItemList',
            name: 'General K-pop quizzes by topic',
            numberOfItems: topics.length,
            itemListElement: topics.map((t, i) => ({ '@type': 'ListItem', position: i + 1, url: `${origin}/${t.slug}`, name: t.h1 })),
          })}
        </ThemeTopics>
      ) : null;

  // The second crumb: the same label and address as the visible link of the trail (SEO-2 S4).
  // One object feeds the visible link and the BreadcrumbList item.
  const crumb = slots ? slots.crumb : category ? { href: '/quizzes', label: 'Quizzes' } : { href: '/groups', label: 'Groups' };
  const hubCrumb = { name: crumb.label, item: `${origin}${crumb.href}` };

  const faqSection = faqItems.length > 0 ? (
    <section className="p3-faq" aria-labelledby="group-faq">
      <h2 id="group-faq" className="ux-h2">{slots?.labels.faq ?? 'Questions fans ask'}</h2>
      <div className="p3-accs">
        {faqItems.map((f, i) => (
          <details key={f.q} className="p3-acc" open={i === 0}>
            <summary><h3 className="p3-acc-q">{f.q}</h3><Icon name="chev" /></summary>
            <div className="p3-acc-a">{f.a}</div>
          </details>
        ))}
      </div>
    </section>
  ) : null;

  const lead = introSources.length > 0 ? (
    <p className="p3-lead">{introNode}{' '}<SourceLinks sources={introSources} /></p>
  ) : <p className="p3-lead">{intro}</p>;

  return (
    <UxPage width="wide" className="p3 p3-hub">
      {/* SEO-2 S4: the BreadcrumbList is the visible trail below (Groups / <Group>; Quizzes / General K-pop on the category hub; the series list on an anime hub), with the same labels. */}
      {jsonLdScript({
        '@context': 'https://schema.org',
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'Home', item: joinSiteUrl(origin, '/') },
          { '@type': 'ListItem', position: 2, ...hubCrumb },
          { '@type': 'ListItem', position: 3, name: g.name },
        ],
      })}

      <nav className="ux-crumb p3-crumb" aria-label="Breadcrumb">
        <Link href={crumb.href}>{crumb.label}</Link>
        <span className="p3-sep" aria-hidden="true">/</span>
        <span aria-current="page">{g.name}</span>
      </nav>

      {comeback ? (
        <Link href="#ghub-play" className="p3-comeback" aria-label={`${g.name} comeback: ${comeback.title}`}>
          <span className="p3-comeback-tag">Comeback</span>
          <span className="p3-comeback-t">{comeback.title}</span>
          <span className="p3-comeback-s">{comeback.artist} · new {comeback.kind}. Play {g.name} now</span>
        </Link>
      ) : null}

      <section className={photo || art ? 'p3-hero' : 'p3-hero is-solo'} aria-labelledby="p3-h1">
        <div className="p3-hero-main">
          <p className="p3-eyebrow">{eyebrow}</p>
          {/* The SEO H1, word for word: "<Group> Quiz - Test How Well You Know <Group>"
              ("... Know K-pop" for the General K-pop category). The first half is the
              display title, the rest its second line. */}
          {plus ? (
            // A strengthened hub: the H1 is the primary phrase of its title and description
            // ("BTS quiz"), the question fans type is the visible line under it.
            <>
              <h1 id="p3-h1" className="p3-h1"><span className="p3-h1-main">{plus.h1}</span></h1>
              <p className="p3-sub">{plus.subtitle}</p>
            </>
          ) : (
            <h1 id="p3-h1" className="p3-h1">
              {slots?.h1 ? <span className="p3-h1-main">{slots.h1.main}</span> : <span className="p3-h1-main">{g.name} Quiz</span>}
              <span className="ux-sr"> - </span>
              {slots?.h1 ? <span className="p3-h1-tail">{slots.h1.tail}</span> : <span className="p3-h1-tail">Test How Well You Know {knowSubject(g.slug, g.name)}</span>}
            </h1>
          )}
          {playRow ? <>{lead}{playRow}</> : lead}
          <div className="p3-actions" id="ghub-play">
            {slots?.actions ? slots.actions : isEmptyGroup ? (
              <>
                <UxButton href={`/create?group=${g.slug}`} size="lg" icon="plus">Make the first quiz</UxButton>
                <HubNotifyLoader groupId={g.id} groupName={g.name} />
              </>
            ) : (
              <>
                {topSlug ? <UxButton href={`/q/${topSlug}`} size="lg" icon="play">{plus ? plus.startLabel : slots?.startLabel ?? 'Play the top quiz'}</UxButton> : null}
                {showBlindtest && !playRow ? <UxButton href={slots?.blindtest?.href ?? `/blindtest/group-${g.slug}`} variant={topSlug ? 'ghost' : 'primary'} size="lg" icon="music">Blind test</UxButton> : null}
              </>
            )}
          </div>
          {slots?.heroFacts ? slots.heroFacts : facts.length > 0 ? (
            <p className="p3-facts">
              {facts.map((f) => (
                <span key={`${f.pre ?? ''}${f.post ?? ''}`}>
                  {f.pre ? `${f.pre} ` : ''}<b className="ux-num">{f.value}</b>{f.post ? ` ${f.post}` : ''}
                </span>
              ))}
            </p>
          ) : null}
        </div>
        {photo ? (
          <div className="p3-photo">
            <Image src={photo} alt={g.name} fill sizes={PHOTO_SIZES} priority className="p3-photo-img" />
          </div>
        ) : art ? <div className="p3-photo">{art}</div> : null}
      </section>

      {plus && scored ? (
        <HubPlusTop name={g.name} slug={g.slug} fandomName={g.fandom_name ?? undefined} quizzes={quizzes} ranked={scored.ranked} belowFloor={scored.belowFloor} songs={songs} />
      ) : null}

      {/* Every quiz of the group is a real, server-rendered <a href> (12 cards, the
          rest in a native <details> "Show all N"): no link lives only in <noscript>. */}
      {topicsSection ? <>{topicsSection}{quizzesAndAlbum}</> : slots?.beforeQuizzes ? <>{slots.beforeQuizzes}{quizzesAndAlbum}</> : songsBlock ? <>{quizzesAndAlbum}{songsBlock}</> : quizzesAndAlbum}

      {plus && scored && pooled ? (
        <HubPlusFacts name={g.name} plus={plus} generation={g.generation ?? null} pooled={pooled} ranked={scored.ranked} asOf={asOf} />
      ) : null}

      {hasLow ? (
        <div className={hasSide ? 'ux-sec p3-low' : 'ux-sec p3-low is-solo'}>
          {slots?.main ? (
            <div className="p3-low-main">
              {slots.main}
              {aboutSection}
              {faqSection}
            </div>
          ) : cardsCard ? (
            // With the Cards block (lane B, off by default) it sits after the Kpopdle card; a page without it keeps the branches below.
            // SEO-2 T-01: both sister-site promos come after the About and the FAQ (real answers about the group), which stay together and first.
            <div className="p3-low-main">
              {aboutSection}
              {faqSection}
              {kpopdleCard}
              {cardsCard}
            </div>
          ) : kpopdleCard ? (
            // With the Kpopdle card (P5, off by default) the three share this one place of the tree, so a page without it keeps the two children it always had.
            <div className="p3-low-main">
              {aboutSection}
              {faqSection}
              {kpopdleCard}
            </div>
          ) : (
            <div className="p3-low-main">
              {aboutSection}
              {faqSection}
            </div>
          )}

          {hasSide ? <div className="p3-low-side">
            {hasQuizzes ? (
              <section aria-labelledby="p3-com-h">
                <SectionHeader id="p3-com-h" title={slots?.labels.community ?? 'From the community'} action={{ href: '/community', label: slots?.labels.communityAll ?? 'All posts' }} />
                {comments.length > 0 ? (
                  <div className="ux-rows">
                    {comments.map((c) => (
                      <UxRow
                        key={c.id}
                        href={`/q/${c.quizSlug}`}
                        prefetch={false}
                        lead={<UxAvatar name={c.author?.username ?? 'K'} src={c.author?.avatarUrl ?? null} size={40} team={c.author?.team} />}
                        title={`"${commentLine(c.text)}"`}
                        sub={(
                          <>
                            {c.author ? <PersonName name={c.author.username} accent={c.author.accent} font={c.author.font} showBias={false} isTeam={c.author.team} /> : 'Someone'}
                            {` on ${c.quizTitle} · ${coarseAge(c.createdAt)}`}
                          </>
                        )}
                      />
                    ))}
                  </div>
                ) : (
                  // The rows here are comments on this group's quizzes. An open space's
                  // door opens the thread editor; a parked space's door is the top quiz:
                  // its results screen takes a comment (hubCommunityDoor).
                  <p className="p3-note p3-com-empty">
                    No posts about {g.name} yet.{' '}
                    <UxLink href={communityDoor.href}>{communityDoor.label}</UxLink>
                  </p>
                )}
              </section>
            ) : null}

            {fans.length > 0 ? (
              <section className="p3-side-sec" aria-labelledby="p3-fans-h">
                <SectionHeader id="p3-fans-h" title={slots?.labels.related ?? 'Fans also play'} />
                <div className="ux-rows">
                  {fans.map((f) => (
                    <div key={f.slug} className="ux-row p3-fan">
                      <GroupAvatar name={f.name} photo={f.photo} size={40} {...(f.art ? { art: f.art } : {})} />
                      <span className="ux-row-grow">
                        <Link href={`/${f.slug}-quiz`} className="ux-rt p3-fan-name">{f.name}</Link>
                        <span className="ux-rs">
                          {quizzesLabel(f.quizzes)}
                          {f.top ? <> · <Link href={`/q/${f.top.slug}`} prefetch={false} className="p3-fan-top">{cardAnchorOf(f.top)}</Link></> : null}
                        </span>
                      </span>
                    </div>
                  ))}
                </div>
              </section>
            ) : null}

            {warRank ? (
              <p className="p3-note p3-war">
                {fandom ?? g.name} is <b>#{warRank.rank}</b> on this week&apos;s fandom leaderboard. <UxLink href="/leaderboard#fandoms">See the full board</UxLink>
              </p>
            ) : null}

            {newestDistinct.length > 0 ? (
              <section className="p3-side-sec" aria-labelledby="p3-new-h">
                <SectionHeader id="p3-new-h" title={`Newest ${g.name} quizzes`} />
                <div className="ux-rows">
                  {newestDistinct.map((q) => (
                    <UxRow
                      key={q.id}
                      href={`/q/${q.slug}`}
                      prefetch={false}
                      lead={<span className={`p3-rowico is-type${IS_KPOP ? ' ux-typeart' : ''}`} style={IS_KPOP ? { backgroundImage: `url(${typeArt(q.quiz_type)})` } : undefined}><Icon name={QUIZ_TYPE_ICON[q.quiz_type] ?? 't-classic'} /></span>}
                      title={cardAnchorOf(q)}
                      end={(
                        <time dateTime={q.created_at.slice(0, 10)}>
                          {new Date(q.created_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}
                        </time>
                      )}
                    />
                  ))}
                </div>
              </section>
            ) : null}

            {/* COMMUNITY-1 (board S35, plan 3.3 and 10): the Fan space card and "From the fans" go before "Read more", only with NET_COMMUNITY on. The slot holds the same single child as today with the flag off (parity trees of o1-kpop-tree). */}
            {(() => {
              const readMore = articles.length > 0 ? (
                <section className="p3-side-sec" aria-labelledby="p3-read-h">
                  <SectionHeader id="p3-read-h" title={`Read more about ${g.name}`} />
                  <div className="ux-rows">
                    {articles.map((a) => (
                      <UxRow key={a.slug} href={`/articles/${a.slug}`} lead={<span className="p3-rowico"><Icon name="book" /></span>} title={a.label} />
                    ))}
                  </div>
                </section>
                ) : null;
              return communityOn() ? <><CommunityHubBlocks site={SITE_ID} groupSlug={g.slug} groupName={g.name} />{readMore}</> : readMore;
            })()}

            {showMastered || showAccuracy || showFans ? (
              <section className="p3-side-sec" aria-labelledby="p3-fk-h">
                <SectionHeader id="p3-fk-h" title="Fan knowledge" />
                {showMastered || showAccuracy ? (
                  <p className="p3-note">
                    {showMastered ? <><b className="ux-num">{fk.masteredCount}</b> {masteredNoun} mastered {g.name}</> : null}
                    {showMastered && showAccuracy ? ' · ' : null}
                    {showAccuracy ? <><b className="ux-num">{Math.round((fk.avgAccuracy as number) * 100)}%</b> average accuracy</> : null}
                  </p>
                ) : null}
                {showFans ? (
                  <div className="ux-rows p3-fans-top" aria-label={`Top ${g.name} fans`}>
                    {fk.topFans.map((f) => {
                      const lv = getLevelInfo(f.person.xp).level;
                      return (
                        <UxRow
                          key={f.person.username}
                          href={`/u/${f.person.username}`}
                          prefetch={false}
                          lead={<UxAvatar name={f.person.displayName ?? f.person.username} src={f.person.avatarUrl} bg={f.person.avatarBg} fg={f.person.avatarText} size={40} />}
                          title={<PersonName name={f.person.displayName ?? f.person.username} accent={f.person.nameAccent} font={f.person.nameFont} bias={f.person.bias} />}
                          sub={`Lv ${lv} · ${getTitleForLevel(lv).en}`}
                          end={<span className="ux-num">{Math.round(f.accuracy * 100)}%</span>}
                        />
                      );
                    })}
                  </div>
                ) : null}
              </section>
            ) : null}

            {mvPulse ? (
              <p className="p3-note p3-mv">
                MV pulse: <b className="ux-num">+{mvPulse.viewsGained.toLocaleString('en-US')}</b> views this week across {mvPulse.mvCount} tracked MV{mvPulse.mvCount > 1 ? 's' : ''}. Tracked since {monthLabel(mvPulse.trackedSince)}.
              </p>
            ) : null}
          </div> : null}
        </div>
      ) : null}

      {/* Today's FAQPage (built from the same fact-gated array as the visible
          questions, so the markup and the page agree). */}
      {groupFaqs.length >= 2 ? jsonLdScript({
        '@context': 'https://schema.org',
        '@type': 'FAQPage',
        mainEntity: groupFaqs.map((f) => ({
          '@type': 'Question',
          name: f.q,
          acceptedAnswer: { '@type': 'Answer', text: f.text },
        })),
      }) : null}

      {jsonLdScript({
        '@context': 'https://schema.org',
        '@type': 'CollectionPage',
        // A strengthened hub: the name is its H1, the count the published one the page shows,
        // and `about` its MusicGroup with the fetched Wikidata item (lib/seo/wikidata.ts).
        name: plus ? plus.h1 : `${g.name} Quizzes`,
        description: intro,
        url: `${origin}/${g.slug}-quiz`,
        // SEO-2 S2 (A5 section 6.3): a stable @id and the WebSite it belongs to; `about` is the MusicGroup of every kpopquiz.org hub that has a fetched Wikidata item (the BTS file, else the ids the generations
        // file holds, written by a script and never typed). The category hub and the series hubs of OtakuQuiz name no group.
        '@id': `${origin}/${g.slug}-quiz#page`,
        isPartOf: { '@id': `${origin.replace(/\/+$/, '')}/#website` },
        ...(slots?.published ? { datePublished: slots.published } : {}),
        ...(modified ? { dateModified: modified } : {}),
        ...(category || slots ? {} : (() => { const about = musicGroupEntity(g.slug, g.name); return about ? { about } : {}; })()),
        mainEntity: {
          '@type': 'ItemList',
          // A failed read prints no count (no read, no number).
          ...(got.quizzes === READ_FAILED ? {} : { numberOfItems: gc.quiz_count }),
          // SEO-2 R1-G1 (rulebook 7, A7-02): each name is the anchor the quiz list of the page shows for that quiz (HubQuizzesLoader: cardAnchorTitle
          // with the hub's group name, slug and fandom), never the raw creator title.
          itemListElement: initialQuizzes.slice(0, 10).map((q, i) => ({
            '@type': 'ListItem',
            position: i + 1,
            url: `${origin}/q/${q.slug}`,
            name: cardAnchorTitle({ title: q.title, groupName: g.name, groupSlug: g.slug, fandomName: g.fandom_name ?? undefined, quizType: q.quiz_type, difficulty: q.difficulty }),
          })),
        },
      })}
      {jsonLdScript({
        '@context': 'https://schema.org',
        '@type': 'ItemList',
        name: `Ways to play ${g.name} on ${slots?.brand ?? 'KpopQuiz'}`,
        itemListElement: playSurfaces.map((s, i) => ({
          '@type': 'ListItem',
          position: i + 1,
          url: s.url,
          name: s.name,
        })),
      })}
    </UxPage>
  );
}

/** SEO-2B (rulebook 3.8): the sources of a fact, linked right after it, as the sourced trivia pages print them. */
function SourceLinks({ sources }: { sources: ReadonlyArray<{ label: string; url: string }> }): React.ReactElement {
  return (
    <span className="p3-src">
      {sources.length > 1 ? 'Sources: ' : 'Source: '}
      {sources.map((s, i) => (
        <span key={s.url}>{i > 0 ? ', ' : null}<a href={s.url} rel="noopener" target="_blank">{s.label}</a></span>
      ))}
      .
    </span>
  );
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
function monthLabel(ymd: string): string {
  const [y, m] = ymd.split('-');
  return `${MONTHS[Number(m) - 1] ?? ''} ${y}`.trim();
}
