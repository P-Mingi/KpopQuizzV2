// CM-1b MOD4 and MOD5: docs/community/LEGAL-DRAFTS.md is the text counsel reads. Every template of the two modules is in it word for word, the modules hold no
// duration the SQL does not, and no text carries a dash, an ellipsis, a curly quote or an unknown token.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

import { REGISTRY } from '@/lib/site/registry';
import { SITE_IDS } from '@/lib/site/types';

import { fill, legalNamesFor } from './names';
import { COMMUNITY_PRIVACY_SECTIONS, PRIVACY_TEMPLATES } from './privacy';
import { COMMUNITY_TERMS_SECTIONS, TERMS_TEMPLATES } from './terms';

const DOC = readFileSync(fileURLToPath(new URL('../../../../../../docs/community/LEGAL-DRAFTS.md', import.meta.url)), 'utf8');
const BANNED = new RegExp(`[${[0x2013, 0x2014, 0x2026, 0x201c, 0x201d, 0x2018, 0x2019].map((c) => String.fromCharCode(c)).join("")}]|\\p{Extended_Pictographic}`, 'u');

describe('docs/community/LEGAL-DRAFTS.md', () => {
  it('holds every paragraph and heading of the terms module, word for word', () => {
    expect(TERMS_TEMPLATES.length).toBeGreaterThanOrEqual(16);
    for (const t of TERMS_TEMPLATES) expect(DOC.includes(t), `missing from LEGAL-DRAFTS.md: ${t.slice(0, 80)}`).toBe(true);
  });
  it('holds every paragraph and heading of the privacy module, word for word', () => {
    expect(PRIVACY_TEMPLATES.length).toBeGreaterThanOrEqual(29);
    for (const t of PRIVACY_TEMPLATES) expect(DOC.includes(t), `missing from LEGAL-DRAFTS.md: ${t.slice(0, 80)}`).toBe(true);
  });
  it('opens with a French header that says these are drafts for counsel, not published', () => {
    expect(DOC.split('\n')[0]).toMatch(/^# Brouillons/);
    expect(DOC).toContain('Brouillons pour le conseil. Rien de ce qui suit n\'est publié.');
  });
  it('every block of English text has a one-line French note above it', () => {
    const lines = DOC.split('\n');
    lines.forEach((line, i) => {
      if (!line.startsWith('> ')) return;
      expect(lines[i - 1], `line ${i + 1}`).toBe('');
      expect(lines[i - 2], `line ${i + 1}`).toMatch(/^_.+_$/);
    });
  });
  it('has no dash, ellipsis, curly quote or emoji', () => {
    expect(DOC).not.toMatch(BANNED);
  });
});

describe('the community legal templates', () => {
  const all = [...TERMS_TEMPLATES, ...PRIVACY_TEMPLATES];
  it('carry no dash, ellipsis, curly quote or emoji', () => {
    for (const t of all) expect(t, t.slice(0, 60)).not.toMatch(BANNED);
  });
  it('fill with no token left, for each site, and name only that site where it names one', () => {
    for (const id of SITE_IDS) {
      const names = legalNamesFor(REGISTRY[id]);
      for (const t of all) expect(fill(t, names), `${id}: ${t.slice(0, 60)}`).not.toMatch(/[{}]/);
    }
    expect(fill('{site}', legalNamesFor(REGISTRY.anime))).toBe('OtakuQuiz');
    expect(fill('{rules_url}', legalNamesFor(REGISTRY.anime))).toBe('bunnyverse.org/anime/community/rules');
    expect(fill('{rules_url}', legalNamesFor(REGISTRY.hub))).toBe('bunnyverse.org/community/rules');
    expect(fill('{rules_url}', legalNamesFor(REGISTRY.kpop))).toBe('kpopquiz.org/community/rules');
    expect(fill('{email}', legalNamesFor(REGISTRY.hub))).toBe('hello@kpopquiz.org');
  });
  it('state only the durations of the code: 365, 183, 90, 30, 730, 2, 1 and 7 days, 6 months', () => {
    // Sources: messages 365 and edit histories 30 (C05-growth.sql cm_daily), hidden message text 183 (C04-safety.sql cm_mod_apply, C05), sanctions, appeals and the moderation log 730,
    // the notice form counters 2 and the other counters 1 (C05), the appeal window 6 months and its answer 7 days (C04-safety.sql cm_appeal, notices.ts), the deletion window 7 days (passport policy).
    // CM-8: 90 days is the direct message retention (cm_dm_purge, setting dm_retention_days, CM-DM01.sql); it may appear only in the direct messages section (see legal-dm-photos.test.ts).
    const allowed = new Set(['365 days', '183 days', '90 days', '30 days', '730 days', '2 days', '1 day', '7 days', '6 months']);
    const found = new Set<string>();
    for (const t of all) for (const m of t.matchAll(/\b(\d+) (days?|months?)\b/g)) found.add(m[0]);
    for (const d of found) expect(allowed.has(d), `a duration the code does not hold: ${d}`).toBe(true);
    // the privacy text states no end date for the report row itself, and 365 days for the notifier data of the public form
    const report = COMMUNITY_PRIVACY_SECTIONS.flatMap((s) => s.paragraphs).filter((p) => /public form|The report itself/.test(p)).join(' ');
    expect(report).toContain('we have not set an end date for it');
    expect(report).toContain('Your name, your email address and that code are erased 365 days after the notice is closed, unless a legal hold applies.');
  });
  it('the terms give the ages of the decision of 2026-12-13: 13 and 14 with a parent, 15 and over, nothing under 13', () => {
    const text = COMMUNITY_TERMS_SECTIONS.flatMap((s) => s.paragraphs).join(' ');
    expect(text).toContain('from the age of 15');
    expect(text).toContain('People aged 13 or 14 are accepted in a locked community');
    expect(text).toContain('agreement of a parent or legal guardian');
    expect(text).toContain('closed to anyone under 13');
    expect(text).toContain('article 21 of the Digital Services Act (Regulation (EU) 2022/2065)');
    expect(text).toContain('within 6 months');
  });
});
