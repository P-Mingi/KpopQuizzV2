// UX-1 GLOSS (prototype B, W6, HE10 and W1): the KpopCards glossary. One noun for a second copy of a card, "duplicate", one verb, "Recycle", and one
// sentence for the account that every sign-in invitation names: "It's the same free account on KpopQuiz and KpopCards." (not "your Bunnyverse account").
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

import { walletView } from '@/lib/cards/economy';
import { ACCOUNT_LINE, duplicates } from '@/lib/cards/glossary';
import { reviewButton } from '@/lib/cards/ui-model-collector';
import { landingQuestions } from '@/lib/kpopcards/seo';
import { helpData } from '@/lib/kpopcards/help-data';
import { UPGRADE_FLAGS_OFF } from '@/lib/kpopcards/upgrade-contract';

const read = (p: string): string => readFileSync(join(__dirname, p), 'utf8');
const squash = (s: string): string => s.replace(/\s+/g, ' ');
/** A source file without its comments (a comment may quote an older text). */
const code = (src: string): string => src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`])\/\/.*$/gm, '$1');
/** Its string literals. */
const literals = (src: string): string[] => code(src).match(/'[^'\n]*'|`[^`\n]*`|"[^"\n]*"/g) ?? [];
/** The text of its JSX: what sits between a closing > and the next <. */
const jsxText = (src: string): string[] => (code(src).match(/>[^<>{}]*[A-Za-z][^<>{}]*</g) ?? []).map((t) => t.slice(1, -1));

describe('the glossary', () => {
  it('is one account line and one noun', () => {
    expect(ACCOUNT_LINE).toBe("It's the same free account on KpopQuiz and KpopCards.");
    expect([duplicates(1), duplicates(12)]).toEqual(['1 duplicate', '12 duplicates']);
  });

  it('no KpopCards screen says extras, extra copies or a Bunnyverse account any more', () => {
    const dir = __dirname;
    const files = readdirSync(dir).filter((f) => f.endsWith('.tsx')).map((f) => read(f))
      .concat(['../../lib/cards/economy.ts', '../../lib/kpopcards/help-data.ts', '../../lib/kpopcards/seo.ts', '../../lib/kpopcards/upgrade-contract.ts'].map(read));
    const texts = files.flatMap((s) => literals(s).concat(jsxText(s)));
    expect(texts.length).toBeGreaterThan(1000);
    expect(texts.filter((t) => /\b[Ee]xtras\b|[Ee]xtra cop|Bunnyverse account|spares of this/.test(t))).toEqual([]);
  });

  it('UX-1 GLOSS2: the opening (tags, chips, totals, toast, screen reader), the review sheet and the help say duplicate, never spare or copy', () => {
    const files = readdirSync(__dirname).filter((f) => f.endsWith('.tsx')).map((f) => read(f))
      .concat(['../../lib/cards/opening-plan-v7.ts', '../../lib/cards/opening-plan-d2.ts', '../../lib/kpopcards/help-data.ts', '../../lib/kpopcards/upgrade-contract.ts'].map(read));
    const texts = files.flatMap((s) => literals(s).concat(jsxText(s)));
    expect(texts.filter((t) => /\b[Ss]pares?\b|Copy: |Only copies|A copy of a card|any other copy|keeps its copies|^, copy$|^copy$|copy, you have/.test(t))).toEqual([]);
    const sheet = read('collector-review-sheet.tsx');
    expect(sheet).toContain('<b>Keep 1 duplicate of Holo and up</b>');
    expect(sheet).toContain('<b>Keep duplicates of my wishlist groups</b>');
  });
});

