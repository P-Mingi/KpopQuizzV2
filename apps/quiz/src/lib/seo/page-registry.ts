// CHANTIER-1 lot T2: the register of page types. One entry for each page.tsx and each site that serves it.
// page-registry.test.ts compares every field below with what it reads or executes. It fails when a page.tsx is in no
// entry, when a page that can be indexed exports no metadata, and when a field no longer matches the code.
//
// The three sites share one codebase: kpop (kpopquiz.org, the (site) and embed folders), hub and anime (the sites/[site]
// folder; a file outside (hub) and (anime) is served by both and has two entries, one for each site).
//
// The fields:
//   file       the page file, from src/app.
//   site       the site of this entry.
//   urls       the public address of the page on that site. `[x]` marks a part that changes. It is the route of the
//              file, or an address the test proves reaches the file (a pretty URL, a quiz or trivia address of /[slug]).
//              For a page that is not 'no' the test also asks the route map of the site (isKnownRouteFor, executed with
//              the cards flag on): an address the site does not know fails.
//   type       the kind of page (PAGE_TYPES). A label for the reader of the register: the test does not check it.
//   index      'yes': every answer of the page's metadata can be indexed.
//              'no': none can, and `by` says why (see NO_BY below).
//              'conditional': it depends. `on` is the source text of each expression that decides. `when` says it in
//              words for a person: the test does not check `when`.
//   by         for 'yes': 'open' (no robots says no) or the function that decides today (the test executes it).
//   canonical  the files where `alternates.canonical` is written for this page: 'page' or the helper that builds it.
//   schema     the schema.org types written as '@type' in the page file itself. A helper's JSON-LD is not tracked.
//   sitemap    how the sitemap of the site lists the page: 'rows' (its address is a row of the producer) or the list the
//              producer reads (SITEMAP_LISTS in the test executes it). 'share-view': the file is only reached through a
//              rule from the address of another entry, which is the one listed.
//              'canonical-elsewhere': the canonical of the page is an address of another site (the test executes the
//              function that builds it), so the sitemap of this site must not list it, and does not.
//              'left-out': the producer leaves the page out by a written decision (SITEMAP_DECISIONS below).
//              null: not listed and nothing above explains it. KNOWN_GAPS names the page.
//   inbound    a file that writes a link to the page (an `href`), and that a page of the same site can load. The reader
//              computes the address of the href: a literal, a constant, a property of a constant object, or a path
//              function with its arguments (whichMemberPath, localePath, withBasePath).
//              'share-view': as above, the links go to the address of the other entry.
//              'unread-link': the link is written but its address comes from an item of a list or from a lookup, which
//              the reader does not follow. UNREAD_LINKS below names the file and the href. It is not a gap.
//              null: no link was found, and KNOWN_GAPS names the page.
//
// The producers: kpop is the default export of app/sitemap.ts. hub and anime are the two branches of
// sitemapEntriesFor in lib/site/root-files.ts.
//
// What "no" means for each `by` (NO_BY):
//   metadata          every answer of the page's own metadata sets robots to noindex.
//   layout            the page sets no robots and the nearest layout that sets one says noindex.
//   redirect          the default export redirects before it renders, for every request of this site.
//   not-found         the default export answers not found before it renders, for every request of this site.
//   listRobots        listRobots(path) of lib/seo/list-noindex.ts says noindex for this address (executed).
//   landingIndexable  landingIndexable(lang) of lib/growth/bt-landing.ts says no for this language (executed).
//   feature-off       the page answers not found while a feature of the site is off, and it is off (executed).
//   unreachable-mode  (anime)/blindtest/[mode]: the only rule that reaches the file gives it an id the page answers
//                     not found for (the rules are executed, the page is read).
//   no-pretty-rule    (anime)/name-all/[group]: index only with ?via=pretty in the address, and no rule of the site adds it.
//
// The limits. Read them before trusting a line.
//   - Hub and anime: 'yes' means the page asks to be indexed. NET_INDEXING closes both sites as a whole (robotsFor and
//     the sitemaps answer noindex and one row while it is off). The test reads that switch; the register does not follow it.
//   - 'yes' and 'no' are read from the source and from executed functions. Nothing here is a served page: a header, a
//     robots.txt line or a build option can still change what a crawler gets. No build and no request were made.
//   - 'conditional' names what decides. It does not say how often the condition holds.
//   - A flag that closes a whole page with a not-found (the UX flags, the cards flag, the daily games flag) is not
//     followed: the register says what the page answers when it is served.
//   - A sitemap row under a condition counts as listed (a flag, a count from the database, a legal fact).
//   - A row taken out of a sitemap after it is written (a filter on the finished list) is not seen. One filter is
//     known and executed: isListNoindex in app/sitemap.ts. Any other filter would leave the register wrong and the test green.
//   - Only `index` and `follow` are read in a robots value. Another key that can close a page (googleBot) is not judged:
//     the reader says "unknown" and the test fails.
//   - A robots <meta> is looked for in the page file and in the layouts above it. One printed by a component of another
//     file is not seen.
//   - inbound proves that a file with the link can be loaded by a page of the site. It does not prove the link is
//     rendered there (components/layout/footer.tsx, for one, is the footer of the chrome without NEXT_PUBLIC_UX_V1).
//     A link under a condition counts as written, a condition inside a path function too (both of its answers are kept).
//     A link whose address is read from the database is not found.
//   - In a file that serves several sites the test does not check that the link is in the list, or under the condition, of
//     the site of the entry (lib/ux-v1/a0/nav.ts and components/layout/ux-v1/ux-footer.tsx, for two).
//   - The reader of an href can take a constant of the module for a loop variable or a destructured local of the same
//     name, and it keeps every answer of a path function written with a switch. No entry rests on either today.
//   - In the metadata a value passed through a function parameter is not followed. A metadata the reader cannot read
//     fails the test.
//   - no-pretty-rule: an address typed by hand with ?via=pretty would say index. Nothing on the site produces it.
//
// The trees (PAGE_TREES) hold pages without an entry of their own:
//   (site)/admin  closed twice: the headers of next.config.ts send X-Robots-Tag noindex (executed) and the layout says
//                 noindex (read). No admin page sets robots to index.
//   sites/[site]/(hub)/door-panel    the one admin panel (AD-1): its layout says noindex and it is reached by the secret door only.
//   sites/[site]/(anime)/admin  every page sets noindex in its own metadata (read). One line for the folder and not one per
//                 page: the addresses of the admin lock are named by its own files only (admin-lock.static.test.ts).
//   (site)/verse  closed by the middleware: while VERSE_PUBLIC is not "true" every address under /verse and /build
//                 but /verse and /verse/promises redirects a visitor without a session. The test executes
//                 isGatedVersePath on the route of each page and verseHidden() with and without the switch.
//                 With VERSE_PUBLIC=true the gate is gone: `openIfPublic` pages of the tree carry no noindex of their
//                 own and would be indexable. The test holds that number. /verse and /verse/promises are entries.
//   cm-k and sites/[site]/cm  the community pages (COMMUNITY-1), served by kpop and by hub and anime (one line for the
//                 shared folder: the proof runs for each site that serves the file). Closed twice while NET_COMMUNITY is
//                 off: no rewrite of next.config.ts reaches the folders (executed for the three sites), and the middleware
//                 sends a direct request to /cm-k/ or /cm/ to the 404 (read). With NET_COMMUNITY on, /community/** is
//                 rewritten to them: openIfPublic is the number of (page, site) pairs the reader does not call "no" from
//                 their own metadata; the full classification of these pages is lot F (wave 4).

export const SITES = ['kpop', 'hub', 'anime'] as const;
export type Site = (typeof SITES)[number];

export const PAGE_TYPES = [
  'home', 'trust', 'quiz', 'group-hub', 'theme-hub', 'list', 'article', 'landing', 'game', 'community', 'account', 'admin', 'internal', 'verse',
] as const;
export type PageType = (typeof PAGE_TYPES)[number];

export const NO_BY = [
  'metadata', 'layout', 'redirect', 'not-found', 'listRobots', 'landingIndexable', 'feature-off', 'unreachable-mode', 'no-pretty-rule',
] as const;

