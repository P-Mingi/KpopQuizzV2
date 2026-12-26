// AD-2: the single queue of the panel, read with the service key after the guards. Sources: the pending quiz reports, the groups to
// validate, the posts hidden after three reports, the wiki suggestions, the card reports, and for the serious community cases a count
// and a link to their console, never a content. Nothing is filed or hidden here, and nothing is triaged automatically.
import { netOrigin } from '@/lib/site/registry';
import { forSite } from '@/lib/site/scope';

import type { SiteId } from '@/lib/site/types';
import type { SupabaseClient } from '@supabase/supabase-js';

export const CATEGORIES = [
  { key: 'tout', label: 'Tout' }, { key: 'img', label: 'Images envoyées' }, { key: 'bat', label: 'Questions signalées' },
  { key: 'rep', label: 'Mauvaises réponses' }, { key: 'grp', label: 'Groupes à valider' }, { key: 'aut', label: 'Autres' },
] as const;

export type Category = Exclude<(typeof CATEGORIES)[number]['key'], 'tout'>;
export type QueueKind = 'report' | 'group' | 'hidden' | 'suggestion' | 'card';

export interface QueueItem {
  /** '<kind>:<id>', what an action receives. */
  readonly key: string;
  readonly kind: QueueKind;
  readonly cat: Category;
  readonly title: string;
  readonly sub: string;
  readonly detail: string;
  readonly at: string;
  readonly images: readonly string[];
  readonly links: readonly { readonly label: string; readonly href: string }[];
  /** The words of the two buttons; null: no such action. */
  readonly keep: string | null;
  readonly remove: string | null;
  readonly removeNote: string;
}

export interface Queue {
  readonly items: readonly QueueItem[];
  readonly counts: Readonly<Record<Category, number>>;
  /** Sources that could not be read: their items are missing, not zero. */
  readonly unread: readonly string[];
  /** Open serious community cases; null: not measured. */
  readonly community: number | null;
  readonly communityHref: string;
  readonly truncated: boolean;
}

export const AUTO_IMAGE_PREFIX = '[Auto]';
/** The most pending rows one source gives; past it the page says so. */
export const SOURCE_LIMIT = 1000;
export const PAGE_SIZE = 50;

export interface ReportRow {
  id: string; quiz_id: string | null; reporter_id: string | null; reason: string; details: string | null;
  question_text: string | null; debate_vote_id: string | null; created_at: string; site_id: string;
}
interface QuizRow { id: string; title: string; slug: string; status: string; site_id: string; cover_image_url: string | null; questions: unknown }

export function reportCategory(r: Pick<ReportRow, 'reporter_id' | 'details' | 'reason' | 'question_text'>): Category {
  if (r.reporter_id === null && (r.details ?? '').startsWith(AUTO_IMAGE_PREFIX)) return 'img';
  if (r.question_text) return 'bat';
  return r.reason === 'wrong_answers' ? 'rep' : 'aut';
}

/** The addresses of the player uploaded images of a quiz (bucket quiz-images), six at most. */
export function uploadedImages(quiz: { cover_image_url: string | null; questions: unknown }): string[] {
  const found = JSON.stringify([quiz.cover_image_url, quiz.questions ?? []]).match(/https:\/\/[^"\\ ]+\/quiz-images\/[^"\\ ]+/g) ?? [];
  return [...new Set(found)].slice(0, 6);
}

const REASONS: Readonly<Record<string, string>> = {
  wrong_answers: 'Mauvaise réponse', spam: 'Spam', inappropriate: 'Contenu inapproprié', duplicate: 'Doublon', other: 'Autre',
};

const day = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
const when = (iso: string): string => (Number.isNaN(Date.parse(iso)) ? '' : day.format(new Date(iso)));

interface Env { readonly [key: string]: string | undefined }

