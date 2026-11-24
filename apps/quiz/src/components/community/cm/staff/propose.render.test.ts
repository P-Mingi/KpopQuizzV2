import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';

import { PROPOSAL_TEXT, emptyProposal, hasProposalErrors, normaliseDomain, proposalBody, proposalKey, proposalResult, validateProposal } from './propose-model';
import { ProposeForm } from './propose-form';
import { SpaceSettings } from './space-settings';
import { CHANNELS, LOUNGE, NOW } from '../mod/fixtures';

import type { ApiResult } from '@/lib/community/mod-client';

const html = (props: Parameters<typeof ProposeForm>[0] = {}): string => renderToStaticMarkup(createElement(ProposeForm, props));
const text = (h: string): string => h.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
const fail = (code: string, status: number): ApiResult<unknown> => ({ ok: false, status, error: { error: code as never } });

describe('Propose a term or link', () => {
  it('the form for a term: term, language, category, action, near a name, note', () => {
    const h = html();
    const t = text(h);
    for (const w of ['Propose a term or link', 'A global admin decides. Nothing changes until then.', 'Term', 'Language', 'Category', 'Action', 'Only near a name of the space', 'Note, for the global admin (optional)', 'Send proposal']) expect(t, w).toContain(w);
    expect(h).toContain('aria-pressed="true"');
    expect(h).toContain('<select');
    expect(h).toContain('type="checkbox"');
  });
  it('the form for a link asks for the domain only', () => {
    const t = text(html({ initialDraft: emptyProposal('link') }));
    expect(t).toContain('Domain');
    expect(t).not.toContain('Language');
  });
  it('states: sent, already proposed, refused, rate limited', () => {
    for (const [kind, msg] of [['sent', PROPOSAL_TEXT.sent], ['already', PROPOSAL_TEXT.already], ['refused', PROPOSAL_TEXT.refused], ['rate_limited', PROPOSAL_TEXT.rate_limited]] as const) {
      const h = html({ initialState: { kind, text: msg } });
      expect(h).toContain(`data-state="${kind}"`);
      expect(text(h)).toContain(msg);
    }
  });
  it('field errors are alerts tied to their field', () => {
    const h = html({ initialErrors: { term: 'Type the term.' } });
    expect(h).toContain('role="alert"');
    expect(h).toContain('aria-invalid="true"');
  });
  it('no dash, ellipsis or emoji in any text', () => {
    const all = text(html()) + Object.values(PROPOSAL_TEXT).join(' ');
    expect(all).not.toMatch(new RegExp('[' + String.fromCharCode(0x2013, 0x2014, 0x2026) + ']|\\p{Extended_Pictographic}', 'u'));
  });
});

describe('the model', () => {
  it('validates a term and a link', () => {
    expect(validateProposal(emptyProposal())).toEqual({ term: 'Type the term.' });
    expect(hasProposalErrors(validateProposal({ ...emptyProposal(), term: 'airport photos' }))).toBe(false);
    expect(validateProposal({ ...emptyProposal('link'), domain: '' }).domain).toBe('Type a domain such as namu.wiki.');
    expect(validateProposal({ ...emptyProposal('link'), domain: 'not a domain' }).domain).toContain('not a domain');
    expect(validateProposal({ ...emptyProposal(), term: 'x', note: 'n'.repeat(201) }).note).toContain('200');
  });
  it('normalises a domain and builds the body', () => {
    expect(normaliseDomain(' https://www.Namu.wiki/w/x?y ')).toBe('namu.wiki');
    expect(proposalBody({ ...emptyProposal('link'), domain: 'https://Namu.wiki/w', site: 'kpop', note: ' Korean wiki ' })).toEqual({ kind: 'link', domain: 'namu.wiki', site: 'kpop', note: 'Korean wiki' });
    expect(proposalBody({ ...emptyProposal(), term: ' airport photos ' })).toEqual({ kind: 'term', term: 'airport photos', lang: 'en', category: 'private_life', action: 'hold', near_name: true });
  });
  it('maps an answer to one of the states', () => {
    const k = proposalKey({ ...emptyProposal(), term: 'x' });
    const none = new Set<string>();
    expect(proposalResult({ ok: true, data: null }, k, none).kind).toBe('sent');
    expect(proposalResult({ ok: true, data: null }, k, new Set([k])).kind).toBe('already');
    expect(proposalResult(fail('duplicate', 409), k, none).kind).toBe('already');
    expect(proposalResult(fail('forbidden', 403), k, none).kind).toBe('refused');
    expect(proposalResult(fail('not_found', 404), k, none).kind).toBe('refused');
    expect(proposalResult(fail('rate_limited', 429), k, none).kind).toBe('rate_limited');
    expect(proposalResult(fail('internal', 500), k, none).kind).toBe('error');
    expect(proposalKey({ ...emptyProposal(), term: ' X ' })).toBe(k);
  });
});

describe('where it shows', () => {
  const viewer = (role: string): never => ({ id: 'u', handle: 'x', role }) as never;
  const settings = (role: string, readOnly = false): string => renderToStaticMarkup(createElement(SpaceSettings, { space: { ...LOUNGE, open_event_room: null }, channels: CHANNELS, viewer: viewer(role), readOnly, timeZone: 'UTC', initialNow: NOW.getTime(), initialTab: 'Rules' }));
  it('on the Rules tab for a moderator and a space admin, not for a probation moderator, a global admin or a read-only viewer', () => {
    expect(settings('moderator')).toContain('Propose a term or link');
    expect(settings('space_admin')).toContain('Propose a term or link');
    expect(settings('probation')).not.toContain('Propose a term or link');
    expect(settings('owner')).not.toContain('Propose a term or link');
    expect(settings('moderator', true)).not.toContain('Propose a term or link');
  });
});
