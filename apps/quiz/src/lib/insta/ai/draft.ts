// INSTA-1 lane C: the AI draft of an article title and summary (INSTA_AI_DRAFTS, INSTA_AI_MONTHLY_CAP).
// Through the Vercel AI Gateway with plain fetch (OpenAI-compatible endpoint), no new dependency, the fetch injected.
// The model receives the source title, the lead and the link, nothing else. It must answer with a title of 60 characters at most and a summary of 2 to 4 lines in our words.
// Every answer is checked before the panel sees it: format, no quotation marks, no dash or ellipsis or emoji, and no run of 8 words or more taken from the input.
// Spend is one insta_log row per call (kind 'ai', cost_usd); at the monthly cap the drafts stop.
import { FORBIDDEN_TEXT } from '../render/guards';
import { aiMonthlyCap } from '../flags';
import { aiSpendThisMonth, logRun } from '../store';

import { copiesSource, longestSharedRun } from './overlap';

import type { Db } from '../store';
import type { GatewayAuth } from './auth';

export const GATEWAY_URL = 'https://ai-gateway.vercel.sh/v1/chat/completions';
export const DEFAULT_MODEL = 'anthropic/claude-haiku-4.5';

/** USD per million tokens, input and output. A model not listed is priced like the dearest listed one (the estimate errs high). */
export const RATES: Readonly<Record<string, { in: number; out: number }>> = {
  'anthropic/claude-haiku-4.5': { in: 1, out: 5 },
  'anthropic/claude-sonnet-4.5': { in: 3, out: 15 },
};
const DEAREST = { in: 3, out: 15 };

export function estimateCostUsd(model: string, inputTokens: number, outputTokens: number): number {
  const r = RATES[model] ?? DEAREST;
  return (inputTokens * r.in + outputTokens * r.out) / 1_000_000;
}

export interface DraftInput {
  /** The source headline. */
  readonly title: string;
  /** The lead (chapo) of the source, optional. */
  readonly lede: string;
  readonly link: string;
}

export type DraftFailure = 'cap_reached' | 'no_auth' | 'bad_input' | 'gateway_error' | 'bad_json' | 'title_empty' | 'title_too_long' | 'summary_lines' | 'quotes' | 'forbidden_text' | 'copied_source';

export type DraftResult =
  | { readonly ok: true; readonly title: string; readonly summary: string; readonly costUsd: number; readonly model: string }
  | { readonly ok: false; readonly reason: DraftFailure; readonly costUsd: number; readonly detail?: string };

export interface HttpResponse { readonly ok: boolean; readonly status: number; text(): Promise<string> }
export type HttpPost = (url: string, init: { method: 'POST'; headers: Record<string, string>; body: string; signal?: AbortSignal }) => Promise<HttpResponse>;

export const SYSTEM_PROMPT = [
  'You write short news cards for kpopVerse, a K-pop quiz brand. You receive a source headline, an optional lead and a link.',
  'Write ONLY in your own words. Never reuse a run of 8 or more words from the source, and use no quotation, no quotation marks.',
  'Do not add facts that are not in the input. Never mention a birth date or an age.',
  'Answer with strict JSON: {"title": string of 60 characters at most, "summary": string of 2 to 4 short lines separated by \\n}.',
  'Plain punctuation only: no em dash, no en dash, no ellipsis, no emoji, no hashtag.',
].join(' ');

