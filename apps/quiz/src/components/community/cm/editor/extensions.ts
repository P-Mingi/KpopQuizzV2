// COMMUNITY-1, lane C (CMC). The TipTap v3 extensions of the post editor: exactly the nodes and marks of lib/community/doc-schema.ts
// (paragraph, heading 2 and 3, bold, italic, strike, link, lists, quote, divider, spoiler block, quiz card, poll marker, GIF block).
// Everything else of StarterKit is switched off, so the editor cannot produce a document the server would refuse.

import { Node, mergeAttributes } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';

import type { Extensions } from '@tiptap/react';

export const SpoilerNode = Node.create({
  name: 'spoiler',
  group: 'block',
  content: 'paragraph+',
  defining: true,
  parseHTML: () => [{ tag: 'div[data-cm-spoiler]' }],
  renderHTML: ({ HTMLAttributes }) => ['div', mergeAttributes(HTMLAttributes, { 'data-cm-spoiler': '', class: 'cm-spoiler' }), ['span', { class: 'cm-spoiler-label', contenteditable: 'false' }, 'Spoiler block'], ['div', { class: 'cm-spoiler-body' }, 0]],
});

export const QuizNode = Node.create({
  name: 'quiz',
  group: 'block',
  atom: true,
  addAttributes: () => ({ site: { default: 'kpop' }, quiz_id: { default: '' } }),
  parseHTML: () => [{ tag: 'div[data-cm-quiz]' }],
  renderHTML: ({ node }) => ['div', { 'data-cm-quiz': '', class: 'cm-card', contenteditable: 'false' }, `Quiz card ${'·'} ${String(node.attrs.quiz_id).slice(0, 8)}`],
});

export const PollMarker = Node.create({
  name: 'poll',
  group: 'block',
  atom: true,
  parseHTML: () => [{ tag: 'div[data-cm-poll]' }],
  renderHTML: () => ['div', { 'data-cm-poll': '', class: 'cm-poll', contenteditable: 'false' }, 'Poll goes here'],
});

/** GIF block (17.3): top level, attrs exactly `p, id, w, h, alt, spoiler`. The picker (lane B) inserts it; no URL is ever an attribute. */
export const GifBlock = Node.create({
  name: 'gif',
  group: 'block',
  atom: true,
  draggable: true,
  addAttributes: () => ({ p: { default: 'fixture' }, id: { default: '' }, w: { default: 320 }, h: { default: 240 }, alt: { default: '' }, spoiler: { default: false } }),
  parseHTML: () => [{ tag: 'figure[data-cm-gif]' }],
  renderHTML: ({ node }) => ['figure', { 'data-cm-gif': '', class: 'cm-gif', contenteditable: 'false' }, `GIF: ${String(node.attrs.alt || 'GIF')}`],
});

export function postExtensions(opts: { gifs: boolean }): Extensions {
  return [
    StarterKit.configure({
      heading: { levels: [2, 3] },
      code: false, codeBlock: false, underline: false, dropcursor: false, gapcursor: false,
      link: { openOnClick: false, autolink: false, linkOnPaste: true, protocols: ['http', 'https'], HTMLAttributes: { rel: 'ugc nofollow noopener' } },
    }),
    SpoilerNode, QuizNode, PollMarker,
    ...(opts.gifs ? [GifBlock] : []),
  ];
}
