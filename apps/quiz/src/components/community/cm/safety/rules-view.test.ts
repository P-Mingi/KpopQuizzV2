import { readdirSync, readFileSync } from 'node:fs';
import { createElement } from 'react';
import { describe, expect, it } from 'vitest';

import { COMMUNITY_RULES, HOW_WE_ENFORCE } from '@/lib/community/rules-text';
import { monthBlock } from '@/lib/community/transparency';

import { applyMetadata, noticeMetadata, reportMetadata, rulesDescription, rulesMetadata } from './page-meta';
import { RULE_EXAMPLES, RULES_SECTIONS } from './rule-examples';
import { enforceParagraphs, RULES_INTRO, RulesBody, TransparencySite } from './rules-view';
import { BANNED_CHARS, html, textOf } from './safety-fixtures';

import type { StatsDayRow, SiteTransparency } from '@/lib/community/transparency';
import type { RulesBodyProps } from './rules-view';

const NOW = new Date('2026-11-05T10:00:00.000Z');
const OCT: StatsDayRow[] = Array.from({ length: 31 }, (_, i) => ({
  site_id: 'kpop', space_id: null, day: `2026-10-${String(i + 1).padStart(2, '0')}`, messages: i === 0 ? 2310 : 0, posts: i === 0 ? 41 : 0,
  actions: i === 0 ? { removed: { R9: 12, R5: 4, R2: 2 }, mutes: 3, space_bans: 1, appeals: 2, reversed: 1 } : {}, median_review_s: i === 0 ? 11400 : null,
}));
const BLOCKS: SiteTransparency[] = [
  { site: 'kpop', label: 'kpopquiz.org', latest: monthBlock(OCT, 'kpop', '2026-10', NOW), earlier: [] },
  { site: 'anime', label: 'OtakuQuiz', latest: null, earlier: [] },
  { site: 'hub', label: 'bunnyverse.org', latest: null, earlier: [] },
];
const body = (p: Partial<RulesBodyProps> = {}): string =>
  html(createElement(RulesBody, { rulesVersion: 1, spaceRules: [{ label: 'STAY space', rules: [{ code: 'S1', text: 'Keep stream party links in the pinned post.' }] }], staff: [], transparency: BLOCKS, contactEmail: 'hello@kpopquiz.org', ...p }));

describe('S38 rules page', () => {
  it('1 desktop: title, intro, contents list, version and date, one H1', () => {
    const m = body();
    const t = textOf(m);
    expect((m.match(/<h1/g) ?? []).length).toBe(1);
    expect(t).toContain('Community rules');
    expect(t).toContain(RULES_INTRO);
    expect(t).toContain('On this page');
    for (const s of RULES_SECTIONS) { expect(t).toContain(s.label); expect(m).toContain(`href="#${s.id}"`); expect(m).toContain(`id="${s.id}"`); }
    expect(t).toContain('Rules version 1 · updated 23 Nov 2026');
  });
  it('the 10 rules, each with its anchor #r1 to #r10, its text and one OK and one Not OK example', () => {
    const m = body();
    expect(COMMUNITY_RULES).toHaveLength(10);
    for (const r of COMMUNITY_RULES) {
      expect(m).toContain(`id="${r.code.toLowerCase()}"`);
      const t = textOf(m);
      expect(t).toContain(r.title);
      expect(t).toContain(r.body);
      expect(t).toContain(RULE_EXAMPLES[r.code]!.ok);
      expect(t).toContain(RULE_EXAMPLES[r.code]!.no);
    }
    expect((m.match(/<details open=""/g) ?? []).length).toBeGreaterThanOrEqual(10);
    expect(m).toContain('OK</b>');
    expect(m).toContain('Not OK</b>');
  });
  it('every rule is open in the server HTML (crawlable)', () => {
    const m = body();
    expect((m.match(/<details[^>]* open=""[^>]*data-rule=/g) ?? []).length).toBe(10);
  });
  it('space rules, how we enforce, appeals', () => {
    const t = textOf(body());
    expect(t).toContain("Each space can add up to 3 rules of its own (S1 to S3), approved by the owner. They show on the space's About tab.");
    expect(t).toContain('STAY space · S1 Keep stream party links in the pinned post.');
    const [a, b] = enforceParagraphs();
    expect(`${a} ${b}`).toBe(HOW_WE_ENFORCE);
    expect(a).toBe('A first minor slip gets a warning; then a 24-hour mute, a 7-day mute, a 30-day space ban.');
    expect(t).toContain(a);
    expect(t).toContain(b);
    expect(t).toContain('When we act, you get a notice page: what we did, why, the facts, how we decided, and your options.');
    for (const s of ['A warning', '24-hour mute', '7-day mute', '30-day space ban']) expect(t).toContain(s);
    expect(t).toContain('Appeal from your notice page, within 6 months, in up to 1,000 characters.');
    expect(t).toContain('Someone who did not take the decision reviews it within 7 days.');
    expect(t).toContain('You can also go to court in your country.');
    expect(t).toContain('Something illegal, or no account?');
  });
  it('without space rules the block keeps its sentence and lists nothing', () => {
    const m = body({ spaceRules: [] });
    expect(textOf(m)).toContain('Each space can add up to 3 rules');
    expect(textOf(m)).not.toContain('S1 Keep');
  });
  it('who moderates: the paragraph always, the handles only when there is active staff', () => {
    const none = textOf(body());
    expect(none).toContain('Volunteer fans, 18 or older, trained, with two-step sign-in.');
    expect(none).not.toContain('Only active staff are listed.');
    const some = body({ staff: [{ handle: 'mingi', flair: 'Owner', where: 'Every space' }, { handle: 'lucie_stay', flair: 'Mod', where: 'STAY space' }] });
    for (const x of ['@mingi', 'Owner', 'Every space', '@lucie_stay']) expect(textOf(some)).toContain(x);
    expect(textOf(some)).toContain('Only active staff are listed.');
    expect(some).toContain('href="/community/apply"');
    expect(textOf(some)).toContain('Apply to moderate');
  });
  it('transparency: the published month in the board words, the others under the floor with the plan sentence', () => {
    const m = body();
    const t = textOf(m);
    expect(t).toContain('Real numbers per site, from our daily stats. Complete months only.');
    expect(t).toContain('October 2026 on kpopquiz.org: 2,310 messages, 41 posts. 18 items removed (12 spam, 4 fan wars, 2 private-life rumours), 3 mutes, 1 space ban. 2 appeals, 1 reversed. Median time to review a report: 3 h 10 min.');
    expect((t.match(/Numbers appear after the first full month\./g) ?? []).length).toBe(2);
  });
  it('3 no complete month yet: only the plan sentence, no month, no figure', () => {
    const empty: SiteTransparency[] = BLOCKS.map((b) => ({ ...b, latest: null }));
    const t = textOf(html(createElement(TransparencySite, { block: empty[0]! })));
    expect(t).toBe('kpopquiz.org Numbers appear after the first full month.');
    expect(t).not.toMatch(/\d/);
  });
  it('older months fold into Earlier months', () => {
    const earlier = monthBlock(OCT.map((r) => ({ ...r, day: r.day.replace('2026-10', '2026-09').replace('-31', '-30') })).slice(0, 30), 'kpop', '2026-09', NOW)!;
    const m = html(createElement(TransparencySite, { block: { ...BLOCKS[0]!, earlier: [earlier] } }));
    expect(m).toContain('<details');
    expect(textOf(m)).toContain('Earlier months');
    expect(textOf(m)).toContain('September 2026 on kpopquiz.org');
  });
  it('contact and the footer links', () => {
    const m = body();
    expect(m).toContain('href="mailto:hello@kpopquiz.org"');
    for (const h of ['/community/report', '/community', '/community/requests', '/privacy', '/terms']) expect(m).toContain(`href="${h}"`);
    expect(textOf(m)).toContain('About a decision: use Appeal on your notice. Anything else: hello@kpopquiz.org');
    expect(textOf(body({ contactEmail: null }))).toContain('contact us');
  });
  it('no part of the page writes a dash, an ellipsis or an emoji', () => {
    expect(textOf(body({ staff: [{ handle: 'mingi', flair: 'Owner', where: 'Every space' }] }))).not.toMatch(BANNED_CHARS);
  });
});

