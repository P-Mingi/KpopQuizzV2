// SOCIAL-1 S1b: what the board shows of a row (invented row), and the French clock of the owner.
import { describe, expect, it } from 'vitest';

import { parisDay, parisLabel, STATUS_FR } from './labels';
import { pasteText, redditSubmitUrl, toCard } from './types';

import type { SocialPostRow } from '@/lib/social/rows';

const row = {
  id: '00000000-0000-4000-8000-000000000001', idempotency_key: 'reddit-invented-0001', platform: 'reddit', account: 'invented_sub', format: 'text_post', pillar: 'p4',
  status: 'manual_pending', autopilot_level: 0, scheduled_at: '2026-12-28T17:00:00.000Z', caption: 'Invented body', title: 'Invented title', media: [],
  link_url: 'https://kpopquiz.org/kpopdle?utm_source=reddit&utm_medium=social&utm_campaign=w52',
  guardian_verdict: { verdict: 'PASS', notes: 'ok', rule_reminder: 'One post a week.' }, approved_by: 'a', approved_at: '2026-12-22T10:00:00.000Z',
  external_container_id: null, external_post_id: null, external_url: null, published_at: null, attempts: 0, last_error: null,
  created_at: '2026-12-22T10:00:00.000Z', updated_at: '2026-12-22T10:00:00.000Z',
} as SocialPostRow;

describe('social board cards', () => {
  it('keeps the kit fields: the rule, the text with its link, the submit page', () => {
    const c = toCard(row);
    expect(c).toMatchObject({ platform: 'reddit', status: 'manual_pending', level: 0, rule: 'One post a week.', notes: 'ok', title: 'Invented title' });
    expect(pasteText(c)).toBe('Invented body\n\nhttps://kpopquiz.org/kpopdle?utm_source=reddit&utm_medium=social&utm_campaign=w52');
    expect(pasteText({ caption: 'x', link: null })).toBe('x');
    expect(redditSubmitUrl('invented_sub')).toBe('https://www.reddit.com/r/invented_sub/submit');
  });
  it('says every status in French and shows Paris time', () => {
    expect(Object.keys(STATUS_FR)).toHaveLength(10);
    expect(parisLabel('2026-12-28T17:00:00.000Z')).toMatch(/18:00/);
    expect(parisDay('2026-12-28T23:30:00.000Z')).toMatch(/mardi 29 décembre/);
    expect(parisLabel(null)).toBe('Sans heure');
  });
});
