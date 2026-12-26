// AD-1: the panel's search over players, quizzes and groups, with the service key. Call only after requireAdmin. The text is cut to
// letters, digits, spaces, "_" and "-" before it reaches a filter.
import { createServiceRoleClient } from '@/lib/supabase/server';
import { siteConfig } from '@/lib/site/registry';

import type { SiteId } from '@/lib/site/types';

export interface SearchHit {
  readonly kind: 'joueur' | 'quiz' | 'groupe';
  readonly title: string;
  readonly detail: string;
  readonly href: string | null;
}

export function searchText(raw: string | undefined): string {
  return (raw ?? '').replace(/[^\p{L}\p{N} _-]+/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, 50);
}

export async function adminSearch(q: string, site: SiteId | null): Promise<{ hits: SearchHit[]; failed: boolean }> {
  const text = searchText(q);
  if (text.length < 2) return { hits: [], failed: false };
  const like = `%${text.replace(/_/g, '\\_')}%`;
  const db = createServiceRoleClient();

  let quizzes = db.from('quizzes').select('title, slug, status, site_id').ilike('title', like);
  let groups = db.from('groups').select('name, site_id').ilike('name', like);
  if (site) {
    quizzes = quizzes.eq('site_id', site);
    groups = groups.eq('site_id', site);
  }
  const [players, quizRows, groupRows] = await Promise.all([
    db.from('profiles').select('username, display_name, banned_at').or(`username.ilike.${like},display_name.ilike.${like}`).limit(8),
    quizzes.order('play_count', { ascending: false }).limit(8),
    groups.limit(5),
  ]);

  const url = (id: unknown): string => siteConfig(id === 'anime' ? 'anime' : 'kpop').url;
  const hits: SearchHit[] = [
    ...((players.data ?? []) as Array<{ username: string; display_name: string | null; banned_at: string | null }>).map((p) => ({
      kind: 'joueur' as const,
      title: p.username,
      detail: [p.display_name, p.banned_at ? 'banni' : null].filter(Boolean).join(' · '),
      href: `${url('kpop')}/u/${encodeURIComponent(p.username)}`,
    })),
    ...((quizRows.data ?? []) as Array<{ title: string; slug: string; status: string; site_id: string }>).map((z) => ({
      kind: 'quiz' as const,
      title: z.title,
      detail: `${z.site_id === 'anime' ? 'OtakuQuiz' : 'KpopQuiz'} · ${z.status === 'published' ? 'en ligne' : 'hors ligne'}`,
      href: z.status === 'published' ? `${url(z.site_id)}/q/${encodeURIComponent(z.slug)}` : null,
    })),
    ...((groupRows.data ?? []) as Array<{ name: string; site_id: string }>).map((g) => ({
      kind: 'groupe' as const,
      title: g.name,
      detail: g.site_id === 'anime' ? 'OtakuQuiz' : 'KpopQuiz',
      href: null,
    })),
  ];
  return { hits, failed: Boolean(players.error || quizRows.error || groupRows.error) };
}