describe('metadata of the safety pages', () => {
  it('the rules page is indexable, follow, canonical, and its description is 120 to 160 characters for each site', () => {
    for (const brand of ['KpopQuiz', 'OtakuQuiz', 'Bunnyverse']) {
      const d = rulesDescription(brand);
      expect(d.length).toBeGreaterThanOrEqual(120);
      expect(d.length).toBeLessThanOrEqual(160);
    }
    const m = rulesMetadata('KpopQuiz');
    expect(m.title).toBe('Community rules');
    expect(m.alternates?.canonical).toBe('/community/rules');
    expect(m.robots).toEqual({ index: true, follow: true });
  });
  it('the anime copy of the rules page is noindex, follow (CM-1b REG2): one indexable rules URL per domain', () => {
    const m = rulesMetadata('OtakuQuiz', false);
    expect(m.robots).toEqual({ index: false, follow: true });
    expect(m.title).toBe('Community rules');
  });
  it('report: noindex follow; notice and apply: noindex nofollow', () => {
    expect(reportMetadata('KpopQuiz').robots).toEqual({ index: false, follow: true });
    expect(noticeMetadata('KpopQuiz').robots).toEqual({ index: false, follow: false });
    expect(applyMetadata('KpopQuiz').robots).toEqual({ index: false, follow: false });
    for (const d of [reportMetadata('KpopQuiz').description, noticeMetadata('KpopQuiz').description, applyMetadata('KpopQuiz').description]) expect(d).not.toMatch(BANNED_CHARS);
  });
});

describe('the files of the safety screens', () => {
  it('no dash, ellipsis or emoji in any source line of this folder', () => {
    const dir = new URL('.', import.meta.url);
    const files = readdirSync(dir).filter((f) => /\.(ts|tsx)$/.test(f));
    expect(files.length).toBeGreaterThan(15);
    for (const f of files) expect(readFileSync(new URL(f, dir), 'utf8'), f).not.toMatch(BANNED_CHARS);
  });
});

describe('S38 the lead of the rules page (rule 3.1)', () => {
  it('is an answer block of 40 to 60 words that starts with the answer', () => {
    const words = RULES_INTRO.trim().split(/\s+/).length;
    expect(words).toBeGreaterThanOrEqual(40);
    expect(words).toBeLessThanOrEqual(60);
    expect(RULES_INTRO.startsWith('The community rules are')).toBe(true);
  });
});
