// COMMUNITY-1, lane C (CMC). The restricted TipTap document of a post (plan 8.2, 17.3) and its server validator.
// One allowlist for the editor, the route and the renderer: paragraph, heading 2 and 3, bold, italic, strike, link, bullet and
// numbered list, quote, divider, spoiler block, quiz card, poll marker and GIF block. Anything else is refused, never cleaned.
//
// GIF block (17.3, 17.5): a TOP LEVEL node `gif` with attrs exactly `{ p, id, w, h, alt?, spoiler? }` (or the tombstone
// `{ removed: true, p, id }`), at most 3 per document, never inside a list, quote or spoiler block, never a `src` or any URL.

import { SIZES } from './limits';

import type { CmDoc, Json } from './contract.types';
import type { GifProvider } from './types';

export const DOC_NODE_TYPES = [
  'doc', 'paragraph', 'text', 'hardBreak', 'heading', 'bulletList', 'orderedList', 'listItem', 'blockquote', 'horizontalRule', 'spoiler',
  'quiz', 'poll', 'gif',
] as const;
export const DOC_MARK_TYPES = ['bold', 'italic', 'strike', 'link'] as const;
export const MAX_GIFS_PER_POST = 3;
const MAX_NODES = 4000;
const MAX_DEPTH = 8;
const GIF_ID_RE = /^[A-Za-z0-9_-]{1,64}$/;
const GIF_PROVIDERS: readonly string[] = ['klipy', 'fixture'];

export type DocErrorCode = 'body_invalid' | 'gif_invalid' | 'gif_limit' | 'too_long';

export interface DocOk {
  ok: true;
  /** Plain text of the document, one line break between blocks (feeds `p_body_text`, the 20,000 limit and the filters). */
  text: string;
  wordCount: number;
  gifs: Array<{ p: GifProvider; id: string; w: number; h: number }>;
  /** The `alt` text of every GIF node: filtered with the post (security review F1). */
  gifAlts: string[];
  links: string[];
  quiz: Array<{ site: string; quiz_id: string }>;
}
export interface DocBad { ok: false; code: DocErrorCode }
export type DocResult = DocOk | DocBad;

interface Node { type?: unknown; attrs?: unknown; content?: unknown; text?: unknown; marks?: unknown }

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/** A link is http or https, or a site path; `javascript:`, `data:`, `vbscript:`, a backslash, a tab or a protocol-relative URL never. */
export function safeLinkHref(href: unknown): string | null {
  if (typeof href !== 'string') return null;
  const s = href.trim();
  if (s.length === 0 || s.length > 2000) return null;
  if (/[\\\t\n\r\u0000-\u001f]/.test(s)) return null;
  if (/^https?:\/\//i.test(s)) {
    try { return new URL(s).protocol.startsWith('http') ? s : null; } catch { return null; }
  }
  if (s.startsWith('/') && !s.startsWith('//')) return s;
  return null;
}

export function wordsOf(text: string): number {
  const m = text.trim().match(/\S+/g);
  return m ? m.length : 0;
}

/** Validates the exact attrs of a gif node. Returns null when valid, else the error code. */
function gifAttrs(attrs: unknown): { p: GifProvider; id: string; w: number; h: number } | 'gif_invalid' | 'tomb' {
  if (!isObj(attrs)) return 'gif_invalid';
  const keys = Object.keys(attrs);
  if ('removed' in attrs) {
    // The tombstone shape is for stored documents; a client may not send one.
    return attrs.removed === true && keys.every((k) => ['removed', 'p', 'id'].includes(k)) && typeof attrs.p === 'string' && typeof attrs.id === 'string' ? 'tomb' : 'gif_invalid';
  }
  if (keys.some((k) => !['p', 'id', 'w', 'h', 'alt', 'spoiler'].includes(k))) return 'gif_invalid';
  const { p, id, w, h, alt, spoiler } = attrs;
  if (typeof p !== 'string' || !GIF_PROVIDERS.includes(p)) return 'gif_invalid';
  if (typeof id !== 'string' || !GIF_ID_RE.test(id)) return 'gif_invalid';
  if (!Number.isInteger(w) || !Number.isInteger(h) || (w as number) < 16 || (w as number) > 4000 || (h as number) < 16 || (h as number) > 4000) return 'gif_invalid';
  if (alt !== undefined && (typeof alt !== 'string' || alt.length > 100)) return 'gif_invalid';
  if (spoiler !== undefined && typeof spoiler !== 'boolean') return 'gif_invalid';
  return { p: p as GifProvider, id, w: w as number, h: h as number };
}

/**
 * Validates and reads a post document. The result never mutates the input. `maxChars` defaults to the 20,000 of plan 8.2.
 * Order of codes follows the RPC: shape (`body_invalid`), too long, then GIF nodes (`gif_invalid`, then `gif_limit`).
 */
