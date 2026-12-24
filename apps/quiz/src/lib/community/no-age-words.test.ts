// AGE-TEXT guard (owner decision of 24/12, section 4): no screen of kpop, anime or hub speaks of adults, minors or an age band, and nothing
// lets anyone guess who is under 18. This reads the DISPLAYED text of the code, not its comments: it parses every player-facing source file
// with the TypeScript parser and keeps only string literals, template text and JSX text (comments are not nodes, so they are stripped by
// construction). Test files, test support files and type-only literals are not read.
//
// Scope: every file under components/ and app/ (pages, layouts, metadata, API answers, client islands) and the copy modules of lib/
// (copy.ts, rules-text.ts, *-text.ts, *-copy.ts, plus the few model files named in EXTRA_COPY_FILES that hold words a player reads).
// Not text, so not read: a token that is a bare code (no space, lower case: "adult", "under_15", "15_17", "/minors") because it is an
// internal code or a path, and the codes never change. A string with a space or a capital is a sentence or a label and is read.
//
// What fails (age sense only): adult(s), minor(s), under 18 / under-18 / underage, 18+, 18 or older / over, over 18, 15 and over / 15 or older,
// 15-17 / 15 to 17, teen(s) / teenager(s), "15-year-old".
// What passes although the word "minor" appears: a minor slip, minor character, minor traffic ... (see NON_AGE_MINOR, each a use that is not
// about a person's age).
//
// The ONLY exceptions are in EXCEPTIONS: the legal pages, the age question at sign-up, the moderator application, the message to the person
// whose account is paused for an age check (the owner's section 3), and the admin screens. Each entry is a file (or a folder for the admin),
// with its reason. An exception never grows to make the guard green: a new hit is a text to change, not a line to add here.
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

import ts from 'typescript';
import { describe, expect, it } from 'vitest';

const SRC = fileURLToPath(new URL('../../', import.meta.url));

/** Model files (not named like a copy module) whose strings a player or a staff member reads. */
const EXTRA_COPY_FILES: readonly string[] = [
  'lib/community/types.ts', // the report reasons a fan picks from
  'lib/community/console-view.ts', // the words of the staff console
  'lib/community/server/notices.ts', // the notice a fan receives
];

interface Exception { readonly path: string; readonly kind: 'file' | 'folder'; readonly why: string }

/** Nominative list. Section 3 of the decision, plus the admin. */
const EXCEPTIONS: readonly Exception[] = [
  // Legal pages: terms, privacy, legal notice, editorial policy.
  { path: 'app/(site)/terms/page.tsx', kind: 'file', why: 'legal page: terms' },
  { path: 'app/sites/[site]/terms/page.tsx', kind: 'file', why: 'legal page: terms (world and hub builds)' },
  { path: 'app/(site)/privacy', kind: 'folder', why: 'legal page: privacy' },
  { path: 'app/(site)/legal', kind: 'folder', why: 'legal page: legal notice' },
  { path: 'app/(site)/editorial-policy/page.tsx', kind: 'file', why: 'legal page: editorial policy' },
  { path: 'components/hub/legal/hub-legal-pages.tsx', kind: 'file', why: 'legal pages of the hub (terms, privacy, legal notice)' },
  // The legal report form.
  { path: 'components/community/cm/safety/public-notice-form.tsx', kind: 'file', why: 'legal report form' },
  { path: 'components/community/cm/safety/public-notice-model.ts', kind: 'file', why: 'legal report form' },
  // The age question at sign-up, asked once.
  { path: 'components/community/cm/onboarding/onboarding-flow.tsx', kind: 'file', why: 'the age question at sign-up' },
  // The moderator application, which asks the person their own age.
  { path: 'components/community/cm/safety/apply-form.tsx', kind: 'file', why: 'moderator application form' },
  { path: 'components/community/cm/safety/apply-model.ts', kind: 'file', why: 'moderator application form' },
  // The age question at sign-up of the email reminder: the box is the age statement the privacy policy relies on (not directed at
  // children under 15). Kept by decision of 24/12: it is a legal statement, like the age question at sign-up, and a consent box that sent age15
  // without asking would record a statement nobody made.
  { path: 'components/profile/ux-v1/daily-reminder-setting.tsx', kind: 'file', why: 'the age question at sign-up of the email reminder' },
  // The message to the person whose account is paused for an age check.
  { path: 'components/community/cm/safety/sanction-model.ts', kind: 'file', why: 'message to the person whose account is paused for an age check' },
  // Admin screens.
  { path: 'app/(site)/admin', kind: 'folder', why: 'admin screens' },
  { path: 'app/api/admin', kind: 'folder', why: 'admin API' },
  { path: 'components/admin', kind: 'folder', why: 'admin screens' },
];