interface PageBase {
  readonly file: string;
  readonly site: Site;
  readonly urls: readonly string[];
  readonly type: PageType;
}
interface Listed {
  readonly canonical: readonly string[];
  readonly schema: readonly string[];
  readonly sitemap: string | null;
  readonly inbound: string | null;
}
export interface ClosedPage extends PageBase {
  readonly index: 'no';
  readonly by: (typeof NO_BY)[number];
}
export interface OpenPage extends PageBase, Listed {
  readonly index: 'yes';
  readonly by: 'open' | 'listRobots' | 'landingIndexable';
}
export interface ConditionalPage extends PageBase, Listed {
  readonly index: 'conditional';
  readonly on: readonly string[];
  readonly when: string;
}
export type PageEntry = ClosedPage | OpenPage | ConditionalPage;

export const PAGES: readonly PageEntry[] = [
  { file: '(site)/(builder)/build/[slug]/page.tsx', site: 'kpop', urls: ['/build/[slug]'], type: 'account', index: 'no', by: 'metadata' },
  {
    file: '(site)/[slug]/page.tsx', site: 'kpop', urls: ['/[slug]-quiz', '/[slug]-trivia'], type: 'group-hub', index: 'conditional',
    on: ['n === 0', 'parsed && group && !(parsed.type === \'quiz\') && !sourced && !(facts.length < TRIVIA_MIN_FACTS)'],
    when: 'noindex while the group lists no published quiz; noindex on the unsourced trivia page of a group',
    canonical: ['app/(site)/[slug]/group-quiz-page.tsx', 'app/(site)/[slug]/group-trivia-page.tsx', 'app/(site)/[slug]/sourced-trivia-page.tsx'], schema: [], sitemap: 'rows', inbound: 'components/layout/ux-v1/ux-footer.tsx',
  },
  { file: '(site)/about/page.tsx', site: 'kpop', urls: ['/about'], type: 'trust', index: 'yes', by: 'open', canonical: ['page'], schema: [], sitemap: 'rows', inbound: 'components/layout/footer.tsx' },
  {
    file: '(site)/articles/[slug]/page.tsx', site: 'kpop', urls: ['/articles/[slug]'], type: 'article', index: 'conditional',
    on: ['article.noindex'],
    when: 'noindex when the article is flagged noindex',
    canonical: ['page'], schema: ['Answer', 'Article', 'BreadcrumbList', 'FAQPage', 'ImageObject', 'ListItem', 'Organization', 'Question', 'WebPage'], sitemap: 'rows', inbound: 'components/group/ux-v1/hub.tsx',
  },
  { file: '(site)/articles/page.tsx', site: 'kpop', urls: ['/articles'], type: 'article', index: 'yes', by: 'open', canonical: ['page'], schema: ['Article', 'BreadcrumbList', 'CollectionPage', 'ListItem'], sitemap: 'rows', inbound: 'components/layout/footer.tsx' },
  { file: '(site)/banned/page.tsx', site: 'kpop', urls: ['/banned'], type: 'account', index: 'no', by: 'metadata' },
  { file: '(site)/blind-test/[mode]/page.tsx', site: 'kpop', urls: ['/blind-test/[mode]'], type: 'game', index: 'no', by: 'redirect' },
  { file: '(site)/blind-test/page.tsx', site: 'kpop', urls: ['/blind-test'], type: 'game', index: 'no', by: 'redirect' },
  {
    file: '(site)/blindtest/[mode]/page.tsx', site: 'kpop', urls: ['/blindtest/[mode]'], type: 'game', index: 'conditional',
    on: ['demandRobots(\'bt-group\', group.slug)', 'demandRobots(\'bt-group\', slug)'],
    when: 'noindex when the demand gate demotes the group',
    canonical: ['page', 'components/blindtest/ux-v1/group-page.tsx', 'components/blindtest/ux-v1/theme-page.tsx'], schema: [], sitemap: 'rows', inbound: 'components/blindtest/ux-v1/hub.tsx',
  },
  { file: '(site)/blindtest/leaderboard/page.tsx', site: 'kpop', urls: ['/blindtest/leaderboard'], type: 'game', index: 'no', by: 'metadata' },
  { file: '(site)/blindtest/page.tsx', site: 'kpop', urls: ['/blindtest'], type: 'game', index: 'yes', by: 'open', canonical: ['page'], schema: ['Answer', 'FAQPage', 'Offer', 'Question', 'WebApplication'], sitemap: 'rows', inbound: 'lib/ux-v1/a0/nav.ts' },
  { file: '(site)/blindtest/ranked/page.tsx', site: 'kpop', urls: ['/blindtest/ranked'], type: 'game', index: 'no', by: 'metadata' },
  { file: '(site)/community/[kind]/[id]/page.tsx', site: 'kpop', urls: ['/community/[kind]/[id]'], type: 'community', index: 'no', by: 'metadata' },
  { file: '(site)/community/page.tsx', site: 'kpop', urls: ['/community'], type: 'community', index: 'no', by: 'metadata' },
  { file: '(site)/contact/page.tsx', site: 'kpop', urls: ['/contact'], type: 'trust', index: 'yes', by: 'open', canonical: ['page'], schema: [], sitemap: 'rows', inbound: 'components/layout/footer.tsx' },
  { file: '(site)/create/page.tsx', site: 'kpop', urls: ['/create'], type: 'account', index: 'no', by: 'metadata' },
  { file: '(site)/creators/page.tsx', site: 'kpop', urls: ['/creators'], type: 'community', index: 'no', by: 'metadata' },
  { file: '(site)/credits/page.tsx', site: 'kpop', urls: ['/credits'], type: 'trust', index: 'no', by: 'metadata' },
  { file: '(site)/daily/page.tsx', site: 'kpop', urls: ['/daily'], type: 'game', index: 'yes', by: 'open', canonical: ['page'], schema: ['BreadcrumbList', 'ListItem'], sitemap: 'rows', inbound: 'components/home/home-streak-nudge.tsx' },
  { file: '(site)/data/knowledge-report-2026/page.tsx', site: 'kpop', urls: ['/data/knowledge-report-2026'], type: 'article', index: 'yes', by: 'open', canonical: ['page'], schema: ['DataDownload', 'Dataset', 'Organization', 'Report'], sitemap: 'rows', inbound: 'components/layout/footer.tsx' },
  { file: '(site)/data/pulse/[month]/page.tsx', site: 'kpop', urls: ['/data/pulse/[month]'], type: 'article', index: 'yes', by: 'open', canonical: ['page'], schema: ['Article', 'BreadcrumbList', 'Dataset', 'ImageObject', 'ListItem', 'Organization', 'PropertyValue', 'WebPage'], sitemap: 'rows', inbound: 'components/pulse/report-view.tsx' },
  { file: '(site)/data/pulse/page.tsx', site: 'kpop', urls: ['/data/pulse'], type: 'article', index: 'yes', by: 'open', canonical: ['page'], schema: ['BreadcrumbList', 'CollectionPage', 'Dataset', 'ListItem', 'WebSite'], sitemap: 'rows', inbound: 'components/layout/footer.tsx' },
  { file: '(site)/dmca/page.tsx', site: 'kpop', urls: ['/dmca'], type: 'trust', index: 'yes', by: 'open', canonical: ['page'], schema: [], sitemap: 'rows', inbound: 'components/layout/footer.tsx' },
  { file: '(site)/easy-kpop-quizzes/page.tsx', site: 'kpop', urls: ['/easy-kpop-quizzes'], type: 'theme-hub', index: 'yes', by: 'open', canonical: ['page'], schema: [], sitemap: 'rows', inbound: 'lib/articles/content/best-kpop-quizzes-for-beginners.tsx' },
  { file: '(site)/editorial-policy/page.tsx', site: 'kpop', urls: ['/editorial-policy'], type: 'trust', index: 'yes', by: 'open', canonical: ['page'], schema: ['BreadcrumbList', 'ListItem'], sitemap: 'rows', inbound: 'components/layout/footer.tsx' },
  { file: '(site)/es/adivina-la-cancion-kpop/page.tsx', site: 'kpop', urls: ['/es/adivina-la-cancion-kpop'], type: 'landing', index: 'no', by: 'landingIndexable' },
  { file: '(site)/faq/page.tsx', site: 'kpop', urls: ['/faq'], type: 'trust', index: 'yes', by: 'open', canonical: ['page'], schema: ['Answer', 'FAQPage', 'Question'], sitemap: 'rows', inbound: 'components/layout/footer.tsx' },
  { file: '(site)/fr/blind-test-kpop/page.tsx', site: 'kpop', urls: ['/fr/blind-test-kpop'], type: 'landing', index: 'no', by: 'landingIndexable' },
  { file: '(site)/g/[slug]/page.tsx', site: 'kpop', urls: ['/g/[slug]'], type: 'community', index: 'yes', by: 'open', canonical: ['page'], schema: ['Game', 'Organization', 'QuantitativeValue'], sitemap: null, inbound: null },
  { file: '(site)/groups/page.tsx', site: 'kpop', urls: ['/groups'], type: 'list', index: 'yes', by: 'open', canonical: ['page'], schema: [], sitemap: 'rows', inbound: 'components/layout/ux-v1/ux-footer.tsx' },
  { file: '(site)/guess-the-kpop-idol/page.tsx', site: 'kpop', urls: ['/guess-the-kpop-idol'], type: 'game', index: 'yes', by: 'open', canonical: ['page'], schema: [], sitemap: 'rows', inbound: 'lib/articles/content/guess-the-kpop-idol-guide.tsx' },
  { file: '(site)/guess-the-kpop-song/page.tsx', site: 'kpop', urls: ['/guess-the-kpop-song'], type: 'landing', index: 'yes', by: 'landingIndexable', canonical: ['components/blindtest/ux-v1/landing.tsx'], schema: [], sitemap: 'landings', inbound: 'components/blindtest/ux-v1/group-page.tsx' },
  { file: '(site)/hard-kpop-quizzes/page.tsx', site: 'kpop', urls: ['/hard-kpop-quizzes'], type: 'theme-hub', index: 'yes', by: 'open', canonical: ['page'], schema: [], sitemap: 'rows', inbound: 'lib/articles/content/hardest-kpop-quizzes.tsx' },
  { file: '(site)/id/tebak-lagu-kpop/page.tsx', site: 'kpop', urls: ['/id/tebak-lagu-kpop'], type: 'landing', index: 'no', by: 'landingIndexable' },
  { file: '(site)/join/[code]/page.tsx', site: 'kpop', urls: ['/join/[code]'], type: 'game', index: 'no', by: 'metadata' },
  { file: '(site)/join/page.tsx', site: 'kpop', urls: ['/join'], type: 'game', index: 'no', by: 'metadata' },
  {
    file: '(site)/kpop-awards-quiz/page.tsx', site: 'kpop', urls: ['/kpop-awards-quiz'], type: 'theme-hub', index: 'conditional',
    on: ['thin'],
    when: 'noindex when the category was read and holds fewer quizzes than the floor (a failed read says nothing)',
    canonical: ['components/group/ux-v1/theme-page.tsx'], schema: [], sitemap: 'themes', inbound: 'unread-link',
  },
  {
    file: '(site)/kpop-company-quiz/page.tsx', site: 'kpop', urls: ['/kpop-company-quiz'], type: 'theme-hub', index: 'conditional',
    on: ['thin'],
    when: 'noindex when the category was read and holds fewer quizzes than the floor (a failed read says nothing)',
    canonical: ['components/group/ux-v1/theme-page.tsx'], schema: [], sitemap: 'themes', inbound: 'unread-link',
  },
  {
    file: '(site)/kpop-dance-quiz/page.tsx', site: 'kpop', urls: ['/kpop-dance-quiz'], type: 'theme-hub', index: 'conditional',
    on: ['thin'],
    when: 'noindex when the category was read and holds fewer quizzes than the floor (a failed read says nothing)',
    canonical: ['components/group/ux-v1/theme-page.tsx'], schema: [], sitemap: 'themes', inbound: 'unread-link',
  },
  {
    file: '(site)/kpop-debut-quiz/page.tsx', site: 'kpop', urls: ['/kpop-debut-quiz'], type: 'theme-hub', index: 'conditional',
    on: ['thin'],
    when: 'noindex when the category was read and holds fewer quizzes than the floor (a failed read says nothing)',
    canonical: ['components/group/ux-v1/theme-page.tsx'], schema: [], sitemap: 'themes', inbound: 'unread-link',
  },
  {
    file: '(site)/kpop-demon-hunters-quiz/page.tsx', site: 'kpop', urls: ['/kpop-demon-hunters-quiz'], type: 'theme-hub', index: 'conditional',
    on: ['!isUxV12() && parsed && group && !(parsed.type === \'quiz\') && !sourced && !(facts.length < TRIVIA_MIN_FACTS)', 'n === 0'],
    when: 'noindex on the unsourced trivia page of a group; noindex while the group lists no published quiz',
    canonical: ['app/(site)/[slug]/group-quiz-page.tsx', 'app/(site)/[slug]/group-trivia-page.tsx', 'app/(site)/[slug]/sourced-trivia-page.tsx', 'page'], schema: ['BreadcrumbList', 'ListItem'], sitemap: 'growth', inbound: 'components/blindtest/ux-v1/theme-page.tsx',
  },
  {
    file: '(site)/kpop-discography-quiz/page.tsx', site: 'kpop', urls: ['/kpop-discography-quiz'], type: 'theme-hub', index: 'conditional',
    on: ['thin'],
    when: 'noindex when the category was read and holds fewer quizzes than the floor (a failed read says nothing)',
    canonical: ['components/group/ux-v1/theme-page.tsx'], schema: [], sitemap: 'themes', inbound: 'unread-link',
  },
  {
    file: '(site)/kpop-drama-variety-quiz/page.tsx', site: 'kpop', urls: ['/kpop-drama-variety-quiz'], type: 'theme-hub', index: 'conditional',
    on: ['thin'],
    when: 'noindex when the category was read and holds fewer quizzes than the floor (a failed read says nothing)',
    canonical: ['components/group/ux-v1/theme-page.tsx'], schema: [], sitemap: 'themes', inbound: 'unread-link',
  },
  {
    file: '(site)/kpop-fandom-quiz/page.tsx', site: 'kpop', urls: ['/kpop-fandom-quiz'], type: 'theme-hub', index: 'conditional',
    on: ['thin'],
    when: 'noindex when the category was read and holds fewer quizzes than the floor (a failed read says nothing)',
    canonical: ['components/group/ux-v1/theme-page.tsx'], schema: [], sitemap: 'themes', inbound: 'unread-link',
  },
  { file: '(site)/learn-hangul/page.tsx', site: 'kpop', urls: ['/learn-hangul'], type: 'article', index: 'yes', by: 'open', canonical: ['page'], schema: ['BreadcrumbList', 'ListItem'], sitemap: 'rows', inbound: 'components/layout/ux-v1/ux-footer.tsx' },
  { file: '(site)/learn-hangul/[slug]/page.tsx', site: 'kpop', urls: ['/learn-hangul/[slug]'], type: 'article', index: 'yes', by: 'open', canonical: ['page'], schema: ['Article', 'BreadcrumbList', 'ListItem', 'Organization'], sitemap: 'rows', inbound: 'components/learn-korean/course-app.tsx' },
  { file: '(site)/kpop-games/page.tsx', site: 'kpop', urls: ['/kpop-games'], type: 'game', index: 'yes', by: 'open', canonical: ['components/games/kpop-games-page.tsx'], schema: [], sitemap: 'rows', inbound: 'components/layout/footer.tsx' },
  {
    file: '(site)/kpop-groups-quiz/page.tsx', site: 'kpop', urls: ['/kpop-groups-quiz'], type: 'theme-hub', index: 'conditional',
    on: ['thin'],
    when: 'noindex when the category was read and holds fewer quizzes than the floor (a failed read says nothing)',
    canonical: ['components/group/ux-v1/theme-page.tsx'], schema: [], sitemap: 'themes', inbound: 'unread-link',
  },
  {
    file: '(site)/kpop-history-quiz/page.tsx', site: 'kpop', urls: ['/kpop-history-quiz'], type: 'theme-hub', index: 'conditional',
    on: ['thin'],
    when: 'noindex when the category was read and holds fewer quizzes than the floor (a failed read says nothing)',
    canonical: ['components/group/ux-v1/theme-page.tsx'], schema: [], sitemap: 'themes', inbound: 'unread-link',
  },
  {
    file: '(site)/kpop-idol-quiz/page.tsx', site: 'kpop', urls: ['/kpop-idol-quiz'], type: 'theme-hub', index: 'conditional',
    on: ['thin'],
    when: 'noindex when the category was read and holds fewer quizzes than the floor (a failed read says nothing)',
    canonical: ['components/group/ux-v1/theme-page.tsx'], schema: [], sitemap: 'themes', inbound: 'unread-link',
  },
  { file: '(site)/kpop-quiz-2026/page.tsx', site: 'kpop', urls: ['/kpop-quiz-2026'], type: 'theme-hub', index: 'no', by: 'listRobots' },
  { file: '(site)/kpop-true-or-false/page.tsx', site: 'kpop', urls: ['/kpop-true-or-false'], type: 'theme-hub', index: 'yes', by: 'open', canonical: ['page'], schema: [], sitemap: 'rows', inbound: 'lib/games/registry.ts' },
  { file: '(site)/leaderboard/page.tsx', site: 'kpop', urls: ['/leaderboard'], type: 'list', index: 'yes', by: 'open', canonical: ['page'], schema: [], sitemap: 'rows', inbound: 'lib/ux-v1/a0/nav.ts' },
  {
    file: '(site)/legal/page.tsx', site: 'kpop', urls: ['/legal'], type: 'trust', index: 'conditional',
    on: ['legalIsComplete()'],
    when: 'noindex while a legal fact is still a placeholder',
    canonical: ['page'], schema: [], sitemap: 'rows', inbound: 'components/layout/ux-v1/ux-footer.tsx',
  },
  { file: '(site)/live/page.tsx', site: 'kpop', urls: ['/live'], type: 'game', index: 'no', by: 'metadata' },
  { file: '(site)/login/page.tsx', site: 'kpop', urls: ['/login'], type: 'account', index: 'no', by: 'layout' },
  { file: '(site)/me/page.tsx', site: 'kpop', urls: ['/me'], type: 'account', index: 'no', by: 'metadata' },
  { file: '(site)/most-liked/page.tsx', site: 'kpop', urls: ['/most-liked'], type: 'list', index: 'yes', by: 'listRobots', canonical: ['page'], schema: [], sitemap: 'rows', inbound: 'components/home/ux-v1/ux-home.tsx' },
  {
    file: '(site)/name-all/[group]/page.tsx', site: 'kpop', urls: ['/[group]-name-all-members'], type: 'game', index: 'conditional',
    on: ['pretty && !isDemoted(\'name-all\', set.group.slug)'],
    when: 'index only at the pretty address, and not when the demand gate demotes the group',
    canonical: ['page'], schema: ['BreadcrumbList', 'ListItem'], sitemap: 'growth', inbound: 'components/name-all/about.tsx',
  },
  { file: '(site)/new/page.tsx', site: 'kpop', urls: ['/new'], type: 'list', index: 'no', by: 'listRobots' },
  { file: '(site)/news/page.tsx', site: 'kpop', urls: ['/news'], type: 'list', index: 'no', by: 'metadata' },
  { file: '(site)/notifications/page.tsx', site: 'kpop', urls: ['/notifications'], type: 'account', index: 'no', by: 'metadata' },
  { file: '(site)/onboarding/page.tsx', site: 'kpop', urls: ['/onboarding'], type: 'account', index: 'no', by: 'layout' },
  { file: '(site)/page.tsx', site: 'kpop', urls: ['/'], type: 'home', index: 'yes', by: 'open', canonical: ['page'], schema: ['ItemList', 'ListItem', 'WebSite'], sitemap: 'rows', inbound: 'lib/ux-v1/a0/nav.ts' },
  {
    file: '(site)/personality/[group]/page.tsx', site: 'kpop', urls: ['/which-[group]-member-are-you'], type: 'game', index: 'conditional',
    on: ['demandRobots(\'which-member\', page.group.slug)'],
    when: 'noindex when the demand gate demotes the group',
    canonical: ['page'], schema: ['BreadcrumbList', 'ListItem', 'MusicGroup', 'Person'], sitemap: 'growth', inbound: 'components/name-all/about.tsx',
  },
  { file: '(site)/press/page.tsx', site: 'kpop', urls: ['/press'], type: 'trust', index: 'yes', by: 'open', canonical: ['page'], schema: [], sitemap: 'rows', inbound: 'components/cite/cite-licence.tsx' },
  { file: '(site)/privacy/page.tsx', site: 'kpop', urls: ['/privacy'], type: 'trust', index: 'yes', by: 'open', canonical: ['page'], schema: [], sitemap: 'rows', inbound: 'components/layout/ux-v1/ux-footer.tsx' },
  { file: '(site)/profile/page.tsx', site: 'kpop', urls: ['/profile'], type: 'account', index: 'no', by: 'redirect' },
  {
    file: '(site)/q/[slug]/page.tsx', site: 'kpop', urls: ['/q/[slug]'], type: 'quiz', index: 'conditional',
    on: ['underFloor'],
    when: 'noindex while the quiz is under the question floor',
    canonical: ['page'], schema: ['AlignmentObject', 'InteractionCounter', 'Question', 'Quiz'], sitemap: 'rows', inbound: 'components/community/community-picks.tsx',
  },
  { file: '(site)/quiz/[id]/edit/page.tsx', site: 'kpop', urls: ['/quiz/[id]/edit'], type: 'account', index: 'no', by: 'metadata' },
  {
    file: '(site)/quizzes/page.tsx', site: 'kpop', urls: ['/quizzes'], type: 'list', index: 'conditional',
    on: ['isIndexable'],
    when: 'noindex on a filtered, sorted or paged view of the list',
    canonical: ['page'], schema: ['Answer', 'FAQPage', 'ItemList', 'ListItem', 'Question'], sitemap: 'rows', inbound: 'components/home/ux-v1/home-header.tsx',
  },
  { file: '(site)/quizzes/popular-this-month/page.tsx', site: 'kpop', urls: ['/quizzes/popular-this-month'], type: 'list', index: 'no', by: 'listRobots' },
  { file: '(site)/quizzes/popular-this-week/page.tsx', site: 'kpop', urls: ['/quizzes/popular-this-week'], type: 'list', index: 'yes', by: 'listRobots', canonical: ['components/quiz/popular-page.tsx'], schema: [], sitemap: 'rows', inbound: 'components/layout/footer.tsx' },
  { file: '(site)/quizzes/popular-today/page.tsx', site: 'kpop', urls: ['/quizzes/popular-today'], type: 'list', index: 'no', by: 'listRobots' },
  { file: '(site)/search/page.tsx', site: 'kpop', urls: ['/search'], type: 'list', index: 'no', by: 'metadata' },
  { file: '(site)/settings/page.tsx', site: 'kpop', urls: ['/settings'], type: 'account', index: 'no', by: 'layout' },
  { file: '(site)/stats/page.tsx', site: 'kpop', urls: ['/stats'], type: 'list', index: 'yes', by: 'open', canonical: ['page'], schema: ['BreadcrumbList', 'Dataset', 'ListItem', 'Organization', 'PropertyValue', 'WebPage', 'WebSite'], sitemap: 'rows', inbound: 'components/layout/footer.tsx' },
  { file: '(site)/terms/page.tsx', site: 'kpop', urls: ['/terms'], type: 'trust', index: 'yes', by: 'open', canonical: ['page'], schema: [], sitemap: 'rows', inbound: 'components/layout/footer.tsx' },
  { file: '(site)/trending/page.tsx', site: 'kpop', urls: ['/trending'], type: 'list', index: 'no', by: 'listRobots' },
  { file: '(site)/trivia/page.tsx', site: 'kpop', urls: ['/trivia'], type: 'list', index: 'yes', by: 'open', canonical: ['page'], schema: ['CollectionPage', 'ItemList', 'ListItem'], sitemap: 'rows', inbound: 'components/layout/footer.tsx' },
  {
    file: '(site)/u/[username]/page.tsx', site: 'kpop', urls: ['/u/[username]'], type: 'account', index: 'conditional',
    on: ['profile.total_quizzes_created < 3'],
    when: 'noindex while the profile has made fewer than 3 quizzes',
    canonical: ['page'], schema: ['BreadcrumbList', 'InteractionCounter', 'ListItem', 'Person', 'ProfilePage'], sitemap: 'left-out', inbound: 'components/blindtest/ux-v1/islands.tsx',
  },
  { file: '(site)/ux-v1/kit/focus/page.tsx', site: 'kpop', urls: ['/ux-v1/kit/focus'], type: 'internal', index: 'no', by: 'metadata' },
  { file: '(site)/ux-v1/kit/page.tsx', site: 'kpop', urls: ['/ux-v1/kit'], type: 'internal', index: 'no', by: 'metadata' },
  {
    file: '(site)/verse/page.tsx', site: 'kpop', urls: ['/verse'], type: 'verse', index: 'conditional',
    on: ['verseHidden()'],
    when: 'noindex while VERSE_PUBLIC is not "true"',
    canonical: ['page'], schema: ['CollectionPage'], sitemap: 'rows', inbound: 'components/layout/footer.tsx',
  },
  { file: '(site)/verse/promises/page.tsx', site: 'kpop', urls: ['/verse/promises'], type: 'verse', index: 'yes', by: 'open', canonical: ['page'], schema: ['Article', 'Organization'], sitemap: 'rows', inbound: 'components/verse/verse-footer.tsx' },
  { file: 'embed/q/[slug]/page.tsx', site: 'kpop', urls: ['/embed/q/[slug]'], type: 'quiz', index: 'no', by: 'metadata' },
  {
    file: 'sites/[site]/(anime)/[slug]/page.tsx', site: 'anime', urls: ['/[slug]-quiz', '/[slug]-trivia'], type: 'group-hub', index: 'conditional',
    on: ['(hub.indexable ?? hubIndexable(n))', 'hubIndexable(n)', 'keptTrivia(slug)'],
    when: 'noindex under the quiz floor; while Team quizzes are pending only the kept series hubs are indexed; trivia pages follow their keep list',
    canonical: ['lib/anime/series-model.ts'], schema: [], sitemap: 'rows', inbound: 'app/sites/[site]/(anime)/series/page.tsx',
  },
  { file: 'sites/[site]/(anime)/blindtest/[mode]/page.tsx', site: 'anime', urls: ['/blindtest/[mode]'], type: 'game', index: 'no', by: 'unreachable-mode' },
  { file: 'sites/[site]/(anime)/blindtest/page.tsx', site: 'anime', urls: ['/blindtest'], type: 'game', index: 'no', by: 'feature-off' },
  { file: 'sites/[site]/(anime)/community/[kind]/[id]/page.tsx', site: 'anime', urls: ['/community/[kind]/[id]'], type: 'community', index: 'no', by: 'metadata' },
  { file: 'sites/[site]/(anime)/community/page.tsx', site: 'anime', urls: ['/community'], type: 'community', index: 'no', by: 'metadata' },
  { file: 'sites/[site]/(anime)/create/page.tsx', site: 'anime', urls: ['/create'], type: 'account', index: 'no', by: 'metadata' },
  { file: 'sites/[site]/(anime)/editorial-policy/page.tsx', site: 'anime', urls: ['/editorial-policy'], type: 'trust', index: 'yes', by: 'open', canonical: ['page'], schema: ['BreadcrumbList', 'ListItem'], sitemap: 'rows', inbound: 'components/layout/footer.tsx' },
  { file: 'sites/[site]/(anime)/faq/page.tsx', site: 'anime', urls: ['/faq'], type: 'trust', index: 'yes', by: 'open', canonical: ['page'], schema: ['Answer', 'FAQPage', 'Question'], sitemap: 'rows', inbound: 'components/layout/footer.tsx' },
  { file: 'sites/[site]/(anime)/leaderboard/page.tsx', site: 'anime', urls: ['/leaderboard'], type: 'list', index: 'yes', by: 'open', canonical: ['page'], schema: [], sitemap: null, inbound: 'lib/ux-v1/a0/nav.ts' },
  { file: 'sites/[site]/(anime)/me/page.tsx', site: 'anime', urls: ['/me'], type: 'account', index: 'no', by: 'metadata' },
  { file: 'sites/[site]/(anime)/most-liked/page.tsx', site: 'anime', urls: ['/most-liked'], type: 'list', index: 'no', by: 'metadata' },
  { file: 'sites/[site]/(anime)/name-all/[group]/page.tsx', site: 'anime', urls: ['/name-all/[group]'], type: 'game', index: 'no', by: 'no-pretty-rule' },
  { file: 'sites/[site]/(anime)/new/page.tsx', site: 'anime', urls: ['/new'], type: 'list', index: 'no', by: 'metadata' },
  { file: 'sites/[site]/(anime)/notifications/page.tsx', site: 'anime', urls: ['/notifications'], type: 'account', index: 'no', by: 'metadata' },
  { file: 'sites/[site]/(anime)/onboarding/page.tsx', site: 'anime', urls: ['/onboarding'], type: 'account', index: 'no', by: 'metadata' },
  { file: 'sites/[site]/(anime)/opening-of-the-day/page.tsx', site: 'anime', urls: ['/opening-of-the-day'], type: 'game', index: 'no', by: 'redirect' },
  { file: 'sites/[site]/(anime)/profile/page.tsx', site: 'anime', urls: ['/profile'], type: 'account', index: 'no', by: 'redirect' },
  {
    file: 'sites/[site]/(anime)/q/[slug]/page.tsx', site: 'anime', urls: ['/q/[slug]'], type: 'quiz', index: 'conditional',
    on: ['belowQuizFloor(questionLen) || isPending(await getPendingQuizzes(), { slug: quiz.slug })'],
    when: 'noindex while the quiz is under the question floor or not released yet',
    canonical: ['page'], schema: ['AlignmentObject', 'InteractionCounter', 'Question', 'Quiz', 'TVSeries'], sitemap: 'rows', inbound: 'components/community/community-picks.tsx',
  },
  {
    file: 'sites/[site]/(anime)/quizzes/page.tsx', site: 'anime', urls: ['/quizzes'], type: 'list', index: 'conditional',
    on: ['isIndexable'],
    when: 'noindex on a filtered, sorted or paged view of the list',
    canonical: ['page'], schema: ['Answer', 'FAQPage', 'ItemList', 'ListItem', 'Question'], sitemap: null, inbound: 'components/home/ux-v1/home-header.tsx',
  },
  { file: 'sites/[site]/(anime)/quizzes/popular-this-month/page.tsx', site: 'anime', urls: ['/quizzes/popular-this-month'], type: 'list', index: 'no', by: 'listRobots' },
  { file: 'sites/[site]/(anime)/quizzes/popular-this-week/page.tsx', site: 'anime', urls: ['/quizzes/popular-this-week'], type: 'list', index: 'yes', by: 'listRobots', canonical: ['components/quiz/popular-page.tsx'], schema: [], sitemap: null, inbound: 'components/layout/footer.tsx' },
  { file: 'sites/[site]/(anime)/quizzes/popular-today/page.tsx', site: 'anime', urls: ['/quizzes/popular-today'], type: 'list', index: 'no', by: 'listRobots' },
  { file: 'sites/[site]/(anime)/search/page.tsx', site: 'anime', urls: ['/search'], type: 'list', index: 'no', by: 'metadata' },
  { file: 'sites/[site]/(anime)/series/page.tsx', site: 'anime', urls: ['/series'], type: 'list', index: 'yes', by: 'open', canonical: ['page'], schema: [], sitemap: 'rows', inbound: 'lib/ux-v1/a0/nav.ts' },
  { file: 'sites/[site]/(anime)/trending/page.tsx', site: 'anime', urls: ['/trending'], type: 'list', index: 'no', by: 'metadata' },
  {
    file: 'sites/[site]/(anime)/trivia/page.tsx', site: 'anime', urls: ['/trivia'], type: 'list', index: 'conditional',
    on: ['keptTriviaIndex()'],
    when: 'noindex while none of the trivia pages it lists is kept in the index',
    canonical: ['page'], schema: ['CollectionPage', 'ItemList', 'ListItem'], sitemap: 'rows', inbound: 'components/layout/footer.tsx',
  },
  { file: 'sites/[site]/(anime)/which-character/[group]/page.tsx', site: 'anime', urls: ['/which-[group]-character-are-you'], type: 'game', index: 'yes', by: 'open', canonical: ['page'], schema: ['BreadcrumbList', 'ListItem'], sitemap: 'which', inbound: 'lib/ux-v1/p3/growth-data.ts' },
  {
    file: 'sites/[site]/(hub)/burrow/page.tsx', site: 'hub', urls: ['/daily'], type: 'game', index: 'conditional',
    on: ['hasContent && (locale === \'en\' || DLE_FR_REVIEWED)'],
    when: 'noindex while the game of the day cannot be read (and for French until its review is recorded)',
    canonical: ['lib/dle/seo.ts'], schema: [], sitemap: 'dle', inbound: 'components/hub/about/hub-about.tsx',
  },
  { file: 'sites/[site]/(hub)/cards/[[...rest]]/page.tsx', site: 'hub', urls: ['/cards/[[...rest]]'], type: 'game', index: 'no', by: 'redirect' },
  { file: 'sites/[site]/(hub)/directory/page.tsx', site: 'hub', urls: ['/directory'], type: 'list', index: 'no', by: 'not-found' },
  {
    file: 'sites/[site]/(hub)/dle-share/[locale]/[game]/[r]/page.tsx', site: 'hub', urls: ['/dle-share/[locale]/[game]/[r]'], type: 'game', index: 'conditional',
    on: ['hasContent && (locale === \'en\' || DLE_FR_REVIEWED)'],
    when: 'noindex while the game of the day cannot be read (and for French until its review is recorded)',
    canonical: ['lib/dle/seo.ts'], schema: [], sitemap: 'share-view', inbound: 'share-view',
  },
  { file: 'sites/[site]/(hub)/fr/credits/page.tsx', site: 'hub', urls: ['/fr/credits'], type: 'trust', index: 'no', by: 'metadata' },
  {
    file: 'sites/[site]/(hub)/fr/daily/page.tsx', site: 'hub', urls: ['/fr/daily'], type: 'game', index: 'conditional',
    on: ['hasContent && (locale === \'en\' || DLE_FR_REVIEWED)'],
    when: 'noindex while the game of the day cannot be read (and for French until its review is recorded)',
    canonical: ['lib/dle/seo.ts'], schema: [], sitemap: 'dle', inbound: 'components/hub/dle/dle-chrome.tsx',
  },
  {
    file: 'sites/[site]/(hub)/fr/kpopdle/page.tsx', site: 'hub', urls: ['/fr/kpopdle'], type: 'game', index: 'conditional',
    on: ['hasContent && (locale === \'en\' || DLE_FR_REVIEWED)'],
    when: 'noindex while the game of the day cannot be read (and for French until its review is recorded)',
    canonical: ['lib/dle/seo.ts'], schema: [], sitemap: 'dle', inbound: 'unread-link',
  },
  {
    file: 'sites/[site]/(hub)/fr/otakudle/dragon-ball/page.tsx', site: 'hub', urls: ['/fr/otakudle/dragon-ball'], type: 'game', index: 'conditional',
    on: ['hasContent && (locale === \'en\' || DLE_FR_REVIEWED)'],
    when: 'noindex while the game of the day cannot be read (and for French until its review is recorded)',
    canonical: ['lib/dle/seo.ts'], schema: [], sitemap: 'dle', inbound: 'unread-link',
  },
  {
    file: 'sites/[site]/(hub)/fr/otakudle/one-piece/page.tsx', site: 'hub', urls: ['/fr/otakudle/one-piece'], type: 'game', index: 'conditional',
    on: ['hasContent && (locale === \'en\' || DLE_FR_REVIEWED)'],
    when: 'noindex while the game of the day cannot be read (and for French until its review is recorded)',
    canonical: ['lib/dle/seo.ts'], schema: [], sitemap: 'dle', inbound: 'unread-link',
  },
  {
    file: 'sites/[site]/(hub)/fr/otakudle/page.tsx', site: 'hub', urls: ['/fr/otakudle'], type: 'game', index: 'conditional',
    on: ['hasContent && (locale === \'en\' || DLE_FR_REVIEWED)'],
    when: 'noindex while the game of the day cannot be read (and for French until its review is recorded)',
    canonical: ['lib/dle/seo.ts'], schema: [], sitemap: 'dle', inbound: 'unread-link',
  },
  { file: 'sites/[site]/(hub)/kpopcards/add/[code]/page.tsx', site: 'hub', urls: ['/kpopcards/add/[code]'], type: 'game', index: 'no', by: 'metadata' },
  { file: 'sites/[site]/(hub)/kpopcards/c/[num]/page.tsx', site: 'hub', urls: ['/kpopcards/c/[num]'], type: 'game', index: 'no', by: 'metadata' },
  { file: 'sites/[site]/(hub)/kpopcards/collection/[group]/page.tsx', site: 'hub', urls: ['/kpopcards/collection/[group]'], type: 'game', index: 'no', by: 'metadata' },
  { file: 'sites/[site]/(hub)/kpopcards/collection/page.tsx', site: 'hub', urls: ['/kpopcards/collection'], type: 'game', index: 'no', by: 'metadata' },
  { file: 'sites/[site]/(hub)/kpopcards/credits/page.tsx', site: 'hub', urls: ['/kpopcards/credits'], type: 'trust', index: 'no', by: 'metadata' },
  {
    file: 'sites/[site]/(hub)/kpopcards/help/page.tsx', site: 'hub', urls: ['/kpopcards/help'], type: 'game', index: 'conditional',
    on: ['!cat'],
    when: 'noindex while the card catalog cannot be read',
    canonical: ['lib/kpopcards/seo.ts'], schema: [], sitemap: 'cards', inbound: 'components/cards/cards-landing.tsx',
  },
  { file: 'sites/[site]/(hub)/kpopcards/idol/[name]/page.tsx', site: 'hub', urls: ['/kpopcards/idol/[name]'], type: 'game', index: 'no', by: 'metadata' },
  { file: 'sites/[site]/(hub)/kpopcards/missions/page.tsx', site: 'hub', urls: ['/kpopcards/missions'], type: 'game', index: 'no', by: 'metadata' },
  {
    file: 'sites/[site]/(hub)/kpopcards/odds/page.tsx', site: 'hub', urls: ['/kpopcards/odds'], type: 'game', index: 'conditional',
    on: ['!cat'],
    when: 'noindex while the card catalog cannot be read',
    canonical: ['lib/kpopcards/seo.ts'], schema: [], sitemap: 'cards', inbound: 'components/cards/cards-landing.tsx',
  },
  { file: 'sites/[site]/(hub)/kpopcards/open/[theme]/page.tsx', site: 'hub', urls: ['/kpopcards/open/[theme]'], type: 'game', index: 'no', by: 'metadata' },
  {
    file: 'sites/[site]/(hub)/kpopcards/page.tsx', site: 'hub', urls: ['/kpopcards'], type: 'game', index: 'conditional',
    on: ['!cat'],
    when: 'noindex while the card catalog cannot be read',
    canonical: ['lib/kpopcards/seo.ts'], schema: [], sitemap: 'cards', inbound: 'components/hub/about/hub-about.tsx',
  },
  { file: 'sites/[site]/(hub)/kpopcards/ranking/page.tsx', site: 'hub', urls: ['/kpopcards/ranking'], type: 'game', index: 'no', by: 'metadata' },
  { file: 'sites/[site]/(hub)/kpopcards/report/page.tsx', site: 'hub', urls: ['/kpopcards/report'], type: 'game', index: 'no', by: 'metadata' },
  { file: 'sites/[site]/(hub)/kpopcards/u/[nickname]/page.tsx', site: 'hub', urls: ['/kpopcards/u/[nickname]'], type: 'game', index: 'no', by: 'metadata' },
  { file: 'sites/[site]/(hub)/kpopcards/wishlist/page.tsx', site: 'hub', urls: ['/kpopcards/wishlist'], type: 'game', index: 'no', by: 'metadata' },
  {
    file: 'sites/[site]/(hub)/kpopdle/page.tsx', site: 'hub', urls: ['/kpopdle'], type: 'game', index: 'conditional',
    on: ['hasContent && (locale === \'en\' || DLE_FR_REVIEWED)'],
    when: 'noindex while the game of the day cannot be read (and for French until its review is recorded)',
    canonical: ['lib/dle/seo.ts'], schema: [], sitemap: 'dle', inbound: 'components/hub/home/home-today.tsx',
  },
  {
    file: 'sites/[site]/(hub)/otakudle/dragon-ball/page.tsx', site: 'hub', urls: ['/otakudle/dragon-ball'], type: 'game', index: 'conditional',
    on: ['hasContent && (locale === \'en\' || DLE_FR_REVIEWED)'],
    when: 'noindex while the game of the day cannot be read (and for French until its review is recorded)',
    canonical: ['lib/dle/seo.ts'], schema: [], sitemap: 'dle', inbound: 'unread-link',
  },
  {
    file: 'sites/[site]/(hub)/otakudle/one-piece/page.tsx', site: 'hub', urls: ['/otakudle/one-piece'], type: 'game', index: 'conditional',
    on: ['hasContent && (locale === \'en\' || DLE_FR_REVIEWED)'],
    when: 'noindex while the game of the day cannot be read (and for French until its review is recorded)',
    canonical: ['lib/dle/seo.ts'], schema: [], sitemap: 'dle', inbound: 'unread-link',
  },
  {
    file: 'sites/[site]/(hub)/otakudle/page.tsx', site: 'hub', urls: ['/otakudle'], type: 'game', index: 'conditional',
    on: ['hasContent && (locale === \'en\' || DLE_FR_REVIEWED)'],
    when: 'noindex while the game of the day cannot be read (and for French until its review is recorded)',
    canonical: ['lib/dle/seo.ts'], schema: [], sitemap: 'dle', inbound: 'components/hub/home/home-today.tsx',
  },
  { file: 'sites/[site]/(hub)/passport/page.tsx', site: 'hub', urls: ['/passport'], type: 'account', index: 'no', by: 'metadata' },
  { file: 'sites/[site]/[...rest]/page.tsx', site: 'hub', urls: ['/[...rest]'], type: 'internal', index: 'no', by: 'not-found' },
  { file: 'sites/[site]/[...rest]/page.tsx', site: 'anime', urls: ['/[...rest]'], type: 'internal', index: 'no', by: 'not-found' },
  { file: 'sites/[site]/about/page.tsx', site: 'hub', urls: ['/about'], type: 'trust', index: 'yes', by: 'open', canonical: ['components/hub/about/hub-about.tsx'], schema: [], sitemap: 'rows', inbound: 'components/hub/dle/dle-chrome.tsx' },
  { file: 'sites/[site]/about/page.tsx', site: 'anime', urls: ['/about'], type: 'trust', index: 'yes', by: 'open', canonical: ['page'], schema: [], sitemap: null, inbound: 'components/layout/footer.tsx' },
  { file: 'sites/[site]/contact/page.tsx', site: 'hub', urls: ['/contact'], type: 'trust', index: 'yes', by: 'open', canonical: ['components/hub/legal/hub-legal-pages.tsx'], schema: [], sitemap: 'rows', inbound: 'components/hub/about/hub-about.tsx' },
  { file: 'sites/[site]/contact/page.tsx', site: 'anime', urls: ['/contact'], type: 'trust', index: 'yes', by: 'open', canonical: ['page'], schema: [], sitemap: null, inbound: 'components/layout/footer.tsx' },
  { file: 'sites/[site]/credits/page.tsx', site: 'hub', urls: ['/credits'], type: 'trust', index: 'no', by: 'metadata' },
  { file: 'sites/[site]/credits/page.tsx', site: 'anime', urls: ['/credits'], type: 'trust', index: 'no', by: 'metadata' },
  { file: 'sites/[site]/dmca/page.tsx', site: 'hub', urls: ['/dmca'], type: 'trust', index: 'yes', by: 'open', canonical: ['components/hub/legal/hub-legal-pages.tsx'], schema: [], sitemap: 'rows', inbound: 'components/hub/legal/hub-legal-pages.tsx' },
  { file: 'sites/[site]/dmca/page.tsx', site: 'anime', urls: ['/dmca'], type: 'trust', index: 'yes', by: 'open', canonical: ['page'], schema: [], sitemap: null, inbound: 'components/layout/footer.tsx' },
  {
    file: 'sites/[site]/legal/page.tsx', site: 'hub', urls: ['/legal'], type: 'trust', index: 'conditional',
    on: ['legalPlaceholders().length === 0'],
    when: 'noindex while a legal fact is still a placeholder',
    canonical: ['app/(site)/legal/page.tsx'], schema: [], sitemap: 'rows', inbound: 'components/hub/about/hub-about.tsx',
  },
  {
    file: 'sites/[site]/legal/page.tsx', site: 'anime', urls: ['/legal'], type: 'trust', index: 'conditional',
    on: ['legalPlaceholders().length === 0'],
    when: 'noindex while a legal fact is still a placeholder',
    canonical: ['app/(site)/legal/page.tsx'], schema: [], sitemap: null, inbound: 'components/layout/ux-v1/ux-footer.tsx',
  },
  { file: 'sites/[site]/login/page.tsx', site: 'hub', urls: ['/login'], type: 'account', index: 'no', by: 'metadata' },
  { file: 'sites/[site]/login/page.tsx', site: 'anime', urls: ['/login'], type: 'account', index: 'no', by: 'metadata' },
  { file: 'sites/[site]/page.tsx', site: 'hub', urls: ['/'], type: 'home', index: 'yes', by: 'open', canonical: ['app/sites/[site]/home-hub.tsx'], schema: [], sitemap: 'rows', inbound: 'components/hub/dle/dle-chrome.tsx' },
  { file: 'sites/[site]/page.tsx', site: 'anime', urls: ['/'], type: 'home', index: 'yes', by: 'open', canonical: ['app/sites/[site]/home-anime.tsx'], schema: [], sitemap: 'rows', inbound: 'lib/ux-v1/a0/nav.ts' },
  { file: 'sites/[site]/privacy/page.tsx', site: 'hub', urls: ['/privacy'], type: 'trust', index: 'yes', by: 'open', canonical: ['page'], schema: [], sitemap: 'rows', inbound: 'components/hub/about/hub-about.tsx' },
  { file: 'sites/[site]/privacy/page.tsx', site: 'anime', urls: ['/privacy'], type: 'trust', index: 'yes', by: 'open', canonical: ['page'], schema: [], sitemap: 'canonical-elsewhere', inbound: 'components/layout/ux-v1/ux-footer.tsx' },
  { file: 'sites/[site]/settings/page.tsx', site: 'hub', urls: ['/settings'], type: 'account', index: 'no', by: 'redirect' },
  { file: 'sites/[site]/settings/page.tsx', site: 'anime', urls: ['/settings'], type: 'account', index: 'no', by: 'metadata' },
  { file: 'sites/[site]/terms/page.tsx', site: 'hub', urls: ['/terms'], type: 'trust', index: 'yes', by: 'open', canonical: ['components/hub/legal/hub-legal-pages.tsx'], schema: [], sitemap: 'rows', inbound: 'components/hub/about/hub-about.tsx' },
  { file: 'sites/[site]/terms/page.tsx', site: 'anime', urls: ['/terms'], type: 'trust', index: 'yes', by: 'open', canonical: ['page'], schema: [], sitemap: null, inbound: 'components/layout/footer.tsx' },
  { file: 'sites/[site]/u/[username]/page.tsx', site: 'hub', urls: ['/u/[username]'], type: 'account', index: 'no', by: 'redirect' },
  { file: 'sites/[site]/u/[username]/page.tsx', site: 'anime', urls: ['/u/[username]'], type: 'account', index: 'no', by: 'metadata' },
];