export async function loadQueue(db: SupabaseClient, options: { site: SiteId | null; cat: Category | null; page: number }, env: Env = process.env): Promise<Queue> {
  const { site, cat } = options;
  const unread: string[] = [];
  let truncated = false;
  const kpop = site === null || site === 'kpop';

  async function read<T>(name: string, run: () => PromiseLike<{ data: unknown; error: { code?: string } | null }>): Promise<T[]> {
    try {
      const { data, error } = await run();
      // A table that does not exist holds nothing.
      if (error) { if (error.code !== '42P01' && error.code !== 'PGRST205') unread.push(name); return []; }
      const rows = (data ?? []) as T[];
      if (rows.length >= SOURCE_LIMIT) truncated = true;
      return rows;
    } catch {
      unread.push(name);
      return [];
    }
  }

  const bySite = <Q extends { readonly eq: unknown }>(q: Q): Q => (site ? forSite(q, site) : q);

  const [reports, groups, hidden, suggestions, cards, confirmed] = await Promise.all([
    read<ReportRow>('Signalements', () => bySite(db.from('reports')
      .select('id, quiz_id, reporter_id, reason, details, question_text, debate_vote_id, created_at, site_id').eq('status', 'pending'))
      .order('created_at', { ascending: false }).limit(SOURCE_LIMIT)),
    read<{ id: number; name: string; quiz_count: number | null; created_at: string; site_id: string }>('Groupes', () => bySite(db.from('groups')
      .select('id, name, quiz_count, created_at, site_id').eq('needs_review', true)).order('created_at', { ascending: false }).limit(SOURCE_LIMIT)),
    kpop ? read<{ id: number; target_type: string; reports: number; hidden_at: string }>('Textes masqués', () => db.from('community_autohidden')
      .select('id, target_type, reports, hidden_at').is('restored_at', null).order('hidden_at', { ascending: false }).limit(SOURCE_LIMIT)) : [],
    kpop ? read<{ id: number; entity_type: string; section_key: string; summary: string | null; created_at: string }>('Suggestions', () => db.from('verse_edit_suggestions')
      .select('id, entity_type, section_key, summary, created_at').eq('status', 'pending').order('created_at', { ascending: false }).limit(SOURCE_LIMIT)) : [],
    kpop ? read<{ id: number; message: string | null; created_at: string }>('Cartes', () => db.from('cards_reports')
      .select('id, message, created_at').eq('status', 'open').order('created_at', { ascending: false }).limit(SOURCE_LIMIT)) : [],
    kpop ? read<{ action: string; target_id: string | null }>('Journal', () => db.from('admin_actions')
      .select('action, target_id, at').in('action', ['queue.remove.hidden', 'queue.undo.hidden']).order('at', { ascending: false }).limit(SOURCE_LIMIT)) : [],
  ]);

  // A hidden post the admin chose to leave hidden stays out, unless that choice was undone later (newest line first).
  const last = new Map<string, string>();
  for (const line of confirmed) if (line.target_id && !last.has(line.target_id)) last.set(line.target_id, line.action);
  const openHidden = hidden.filter((h) => last.get(String(h.id)) !== 'queue.remove.hidden');

  type Raw = { cat: Category; at: string; build: (quizzes: Map<string, QuizRow>) => QueueItem };
  const raw: Raw[] = [
    ...reports.map((r): Raw => ({ cat: reportCategory(r), at: r.created_at, build: (quizzes) => reportItem(r, r.quiz_id ? quizzes.get(r.quiz_id) : undefined, env) })),
    ...groups.map((g): Raw => ({
      cat: 'grp', at: g.created_at,
      build: () => ({
        key: `group:${g.id}`, kind: 'group', cat: 'grp', title: g.name, sub: `Nouveau groupe, ${g.quiz_count ?? 0} quiz`, detail: '', at: when(g.created_at),
        images: [], links: [{ label: 'Fusionner ou corriger', href: `${netOrigin(g.site_id === 'anime' ? 'anime' : 'kpop', env)}/admin` }],
        keep: 'Valider', remove: null, removeNote: '',
      }),
    })),
    ...openHidden.map((h): Raw => ({
      cat: 'aut', at: h.hidden_at,
      build: () => ({
        key: `hidden:${h.id}`, kind: 'hidden', cat: 'aut', title: 'Texte masqué après des signalements', sub: `${HIDDEN_TYPES[h.target_type] ?? 'Texte'}, ${h.reports} signalements`,
        detail: '', at: when(h.hidden_at), images: [], links: [{ label: 'Lire sur kpopquiz', href: `${netOrigin('kpop', env)}/admin/community-reports` }],
        keep: 'Remettre en ligne', remove: 'Laisser masqué', removeNote: 'Le texte reste masqué et quitte la file.',
      }),
    })),
    ...suggestions.map((s): Raw => ({
      cat: 'aut', at: s.created_at,
      build: () => ({
        key: `suggestion:${s.id}`, kind: 'suggestion', cat: 'aut', title: 'Suggestion de modification', sub: `${s.entity_type}, ${s.section_key}`,
        detail: (s.summary ?? '').slice(0, 300), at: when(s.created_at), images: [],
        links: [{ label: 'Examiner et approuver', href: `${netOrigin('kpop', env)}/admin/verse/suggestions` }],
        keep: null, remove: 'Refuser', removeNote: 'La suggestion est refusée, rien ne change sur le site.',
      }),
    })),
    ...cards.map((c): Raw => ({
      cat: 'aut', at: c.created_at,
      build: () => ({
        key: `card:${c.id}`, kind: 'card', cat: 'aut', title: 'Photo de carte signalée', sub: 'KpopCards', detail: (c.message ?? '').slice(0, 300), at: when(c.created_at),
        images: [], links: [{ label: 'Ouvrir l\'écran des cartes', href: `${netOrigin('anime', env)}/admin?tab=photos` }],
        keep: null, remove: null, removeNote: '',
      }),
    })),
  ];

  const counts: Record<Category, number> = { img: 0, bat: 0, rep: 0, grp: 0, aut: 0 };
  for (const r of raw) counts[r.cat] += 1;
  const start = Math.max(0, options.page - 1) * PAGE_SIZE;
  const shown = raw.filter((r) => cat === null || r.cat === cat).sort((a, b) => b.at.localeCompare(a.at)).slice(start, start + PAGE_SIZE);

  const shownKeys = shown.map((r) => r.build(new Map()).key);
  const ids = [...new Set(reports.filter((r) => r.quiz_id && shownKeys.includes(`report:${r.id}`)).map((r) => r.quiz_id as string))];
  const quizzes = ids.length === 0 ? [] : await read<QuizRow>('Quiz', () => db.from('quizzes')
    .select('id, title, slug, status, site_id, cover_image_url, questions').in('id', ids));
  const byId = new Map(quizzes.map((q) => [q.id, q]));

  let community: number | null = 0;
  try {
    let query = db.from('cm_reports').select('id', { count: 'exact', head: true }).in('status', ['open', 'escalated']);
    if (site) query = query.eq('site_id', site);
    const { count, error } = await query;
    community = error ? (error.code === '42P01' || error.code === 'PGRST205' ? 0 : null) : count ?? null;
  } catch {
    community = null;
  }

  return {
    items: shown.map((r) => r.build(byId)), counts, unread, community, truncated,
    communityHref: `${netOrigin('kpop', env)}/admin/community?tab=escalations`,
  };
}

