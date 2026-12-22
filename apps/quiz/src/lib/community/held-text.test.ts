// CM-1b UX6: no promise of a review time. A held post says it waits for a moderator and that only the author sees it, nothing about hours.
import fs from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

import { FILTER_MESSAGES } from './filters/messages';

function files(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? files(path.join(dir, e.name)) : /\.(ts|tsx)$/.test(e.name) && !/\.test\./.test(e.name) ? [path.join(dir, e.name)] : []));
}

describe('held post text', () => {
  it('is the plain sentence', () => {
    expect(FILTER_MESSAGES.heldPost).toBe('Waiting for a moderator. Only you can see it.');
  });
  it('no community source promises "under 12 hours"', () => {
    const roots = [__dirname, path.join(__dirname, '../../components/community')];
    const hits = roots.flatMap(files).filter((f) => /under 12 hours|12 hours/i.test(fs.readFileSync(f, 'utf8')));
    expect(hits).toEqual([]);
  });
  // CM-1b CMB9: the handbook and the plan quote the interface text, not the old promise.
  it('MOD-HANDBOOK.md and PLAN-community.md quote the current text and no "Usually under 12 hours"', () => {
    for (const name of ['MOD-HANDBOOK.md', 'PLAN-community.md']) {
      const doc = fs.readFileSync(path.join(__dirname, '../../../../../docs/community', name), 'utf8').replace(/\s+/g, ' ');
      expect(doc, name).not.toMatch(/Usually under 12 hours/i);
      expect(doc, name).toContain(FILTER_MESSAGES.heldPost);
    }
  });
});
