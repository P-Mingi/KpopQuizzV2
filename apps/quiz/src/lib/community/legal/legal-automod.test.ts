// AUTOMOD-1 piece 12: the drafts say what the code now does: the decision log (no text, 730 days unless a legal hold), the automated decisions,
// the escalation evidence under legal hold, and that fans of 13 and 14 can report. New durations are proposals for counsel, said in the French doc.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

import { COMMUNITY_PRIVACY_SECTIONS } from './privacy';
import { COMMUNITY_TERMS_SECTIONS } from './terms';

const DOC = readFileSync(fileURLToPath(new URL('../../../../../../docs/community/LEGAL-DRAFTS.md', import.meta.url)), 'utf8');
const privacy = COMMUNITY_PRIVACY_SECTIONS.flatMap((s) => s.paragraphs).join('\n');
const terms = COMMUNITY_TERMS_SECTIONS.flatMap((s) => s.paragraphs).join('\n');

describe('privacy draft', () => {
  it('the decision log never holds the text and lasts 730 days unless a legal hold', () => {
    expect(privacy).toContain('It never records the text itself. An entry is deleted 730 days after the decision, unless a legal hold applies.');
  });
  it('the escalation evidence is a copy under legal hold with no end date set', () => {
    expect(privacy).toContain('we keep a copy of that text and of your last messages in the same room, as evidence');
    expect(privacy).toContain('kept under a legal hold, and we have not set an end date for it');
  });
  it('says the filter decides by automated means and that a person reads every appeal', () => {
    expect(privacy).toContain('Our filter decides by automated means.');
    expect(privacy).toContain('A person reads every appeal.');
  });
  it('fans of 13 and 14 can report', () => {
    expect(privacy).toContain('so you cannot post, comment or chat. You can still report content that breaks the rules.');
  });
  it('keeps the 30 days of the short filter records and does not call them the decision log', () => {
    expect(privacy).toContain('The short filter records described above (account, category and time) are deleted after 30 days');
  });
});

describe('terms draft', () => {
  it('says what the filter decides alone, that the notice says so, and that an appeal is never a machine', () => {
    expect(terms).toContain('Some decisions are taken by automated means.');
    expect(terms).toContain('the notice says that the decision was taken by automated means');
    expect(terms).toContain('an appeal is never decided by a machine');
  });
  it('fans of 13 and 14 can report', () => {
    expect(terms).toContain('You can still report content that breaks the rules.');
  });
});

describe('the French doc presents the new durations as proposals for counsel', () => {
  it('has open points 6 to 9 for the log, the evidence, the automated decisions and the report right', () => {
    for (const n of [6, 7, 8, 9]) expect(DOC).toMatch(new RegExp(`\\n${n}\\. `));
    expect(DOC).toMatch(/730 jours[^\n]*Durée proposée par le code, pas encore arrêtée/);
    expect(DOC).toContain('Aucune date de fin n\'est fixée dans le code');
  });
});