export interface PageTree {
  /** The folder, from src/app. Every page.tsx under it is covered, except the files of `except`. */
  readonly dir: string;
  readonly site: Site;
  /** The proof the test runs for the tree. */
  readonly proof: 'admin' | 'metadata' | 'verse-gate' | 'community-gate';
  /** Pages under the folder that have an entry of their own in PAGES. */
  readonly except: readonly string[];
  /** The pages the reader does not call "no" from their own metadata and layouts: what only the proof of the tree closes. */
  readonly openIfPublic: number;
}

export const PAGE_TREES: readonly PageTree[] = [
  { dir: '(site)/admin', site: 'kpop', proof: 'admin', except: [], openIfPublic: 0 },
  { dir: 'sites/[site]/(anime)/admin', site: 'anime', proof: 'metadata', except: [], openIfPublic: 0 },
  { dir: 'sites/[site]/(hub)/door-panel', site: 'hub', proof: 'metadata', except: [], openIfPublic: 0 },
  { dir: '(site)/verse', site: 'kpop', proof: 'verse-gate', except: ['(site)/verse/page.tsx', '(site)/verse/promises/page.tsx'], openIfPublic: 33 },
  { dir: 'cm-k', site: 'kpop', proof: 'community-gate', except: [], openIfPublic: 8 },
  { dir: 'sites/[site]/cm', site: 'hub', proof: 'community-gate', except: [], openIfPublic: 16 },
];