/** Nominative non-age uses of the bare word "minor" (file and exact displayed text): the Verse "minor edit" flag and a column list of a SQL select. */
const NON_AGE_EXACT: ReadonlyArray<{ file: string; text: string; why: string }> = [
  { file: 'components/verse/editor/history-panel.tsx', text: 'minor', why: 'badge of a minor edit of a wiki page' },
  { file: 'components/verse/editor/section-editor.tsx', text: 'minor', why: 'label of the minor edit checkbox of a wiki page' },
  { file: 'app/api/verse/history/route.ts', text: 'id, author, summary, minor, content, base_revision_id, created_at', why: 'SQL column list (the minor edit flag)' },
  { file: 'app/api/verse/suggestions/route.ts', text: 'id, entity_type, entity_id, section_key, author, content, summary, minor, base_revision_id, created_at', why: 'SQL column list (the minor edit flag)' },
];

/** "minor" followed by one of these is not a person's age: a small thing. */
const NON_AGE_MINOR = [
  'slip', 'slips', // "A first minor slip gets a warning" (a small mistake)
  'character', 'characters', 'role', 'roles', 'villain', 'villains', // a side character of a story
  'traffic', // minor traffic (a small share of visits)
  'change', 'changes', 'edit', 'edits', 'fix', 'fixes', 'tweak', 'tweaks', 'update', 'updates', // a small edit
  'issue', 'issues', 'bug', 'bugs', 'glitch', 'glitches', 'error', 'errors', 'mistake', 'mistakes', 'typo', 'typos', // a small defect
  'detail', 'details', 'difference', 'differences', 'variation', 'variations', 'point', 'points', 'tweaks', // a small difference
  'spoiler', 'spoilers', 'arc', 'arcs', 'plot', // a small story element
  'key', 'scale', 'chord', 'chords', 'third', 'second', // music theory
  'league', 'leagues', // a lower league
  'offence', 'offense', 'offences', 'offenses', 'infraction', 'infractions', 'breach', 'breaches', 'violation', 'violations', // a small breach
  'harm', 'damage', 'delay', 'delays', 'inconvenience', 'improvement', 'improvements', 'adjustment', 'adjustments', 'cosmetic', 'version', 'versions',
];
const NON_AGE_MINOR_RE = new RegExp(`\\bminor\\s+(?:${NON_AGE_MINOR.join('|')})\\b`, 'gi');

/** The age-sense patterns. Each is tested on the text with the non-age uses of "minor" removed. */
const AGE_PATTERNS: ReadonlyArray<{ name: string; re: RegExp }> = [
  { name: 'adult', re: /\badults?\b/i },
  { name: 'minor', re: /\bminors?\b/i },
  { name: 'under 18', re: /\bunder[\s-]?18/i },
  { name: 'underage', re: /\bunder-?age[d]?\b/i },
  { name: '18+', re: /\b18\s?\+/ },
  { name: '18 or older', re: /\b18\s+(?:or|and)\s+(?:older|over|above)\b/i },
  { name: 'over 18', re: /\b(?:over|above)\s+18\b/i },
  { name: '15 and over', re: /\b15\s+(?:or|and)\s+(?:older|over|above)\b/i },
  { name: '15-17', re: /\b15\s?(?:-|to)\s?17\b/i },
  { name: 'teen', re: /\bteen(?:s|age|ager|agers)?\b/i },
  { name: 'year-old', re: /\b1[3-7][\s-]year[\s-]olds?\b/i },
];

/** A bare lower-case token without a space is an internal code or a path, not text. */
const BARE_CODE = /^[a-z0-9_./:#-]+$/;

export interface Hit { readonly file: string; readonly line: number; readonly pattern: string; readonly text: string }

function walk(dir: string, out: string[] = []): string[] {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) walk(p, out);
    else if (/\.(ts|tsx)$/.test(e.name) && !/\.test(?:-support)?\.tsx?$/.test(e.name) && !/\.d\.ts$/.test(e.name)) out.push(p);
  }
  return out;
}

const rel = (p: string): string => relative(SRC, p).split(sep).join('/');

const isCopyModule = (r: string): boolean =>
  /^lib\/.*(?:^|\/)(?:copy|rules-text)\.ts$/.test(r) || /^lib\/.*(?:-text|-copy)\.ts$/.test(r) || EXTRA_COPY_FILES.includes(r);

export function playerFacingFiles(): string[] {
  return [
    ...walk(join(SRC, 'components')),
    ...walk(join(SRC, 'app')),
    ...walk(join(SRC, 'lib')).filter((f) => isCopyModule(rel(f))),
  ].sort();
}

export function excepted(r: string): Exception | undefined {
  return EXCEPTIONS.find((x) => (x.kind === 'file' ? r === x.path : r === x.path || r.startsWith(`${x.path}/`)));
}

