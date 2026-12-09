import { createElement as h } from 'react';
import { renderToString } from 'react-dom/server';
import { describe, expect, it } from 'vitest';

import { groupGeneration } from '@/lib/generations/generations';
import { CORRECTIONS } from '@/app/(site)/editorial-policy/corrections';

import { ARTICLES } from './registry';

// SEO-2B, A1-03 and A4-10 (the generations article head) and A1-09 (Who is CORTIS?): titles within 60 characters with the suffix, descriptions
// of 120 to 160 with the primary phrase, CORTIS as the group writes it, each question heading answered first, every fact linked to its source,
// the change logged in the corrections, no dash.

const SUFFIX = ' | KpopQuiz';
const DASHES = /[\u2013\u2014\u2026]/;
const article = (slug: string) => ARTICLES.find((a) => a.slug === slug)!;

describe('the generations article head (A1-03, A4-10)', () => {
  it('promises the dates the searchers ask for, one primary phrase in the title, the H1 (same field) and the description', () => {
    const a = article('kpop-generations-explained');
    expect(a.title).toBe('K-pop Generations Timeline: When Each Gen Started');
    expect((a.title + SUFFIX).length).toBeLessThanOrEqual(60);
    expect(a.description.length).toBeGreaterThanOrEqual(120);
    expect(a.description.length).toBeLessThanOrEqual(160);
    expect(a.description.toLowerCase().startsWith('k-pop generations timeline')).toBe(true);
    expect(a.updatedAt).toBe('2026-10-15');
    expect(`${a.title} ${a.description}`).not.toMatch(DASHES);
  });
});

describe('Who is CORTIS? (A1-09)', () => {
  const a = article('who-is-cortis');

  it('writes CORTIS everywhere a reader sees the name, within the title and description limits', () => {
    expect(a.title).toBe('Who Is CORTIS? Members, Debut and Name Meaning');
    expect((a.title + SUFFIX).length).toBeLessThanOrEqual(60);
    expect(a.description.length).toBeGreaterThanOrEqual(120);
    expect(a.description.length).toBeLessThanOrEqual(160);
    const visible = JSON.stringify([a.title, a.description, a.coverAlt, a.tags, a.relatedLinks.map((l) => l.label), a.faq]);
    expect(visible).not.toMatch(/Cortis/);
    expect(visible).not.toMatch(DASHES);
  });

  it('the description opens with the primary phrase and states no single-source fact as plain fact (check S2B-G5)', () => {
    // Shown under the H1 and used as the meta and JSON-LD description: one primary phrase with the title (rulebook 2.1).
    expect(a.description.startsWith('Who is CORTIS?')).toBe(true);
    expect(a.title.toLowerCase().startsWith('who is cortis?')).toBe(true);
    // The fandom name rests on Wikipedia alone (rulebook 5.4, check S2B-ADV-05): neither the head nor the FAQ states it or promises it.
    expect(JSON.stringify([a.title, a.description, a.faq])).not.toMatch(/Coer|fandom name/i);
    expect(a.faq.find((f) => f.question === 'What does the name CORTIS mean?')!.answer).toMatch(/^The name CORTIS is made of letters taken from the phrase 'Color Outside the Lines'/);
  });

  it('the body names CORTIS, answers the debut question first with the date and links Wikipedia and the Wikidata item next to the facts', async () => {
    const { ArticleBody } = await import('./content/who-is-cortis');
    const html = renderToString(h(ArticleBody));
    const text = html.replace(/<[^>]+>/g, '');
    expect(text.replace(/en\.wikipedia\.org\/wiki\/Cortis/g, '')).not.toMatch(/Cortis/);
    expect(text).not.toMatch(DASHES);
    const debut = html.split('id="when-did-cortis-debut"')[1]!.split('</p>')[0]!.replace(/<[^>]+>/g, '');
    expect(debut).toMatch(/^>When did CORTIS debut\?CORTIS debuted on August 18, 2025 under BigHit Music/);
    expect(html).toContain('href="https://en.wikipedia.org/wiki/Cortis"');
    expect(html).toContain(`href="https://www.wikidata.org/wiki/${groupGeneration('cortis')!.wikidata}"`);
    // The fandom name rests on one allowed source: the body says a fandom name was announced, sourced, and never prints the name.
    expect(text).not.toMatch(/Coer/i);
    const fandom = html.split('id="fandom-name"')[1]!.split('</p>')[0]!.replace(/<[^>]+>/g, '');
    expect(fandom).toMatch(/^>Does CORTIS have a fandom name\?Yes\. The group announced its fandom name on Weverse/);
    expect(html.split('id="fandom-name"')[1]!.split('</p>')[0]).toContain('href="https://en.wikipedia.org/wiki/Cortis"');
    expect(html).toContain('href="/editorial-policy"');
  });

  it('the change is in the dated corrections log, and the update date says the body changed', () => {
    expect(CORRECTIONS.some((c) => c.date === '2026-11-28' && c.href === '/articles/who-is-cortis')).toBe(true);
    expect(a.updatedAt).toBe('2026-11-28');
  });
});
