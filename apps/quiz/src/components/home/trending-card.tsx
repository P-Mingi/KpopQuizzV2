import Link from 'next/link';
import Image from 'next/image';
import { QuizTypeBadge, mapDbTypeToKey } from '@/components/ui/quiz-type-badge';
import { QuizTypeIcon } from '@/components/quiz/quiz-type-icon';
import { GroupLogo } from '@/components/ui/group-logo';
import { formatCount } from '@/lib/utils';
import { avgScorePct } from '@/lib/quiz/scoring';
import { deskByline } from '@/lib/anime/desks';
import { showPlays } from '@/lib/anime/plays';

import type { QuizCardData } from '@/lib/db/types';

interface Props {
  quiz: QuizCardData;
  /** Mark as high-priority for LCP (first few visible cards). */
  priority?: boolean;
}

/**
 * Wide banner card used in the horizontal "Trending this week" scroller on
 * the home page. Shows a cover banner (or a type-tinted gradient fallback),
 * type badge, plays and avg-score chips, then title + creator.
 */
export function TrendingCard({ quiz, priority = false }: Props) {
  const typeKey = mapDbTypeToKey(quiz.quiz_type);
  const avgPct = avgScorePct(quiz);

  return (
    <Link
      href={`/q/${quiz.slug}`}
      className="block w-[220px] flex-shrink-0 bg-surface rounded-[14px] overflow-hidden border border-default hover:border-accent transition-colors"
    >
      {/* Banner */}
      <div className="h-[100px] relative overflow-hidden">
        {quiz.cover_image_url ? (
          <Image
            src={quiz.cover_image_url}
            alt={`${quiz.title} quiz cover`}
            fill
            className="object-cover"
            sizes="220px"
            priority={priority}
            loading={priority ? 'eager' : 'lazy'}
          />
        ) : (
          <div
            className="w-full h-full flex items-center justify-center"
            style={{
              background: `linear-gradient(135deg, ${quiz.display_color}, var(--bg-accent-subtle))`,
            }}
          >
            <GroupLogo
              groupName={quiz.group_name}
              displayColor={quiz.display_color}
              textColor={quiz.text_color}
              size={56}
            />
          </div>
        )}

        {/* Bottom-dark gradient so text is readable on top of the cover */}
        <div
          className="absolute inset-0"
          style={{ background: 'linear-gradient(to top, rgba(0,0,0,0.45), transparent 55%)' }}
        />

        {/* Type badge */}
        <div className="absolute top-2 left-2 flex items-center gap-1">
          <QuizTypeIcon type={typeKey} size={14} color="#fff" />
          <QuizTypeBadge type={typeKey} size="sm" className="backdrop-blur-sm" />
        </div>

        {/* Plays + rating chips */}
        {showPlays(quiz.play_count) ? (
          <span className="absolute bottom-2 right-2 text-[10px] text-white font-medium tabular-nums drop-shadow">
            {formatCount(quiz.play_count)} plays
          </span>
        ) : null}
        {avgPct !== null && (
          <span className="absolute bottom-2 left-2 text-[10px] font-semibold text-combo drop-shadow tabular-nums">
            {avgPct}%
          </span>
        )}
      </div>

      {/* Body */}
      <div className="px-3 py-2.5">
        <p className="text-[13px] font-semibold text-primary line-clamp-2 leading-tight">
          {quiz.title}
        </p>
        <p className="text-[10px] text-tertiary mt-[3px] truncate">by {deskByline(quiz.creator_username, quiz.group_slug) ?? quiz.creator_username}</p>
      </div>
    </Link>
  );
}
