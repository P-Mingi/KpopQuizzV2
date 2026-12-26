import { UxRow } from '@/components/ux-v1/panel';
import { levelOf } from '@/components/ux-v1/quiz-card';
import { isConfiguredImageHost } from '@/lib/image-hosts';
import { cardAnchorOf } from '@/lib/seo/card-title';
import { groupPhotoUrl, photoFocal, SERIES_ART } from '@/lib/ux-v1/a0/group-photos';
import { QUIZ_TYPE_ICON, QUIZ_TYPE_LABEL } from '@/lib/ux-v1/a0/icons';
import { recordedPhotoOrNull } from '@/lib/ux-v1/a0/unrecorded-photos';
import { ageLabel, comma } from '@/lib/ux-v1/p1/format';
import { IS_KPOP } from '@/lib/site/genre';
import { typeArt } from '@/lib/ux-v1/a0/home-art';

import { NewThumb } from './new-thumb';

import type { QuizCardData } from '@/lib/db/types';

import type { ThumbCandidate } from './new-thumb';

/** All time best (16.7): numbered, no thumbnails; top 3 numbers pink-ink (17.1).
 *  Real play_count order; each row is a real /q/{slug} link. */
export function BestRows({ quizzes }: { quizzes: QuizCardData[] }): React.ReactElement {
  return (
    <div className="ux-rows">
      {quizzes.map((q, i) => (
        <UxRow
          key={q.id}
          href={`/q/${q.slug}`}
          prefetch={false}
          lead={<span className={`ux-rn${i < 3 ? ' is-top' : ''}`} aria-hidden="true">{i + 1}</span>}
          title={cardAnchorOf(q)}
          sub={<span className="ux-num">{q.group_name} · {comma(q.play_count)} {q.play_count === 1 ? 'play' : 'plays'}</span>}
        />
      ))}
    </div>
  );
}

/** New quiz thumb: the quiz card's cover rule (the quiz's own cover, else the group
 *  photo) over the type glyph, which shows alone when none exists or every picture
 *  fails (new-thumb.tsx). Owner requests 2026-10-03 (the picture instead of the glyph
 *  of 16.7) and 2026-10-04 (bigger, never grey). SEO-2 P1-G1 (rulebook 6.6, no group
 *  logo): groups.logo_url is never a candidate; the glyph is the fallback. */
function newThumbCandidates(q: QuizCardData): ThumbCandidate[] {
  const cover = recordedPhotoOrNull(q.cover_image_url);
  const own = cover && isConfiguredImageHost(cover) ? cover : null;
  const group = groupPhotoUrl(q.group_slug);
  const out: ThumbCandidate[] = [];
  if (own) out.push({ src: own, position: 'center 25%' });
  if (group) out.push({ src: group, position: photoFocal(q.title) });
  return out.filter((c, i) => out.findIndex((o) => o.src === c.src) === i);
}

/** New quizzes (16.7): the quiz picture, group, type and level, age. */
export function NewRows({ quizzes, now }: { quizzes: QuizCardData[]; now: Date }): React.ReactElement {
  return (
    <div className="ux-rows">
      {quizzes.map((q) => (
        <UxRow
          key={q.id}
          href={`/q/${q.slug}`}
          prefetch={false}
          lead={SERIES_ART.avatar && newThumbCandidates(q).length === 0
            ? <span className="anime-o2-art-thumb" aria-hidden="true">{SERIES_ART.avatar(q.group_slug, q.group_name)}</span>
            : <NewThumb candidates={newThumbCandidates(q)} icon={QUIZ_TYPE_ICON[q.quiz_type] ?? 't-classic'} art={IS_KPOP ? typeArt(q.quiz_type) : undefined} />}
          title={cardAnchorOf(q)}
          sub={`${q.group_name} · ${QUIZ_TYPE_LABEL[q.quiz_type] ?? 'Classic'} · ${levelOf(q.difficulty).label}`}
          end={<span className="ux-num">{ageLabel(q.created_at, now)}</span>}
        />
      ))}
    </div>
  );
}
