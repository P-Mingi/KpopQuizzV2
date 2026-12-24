// CM-7: the News post of the day is a system post written by the team: one heading per story, a paragraph or two, and a link to the official source.
// This reads that body into stories for the News screen. Pure, no network. Anything it does not recognise is left out, never guessed.
//   heading (level 2 or 3)         starts a story, its text is the story title
//   paragraph                      the story text (several are joined with a space)
//   a paragraph that starts with "Source" and holds a link, or the first link of a story, is the source: { href, label }
// Only http and https links are kept (safeLinkHref), a link label is cut to 60 characters, at most 8 stories of 600 characters.

import { safeLinkHref } from './doc-schema';

import type { CmDoc } from './contract.types';

export interface NewsStory { title: string; text: string; source: { href: string; label: string } | null }

type Node = { type?: unknown; attrs?: unknown; content?: unknown; text?: unknown; marks?: unknown };
const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const MAX_STORIES = 8;

function inline(content: unknown): { text: string; link: { href: string; label: string } | null } {
  let text = '';
  let link: { href: string; label: string } | null = null;
  if (!Array.isArray(content)) return { text, link };
  for (const raw of content) {
    if (!isObj(raw)) continue;
    const n = raw as Node;
    if (n.type === 'hardBreak') { text += ' '; continue; }
    if (n.type !== 'text' || typeof n.text !== 'string') continue;
    text += n.text;
    if (link === null && Array.isArray(n.marks)) {
      for (const m of n.marks) {
        if (isObj(m) && m.type === 'link' && isObj(m.attrs)) {
          const href = safeLinkHref(m.attrs.href);
          if (href && /^https?:\/\//i.test(href)) link = { href, label: n.text.trim().slice(0, 60) || href.replace(/^https?:\/\//i, '').split('/')[0]!.slice(0, 60) };
        }
      }
    }
  }
  return { text: text.replace(/\s+/g, ' ').trim(), link };
}

export function parseNewsDoc(doc: CmDoc | null | undefined): NewsStory[] {
  if (!doc || !Array.isArray(doc.content)) return [];
  const out: NewsStory[] = [];
  let cur: { title: string; parts: string[]; source: NewsStory['source'] } | null = null;
  const close = (): void => {
    if (cur && cur.title) out.push({ title: cur.title.slice(0, 200), text: cur.parts.join(' ').slice(0, 600).trim(), source: cur.source });
    cur = null;
  };
  for (const n of doc.content as Node[]) {
    if (out.length >= MAX_STORIES) break;
    if (n.type === 'heading') {
      close();
      const t = inline(n.content).text;
      if (t) cur = { title: t, parts: [], source: null };
    } else if (n.type === 'paragraph' && cur) {
      const { text, link } = inline(n.content);
      const isSourceLine = /^sources?\b/i.test(text) && link !== null;
      if (link && cur.source === null) cur.source = link;
      if (!isSourceLine && text) cur.parts.push(text);
    }
  }
  close();
  return out.slice(0, MAX_STORIES);
}

/** "Wed 23 Dec" for a UTC day, the stamp of the screen. */
export function newsDayLabel(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const wd = new Intl.DateTimeFormat('en-GB', { weekday: 'short', timeZone: 'UTC' }).format(d);
  const day = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' }).format(d);
  return `${wd} ${day}`;
}
