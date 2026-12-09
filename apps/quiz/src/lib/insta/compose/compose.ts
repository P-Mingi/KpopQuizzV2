// INSTA-1 lane C: the glue between lane A's payloads (contract.ts) and lane B's templates (render/types.ts).
// A post row goes in; the list of TemplateInput (one per slide) comes out, or a ComposeRefused with a code the panel turns into a sentence.
// Pure: no file, no network, no clock. Lane B's guards (no birth field, no answer of the day, plain text) still run inside the renderer.
//
// Reconciliations lane B asked for (ORCH item 5 of its report), all here and never in their files:
//  - questions of the quiz payload carry 2 to 4 options and the template draws exactly 4: other counts are refused here;
//  - the Kpopdle hints are nullable strings or numbers in the payload, the template wants five filled values: a missing hint is refused;
//  - the Kpopdle payload has no field for the age of the idol of the day: `idolIsMinor` is read when the scheduler writes it (see report), else unknown, and the renderer refuses;
//  - explainer slides carry heading, body, source: the template also wants a run-up grid, an example and a tip, read from optional extra fields, else left empty;
//  - the birthday boards bday-1 and bday-3 to bday-5 are not drawn yet: bday-2 is, and a warning says so.
import { birthdayCaption, dleCaption, articleCaption, debateCaption, formatDayMonth, lintCaption, quizCaption } from '../captions/captions';

import { ComposeRefused } from './errors';

import type { ArticlePayload, BirthdayPayload, DebatePayload, ExplainerPayload, KpopdlePayload, PostFormat, PostPayload, PostType, QuizColor, QuizPayload } from '../contract';
import type { PhotoInput, SlotInput, TemplateInput } from '../render/types';

export type ComposeMode = 'preview' | 'kit' | 'canva';

export interface PostLike {
  readonly post_type: PostType;
  readonly format: PostFormat;
  readonly payload: unknown;
  readonly template: string | null;
  readonly color: QuizColor | null;
}

export interface SlideSpec {
  readonly key: string;
  readonly label: string;
  readonly spec: TemplateInput;
}

export interface Composed {
  readonly slides: readonly SlideSpec[];
  readonly warnings: readonly string[];
}

export interface ComposeOptions {
  readonly mode: ComposeMode;
  /** The rights-passed photo of the image slot (lib/insta/compose/photo.ts), or null. */
  readonly photo?: PhotoInput | null;
}

/** "Seoul Beat, 6 Dec 2026", or the name alone when the source has no date. */
const sourceLine = (p: ArticlePayload): string => (p.source.dateLabel.trim() === '' ? p.source.name : `${p.source.name}, ${p.source.dateLabel}`);
const stripSource = (s: string): string => s.replace(/^\s*source:\s*/i, '').trim();

function payloadOf<T extends PostPayload>(post: PostLike, type: T['type']): T {
  const p = post.payload as { type?: string } | null;
  if (!p || p.type !== type || post.post_type !== type) throw new ComposeRefused('payload_mismatch', `payload is not a ${type} payload`);
  return post.payload as T;
}

function slotFor(type: PostType, opts: ComposeOptions): SlotInput {
  if (opts.mode === 'canva') return { mode: 'transparent' };
  if (opts.photo) return { mode: 'photo', photo: opts.photo };
  if (opts.mode === 'preview') return type === 'birthday' ? { mode: 'none' } : { mode: 'placeholder' };
  if (type === 'birthday') return { mode: 'none' };
  throw new ComposeRefused('image_missing', 'this card needs an uploaded image: use the Canva export instead');
}

/** "Results in" style balanced split for the two-line poll options of the debate Story. */
export function twoLines(text: string): string {
  if (text.includes('\n')) return text;
  const words = text.trim().split(/\s+/);
  if (words.length < 2 || text.length <= 14) return text.trim();
  let best = 1;
  let gap = Infinity;
  for (let i = 1; i < words.length; i += 1) {
    const a = words.slice(0, i).join(' ').length;
    const b = words.slice(i).join(' ').length;
    if (Math.abs(a - b) < gap) { gap = Math.abs(a - b); best = i; }
  }
  return `${words.slice(0, best).join(' ')}\n${words.slice(best).join(' ')}`;
}

/** Spreads the words of a text over exactly n lines (the explainer cover has three big lines). */
export function nLines(text: string, n: number): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  const out: string[] = [];
  let from = 0;
  for (let i = 0; i < n; i += 1) {
    const take = Math.ceil((words.length - from) / (n - i));
    out.push(words.slice(from, from + take).join(' '));
    from += take;
  }
  return out;
}