interface Piece { readonly text: string; readonly line: number }

/** Every string literal, template text and JSX text of a source file, with its line. Comments are not nodes, so they never appear. */
export function displayedPieces(file: string, source: string): Piece[] {
  const sf = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true, file.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  const pieces: Piece[] = [];
  const add = (node: ts.Node, text: string): void => {
    pieces.push({ text, line: sf.getLineAndCharacterOfPosition(node.getStart(sf)).line + 1 });
  };
  const visit = (node: ts.Node): void => {
    if (ts.isImportDeclaration(node) || ts.isExportDeclaration(node) || ts.isLiteralTypeNode(node) || ts.isTypeAliasDeclaration(node)) return;
    if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) {
      if (!BARE_CODE.test(node.text)) add(node, node.text);
    } else if (ts.isTemplateHead(node) || ts.isTemplateMiddle(node) || ts.isTemplateTail(node)) {
      if (!BARE_CODE.test(node.text)) add(node, node.text);
    } else if (ts.isJsxText(node)) {
      const t = node.text.replace(/\s+/g, ' ').trim();
      if (t) add(node, t);
    }
    ts.forEachChild(node, visit);
  };
  visit(sf);
  return pieces;
}

/** The age words in one piece of text, the non-age "minor" uses taken out first. */
export function ageWords(text: string): string[] {
  const cleaned = text.replace(NON_AGE_MINOR_RE, ' ');
  return AGE_PATTERNS.filter((p) => p.re.test(cleaned)).map((p) => p.name);
}

export function scan(): { hits: Hit[]; excepted: Hit[]; files: number } {
  const hits: Hit[] = [];
  const skipped: Hit[] = [];
  const files = playerFacingFiles();
  for (const f of files) {
    const r = rel(f);
    const ex = excepted(r);
    for (const piece of displayedPieces(f, readFileSync(f, 'utf8'))) {
      if (NON_AGE_EXACT.some((n) => n.file === r && n.text === piece.text)) continue;
      for (const pattern of ageWords(piece.text)) (ex ? skipped : hits).push({ file: r, line: piece.line, pattern, text: piece.text.slice(0, 140) });
    }
  }
  return { hits, excepted: skipped, files: files.length };
}

describe('no screen speaks of an adult, a minor or an age band', () => {
  it('the matcher: every age sense is caught, every non-age "minor" passes, codes and comments are not read', () => {
    for (const bad of [
      'Only adult idols', 'Adults only', 'A minor may be at risk', 'targeting a minor', 'No minors here', 'under 18', 'Under-18s', 'You must be 18+', 'Volunteer fans, 18 or older',
      'The community is for fans 15 and over.', 'ages 15-17', 'teens', 'Teenager', 'a 15-year-old', 'for 18 and over', 'underage fans',
    ]) expect(ageWords(bad).length, bad).toBeGreaterThan(0);
    for (const ok of [
      'A first minor slip gets a warning', 'a minor character of the series', 'minor traffic', 'a minor fix', 'Read the rules once and you are in.',
      'Someone may be in danger', 'Nothing sexual, ever.', 'Trained, two-step', 'Eligible for staff: yes', 'about 150 players',
    ]) expect(ageWords(ok), ok).toEqual([]);
    const pieces = displayedPieces('x.tsx', "// an adult comment\n/* minor */ const a = 'adult'; const b = 'Adults only'; const c = <p>Teens welcome</p>; type T = 'minor';");
    expect(pieces.map((p) => p.text)).toEqual(['Adults only', 'Teens welcome']);
  });

  it('reads the player-facing source of the three sites, and the exceptions are only the owner list', () => {
    const files = playerFacingFiles().map(rel);
    expect(files.length).toBeGreaterThan(500);
    for (const must of ['components/community/cm/copy.ts', 'lib/community/rules-text.ts', 'lib/dle/copy.ts', 'components/community/cm/editor/post-editor.tsx', 'app/(site)/faq/page.tsx']) expect(files, must).toContain(must);
    expect(files.some((f) => f.endsWith('.test.ts') || f.endsWith('.test.tsx'))).toBe(false);
    for (const e of EXCEPTIONS) {
      if (e.kind === 'file') expect(files, e.path).toContain(e.path);
      else expect(files.some((f) => f.startsWith(`${e.path}/`)), e.path).toBe(true);
    }
  });

  it('no displayed text has an age word, outside the exceptions of the owner', () => {
    const { hits } = scan();
    const lines = hits.map((h) => `${h.file}:${h.line} [${h.pattern}] ${h.text}`);
    if (process.env.AGE_GUARD_LIST) process.stdout.write(`${lines.join('\n')}\n`);
    expect(lines).toEqual([]);
  }, 60_000);
});