// The gaps known today, one line each: kind, site, file. The test computes the same list from the code and compares the
// two exactly. A gap that closes fails the test until its line is removed. A new gap fails the test until it is fixed.
//   sitemap         a page that can be indexed and that the sitemap of its site does not list, with no reason the test
//                   can check ('canonical-elsewhere' and 'left-out' are reasons, not gaps).
//   inbound         a page that can be indexed and for which no link was found on its site: none the reader computes
//                   and none named in UNREAD_LINKS.
//   empty-metadata  the metadata can answer `{}` (no canonical, the robots of the layout) on a path the page does not
//                   close with a not-found or a redirect. An empty answer the test proves cannot be reached is not one:
//                   gameMetadata of lib/dle/page-meta.ts answers `{}` for a game GAME_SEO does not know, and the test
//                   executes GAME_SEO on the game each page passes.
//   canonical       an answer that can be indexed sets no canonical.
//   listed-noindex  a page that is never indexed and that the sitemap lists.
export const KNOWN_GAPS: readonly string[] = [
  'inbound kpop (site)/g/[slug]/page.tsx',
  'sitemap anime sites/[site]/(anime)/leaderboard/page.tsx',
  'sitemap anime sites/[site]/(anime)/quizzes/page.tsx',
  'sitemap anime sites/[site]/(anime)/quizzes/popular-this-week/page.tsx',
  'sitemap anime sites/[site]/about/page.tsx',
  'sitemap anime sites/[site]/contact/page.tsx',
  'sitemap anime sites/[site]/dmca/page.tsx',
  'sitemap anime sites/[site]/legal/page.tsx',
  'sitemap anime sites/[site]/terms/page.tsx',
  'sitemap kpop (site)/g/[slug]/page.tsx',
];

