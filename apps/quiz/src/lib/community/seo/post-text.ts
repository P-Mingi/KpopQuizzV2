// CM-1b REG4: the plain text of a post, read from the same document the page renders (components/community/cm/post/post-body.tsx walks the same nodes
// in the same order). Paragraphs, headings, lists and quotes give their text, one block per line. A spoiler block, a quiz, a GIF, a divider and any node
// the page drops are left out, as they are not text a visitor reads on arrival. Nothing is cut: the page does not cut the body either.

import type { CmDoc } from '../contract.types';

interface N { type?: string; content?: N[]; text?: string }

function inlineText(n: N): string {
  if (n.type === 'hardBreak') return '\n';
  return n.type === 'text' && typeof n.text === 'string' ? n.text : '';
}

function blocks(n: N, out: string[]): void {
  switch (n.type) {
    case 'paragraph': case 'heading': out.push((n.content ?? []).map(inlineText).join('')); return;
    case 'bulletList': case 'orderedList': case 'blockquote': for (const c of n.content ?? []) blocks(c, out); return;
    case 'listItem':
      for (const c of n.content ?? []) {
        if (c.type === 'paragraph') out.push((c.content ?? []).map(inlineText).join(''));
        else blocks(c, out);
      }
      return;
    default: return; // spoiler, quiz, gif, horizontalRule, poll and anything unknown: not read as text
  }
}

/** The text of a post body, or null when there is none. */
export function postPlainText(doc: CmDoc | null): string | null {
  if (!doc || !Array.isArray(doc.content)) return null;
  const out: string[] = [];
  for (const n of doc.content as N[]) blocks(n, out);
  const text = out.map((s) => s.trim()).filter((s) => s !== '').join('\n');
  return text === '' ? null : text;
}
