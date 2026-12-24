// CM-3d: the rules strip that opens the chat room, and the pixel fixes of chat.css (tied to the prototype's measured values).

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';

import { COMMUNITY_RULES } from '@/lib/community/rules-text';
import { CHAT } from './copy';
import { MessageList } from './message-list';
import { RulesBanner } from './small';

const html = (el: React.ReactElement): string => renderToStaticMarkup(el);
const css = readFileSync(join(__dirname, '../../../../styles/community/chat.css'), 'utf8');
const noop = (): void => {};

describe('rules banner', () => {
  it('says the community rules, names the space, links to the rules page and has no close button', () => {
    const out = html(h(RulesBanner, { space: 'STAY space', href: '/community/rules' }));
    expect(out).toContain('STAY space rules:');
    expect(out).toContain('href="/community/rules"');
    expect(out).toContain('Read the rules');
    expect(out).not.toContain('<button');
    for (const code of ['R1', 'R2', 'R6']) expect(out).toContain(COMMUNITY_RULES.find((r) => r.code === code)!.title);
  });
  it('stays true to the rules text: R6 still covers contact details and meetups', () => {
    const r6 = COMMUNITY_RULES.find((r) => r.code === 'R6')!;
    expect(r6.body).toMatch(/contact details/);
    expect(r6.body).toMatch(/meetups/);
    expect(CHAT.rulesLine()).toMatch(/no contact details, no meetups/i);
  });
  it('opens the list, above the messages, when the room passes it', () => {
    const base = { rows: [], ctx: {} as never, me: { name: 'Sol', avatar: null, handle: 'me' }, unreadFromSeq: null, hasMoreBefore: false, onLoadOlder: noop, onAtBottom: noop, onRetry: noop, onDiscard: noop, label: 'Messages' };
    const out = html(h(MessageList, { ...base, intro: h(RulesBanner, { space: 'K-pop Lounge', href: '/community/rules' }) }));
    expect(out.indexOf('cmc-rules')).toBeGreaterThan(-1);
    expect(out.indexOf('cmc-rules')).toBeLessThan(out.indexOf('cmc-list'));
    expect(html(h(MessageList, base))).not.toContain('cmc-rules');
  });
});

describe('chat.css pixel pass', () => {
  it('names are bold and not stretched by the phone button floor; avatars are 34 px', () => {
    expect(css).toMatch(/\.cmc-root \.cmc-who \{[^}]*min-height: 0;[^}]*font-weight: 700/);
    expect(css).toMatch(/\.cmc-root \.cmc-av \{[^}]*height: 34px; min-height: 0/);
  });
  it('the room sits on the page ground and the textarea does not add a line gap', () => {
    expect(css).toMatch(/\.cmc-chat \{[^}]*background: var\(--ux-page\)/);
    expect(css).toMatch(/\.cmc-comp \{[^}]*background: var\(--ux-page\)/);
    expect(css).toMatch(/\.cmc-ta textarea \{ display: block/);
  });
  it('the rules strip uses tokens only and a 44 px link', () => {
    const rule = css.match(/\.cmc-rules a \{[^}]*\}/)![0];
    expect(rule).toContain('min-height: 44px');
    expect(css.match(/\.cmc-rules \{[^}]*\}/)![0]).not.toMatch(/#[0-9A-Fa-f]{3,6}/);
  });
});