const HIDDEN_TYPES: Readonly<Record<string, string>> = {
  thread: 'Sujet', essay: 'Article', comment: 'Commentaire', debate: 'Débat', challenge: 'Défi', reply: 'Réponse', debate_vote: 'Commentaire de vote',
};

function reportItem(r: ReportRow, quiz: QuizRow | undefined, env: Env): QueueItem {
  const category = reportCategory(r);
  const origin = netOrigin(r.site_id === 'anime' ? 'anime' : 'kpop', env);
  const debate = r.debate_vote_id !== null;
  const online = quiz !== undefined && (quiz.status === 'published' || quiz.status === 'flagged');
  const links = quiz ? [
    { label: 'Voir le quiz', href: `${origin}/q/${quiz.slug}` },
    { label: category === 'img' ? 'Modifier' : 'Corriger', href: `${origin}/admin/quiz/${quiz.id}/edit` },
  ] : [];
  return {
    key: `report:${r.id}`, kind: 'report', cat: category,
    title: category === 'img' ? 'Images envoyées à vérifier' : category === 'bat' ? 'Question signalée' : debate ? 'Commentaire de débat signalé' : REASONS[r.reason] ?? 'Signalement',
    sub: quiz ? `Quiz « ${quiz.title} »${quiz.status === 'removed' ? ', déjà retiré' : ''}` : debate ? 'Débat du jour' : 'Sans quiz lié',
    detail: category === 'img' ? '' : [r.question_text, r.details].filter(Boolean).join(' : ').slice(0, 600),
    at: when(r.created_at), images: category === 'img' && quiz ? uploadedImages(quiz) : [], links,
    keep: 'Garder',
    remove: debate || online ? 'Retirer' : null,
    removeNote: debate ? 'Le commentaire est masqué.' : 'Tout le quiz est retiré du site (la page peut rester visible jusqu\'à une heure).',
  };
}