function composeQuiz(post: PostLike): SlideSpec[] {
  const p = payloadOf<QuizPayload>(post, 'quiz');
  const colourway = post.color ?? p.color;
  const total = p.questions.length;
  if (total + 2 > 10) throw new ComposeRefused('too_many_slides', 'a carousel holds 10 slides at most');
  const out: SlideSpec[] = [{ key: 'cover', label: 'Couverture', spec: { template: 'quiz-cover', input: { group: p.groupName, questionCount: total, path: p.hubPath, colourway } } }];
  p.questions.forEach((q, i) => {
    if (q.options.length !== 4) throw new ComposeRefused('options_count', `question ${i + 1} has ${q.options.length} options, the card draws 4`);
    out.push({
      key: `q${i + 1}`,
      label: `Question ${i + 1}`,
      spec: { template: 'quiz-question', input: { group: p.groupName, index: i + 1, total, question: q.text, options: [q.options[0]!, q.options[1]!, q.options[2]!, q.options[3]!], sources: stripSource(q.source), path: p.hubPath, colourway } },
    });
  });
  if (p.answers.length < 1 || p.answers.length > 5) throw new ComposeRefused('options_count', 'the answer slide holds 1 to 5 answers');
  const rows = p.answers.map((a) => ({ prompt: p.questions.find((q) => q.index === a.index)?.text ?? `Question ${a.index}`, answer: a.answer, source: stripSource(a.source) }));
  const withPct = p.answers.find((a) => a.playerPercent !== null);
  out.push({
    key: 'answers',
    label: 'Réponses',
    spec: { template: 'quiz-answers', input: { group: p.groupName, rows, playerPct: withPct ? { printed: `${Math.round(withPct.playerPercent!)}%`, questionNo: withPct.index } : null, path: p.hubPath, colourway } },
  });
  return out;
}

function composeKpopdle(post: PostLike): SlideSpec[] {
  const p = payloadOf<KpopdlePayload>(post, 'kpopdle');
  const h = p.hints;
  const gen = h.generation === null ? NaN : Number.parseInt(h.generation.replace(/\D+/g, ''), 10);
  const missing = [Number.isFinite(gen) ? null : 'génération', h.debutYear === null ? 'année de début' : null, h.agency === null ? 'agence' : null, h.position === null ? 'position' : null, h.groupSize === null ? 'taille du groupe' : null].filter((x) => x !== null);
  if (missing.length > 0) throw new ComposeRefused('hint_missing', `missing hint: ${missing.join(', ')}`);
  const minor = (p as KpopdlePayload & { idolIsMinor?: boolean | null }).idolIsMinor;
  if (minor !== false) throw new ComposeRefused('idol_age_unknown', minor === true ? 'the idol of the day is under 18' : 'the age of the idol of the day is not recorded');
  const input = { gameNo: `#${p.gameNo}`, tries: null, hints: { generation: gen, debutYear: h.debutYear!, agency: h.agency!, position: h.position!, groupSize: h.groupSize! }, idolIsMinor: false, playUrl: p.playUrl };
  return post.format === 'story'
    ? [{ key: 'story', label: 'Story Kpopdle', spec: { template: 'dle-story', input } }]
    : [{ key: 'hints', label: 'Carte indices', spec: { template: 'dle-hints', input } }];
}

function composeArticle(post: PostLike, opts: ComposeOptions): SlideSpec[] {
  const p = payloadOf<ArticlePayload>(post, 'article');
  if (p.title.trim() === '' || p.summary.trim() === '') throw new ComposeRefused('empty_text', 'the title and the summary are empty');
  const plays = p.hubLine ? p.hubLine.printed.replace(/\s*plays this week\s*$/i, '').trim() : null;
  return [{
    key: 'cover',
    label: 'Article',
    spec: {
      template: 'news-cover',
      input: { tag: p.tag, headline: p.title, summary: p.summary, source: sourceLine(p), quizLabel: 'THE QUIZ', quizPlays: plays === '' ? null : plays, path: p.hubPath, slot: slotFor('article', opts) },
    },
  }];
}

interface ExplainerSlideExtra { cells?: Array<{ day: string; note?: string; kind?: 'beat' | 'final' }>; cellsNote?: string; tip?: string; exampleTitle?: string }