export function validateDoc(doc: unknown, opts: { maxChars?: number } = {}): DocResult {
  const maxChars = opts.maxChars ?? SIZES.postBodyMaxChars;
  if (!isObj(doc) || doc.type !== 'doc' || !Array.isArray(doc.content)) return { ok: false, code: 'body_invalid' };
  if (Object.keys(doc).some((k) => k !== 'type' && k !== 'content')) return { ok: false, code: 'body_invalid' };
  const gifs: DocOk['gifs'] = [];
  const gifAlts: string[] = [];
  const links: string[] = [];
  const quiz: DocOk['quiz'] = [];
  const lines: string[] = [];
  let nodes = 0;
  let gifBad = false;
  let polls = 0;

  const inline = (list: unknown, depth: number): string | null => {
    if (!Array.isArray(list)) return null;
    let out = '';
    for (const raw of list) {
      if (!isObj(raw)) return null;
      const n = raw as Node;
      if (++nodes > MAX_NODES) return null;
      if (n.type === 'hardBreak') { out += '\n'; continue; }
      if (n.type !== 'text' || typeof n.text !== 'string') return null;
      if (n.marks !== undefined) {
        if (!Array.isArray(n.marks)) return null;
        for (const m of n.marks) {
          if (!isObj(m) || typeof m.type !== 'string' || !(DOC_MARK_TYPES as readonly string[]).includes(m.type)) return null;
          if (m.type === 'link') {
            const href = isObj(m.attrs) ? safeLinkHref(m.attrs.href) : null;
            if (!href) return null;
            links.push(href);
          } else if (m.attrs !== undefined && !(isObj(m.attrs) && Object.keys(m.attrs).length === 0)) return null;
        }
      }
      out += n.text;
    }
    void depth;
    return out;
  };

  const block = (n: unknown, depth: number, top: boolean, parent: string): boolean => {
    if (!isObj(n) || depth > MAX_DEPTH || ++nodes > MAX_NODES) return false;
    const t = n.type;
    if (typeof t !== 'string' || !(DOC_NODE_TYPES as readonly string[]).includes(t) || t === 'doc' || t === 'text') return false;
    const allowedKeys = new Set(['type', 'attrs', 'content']);
    if (Object.keys(n).some((k) => !allowedKeys.has(k))) return false;
    switch (t) {
      case 'paragraph': {
        if (parent === 'bulletList' || parent === 'orderedList') return false;
        const s = inline(n.content ?? [], depth);
        if (s === null || n.attrs !== undefined && !(isObj(n.attrs) && Object.keys(n.attrs).length === 0)) return false;
        lines.push(s);
        return true;
      }
      case 'heading': {
        if (!isObj(n.attrs) || (n.attrs.level !== 2 && n.attrs.level !== 3) || Object.keys(n.attrs).some((k) => k !== 'level')) return false;
        const s = inline(n.content ?? [], depth);
        if (s === null) return false;
        lines.push(s);
        return true;
      }
      case 'bulletList':
      case 'orderedList': {
        if (!Array.isArray(n.content) || n.content.length === 0 || !top && parent !== 'listItem' && parent !== 'blockquote') return false;
        return n.content.every((c) => isObj(c) && c.type === 'listItem' && block(c, depth + 1, false, t));
      }
      case 'listItem': {
        if (!Array.isArray(n.content) || n.content.length === 0) return false;
        return n.content.every((c) => {
          if (!isObj(c)) return false;
          if (c.type === 'paragraph') { const s = inline(c.content ?? [], depth); if (s === null) return false; lines.push(s); nodes += 1; return true; }
          return (c.type === 'bulletList' || c.type === 'orderedList') && block(c, depth + 1, false, 'listItem');
        });
      }
      case 'blockquote':
      case 'spoiler': {
        if (!top || !Array.isArray(n.content) || n.content.length === 0) return false;
        return n.content.every((c) => isObj(c) && c.type === 'paragraph' && block(c, depth + 1, false, t));
      }
      case 'horizontalRule': return top && n.content === undefined && n.attrs === undefined;
      case 'quiz': {
        if (!top || !isObj(n.attrs) || Object.keys(n.attrs).some((k) => k !== 'site' && k !== 'quiz_id')) return false;
        const { site, quiz_id } = n.attrs;
        if (typeof site !== 'string' || !['kpop', 'anime', 'hub'].includes(site) || typeof quiz_id !== 'string' || !/^[A-Za-z0-9_-]{1,80}$/.test(quiz_id)) return false;
        quiz.push({ site, quiz_id });
        return true;
      }
      case 'poll': {
        // A marker of where the poll sits; the options travel in `poll` of the body (the RPC argument).
        if (!top || n.attrs !== undefined || n.content !== undefined || ++polls > 1) return false;
        return true;
      }
      case 'gif': {
        if (!top) { gifBad = true; return false; }
        if (n.content !== undefined) { gifBad = true; return false; }
        const g = gifAttrs(n.attrs);
        if (g === 'gif_invalid') { gifBad = true; return false; }
        if (g !== 'tomb') {
          gifs.push(g);
          const alt = (n.attrs as { alt?: unknown }).alt;
          if (typeof alt === 'string' && alt.trim()) gifAlts.push(alt);
        }
        return true;
      }
      default: return false;
    }
  };

  for (const n of doc.content) {
    if (!block(n, 1, true, 'doc')) return { ok: false, code: gifBad ? 'gif_invalid' : 'body_invalid' };
  }
  const text = lines.join('\n').trim();
  if (text.length > maxChars) return { ok: false, code: 'too_long' };
  if (gifs.length > MAX_GIFS_PER_POST) return { ok: false, code: 'gif_limit' };
  return { ok: true, text, wordCount: wordsOf(text), gifs, gifAlts, links, quiz };
}

/** An empty document (one empty paragraph). */
export const EMPTY_DOC: CmDoc = { type: 'doc', content: [{ type: 'paragraph' }] };

/** A document from plain paragraphs (tests, the daily thread prefill, "Turn this into a post"). */
export function docFromParagraphs(paragraphs: readonly string[]): CmDoc {
  return { type: 'doc', content: paragraphs.map((t) => (t ? { type: 'paragraph', content: [{ type: 'text', text: t } as unknown as Json] } : { type: 'paragraph' })) };
}