describe('the binder', () => {
  const src = read('binder-view.tsx');
  it('the toast, the recycle button and the empty states say duplicates (the prototype\'s 12 and 24 are examples)', () => {
    expect(src).toContain('toast(`Recycled ${duplicates(r.recycled)} for ${r.shards} shards. One copy of each card stays. Locked, Gold and Full Art cards are never recycled.`);');
    expect(src).toContain('Recycle {duplicates(ex.n)} <span className="long">(+{ex.shards} shards)</span>');
    expect(src).toContain("'No duplicates to recycle'");
    expect(src).toContain("'No duplicates to review'");
    expect([reviewButton(12), reviewButton(1)]).toEqual(['Review 12 duplicates', 'Review 1 duplicate']);
  });
  it('the recycle button is the prototype\'s: 15px/700 on white, and the shard count stays on a phone', () => {
    const css = squash(read('../../styles/cards/kpopcards.css'));
    expect(css).toContain('.bvc .b-actions #recycle{font-size:15px;font-weight:700;background:var(--surface)}');
    expect(css).toContain('.bvc .b-actions #recycle .long{font-weight:600;opacity:.85}');
    expect(css).toContain('@media (max-width:760px){ .bvc .b-actions #recycle{padding:0 18px} .bvc .b-actions #recycle .long{display:inline} }');
    // the toast takes the width the prototype draws (a fixed box at left:50% could only shrink to half the screen)
    expect(css).toContain('.bvc #toast{width:max-content}');
    expect(css).toContain('@media (max-width:760px){ .bvc #toast{max-width:min(340px,calc(100% - 32px));padding:12px 16px;font-size:14px;line-height:1.4} }');
  });
  it('the guest note is the account line, with Sign in on its own line under it', () => {
    expect(src).toContain('<div className="b-note b-sign" id="b-note"><p>Sign in to keep your cards. {ACCOUNT_LINE}</p><button type="button" className="btn-outline"');
    expect(src).not.toContain('every pocket is empty');
    const css = squash(read('../../styles/cards/kpopcards.css'));
    expect(css).toContain('.bvc .b-note.b-sign{padding:12px 14px;border-radius:16px;background:var(--brand-light);color:var(--txt1)}');
    expect(css).toContain('.bvc .b-note.b-sign p{margin:0;font-size:15px;line-height:1.45}');
    expect(css).toContain('.bvc .b-note.b-sign .btn-outline{margin-top:10px;min-height:40px;font-size:15px;font-weight:700;background:var(--surface)}');
  });
});

describe('every sign-in invitation names the same free account', () => {
  it('Help, Missions, Ranking and the landing questions', () => {
    expect(read('help-demo.tsx')).toContain('<p><b>No account yet?</b> Open one free pack. To keep its 5 cards, sign in: {ACCOUNT_LINE.charAt(0).toLowerCase() + ACCOUNT_LINE.slice(1)}</p>');
    expect(read('help-demo.tsx')).toContain('<OpenDemo className="btn-primary" id="help-demo" label="Open my free pack" />');
    expect(squash(read('../../styles/cards/kpopcards.css'))).toContain('@media (max-width:760px){ .bvc #help-demo-box{padding:14px 16px;row-gap:10px} .bvc #help-demo-box p{line-height:1.45} .bvc #help-demo-box .btn-primary{font-weight:700} }');
    expect(read('missions-view.tsx')).toContain('Sign in to see your missions. {ACCOUNT_LINE}');
    expect(read('ranking-view.tsx')).toContain('Sign in to see where you stand. {ACCOUNT_LINE}');
    expect(landingQuestions().find((q) => q.id === 'free')?.more[0]).toBe("Sign in to keep your cards. It's the same free account on KpopQuiz and KpopCards. KpopCards is for players aged 15 and up.");
  });
});

describe('the other places of the noun and the verb', () => {
  it('the wallet, the lock, the opening pill, the help API', () => {
    expect(walletView({ shards: 0, shardsKept: 0, adsEnabled: false, adsCap: 3 }).comes.map((g) => g.a)).toContain('Recycle duplicates');
    expect(walletView({ shards: 0, shardsKept: 0, adsEnabled: true, adsCap: 3 }).message).toBe('Recycle duplicates, finish missions or watch an ad to get shards.');
    expect(read('kc-shell.tsx')).toContain('>Recycle duplicates</Link>');
    expect(read('lock-button.tsx')).toContain("'Locked: Recycle duplicates keeps every copy of it'");
    expect(read('v7-opening.tsx')).toContain('title="What the duplicates of this pack are worth in shards"');
    expect(helpData(UPGRADE_FLAGS_OFF).faq.map((f) => f.q)).toContain('What happens to my duplicates?');
  });
});
