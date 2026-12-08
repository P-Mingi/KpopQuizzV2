import { ImageResponse } from 'next/og';

import { createServerClient } from '@/lib/supabase/server';
import { siteAddress } from '@/lib/site/brand';
import { SITE } from '@/lib/site/registry';
import { forSite } from '@/lib/site/scope';
import { bigMarkTree } from '@/lib/og/big-mark';
import { ogFamily, ogText } from '@/lib/og/families';
import { ogFonts, rabbitDataUri } from '@/lib/og/assets';
import { groupAbbreviation, kpopCard, quizHeadingSize } from '@/lib/og/kpop-card';
import { quizShownTitle } from '@/lib/seo/quiz-meta';
import { isQuizHeadFrozen } from '@/lib/seo/quiz-title-overrides';

import type { NextRequest } from 'next/server';

// The share card of a quiz page (og:image of /q/{slug}, the Discord flex embed, the Reddit image post). No picture of any kind on any site:
// the anime and hub builds draw the Big mark family (BRAND-OG-1), the kpop build draws the text card of its group cards (SEO-2 A7-10). The H5
// cover card is gone: it baked quizzes.cover_image_url (a creator's upload or a third-party host, never verified) into the image, and the
// ?overlay, ?opacity, ?hook, ?title, ?s and ?t parameters and the saved share_card only dressed that cover, so the card no longer reads them.

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ slug: string }> },
): Promise<Response> {
  const { slug } = await params;

  const supabase = await createServerClient();

  // anime and hub (lot BRAND-OG-1, BRAND-OG.md 3.3 fix B): the family "Big mark", the title and the number of questions on the ground of the site. quizzes.cover_image_url (set by a
  // creator, never verified) is not selected, so it can never be drawn. The kpop build draws its text card below (SEO-2 A7-10).
  if (SITE.id !== 'kpop') {
    // The quiz of this site only (check-site-scope): an anime card never draws a kpop quiz of the same slug, and the hub, which has no quiz, answers 404.
    const { data: row } = await forSite(supabase.from('quizzes').select('title, question_count').eq('slug', slug).eq('status', 'published')).single();
    if (!row) return new Response('Not found', { status: 404 });
    const q = row as { title: string; question_count: number | null };
    const spec = ogFamily('anime-quiz', { title: q.title, questionCount: q.question_count ?? 0 });
    return new ImageResponse(bigMarkTree(spec, { rabbit: rabbitDataUri() }) as never, {
      width: 1200,
      height: 630,
      fonts: ogFonts().map((f) => ({ ...f })),
      headers: { 'cache-control': 'public, max-age=3600, s-maxage=86400, stale-while-revalidate=604800' },
    });
  }

  // The kpop build (SEO-2 A7-10): the text card of the group cards (lib/og/kpop-card.tsx), no picture. The title is the one the page shows in
  // its H1 (quizShownTitle: the qualified title of A7-01 for a generic "{group} quiz", the creator's title otherwise; the narrow test on a page
  // of the freeze list), and the count is the page's (the length of its questions). cover_image_url and groups.logo_url are not selected.
  const { data: quiz } = await supabase
    .from('quizzes')
    .select('title, slug, quiz_type, difficulty, questions, groups!inner (name, slug, fandom_name, display_color, text_color)')
    .eq('slug', slug)
    .eq('status', 'published')
    .single();

  if (!quiz) return new Response('Not found', { status: 404 });

  const row = quiz as unknown as {
    title: string;
    slug: string;
    quiz_type: string;
    difficulty: string;
    questions: unknown;
    groups: { name: string; slug: string; fandom_name: string | null; display_color: string | null; text_color: string | null };
  };
  const shown = quizShownTitle({
    title: row.title, groupName: row.groups.name, groupSlug: row.groups.slug, fandomName: row.groups.fandom_name,
    quizType: row.quiz_type, difficulty: row.difficulty, questions: row.questions, frozen: isQuizHeadFrozen(row.slug),
  });
  const heading = ogText(shown, 110) || shown.slice(0, 110);
  const count = Array.isArray(row.questions) ? row.questions.length : 0;

  return new ImageResponse(
    kpopCard({
      pill: { text: groupAbbreviation(row.groups.name), background: row.groups.display_color ?? '#D4537E', color: row.groups.text_color ?? '#FFFFFF', size: 112 },
      heading,
      headingSize: quizHeadingSize(heading),
      line: null,
      stats: count > 0 ? [{ value: count.toLocaleString('en-US'), label: count === 1 ? 'question' : 'questions' }] : [],
      address: siteAddress(),
    }),
    { width: 1200, height: 630 },
  );
}
