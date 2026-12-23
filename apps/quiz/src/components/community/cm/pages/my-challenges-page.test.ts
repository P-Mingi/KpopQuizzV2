// COMMUNITY-V2 CM-1: the My challenges screen draws only what the database gave it, and no example content.
import { readFileSync } from 'node:fs';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';

import { MyChallengesView } from './my-challenges-page';

const html = (sent: Parameters<typeof MyChallengesView>[0]['sent'], results: Parameters<typeof MyChallengesView>[0]['results']): string => renderToStaticMarkup(h(MyChallengesView, { sent, results }));

describe('MyChallengesView', () => {
  it('nothing yet: the empty card, no section, one H1, no dash character', () => {
    const out = html([], []);
    expect(out).toContain('No challenges yet');
    expect(out).not.toContain('You sent');
    expect(out).not.toContain('Results');
    expect((out.match(/<h1/g) ?? []).length).toBe(1);
    expect(out).not.toMatch(/[\u2013\u2014\u2026]/);
    expect(out).not.toContain('example');
  });
  it('rows show the real status and the send again control only when there is a link', () => {
    const out = html(
      [{ id: 'a', title: 'Beat my 8/10', meta: 'Quiz', status: { label: '2 plays', tone: 'done' }, link: 'https://x.test/q/a?c=1.2' }, { id: 'b', title: 'Beat my 5/10', meta: 'Quiz', status: { label: 'Expired', tone: 'todo' }, link: null }],
      [{ id: 'r', title: 'Challenge from a player', meta: 'Quiz · Today', status: { label: 'Won 7-5', tone: 'done' } }],
    );
    expect(out).toContain('You sent');
    expect(out).toContain('2 plays');
    expect(out).toContain('Won 7-5');
    expect((out.match(/Send again/g) ?? []).length).toBe(1);
    expect(out).not.toContain('No challenges yet');
  });
});

// CM-1px: the prototype's buttons draw at the inherited font (its "font: inherit" beats the .btn weight and size); the sheet keeps that, and the button keeps its prototype classes.
describe('challenges.css pixel rules', () => {
  const css = readFileSync('src/styles/community/challenges.css', 'utf8');
  it('the button takes the inherited font, not its own weight and size', () => {
    const btn = css.split('\n').find((l) => l.startsWith('.cmx .btn {')) ?? '';
    expect(btn).toContain('font: inherit');
    expect(btn).not.toMatch(/font-weight|font-size/);
    expect(css).not.toMatch(/\.b-sm \{[^}]*font-size/);
  });
  it('send again keeps the prototype button classes', () => {
    const out = html([{ id: 'a', title: 'Beat my 8/10', meta: 'Quiz', status: { label: '2 plays', tone: 'done' }, link: 'https://x.test/q/a?c=1.2' }], []);
    expect(out).toContain('class="btn b-line b-sm"');
  });
});

describe('result rows icon', () => {
  it('a result row draws the duel icon, a sent row the target', () => {
    const out = html([{ id: 'a', title: 'Beat my 8/10', meta: 'Quiz', status: { label: 'Waiting', tone: 'y' }, link: null }], [{ id: 'r', title: 'Challenge from a player', meta: 'Quiz · Today', status: { label: 'Won 7-5', tone: 'done' } }]);
    expect(out).toContain('M5 19 15 9M15 9V5h4v4h-4M19 19 9 9M9 9V5H5v4h4');
    expect(out).toContain('r="8.5"');
    expect((out.match(/<span class="ic"><svg/g) ?? []).length).toBe(1);
  });
});