// Links the reader cannot compute. These are not gaps: the link is written, and its address comes from an item of a list
// or from a lookup, which the reader does not follow. One line for each page:
//   link  the file that writes the link, from src/. A page of the site must be able to load it.
//   href  the source text of the `href`, as written. The test finds it in `link`; when it is gone the test fails.
//   list  the list the href walks. The test executes it (LINK_LISTS): the address of the page must be in it, and the
//         file must name what the list is read with.
// What is not proven: that this href, at run time, gives this address. The test proves the href is written, that the
// file can be loaded, and that the list holds the address. A line whose page gets a link the reader can compute fails
// the test until the line is removed and `inbound` names the file.
export interface UnreadLink {
  readonly file: string;
  readonly site: Site;
  readonly link: string;
  readonly href: string;
  readonly list: 'themes' | 'dle-games';
}

export const UNREAD_LINKS: readonly UnreadLink[] = [
  { file: '(site)/kpop-awards-quiz/page.tsx', site: 'kpop', link: 'components/group/ux-v1/theme-page.tsx', href: '`/${t.slug}`', list: 'themes' },
  { file: '(site)/kpop-company-quiz/page.tsx', site: 'kpop', link: 'components/group/ux-v1/theme-page.tsx', href: '`/${t.slug}`', list: 'themes' },
  { file: '(site)/kpop-dance-quiz/page.tsx', site: 'kpop', link: 'components/group/ux-v1/theme-page.tsx', href: '`/${t.slug}`', list: 'themes' },
  { file: '(site)/kpop-debut-quiz/page.tsx', site: 'kpop', link: 'components/group/ux-v1/theme-page.tsx', href: '`/${t.slug}`', list: 'themes' },
  { file: '(site)/kpop-discography-quiz/page.tsx', site: 'kpop', link: 'components/group/ux-v1/theme-page.tsx', href: '`/${t.slug}`', list: 'themes' },
  { file: '(site)/kpop-drama-variety-quiz/page.tsx', site: 'kpop', link: 'components/group/ux-v1/theme-page.tsx', href: '`/${t.slug}`', list: 'themes' },
  { file: '(site)/kpop-fandom-quiz/page.tsx', site: 'kpop', link: 'components/group/ux-v1/theme-page.tsx', href: '`/${t.slug}`', list: 'themes' },
  { file: '(site)/kpop-groups-quiz/page.tsx', site: 'kpop', link: 'components/group/ux-v1/theme-page.tsx', href: '`/${t.slug}`', list: 'themes' },
  { file: '(site)/kpop-history-quiz/page.tsx', site: 'kpop', link: 'components/group/ux-v1/theme-page.tsx', href: '`/${t.slug}`', list: 'themes' },
  { file: '(site)/kpop-idol-quiz/page.tsx', site: 'kpop', link: 'components/group/ux-v1/theme-page.tsx', href: '`/${t.slug}`', list: 'themes' },
  { file: 'sites/[site]/(hub)/fr/kpopdle/page.tsx', site: 'hub', link: 'components/hub/dle/burrow-board.tsx', href: 'withBasePath(localePath(g.path, locale))', list: 'dle-games' },
  { file: 'sites/[site]/(hub)/fr/otakudle/dragon-ball/page.tsx', site: 'hub', link: 'components/hub/dle/dle-game-page.tsx', href: 'withBasePath(localePath(x.path, locale))', list: 'dle-games' },
  { file: 'sites/[site]/(hub)/fr/otakudle/one-piece/page.tsx', site: 'hub', link: 'components/hub/dle/dle-game-page.tsx', href: 'withBasePath(localePath(x.path, locale))', list: 'dle-games' },
  { file: 'sites/[site]/(hub)/fr/otakudle/page.tsx', site: 'hub', link: 'components/hub/dle/dle-game.tsx', href: 'withBasePath(localePath(dleGame(\'otakudle\').path, locale))', list: 'dle-games' },
  { file: 'sites/[site]/(hub)/otakudle/dragon-ball/page.tsx', site: 'hub', link: 'components/hub/dle/dle-game-page.tsx', href: 'withBasePath(localePath(x.path, locale))', list: 'dle-games' },
  { file: 'sites/[site]/(hub)/otakudle/one-piece/page.tsx', site: 'hub', link: 'components/hub/dle/dle-game-page.tsx', href: 'withBasePath(localePath(x.path, locale))', list: 'dle-games' },
];

// Pages the producer of a sitemap leaves out by a written decision. Not gaps.
//   where  the file that holds the decision, from src/.
//   words  a run of words of the comment that states it.
// The test proves two things only: the comment is still there, and the producer still does not list the page.
export interface SitemapDecision {
  readonly file: string;
  readonly site: Site;
  readonly where: string;
  readonly words: string;
}

export const SITEMAP_DECISIONS: readonly SitemapDecision[] = [
  { file: '(site)/u/[username]/page.tsx', site: 'kpop', where: 'app/sitemap.ts', words: '/u/ profile pages are intentionally NOT in the' },
];