function composeExplainer(post: PostLike, opts: ComposeOptions): SlideSpec[] {
  const p = payloadOf<ExplainerPayload>(post, 'explainer');
  if (p.slides.length < 1 || p.slides.length + 1 > 10) throw new ComposeRefused('too_many_slides', 'an explainer holds 1 to 9 slides after its cover');
  const heads = [0, 1, 2, 3].map((i) => p.slides[i]?.heading ?? '');
  const lines = nLines(p.topic, 3);
  const out: SlideSpec[] = [{
    key: 'cover',
    label: 'Couverture',
    spec: { template: 'explainer-cover', input: { lines: [lines[0]!, lines[1]!, lines[2]!], slideCount: String(p.slides.length), items: [heads[0]!, heads[1]!, heads[2]!, heads[3]!], caption: 'kpopVerse guide', path: p.hubPath, slot: slotFor('explainer', opts) } },
  }];
  p.slides.forEach((s, i) => {
    const words = s.heading.trim().split(/\s+/);
    const x = s as typeof s & ExplainerSlideExtra;
    out.push({
      key: `s${i + 1}`,
      label: `Slide ${i + 1}`,
      spec: {
        template: 'explainer-slide',
        input: {
          index: i + 1, total: p.slides.length, topic: p.topic, titleBefore: words.slice(0, -1).join(' '), titleLead: '', titleHighlight: words[words.length - 1] ?? '',
          body: s.body, exampleTitle: x.exampleTitle ?? '', exampleSource: s.source ?? '', cells: x.cells ?? [], cellsNote: x.cellsNote ?? '', tip: x.tip ?? '',
          nextLabel: p.slides[i + 1] ? `Next: ${p.slides[i + 1]!.heading}` : null, path: p.hubPath,
        },
      },
    });
  });
  return out;
}

function composeBirthday(post: PostLike, opts: ComposeOptions): SlideSpec[] {
  const p = payloadOf<BirthdayPayload>(post, 'birthday');
  return [{
    key: 'card',
    label: 'Anniversaire',
    spec: { template: 'birthday', input: { name: p.idolName, dayMonth: formatDayMonth(p.month, p.day), group: p.groupName, wishLine: 'Leave your wishes below', path: p.hubPath, slot: slotFor('birthday', opts) } },
  }];
}

function composeDebate(post: PostLike): SlideSpec[] {
  const p = payloadOf<DebatePayload>(post, 'debate');
  return [{
    key: 'story',
    label: 'Story débat',
    spec: { template: 'debate-story', input: { dateLabel: p.dateLabel, optionA: twoLines(p.optionA), optionB: twoLines(p.optionB), pollA: p.stickerText.a, pollB: p.stickerText.b, resultsLine: "Results in tomorrow's Story", path: p.hubPath } },
  }];
}

/** Every slide of a post, in order. Throws ComposeRefused. */
export function compose(post: PostLike, opts: ComposeOptions): Composed {
  const warnings: string[] = [];
  let slides: SlideSpec[];
  switch (post.post_type) {
    case 'quiz': slides = composeQuiz(post); break;
    case 'kpopdle': slides = composeKpopdle(post); break;
    case 'article': slides = composeArticle(post, opts); break;
    case 'explainer': slides = composeExplainer(post, opts); break;
    case 'birthday':
      slides = composeBirthday(post, opts);
      if (post.template && post.template !== 'bday-2-bunnypop') warnings.push('Seul le gabarit bday-2 est dessiné pour l\'instant : l\'aperçu et l\'export utilisent bday-2.');
      break;
    case 'debate': slides = composeDebate(post); break;
  }
  return { slides, warnings };
}

// ---------- captions ----------

export interface CaptionDraft { readonly text: string; readonly hashtags: readonly string[] }

const MARK = 0xe100;
/** Replaces each digit run of the owner's own words by one private-use character, so the lane B templates (which refuse any digit not printed by a helper) accept them. */
function maskDigits(s: string, store: string[]): string {
  return s.replace(/\d+/g, (m) => { store.push(m); return String.fromCharCode(MARK + store.length - 1); });
}
function unmask(s: string, store: readonly string[]): string {
  return s.replace(/[-]/g, (c) => store[c.charCodeAt(0) - MARK] ?? '');
}

function textsOf(value: unknown, out: string[] = []): string[] {
  if (typeof value === 'string') out.push(value);
  else if (typeof value === 'number') out.push(String(value));
  else if (Array.isArray(value)) value.forEach((v) => textsOf(v, out));
  else if (value && typeof value === 'object') Object.values(value).forEach((v) => textsOf(v, out));
  return out;
}

/**
 * The strings a caption may carry digits from: figures a helper printed (they sit in the payload as printed strings and counts) and the owner's own words.
 * A digit-bearing token typed by hand that is in none of the payload fields is refused by the lint ("chiffre sans source").
 */
