import Link from 'next/link';
import { isMiniQuiz } from '@/lib/quiz/mini-quiz';
import Image from 'next/image';

import { formatCount } from '@/lib/utils';
import { cardAnchorTitle } from '@/lib/seo/card-title';
import { isConfiguredImageHost } from '@/lib/image-hosts';
import { withBasePath } from '@/lib/site/base-path';
import { generalKpopFallbackCover } from '@/lib/ux-v1/a0/general-kpop-cover';
import { coverArt } from '@/lib/ux-v1/a0/home-art';
import { IS_KPOP } from '@/lib/site/genre';
import { groupPhotoUrl, photoFocal, SERIES_ART } from '@/lib/ux-v1/a0/group-photos';
import { QUIZ_TYPE_GLYPH, TYPE_GLYPHS } from '@/lib/ux-v1/a0/type-glyphs';
import { recordedPhotoOrNull } from '@/lib/ux-v1/a0/unrecorded-photos';
import { newBelow } from '@/lib/anime/plays';

/** The type glyph of the typographic cover (own tiny map: this card is imported by
 *  legacy client lists, so it must not pull the whole icon set flag-off). */
function TypeGlyph({ quizType }: { quizType: string }): React.ReactElement {
  const [viewBox, inner] = TYPE_GLYPHS[QUIZ_TYPE_GLYPH[quizType] ?? 't-classic'];
  return <svg className="ux-ico" viewBox={viewBox} aria-hidden="true" focusable="false" dangerouslySetInnerHTML={{ __html: inner }} />;
}

import type { QuizCardData } from '@/lib/db/types';

// Below this many plays the footer says "New" instead of a low count. DISPLAY
// ONLY, the same rule as the legacy card (components/ui/quiz-card.tsx): the real
// play_count is never changed.
const NEW_QUIZ_PLAY_THRESHOLD = 7;

const LEVEL: Record<string, { n: 1 | 2 | 3; label: string }> = {
  easy: { n: 1, label: 'Easy' },
  medium: { n: 2, label: 'Medium' },
  hard: { n: 3, label: 'Hard' },
};

/** Difficulty bars (17.11): 3 bars 3px wide, 5/8/11 px tall, pink up to the level. */
export function LevelBars({ level }: { level: 1 | 2 | 3 }): React.ReactElement {
  return <span className="ux-lvb" data-l={level} aria-hidden="true"><i /><i /><i /></span>;
}

/** Level word + bars, for any quiz row ("Easy", "Medium", "Hard"). */
export function levelOf(difficulty: string | null | undefined): { n: 1 | 2 | 3; label: string } {
  return LEVEL[(difficulty ?? '').toLowerCase()] ?? { n: 2, label: 'Medium' };
}

export type UxQuizCardData = Pick<QuizCardData,
  'slug' | 'title' | 'group_name' | 'group_slug' | 'quiz_type' | 'difficulty' | 'play_count' | 'cover_image_url'> & { fandom_name?: string | null | undefined;
  /** KQ-FIX-1 P4: the question count, when the caller has it; 1 to 4 shows the "Mini quiz" badge. */
  question_count?: number | null | undefined };

/** One of five kit gradients for a typographic cover, by group (the same group always gets the same one). */
function fbTone(seed: string): number {
  let n = 0;
  for (let i = 0; i < seed.length; i++) n = (n + seed.charCodeAt(i)) % 5;
  return n;
}

interface UxQuizCardProps {
  /** Plays under which the card says "New". Default: the card's rule. The OtakuQuiz home keeps its own (7). */
  newFrom?: number | undefined;
  quiz: UxQuizCardData;
  /** Heading level of the title (h3 in section grids, as the prototype). */
  titleAs?: 'h2' | 'h3' | 'p' | undefined;
  /** First row above the fold: eager-load the photo. */
  priority?: boolean | undefined;
  /** next/image sizes; the default matches the 4 / 3 / 72vw grid. */
  sizes?: string | undefined;
  className?: string | undefined;
  /** Preview mode (create step 3, "How it will look"): the same card without the link,
   *  for a draft that has no /q/<slug> yet. Its cover may be a data: or blob: URL (a
   *  plain <img>; next/image and the host list refuse them). The card is one image
   *  for assistive tech, named by `previewLabel` (default "Preview: title, group, level"). */
  preview?: boolean | undefined;
  previewLabel?: string | undefined;
  /** UX-2 (Trending on kpopquiz.org): the position in the list, drawn on the cover from 1100 px up only. Absent: the card as it was. */
  rank?: number | undefined;
  /** UX-2: the group's name as a chip on the cover (desktop). Absent: the card as it was. */
  groupTag?: boolean | undefined;
}

const DEFAULT_SIZES = '(max-width: 760px) 72vw, (max-width: 1100px) 33vw, 262px';

/**
 * UX v11.2 quiz card (DESIGN-SPEC 17.11). Bordered (--line), radius 18, the photo
 * FLUSH with the card (4:3, no radius of its own), then the group eyebrow (pink
 * ink), the title (2 lines max) and the footer: difficulty bars + level on the
 * left, plays (or "New") on the right. A real crawlable <a href="/q/{slug}">.
 * Cover rule: the quiz's own cover_image_url (never a file of public/idols, SEO-2 A7-04), else the
 * group's credited Commons photo (groupPhotoUrl), else the fallback cover of lib/ux-v1/a0/general-kpop-cover.ts (none
 * since the owner's "Retire" of 2026-12-07, R1-G6), else the typographic cover (type glyph +
 * group name). Server component; in a stacked phone list use <UxQuizGrid stack>.
 */
