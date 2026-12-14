// UX-1 Q11 (prototype D, MO8): the /search field is a 16 px type=search field with a "search" key, no capital and no
// autocorrect, and no autoFocus attribute (a phone keeps its keyboard closed on arrival). The editor's answer fields
// are 16 px too and do not correct idol names.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: () => {} }) }));

const SRC = fileURLToPath(new URL('../../../', import.meta.url));

describe('UX-1 Q11 search field', () => {
  it('renders a 16 px search field with the search key and no autocorrect', async () => {
    const { SearchForm } = await import('./search-form');
    const html = renderToStaticMarkup(createElement(SearchForm, { initial: 'bangtan' }));
    const input = html.match(/<input[^>]*>/)?.[0] ?? '';
    expect(input).toContain('type="search"');
    expect(input).toContain('inputMode="search"');
    expect(input).toContain('enterKeyHint="search"');
    expect(input).toContain('autoCapitalize="off"');
    expect(input).toContain('autoCorrect="off"');
    expect(input).toContain('spellCheck="false"');
    expect(input).toContain('font-size:16px');
    expect(input).not.toMatch(/autofocus/i);
    // the 48 px row and the 40 px clear button of the mockup
    expect(html).toMatch(/<form[^>]*min-height:48px/);
    expect(html).toMatch(/<button[^>]*aria-label="Clear search"[^>]*width:40px;height:40px/);
  });

  it('keeps the editor answer fields at 16 px with idol names left uncorrected', () => {
    const css = readFileSync(`${SRC}styles/globals.css`, 'utf8');
    expect(css).toMatch(/\.cf-answer-input \{[^}]*font-size: 16px;/);
    const editor = readFileSync(`${SRC}components/quiz/question-list-editor.tsx`, 'utf8');
    const fields = editor.match(/className="cf-answer-input[^"]*"\n\s+autoCorrect="off"\n\s+autoCapitalize="words"\n\s+spellCheck=\{false\}/g) ?? [];
    expect(fields).toHaveLength(3);
  });
});
