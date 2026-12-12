// KpopCards CARDS-UPGRADE-1 (lane A): what the lobby state carries under `up` (LobbyState.up, contract section 7) and the invite settlement after an opening. Reads only
// (the database functions of 131 to 137), and ONLY when a flag of the lot is effective: with every flag off nothing here touches the database (invariant 11).
// Fail soft: a failed read leaves `up` out, never an error page (the lobby of today is still whole).
import { upgradeFlags } from '../cards/upgrade-flags';
import { fullArtState, lobbyUpgrade, myGroupMini } from './model-upgrade';
import { ZONE } from './upgrade-contract';

import type { LobbyState } from './contract';
import type { ConvertPreviewJson, InviteJson, MyGroupJson, WelcomeJson } from './model-upgrade';
import type { PlayerData, World } from './model';
import type { Ctx } from './server';
import type { LobbyUpgrade, UpgradeFlags } from './upgrade-contract';

/** True when at least one flag of the lot is effective (so `LobbyState.up` is filled). */
export const anyUpgradeFlag = (f: UpgradeFlags = upgradeFlags()): boolean => Object.values(f).some(Boolean);

const dayIn = (ms: number, tz: string): string => {
  try {
    return new Date(ms).toLocaleDateString('en-CA', { timeZone: tz });
  } catch {
    return new Date(ms).toLocaleDateString('en-CA', { timeZone: ZONE.fallback });
  }
};

export async function readZone(c: Ctx): Promise<string> {
  try {
    const { data } = await c.db.from('cards_prefs').select('tz').eq('user_id', c.userId).maybeSingle();
    const tz = (data as { tz?: string | null } | null)?.tz;
    return tz || ZONE.fallback;
  } catch {
    return ZONE.fallback;
  }
}

/** `LobbyState.up`, or null when no flag is effective or a read failed. */
export async function lobbyUp(c: Ctx, w: World, p: PlayerData, s: LobbyState, flags: UpgradeFlags = upgradeFlags()): Promise<LobbyUpgrade | null> {
  if (!anyUpgradeFlag(flags)) return null;
  const at = new Date(c.now).toISOString();
  try {
    const [zone, fa, grp, wel, waitUsed, conv, inv] = await Promise.all([
      readZone(c),
      c.db.rpc('cards_fa_count', { p_user: c.userId }),
      c.db.rpc('cards_my_group_get', { p_user: c.userId, p_now: at }),
      flags.rhythm ? c.db.rpc('cards_welcome_get', { p_user: c.userId, p_now: at }) : Promise.resolve(null),
      flags.rhythm ? waitRoundsToday(c) : Promise.resolve(null),
      flags.autoShards ? c.db.rpc('cards_convert_preview', { p_user: c.userId }) : Promise.resolve(null),
      flags.invites ? c.db.rpc('cards_invite_get', { p_user: c.userId }) : Promise.resolve(null),
    ]);
    for (const r of [fa, grp, wel, conv, inv]) if (r && r.error) return null;
    const gj = grp.data as MyGroupJson | null;
    const mini = gj ? myGroupMini(w, gj) : null;
    const canPlay = w.cards.some((x) => p.owned.has(x.n) && x.kind === 'idol');
    return lobbyUpgrade(s, {
      rhythm: flags.rhythm,
      fullArt: fullArtState(Number(fa.data ?? 0), w, p, mini?.group.id ?? null),
      zone: gj?.zone ?? zone,
      group: flags.rhythm ? mini : null,
      welcome: wel ? (wel.data as WelcomeJson) : null,
      wait: waitUsed === null ? null : { used: waitUsed, canPlay },
      convert: conv ? (conv.data as ConvertPreviewJson) : null,
      invite: inv ? (inv.data as InviteJson) : null,
    });
  } catch {
    return null;
  }

  /** Rounds started in the player's local day (cards_wait_rounds, read with the service role). */
  async function waitRoundsToday(cc: Ctx): Promise<number> {
    const tz = await readZone(cc);
    const { count } = await cc.db.from('cards_wait_rounds').select('id', { count: 'exact', head: true }).eq('user_id', cc.userId).eq('local_day', dayIn(cc.now, tz));
    return count ?? 0;
  }
}

/** After a successful opening: pays the pending invite reward of this player, if any (cards_invite_settle). Only while NET_CARDS_INVITES is effective. Never throws. */
export async function settleInvite(c: Ctx, flags: UpgradeFlags = upgradeFlags()): Promise<boolean> {
  if (!flags.invites) return false;
  try {
    const { data } = await c.db.rpc('cards_invite_settle', { p_user: c.userId, p_now: new Date(c.now).toISOString() });
    return (data as { paid?: boolean } | null)?.paid === true;
  } catch {
    return false;
  }
}

/** The toploaders of a player, for the player page (read only; an empty list while the database has no 138). */
export async function toploadersOf(c: Ctx, userId: string): Promise<number[]> {
  try {
    const { data, error } = await c.db.rpc('cards_toploaders_get', { p_user: userId });
    return error || !Array.isArray(data) ? [] : (data as number[]);
  } catch {
    return [];
  }
}
