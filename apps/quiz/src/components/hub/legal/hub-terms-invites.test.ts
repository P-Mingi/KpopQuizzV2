// CARDS-UPGRADE-1 (lane H's request 1): the bunnyverse.org Terms name the invite link only while NET_CARDS_INVITES is on. Off, the two lines
// are today's text, word for word.
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it } from 'vitest';

import { HubTerms } from './hub-legal-pages';

const LINK_PAGE = 'The page of your invite link shows your nickname and up to three of your cards to anyone who has the link.';
const FRIENDS_ON = 'You can add friends with a one-time code or an invite link. There is no chat. Do not use a code or a link to bother another player.';
const FRIENDS_OFF = 'You can add friends with a one-time code. There is no chat. Do not use a code to bother another player.';
const render = (): string => renderToStaticMarkup(createElement(HubTerms));

describe('hub Terms and the invite link', () => {
  afterEach(() => { delete process.env.NET_CARDS_INVITES; });

  it('flag off: no invite line, the friends line of today', () => {
    delete process.env.NET_CARDS_INVITES;
    const html = render();
    expect(html).not.toContain('invite link');
    expect(html).toContain(FRIENDS_OFF);
    expect(html).toContain('Your wishlist is shown to your friends only. Do not choose a username');
  });

  it('flag on: the invite page line and the friends line name the link', () => {
    process.env.NET_CARDS_INVITES = '1';
    const html = render();
    expect(html).toContain(LINK_PAGE);
    expect(html).toContain(FRIENDS_ON);
    expect(html).not.toContain(FRIENDS_OFF);
  });
});
