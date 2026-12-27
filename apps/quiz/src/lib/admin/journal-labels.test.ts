// Every action the code journals has its French words: the codes are read from the code of each write, so a new one fails here.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

import { QUIZ_POST_ACTIONS } from '@/lib/editorial/quiz/admin-api';

import { TARGET_FORMATS } from './journal';
import { actionLabel, OTHER_ACTION, targetLabel } from './journal-labels';
import { ROOMS } from './switches';

const SRC = fileURLToPath(new URL('../../', import.meta.url));
const read = (rel: string): string => readFileSync(join(SRC, rel), 'utf8');
const files = ['app', 'lib'].flatMap((root) => readdirSync(join(SRC, root), { recursive: true, encoding: 'utf8' })
  .map((f) => join(root, f)).filter((f) => /\.tsx?$/.test(f) && !/\.test\./.test(f)));
const writers = files.filter((f) => /\b(journaled|logAdminAction|journalManualRun)\(/.test(read(f)));
const all = (text: string, re: RegExp): string[] => [...text.matchAll(re)].map((m) => m[1]!);

/** The codes written as they are. */
const literal = writers.flatMap((f) => [
  // Every whole code quoted in the value of `action:`, both arms of a choice included.
  ...all(read(f), /\baction: ([^,}\n]+)/g).flatMap((value) => all(value, /'([a-z_]+(?:\.[a-z_]+)+)'/g)),
  ...all(read(f), /journalManualRun\(req, '([a-z_.]+)'/g),
]);
/** The codes built from a value: the values are read where the handler names them. */
const built = [
  'admin.code', 'admin.enrol',
  ...all(read('app/api/admin/verse/action/route.ts'), /case '([a-z_]+)': \{/g).map((t) => `verse.${t}`),
  ...all(read('lib/cards/admin-photos.ts'), /action === '([a-z_]+)'/g).filter((a) => !['list', 'reports', 'catalog_state', 'append_preview'].includes(a)).map((a) => `cards.${a}`),
  ...all(read('lib/community/server/admin-handlers.ts'), /case '(?:POST|PATCH|DELETE) ([a-z-]+)/g).map((h) => `community.${h.replace(/-/g, '_')}.post`),
  ...[...QUIZ_POST_ACTIONS, 'approve', 'reject', 'edit'].map((a) => `editorial.quiz_${a}`),
  ...['keep.report', 'remove.report', 'keep.group', 'keep.hidden', 'remove.hidden', 'remove.suggestion'].map((s) => `queue.${s}`),
  ...['report', 'quiz', 'debate_vote', 'group', 'hidden', 'suggestion'].map((t) => `queue.undo.${t}`),
  ...ROOMS.flatMap((r) => [`discord.switch.on.${r}`, `discord.switch.off.${r}`, `discord.test.${r}`]),
];

describe('journal labels', () => {
  it('finds the codes', () => {
    expect(literal.length).toBeGreaterThan(80);
    expect(built.length).toBeGreaterThan(50);
  });

  it.each([...new Set([...literal, ...built])].filter((c) => !/^discord\.(switch|test)$/.test(c)))('%s has its words', (code) => {
    const label = actionLabel(code);
    expect(label).not.toBe(OTHER_ACTION);
    expect(label).not.toMatch(/[a-z]+[._][a-z]+/);
  });

  it('says the sign-in of the panel', () => {
    expect(actionLabel('admin.code')).toBe('Connexion au panel');
  });

  it('never shows a code it does not know', () => {
    for (const code of ['x.y', 'community.unknown.post', 'discord.switch', 'constructor', 'toString']) expect(actionLabel(code)).toBe(OTHER_ACTION);
  });

  it('names every kind of target', () => {
    for (const type of Object.keys(TARGET_FORMATS)) expect(targetLabel(type)).not.toBe('élément');
    expect(targetLabel('nope')).toBe('élément');
  });
});