export function UxQuizCard({ quiz, titleAs: T = 'h3', priority, sizes = DEFAULT_SIZES, className, preview, previewLabel, rank, groupTag, newFrom }: UxQuizCardProps): React.ReactElement {
  const local = preview && quiz.cover_image_url && /^(data:image\/|blob:)/.test(quiz.cover_image_url) ? quiz.cover_image_url : null;
  const stored = local ? null : recordedPhotoOrNull(quiz.cover_image_url);
  const own = stored && isConfiguredImageHost(stored) ? stored : null;
  const groupPhoto = local ? null : groupPhotoUrl(quiz.group_slug);
  // The fallback cover of General K-pop (null for every group since the owner's "Retire" of 2026-12-07): the typographic cover shows.
  const general = !own && !local && !groupPhoto ? generalKpopFallbackCover(quiz.group_slug) : null;
  const photo = own ?? groupPhoto ?? general;
  const level = levelOf(quiz.difficulty);
  const plays = quiz.play_count < (newFrom ?? newBelow(NEW_QUIZ_PLAY_THRESHOLD)) ? 'New' : `${formatCount(quiz.play_count)} plays`;

  // HOME-ICONS (kpopquiz.org, owner 2026-12-26): with no photo at all, the drawing of the quiz type fills the cover. It is a background, so the cover
  // keeps its box; the group name stays in the markup (the eyebrow under the cover shows it).
  const art = IS_KPOP && !photo && !local ? <i className="ux-art" style={{ backgroundImage: `url(${coverArt(quiz.quiz_type)})` }} aria-hidden="true" /> : null;
  const cover = (
    local ? (
      // eslint-disable-next-line @next/next/no-img-element -- a draft's data: / blob: cover (preview only)
      <img src={local} alt="" className="ux-qcov-img" style={{ objectPosition: 'center 25%' }} />
    ) : photo ? (
      <Image
        src={photo}
        alt=""
        fill
        sizes={sizes}
        priority={priority === true}
        className="ux-qcov-img"
        style={{ objectPosition: own ? 'center 25%' : general ? 'center' : photoFocal(quiz.title) }}
      />
    ) : (
      groupTag ? (
        // UX-2: the typographic cover of the kpopquiz.org home cards: a gradient of the kit chosen by group, the group name at the bottom left, the mascot at the top right.
        <div className={`ux-qcov-fb kqh-fb kqh-fb-${fbTone(quiz.group_slug ?? quiz.group_name)}`}>
          {art ? null : <Image src={withBasePath('/mascot/mascot-default.png')} alt="" width={36} height={36} className="kqh-fbm" />}
          <span className="ux-fbn">{art}{quiz.group_name}</span>
        </div>
      ) : (
        <div className="ux-qcov-fb">
          <span className="ux-fbn">{art ?? <TypeGlyph quizType={quiz.quiz_type} />}{quiz.group_name}</span>
        </div>
      )
    )
  );
  const body = (
    <>
      {/* KQ-FIX-1 P4: a quiz under 5 questions says "Mini quiz" on its cover (lib/quiz/mini-quiz.ts); otherwise the cover is the
          one it always was (no extra child). */}
      {groupTag || rank !== undefined
        ? (
          <div className="ux-qcov">
            {cover}
            {isMiniQuiz(quiz.question_count) ? <span className="ux-mini ux-qmini">Mini quiz</span> : null}
            {groupTag ? <span className="ux-qtag">{quiz.group_name}</span> : null}
            {rank !== undefined ? <span className="ux-qrank" aria-hidden="true">{rank}</span> : null}
          </div>
        )
        : isMiniQuiz(quiz.question_count)
          ? <div className="ux-qcov">{cover}<span className="ux-mini ux-qmini">Mini quiz</span></div>
          : <div className="ux-qcov">{cover}</div>}
      <div className="ux-qb">
        <span className="ux-qg">{quiz.group_name}</span>
        <T className="ux-qt">{preview ? quiz.title : cardAnchorTitle({ title: quiz.title, groupName: quiz.group_name, groupSlug: quiz.group_slug, fandomName: quiz.fandom_name, quizType: quiz.quiz_type, difficulty: quiz.difficulty })}</T>
        <div className="ux-qf">
          <span className="ux-qlv"><LevelBars level={level.n} />{level.label}</span>
          <span className="ux-qpl">{plays}</span>
        </div>
      </div>
    </>
  );
  const cls = ['ux-qcard', preview ? 'is-preview' : '', className ?? ''].filter(Boolean).join(' ');
  const card = preview
    ? <div className={cls} role="img" aria-label={previewLabel ?? `Preview: ${quiz.title}, ${quiz.group_name}, ${level.label}`}>{body}</div>
    : <Link href={`/q/${quiz.slug}`} className={cls} prefetch={false}>{body}</Link>;
  // Run O1, lane O2: on the anime build the slot dresses a card with no picture of its own (empty on kpop: lib/ux-v1/a0/group-photos.ts).
  return SERIES_ART.dress ? SERIES_ART.dress(card, quiz) : card;
}

/** Card grid: 4 columns (3 under 1100), a snap scroller on phones, or with
 *  `stack` a list of bordered rows with a 96px square thumb (17.11 mobile). */
export function UxQuizGrid({ children, stack, columns = 4, className }: {
  children: React.ReactNode; stack?: boolean; columns?: 3 | 4; className?: string;
}): React.ReactElement {
  const cls = ['ux-qgrid', stack ? 'ux-qgrid-stack' : '', columns === 3 ? 'ux-qgrid-3' : '', className ?? ''].filter(Boolean).join(' ');
  return <div className={cls}>{children}</div>;
}