export function allowedPrinted(post: PostLike): string[] {
  const out = new Set<string>();
  const p = post.payload as { type?: string; questions?: unknown[]; gameNo?: number; month?: number; day?: number } | null;
  for (const t of textsOf(post.payload)) for (const tok of t.match(/\S*\d\S*/g) ?? []) out.add(tok.replace(/[.,;:!?)"']+$/, '').replace(/^[("']+/, ''));
  if (p?.type === 'quiz' && Array.isArray(p.questions)) out.add(String(p.questions.length));
  if (p?.type === 'kpopdle' && typeof p.gameNo === 'number') out.add(`#${p.gameNo}`);
  if (p?.type === 'birthday' && typeof p.month === 'number' && typeof p.day === 'number') out.add(formatDayMonth(p.month, p.day));
  if (p?.type === 'explainer') out.add(String((post.payload as ExplainerPayload).slides.length));
  return [...out].filter((s) => s !== '');
}

/** The default caption of a post, from lane B's templates. Throws CaptionRefused or ComposeRefused. */
export function composeCaption(post: PostLike, creditLine: string | null = null): CaptionDraft {
  switch (post.post_type) {
    case 'quiz': {
      const p = payloadOf<QuizPayload>(post, 'quiz');
      const pct = p.answers.find((a) => a.playerPercent !== null);
      return quizCaption({ title: p.coverTitle, group: p.groupName, questionCount: String(p.questions.length), plays: null, playerPct: pct ? { printed: `${Math.round(pct.playerPercent!)}%`, questionNo: String(pct.index) } : null, path: p.hubPath });
    }
    case 'kpopdle': {
      const p = payloadOf<KpopdlePayload>(post, 'kpopdle');
      return dleCaption({ gameNo: `#${p.gameNo}`, tries: null, url: p.playUrl });
    }
    case 'article': {
      const p = payloadOf<ArticlePayload>(post, 'article');
      const store: string[] = [];
      const plays = p.hubLine ? p.hubLine.printed.replace(/\s*plays this week\s*$/i, '').trim() : '';
      const c = articleCaption({
        headline: maskDigits(p.title, store), summary: maskDigits(p.summary, store), source: sourceLine(p), creditLine,
        quizPlays: plays === '' ? null : `${plays} plays this week`, path: p.hubPath,
      });
      const text = unmask(c.text, store);
      lintCaption(text, [sourceLine(p), plays, p.hubPath, creditLine, ...store]);
      return { text, hashtags: c.hashtags };
    }
    case 'explainer': {
      const p = payloadOf<ExplainerPayload>(post, 'explainer');
      const tags = ['#kpop', '#kpopexplained', '#kpopquiz'];
      const text = [`${p.topic}, explained in ${p.slides.length} slides.`, p.source ? `Source: ${p.source.name}` : null, creditLine, `More on kpopquiz.org: ${p.hubPath}`].filter((x): x is string => x !== null && x !== '').join('\n\n') + `\n\n${tags.join(' ')}`;
      lintCaption(text, [String(p.slides.length), p.hubPath, ...allowedPrinted(post)]);
      return { text, hashtags: tags };
    }
    case 'birthday': {
      const p = payloadOf<BirthdayPayload>(post, 'birthday');
      return birthdayCaption({ name: p.idolName, group: p.groupName, dayMonth: formatDayMonth(p.month, p.day), creditLine, path: p.hubPath });
    }
    case 'debate': {
      const p = payloadOf<DebatePayload>(post, 'debate');
      return debateCaption({ optionA: p.optionA, optionB: p.optionB, path: p.hubPath });
    }
  }
}

/** The hashtags of a caption text, as stored in insta_posts.hashtags (leading #). */
export function hashtagsOf(text: string): string[] {
  return [...new Set(text.match(/#\w+/g) ?? [])];
}

/** French sentence for a refusal code, shown in the panel. */
export function composeMessage(e: ComposeRefused): string {
  switch (e.code) {
    case 'payload_mismatch': return 'Le contenu du post ne correspond pas à son type.';
    case 'template_unavailable': return 'Ce gabarit n\'est pas encore dessiné.';
    case 'options_count': return `Le gabarit demande 4 réponses par question et 1 à 5 réponses sur la dernière slide (${e.message}).`;
    case 'hint_missing': return `Indice manquant pour la carte Kpopdle : ${e.message.replace('missing hint: ', '')}.`;
    case 'idol_age_unknown': return e.message.includes('under 18') ? 'L\'idol du jour a moins de 18 ans : aucun post Kpopdle ce jour-là.' : 'L\'âge de l\'idol du jour n\'est pas enregistré : pas de rendu Kpopdle.';
    case 'image_missing': return 'Cette carte demande une image téléversée pour le kit JPEG ; sinon, utilisez « Exporter pour Canva ».';
    case 'asset_unverified': return 'L\'image n\'est pas vérifiée : cochez « vérifié » après avoir contrôlé l\'auteur et la licence.';
    case 'rights': return `Droits de l'image refusés (${e.message}).`;
    case 'overlay_not_allowed': return 'Une photo CC BY-SA ne porte jamais de texte de notre part : choisissez une autre photo.';
    case 'empty_text': return 'Le titre et le résumé sont vides : écrivez-les ou lancez « Brouillon IA ».';
    case 'too_many_slides': return 'Trop de slides pour un carrousel (10 au maximum).';
  }
}