const QUOTES = /["\u201C\u201D„‟«»‹›「」`]|(^|[\s(])['\u2018]/u;

/** Checks a model answer against the input. */
export function validateDraft(raw: string, input: DraftInput): { ok: true; title: string; summary: string } | { ok: false; reason: DraftFailure; detail?: string } {
  let data: unknown;
  try {
    data = JSON.parse(raw.trim().replace(/^```(?:json)?\s*|\s*```$/g, ''));
  } catch {
    return { ok: false, reason: 'bad_json' };
  }
  const o = data as { title?: unknown; summary?: unknown } | null;
  const title = typeof o?.title === 'string' ? o.title.replace(/\s+/g, ' ').trim() : null;
  const summaryRaw = Array.isArray(o?.summary) ? (o!.summary as unknown[]).filter((x) => typeof x === 'string').join('\n') : o?.summary;
  if (title === null || typeof summaryRaw !== 'string') return { ok: false, reason: 'bad_json' };
  if (title === '') return { ok: false, reason: 'title_empty' };
  if (title.length > 60) return { ok: false, reason: 'title_too_long', detail: String(title.length) };
  const lines = summaryRaw.split(/\r?\n/).map((l) => l.trim()).filter((l) => l !== '');
  if (lines.length < 2 || lines.length > 4) return { ok: false, reason: 'summary_lines', detail: String(lines.length) };
  const summary = lines.join('\n');
  if (QUOTES.test(title) || QUOTES.test(summary)) return { ok: false, reason: 'quotes' };
  if (FORBIDDEN_TEXT.test(title) || FORBIDDEN_TEXT.test(summary) || /#\w/.test(`${title} ${summary}`)) return { ok: false, reason: 'forbidden_text' };
  const source = `${input.title}\n${input.lede}`;
  const run = Math.max(longestSharedRun(source, title), longestSharedRun(source, summary), longestSharedRun(source, `${title} ${summary}`));
  if (copiesSource(source, `${title}\n${summary}`)) return { ok: false, reason: 'copied_source', detail: String(run) };
  return { ok: true, title, summary };
}

export interface GatewayDeps {
  readonly post: HttpPost;
  readonly auth: GatewayAuth;
  readonly model?: string;
}

/** One gateway call and the check of its answer. Cost is the estimate from the usage the gateway reports (characters / 4 when it reports none). */
export async function generateDraft(deps: GatewayDeps, input: DraftInput): Promise<DraftResult> {
  const model = deps.model ?? DEFAULT_MODEL;
  const user = `Headline: ${input.title}\nLead: ${input.lede || '(none)'}\nLink: ${input.link}`;
  const body = JSON.stringify({ model, messages: [{ role: 'system', content: SYSTEM_PROMPT }, { role: 'user', content: user }], max_tokens: 350, temperature: 0.6, response_format: { type: 'json_object' } });
  let res: HttpResponse;
  try {
    res = await deps.post(GATEWAY_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${deps.auth.token}`, 'ai-gateway-auth-method': deps.auth.kind },
      body,
      signal: AbortSignal.timeout(25_000),
    });
  } catch {
    return { ok: false, reason: 'gateway_error', costUsd: 0, detail: 'network' };
  }
  if (!res.ok) return { ok: false, reason: 'gateway_error', costUsd: 0, detail: `http_${res.status}` };
  let parsed: { choices?: Array<{ message?: { content?: unknown } }>; usage?: { prompt_tokens?: number; completion_tokens?: number } };
  try {
    parsed = JSON.parse(await res.text());
  } catch {
    return { ok: false, reason: 'gateway_error', costUsd: 0, detail: 'unreadable' };
  }
  const content = parsed.choices?.[0]?.message?.content;
  const text = typeof content === 'string' ? content : '';
  const inTok = parsed.usage?.prompt_tokens ?? Math.ceil((SYSTEM_PROMPT.length + user.length) / 4);
  const outTok = parsed.usage?.completion_tokens ?? Math.ceil(text.length / 4);
  const costUsd = estimateCostUsd(model, inTok, outTok);
  const v = validateDraft(text, input);
  return v.ok ? { ok: true, title: v.title, summary: v.summary, costUsd, model } : { ok: false, reason: v.reason, costUsd, ...(v.detail ? { detail: v.detail } : {}) };
}

export interface RunDeps {
  readonly db: Db;
  readonly post: HttpPost;
  readonly auth: GatewayAuth | null;
  readonly model?: string;
  readonly runId: string;
  readonly postId?: number | null;
  readonly now?: Date;
  readonly cap?: number;
}

/** The whole button: cap check, call, check, one log row with the cost. The log never holds the source text or the draft. */
export async function runDraft(deps: RunDeps, input: DraftInput): Promise<DraftResult> {
  const cap = deps.cap ?? aiMonthlyCap();
  const title = input.title.trim().slice(0, 300);
  const lede = input.lede.trim().slice(0, 800);
  if (title === '' || !/^https:\/\//.test(input.link.trim())) return { ok: false, reason: 'bad_input', costUsd: 0 };
  const spent = await aiSpendThisMonth(deps.db, deps.now);
  if (spent >= cap) {
    await logRun(deps.db, { runId: deps.runId, kind: 'ai', outcome: 'skip', postId: deps.postId ?? null, detail: { reason: 'cap_reached', cap } });
    return { ok: false, reason: 'cap_reached', costUsd: 0 };
  }
  if (!deps.auth) {
    await logRun(deps.db, { runId: deps.runId, kind: 'ai', outcome: 'skip', postId: deps.postId ?? null, detail: { reason: 'no_auth' } });
    return { ok: false, reason: 'no_auth', costUsd: 0 };
  }
  const r = await generateDraft({ post: deps.post, auth: deps.auth, ...(deps.model ? { model: deps.model } : {}) }, { title, lede, link: input.link.trim() });
  await logRun(
    deps.db,
    { runId: deps.runId, kind: 'ai', outcome: r.ok ? 'ok' : 'fail', postId: deps.postId ?? null, detail: r.ok ? { model: r.model } : { reason: r.reason, ...(r.detail ? { detail: r.detail } : {}) }, costUsd: r.costUsd > 0 ? r.costUsd : null },
    deps.auth ? [deps.auth.token] : [],
  );
  return r;
}

/** The sentence the panel shows for a failure. */
export function draftFailureMessage(r: Extract<DraftResult, { ok: false }>, cap: number, spent?: number): string {
  switch (r.reason) {
    case 'cap_reached': return `Plafond mensuel atteint (${cap} USD) : les brouillons IA sont arrêtés jusqu'au mois prochain.${spent === undefined ? '' : ` Dépensé : ${spent.toFixed(2)} USD.`}`;
    case 'no_auth': return 'Aucune authentification pour la passerelle IA : activez l\'authentification OIDC du projet ou posez AI_GATEWAY_API_KEY dans Vercel.';
    case 'bad_input': return 'Il faut un titre de source et un lien https.';
    case 'gateway_error': return `La passerelle IA n'a pas répondu (${r.detail ?? 'erreur'}). Rien n'a été modifié.`;
    case 'bad_json': return 'La réponse de l\'IA est illisible : brouillon rejeté.';
    case 'title_empty': return 'L\'IA a rendu un titre vide : brouillon rejeté.';
    case 'title_too_long': return `Le titre de l'IA fait ${r.detail ?? 'plus de'} caractères (60 au maximum) : brouillon rejeté.`;
    case 'summary_lines': return `Le résumé de l'IA fait ${r.detail ?? '?'} lignes (2 à 4 attendues) : brouillon rejeté.`;
    case 'quotes': return 'Le brouillon contient des guillemets : rejeté (pas de citation).';
    case 'forbidden_text': return 'Le brouillon contient un tiret long, des points de suspension, un emoji ou un hashtag : rejeté.';
    case 'copied_source': return `Brouillon rejeté : une suite de ${r.detail ?? '8 ou plus'} mots reprend le texte de la source (la limite est 7).`;
  }
}
