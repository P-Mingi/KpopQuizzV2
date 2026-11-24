// COMMUNITY-1, lane C (CMC). The server-component readers of the community pages. Public reads only (the anon key; ISR with
// revalidate = 30 on the public parts); everything personal is a client island calling `/api/community/me`.
// Every reader fails closed: an error is `null` and the page says "We could not load this. Try again.", never "No posts".

import { cmAnon } from './rpc';

import type { CmBoardPage, CmChannelRow, CmCommentPage, CmEventOut, CmPostFull, CmRequestRow, CmSpaceView, Id } from '../contract.types';
import type { CommentSort, PostSort, SiteId, TopWindow } from '../types';

async function safe<T>(p: Promise<T>): Promise<T | null> {
  try { return await p; } catch { return null; }
}

export interface SpaceBundle { space: CmSpaceView; channels: CmChannelRow[] }

/** `undefined` = the read failed; `null` = there is no such space (404). */
export async function readSpace(site: SiteId, slug: string): Promise<SpaceBundle | null | undefined> {
  try {
    return await cmAnon().call('cm_get_space', { p_site: site, p_slug: slug });
  } catch {
    return undefined;
  }
}

export const readSpaces = (site: SiteId): Promise<CmSpaceView[] | null> => safe(cmAnon().call('cm_list_spaces', { p_site: site }).then((r) => r.spaces));
export const readBoard = (o: { space: Id; sort: PostSort; window: TopWindow; flair: string | null; q: string | null; cursor: string | null }): Promise<CmBoardPage | null> =>
  safe(cmAnon().call('cm_board', { p_space: o.space, p_sort: o.sort, p_window: o.window, p_flair: o.flair, p_q: o.q, p_cursor: o.cursor, p_limit: 20 }));
export const readPost = (id: Id): Promise<CmPostFull | null | undefined> => cmAnon().call('cm_get_post', { p_post: id }).catch(() => undefined);
export const readComments = (post: Id, sort: CommentSort): Promise<CmCommentPage | null> => safe(cmAnon().call('cm_post_comments', { p_post: post, p_sort: sort, p_limit: 50 }));
export const readRequests = (site: SiteId): Promise<{ rows: CmRequestRow[]; votes_left: number | null } | null> => safe(cmAnon().call('cm_request_board', { p_site: site }));
export const readEvents = (o: { space?: Id; site?: SiteId }): Promise<CmEventOut[] | null> =>
  safe(cmAnon().call('cm_list_events', o.space ? { p_space: o.space } : { p_site: o.site ?? null }).then((r) => r.events));
