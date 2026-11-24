// COMMUNITY-1 lane B (plan 8.6): quiz cards and result cards. A pasted quiz URL of the allowed site becomes a card; "Share my
// score" reads the play row on the server, so the score on a result card cannot be edited. Server only.
//
// Cross-site rule: kpop quizzes only in kpop spaces, anime quizzes only in anime spaces, both in the Bunnyverse Lounge.

import { netOrigin } from '@/lib/site/registry';

import type { NetOriginEnv } from '@/lib/site/registry';
import type { SiteId } from '../types';

export interface QuizCardData {
  id: string;
  site: SiteId;
  slug: string;
  title: string;
  /** The group or series name, when the quiz has one. */
  subject: string | null;
  questions: number | null;
  /** An absolute URL on the quiz's own site. */
  href: string;
}

export interface PlayRow { id: string; quiz_id: string; player_id: string; score: number; total: number }

export interface QuizReader {
  bySlug(site: SiteId, slug: string): Promise<QuizCardData | null>;
  /** A quiz of one of `sites` (the sites the asking space may show): never a quiz of another site. */
  byId(id: string, sites: readonly SiteId[]): Promise<QuizCardData | null>;
  play(playId: string): Promise<PlayRow | null>;
}

/** Which quiz sites a space of `spaceSite` may show. */
export function quizSitesFor(spaceSite: SiteId): readonly SiteId[] {
  return spaceSite === 'hub' ? ['kpop', 'anime'] : [spaceSite];
}
export const quizAllowedInSpace = (quizSite: SiteId, spaceSite: SiteId): boolean => quizSitesFor(spaceSite).includes(quizSite);

const SLUG_RE = /^[a-z0-9][a-z0-9-]{0,119}$/;

/** `https://kpopquiz.org/q/{slug}` or `https://bunnyverse.org/anime/q/{slug}` (or the hub's own). Anything else is null. */
export function parseQuizUrl(raw: string, env: NetOriginEnv): { site: SiteId; slug: string } | null {
  let u: URL;
  try { u = new URL(raw.trim()); } catch { return null; }
  if ((u.protocol !== 'https:' && u.protocol !== 'http:') || u.username || u.password) return null;
  const kpop = new URL(netOrigin('kpop', env)).origin;
  const hub = new URL(netOrigin('hub', env)).origin;
  let site: SiteId;
  let path = u.pathname;
  if (u.origin === kpop) site = 'kpop';
  else if (u.origin === hub) {
    if (path === '/anime' || path.startsWith('/anime/')) { site = 'anime'; path = path.slice('/anime'.length) || '/'; } else site = 'hub';
  } else return null;
  const m = /^\/q\/([^/]+)\/?$/.exec(path);
  if (!m || !SLUG_RE.test(m[1]!)) return null;
  return { site, slug: m[1]! };
}

/** The URLs of a body that are quiz URLs (the composer shows a card for the first one). */
export function firstQuizUrl(body: string, env: NetOriginEnv): { site: SiteId; slug: string } | null {
  for (const m of body.matchAll(/https?:\/\/[^\s<>"'`]+/gi)) {
    const r = parseQuizUrl(m[0].replace(/[.,;:!?)\]}'"]+$/, ''), env);
    if (r) return r;
  }
  return null;
}

export const quizHref = (site: SiteId, slug: string, env: NetOriginEnv): string => `${netOrigin(site, env).replace(/\/+$/, '')}/q/${slug}`;

interface QuizRowDb { id: string | number; slug: string; title: string; site_id: SiteId; status: string; question_count: number | null; groups?: { name: string } | { name: string }[] | null }

function card(r: QuizRowDb, env: NetOriginEnv): QuizCardData {
  const g = Array.isArray(r.groups) ? r.groups[0] : r.groups;
  return { id: String(r.id), site: r.site_id, slug: r.slug, title: r.title, subject: g?.name ?? null, questions: r.question_count ?? null, href: quizHref(r.site_id, r.slug, env) };
}

/** The production reader: service-role reads of `quizzes` and `plays`. Only published quizzes make a card. */
export async function supabaseQuizReader(env: NetOriginEnv): Promise<QuizReader> {
  const { createServiceRoleClient } = await import('@/lib/supabase/server');
  const db = createServiceRoleClient();
  const SEL = 'id, slug, title, site_id, status, question_count, groups(name)';
  return {
    async bySlug(site, slug) {
      const { data } = await db.from('quizzes').select(SEL).eq('site_id', site).eq('slug', slug).eq('status', 'published').limit(1).maybeSingle();
      return data ? card(data as unknown as QuizRowDb, env) : null;
    },
    async byId(id, sites) {
      const { data } = await db.from('quizzes').select(SEL).in('site_id', [...sites]).eq('id', id).eq('status', 'published').limit(1).maybeSingle();
      return data ? card(data as unknown as QuizRowDb, env) : null;
    },
    async play(playId) {
      const { data } = await db.from('plays').select('id, quiz_id, player_id, score, total_questions').eq('id', playId).limit(1).maybeSingle();
      if (!data) return null;
      const r = data as unknown as { id: string | number; quiz_id: string | number; player_id: string | null; score: number | null; total_questions: number | null };
      if (!r.player_id || r.score === null || !r.total_questions) return null;
      return { id: String(r.id), quiz_id: String(r.quiz_id), player_id: r.player_id, score: r.score, total: r.total_questions };
    },
  };
}
