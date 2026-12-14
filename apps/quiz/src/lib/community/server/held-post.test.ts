// COMMUNITY-1, lane C (CMC): a held post opens for its author (the page adds nothing but the session), and is a 404 (null) for anyone else.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { fakeDriver, seedWorld, uniqueText } from '../contract-cases';
import { docFromParagraphs } from '../doc-schema';

import { readOwnHeldPost, readPost } from './reads';
import { useFakeCommunity } from './rpc';
import { useTestSession } from './session';

import type { CaseDriver } from '../contract-cases';
import type { FakeCommunity } from '../fake-store';

let d: CaseDriver & { store: FakeCommunity };
let who: string | null = null;
let heldId = 0;
let openId = 0;

beforeEach(async () => {
  d = fakeDriver() as CaseDriver & { store: FakeCommunity };
  await seedWorld(d);
  useFakeCommunity(d.store);
  useTestSession(async () => (who ? { id: who, aal: 'aal1' } : null));
  const mk = async (hold: boolean): Promise<number> => {
    const r = await d.call('service', 'cm_post_create', {
      p_actor: d.world.user.mira!, p_space: d.world.space.stay, p_flair: 'Discussion', p_title: `A talk about eras ${uniqueText('t')}`, p_slug: 'a-talk-about-eras',
      p_body: docFromParagraphs(['body']) as never, p_body_text: 'body', p_hold: hold, p_flag: false,
    });
    return (r as { post: { id: number } }).post.id;
  };
  heldId = await mk(true);
  openId = await mk(false);
});
afterEach(() => { useFakeCommunity(null); useTestSession(null); who = null; });

describe('readOwnHeldPost', () => {
  it('the anon read has nothing for a held post', async () => {
    expect(await readPost(heldId)).toBeNull();
  });
  it('its author gets it back', async () => {
    who = d.world.user.mira!;
    expect((await readOwnHeldPost(heldId))?.id).toBe(heldId);
  });
  it('another fan, and a signed-out visitor, get null (the page answers 404)', async () => {
    who = d.world.user.teo!;
    expect(await readOwnHeldPost(heldId)).toBeNull();
    who = null;
    expect(await readOwnHeldPost(heldId)).toBeNull();
  });
  it('a post that is not held, or does not exist, is null even for its author', async () => {
    who = d.world.user.mira!;
    expect(await readOwnHeldPost(openId)).toBeNull();
    expect(await readOwnHeldPost(999999)).toBeNull();
  });
});
