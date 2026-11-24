// COMMUNITY-1 lane B: the chat message tokenizer (plan 8.1). Text in, a small tree out; the React renderer
// (components/community/cm/chat/message-body.tsx) turns the tree into elements and never touches innerHTML.
//
//   **bold**  *italic*  ~~strike~~  ||spoiler||  "> " quote line  @handle mention  allowlisted link
//
// Rules: an unclosed marker is plain text; a spoiler never nests (the first closing `||` closes it); a mention is only
// a mention when the server stored it in `entities.mentions` (a mention of a non-member does nothing); a link is only
// a link when the server stored it in `entities.links` (the allowlist ran) and its scheme is http or https.
// Also here: the server side extraction of mention candidates and the entities of a body (offsets are UTF-16, end exclusive).

import type { CmEntities } from './contract.types';

export type Inline =
  | { t: 'text'; s: string }
  | { t: 'bold' | 'italic' | 'strike' | 'spoiler'; c: Inline[] }
  | { t: 'mention'; handle: string; user_id: string }
  | { t: 'link'; url: string; label: string };

export interface Block { quote: boolean; c: Inline[] }

const HANDLE_RE = /@([a-z0-9_]{3,20})/gi;
const URL_RE = /\bhttps?:\/\/[^\s<>"'`]+/gi;
const MARKS = ['**', '~~', '||', '*'] as const;
type Mark = (typeof MARKS)[number];

const KIND: Record<Mark, 'bold' | 'strike' | 'spoiler' | 'italic'> = { '**': 'bold', '~~': 'strike', '||': 'spoiler', '*': 'italic' };

/** `https:` and `http:` only. Anything else (javascript:, data:, vbscript:, a bare string) is not a link. */
export function safeHttpUrl(raw: string): string | null {
  try {
    const u = new URL(raw);
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return null;
    if (u.username || u.password) return null;
    return u.toString();
  } catch {
    return null;
  }
}

interface Ctx { text: string; offset: number; mentions: Map<number, { handle: string; user_id: string; end: number }>; links: Map<number, { url: string; end: number }> }

function plain(out: Inline[], s: string): void {
  if (!s) return;
  const last = out[out.length - 1];
  if (last && last.t === 'text') last.s += s;
  else out.push({ t: 'text', s });
}

/** Parses `line.slice(from, to)`; `base` is the offset of `line` in the whole body, `inSpoiler` forbids a nested spoiler. */
function inline(line: string, base: number, from: number, to: number, ctx: Ctx, inSpoiler: boolean, depth: number): Inline[] {
  const out: Inline[] = [];
  let i = from;
  while (i < to) {
    const abs = base + i;
    const m = ctx.mentions.get(abs);
    if (m && i + (m.end - abs) <= to) {
      out.push({ t: 'mention', handle: m.handle, user_id: m.user_id });
      i += m.end - abs;
      continue;
    }
    const l = ctx.links.get(abs);
    if (l && i + (l.end - abs) <= to) {
      const safe = safeHttpUrl(l.url);
      const label = line.slice(i, i + (l.end - abs));
      if (safe) out.push({ t: 'link', url: safe, label });
      else plain(out, label);
      i += l.end - abs;
      continue;
    }
    const mark = MARKS.find((k) => line.startsWith(k, i));
    const after = mark ? line[i + mark.length] : undefined;
    if (mark && depth < 4 && !(mark === '||' && inSpoiler) && after !== undefined && !/\s/.test(after)) {
      // `**` before `*`: the table order. A single `*` must not be the start of `**`.
      const close = findClose(line, mark, i + mark.length, to, ctx, base);
      if (close > i + mark.length) {
        out.push({ t: KIND[mark], c: inline(line, base, i + mark.length, close, ctx, inSpoiler || mark === '||', depth + 1) });
        i = close + mark.length;
        continue;
      }
    }
    plain(out, line[i]!);
    i += 1;
  }
  return out;
}

/** The index of the closing marker, or -1 (then the opener is plain text). Entity ranges are never split. */
function findClose(line: string, mark: Mark, from: number, to: number, ctx: Ctx, base: number): number {
  for (let j = from; j <= to - mark.length; j++) {
    if (!line.startsWith(mark, j)) continue;
    if (mark === '*' && (line.startsWith('**', j))) { j += 1; continue; }
    if (j > from && /\s/.test(line[j - 1]!)) continue; // a closer hugs its text
    // A marker inside a link or a mention is part of it.
    let inside = false;
    for (const [s, v] of ctx.links) if (base + j > s && base + j < v.end) { inside = true; break; }
    if (inside) continue;
    return j;
  }
  return -1;
}

/** The message as blocks (one per line; a line starting with `> ` is a quote line). */
export function tokenize(body: string, entities?: CmEntities | null): Block[] {
  const mentions = new Map<number, { handle: string; user_id: string; end: number }>();
  for (const e of entities?.mentions ?? []) mentions.set(e.start, { handle: e.handle, user_id: e.user_id, end: e.end });
  const links = new Map<number, { url: string; end: number }>();
  for (const e of entities?.links ?? []) links.set(e.start, { url: e.url, end: e.end });
  const blocks: Block[] = [];
  let offset = 0;
  for (const raw of body.split('\n')) {
    const quote = raw.startsWith('> ');
    const start = quote ? 2 : 0;
    // The entity offsets are relative to the whole body: a line sees them through its own offset.
    const ctx: Ctx = { text: raw, offset, mentions, links };
    blocks.push({ quote, c: inline(raw, offset, start, raw.length, ctx, false, 0) });
    offset += raw.length + 1;
  }
  return blocks;
}

/** Plain text of a token tree (copy, excerpts, reply snippets, screen readers). Spoilers are hidden. */
export function plainText(blocks: readonly Block[], opts: { spoilers?: 'hide' | 'show' } = {}): string {
  const walk = (c: readonly Inline[]): string =>
    c.map((x) => {
      switch (x.t) {
        case 'text': return x.s;
        case 'mention': return `@${x.handle}`;
        case 'link': return x.label;
        case 'spoiler': return opts.spoilers === 'show' ? walk(x.c) : '[spoiler]';
        default: return walk(x.c);
      }
    }).join('');
  return blocks.map((b) => walk(b.c)).join('\n');
}

// ---------------------------------------------------------------------------------------------
// Server side: what the route stores in `p_entities`.

/** The distinct handles written as `@handle`, in order (lower case, at most `max`). */
export function mentionCandidates(body: string, max = 12): string[] {
  const seen: string[] = [];
  for (const m of body.matchAll(HANDLE_RE)) {
    const idx = m.index ?? 0;
    if (idx > 0 && /[a-z0-9_@]/i.test(body[idx - 1]!)) continue; // an email, not a mention
    const h = m[1]!.toLowerCase();
    if (!seen.includes(h)) seen.push(h);
    if (seen.length >= max) break;
  }
  return seen;
}

/** Spoiler ranges of the body: the text between a closing pair of `||` (the pair included). */
export function spoilerRanges(body: string): Array<{ start: number; end: number }> {
  const out: Array<{ start: number; end: number }> = [];
  let i = 0;
  while (i < body.length) {
    const open = body.indexOf('||', i);
    if (open < 0) break;
    const close = body.indexOf('||', open + 2);
    if (close < 0 || close === open + 2) { i = open + 2; continue; }
    out.push({ start: open, end: close + 2 });
    i = close + 2;
  }
  return out;
}

/** Link ranges of the body (http and https only, trailing punctuation left out). The allowlist is the filter's job. */
export function linkRanges(body: string): Array<{ start: number; end: number; url: string }> {
  const out: Array<{ start: number; end: number; url: string }> = [];
  for (const m of body.matchAll(URL_RE)) {
    const start = m.index ?? 0;
    const text = m[0].replace(/[.,;:!?)\]}'"]+$/, '');
    const url = safeHttpUrl(text);
    if (url) out.push({ start, end: start + text.length, url });
  }
  return out;
}

/**
 * The entities of a body. `resolved` maps a lower case handle to the member the route found (a handle that is not
 * there stays plain text). `allowLink` is the filter's allowlist verdict for a host. At most `maxMentions` mentions.
 */
export function buildEntities(
  body: string,
  resolved: ReadonlyMap<string, { user_id: string; handle: string }>,
  allowLink: (url: string) => boolean,
  maxMentions = 10,
): CmEntities {
  const links = linkRanges(body).filter((l) => allowLink(l.url));
  const inLink = (pos: number): boolean => links.some((l) => pos >= l.start && pos < l.end);
  const mentions: CmEntities['mentions'] = [];
  for (const m of body.matchAll(HANDLE_RE)) {
    const start = m.index ?? 0;
    if (start > 0 && /[a-z0-9_@]/i.test(body[start - 1]!)) continue;
    if (inLink(start)) continue;
    const found = resolved.get(m[1]!.toLowerCase());
    if (!found) continue;
    mentions.push({ user_id: found.user_id, handle: found.handle, start, end: start + m[0].length });
    if (mentions.length >= maxMentions) break;
  }
  return { mentions, spoilers: spoilerRanges(body), links };
}
