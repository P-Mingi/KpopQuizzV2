// The permission matrix of plan 6.2 (participation table, moderation table) and the GIF rows of
// 17.8, as data, with `can()` over it. The route resolves the effective role (`resolveRole`),
// then asks `can(role, action, ctx)`; the SQL RPCs enforce the same cells and a test compares them.
//
// Cell codes: Y yes, N no, L limited (the limit key says how: L1 to L6 of plan 6.2), O own content
// only, P the role may only propose, S the role may only suggest. `max`/`per` carry a number
// ("Y (6/day)", "Y (10)" mentions), `note` the rest ("wall", "content only", "own space 30 days").
// Names are frozen once committed.

import { EARNING } from './limits';

import type { Tier } from './filters/types';

/** The 14 columns, in the order of the plan: OW GA SA MO MP TR ME NM SJ GU MU BA U15 TM. */
export const ROLES = [
  'owner',
  'global_admin',
  'space_admin',
  'moderator',
  'probation',
  'trusted',
  'member',
  'new_member',
  'signed_in',
  'guest',
  'muted',
  'banned',
  'under15',
  'team',
] as const;
export type Role = (typeof ROLES)[number];

export const ROLE_CODE: Record<Role, string> = {
  owner: 'OW',
  global_admin: 'GA',
  space_admin: 'SA',
  moderator: 'MO',
  probation: 'MP',
  trusted: 'TR',
  member: 'ME',
  new_member: 'NM',
  signed_in: 'SJ',
  guest: 'GU',
  muted: 'MU',
  banned: 'BA',
  under15: 'U15',
  team: 'TM',
};

/** The five staff columns of the moderation table. */
export const STAFF_ROLES = ['owner', 'global_admin', 'space_admin', 'moderator', 'probation'] as const;
export type StaffRole = (typeof STAFF_ROLES)[number];

export const isStaffRole = (r: Role): r is StaffRole => (STAFF_ROLES as readonly string[]).includes(r);

/** Power of a staff role (a decider must have at least the power of the action it reviews). */
export const STAFF_POWER: Record<StaffRole, number> = { probation: 1, moderator: 2, space_admin: 3, global_admin: 4, owner: 5 };

/** Every action the matrix knows. Participation first, then moderation, then GIFs (17.8). */
export const ACTIONS = [
  // 6.2 participation
  'read_board',
  'read_chat',
  'join_space',
  'send_message',
  'mention',
  'post_link',
  'share_card',
  'react',
  'write_post',
  'create_poll',
  'comment',
  'edit_own',
  'delete_own',
  'report',
  'vote_space',
  'apply_moderator',
  'block_user',
  // 17.8 GIF
  'post_gif',
  // 6.2 moderation and administration
  'see_queue',
  'hide_restore',
  'approve_held',
  'warn',
  'mute_short',
  'mute_7d',
  'ban_temp',
  'ban_permanent',
  'community_sanction',
  'platform_ban',
  'post_tools',
  'move_post',
  'pin',
  'slow_temp',
  'slow_permanent',
  'lockdown',
  'feature_post',
  'manage_rooms',
  'edit_space_texts',
  'appoint_moderators',
  'appoint_space_admins',
  'appoint_global_admins',
  'manage_space',
  'read_audit',
  'decide_appeal',
  'edit_filters',
  'see_reporters',
  'act_on_staff',
  // 17.8 GIF moderation
  'block_gif',
  'unblock_gif',
] as const;
export type Action = (typeof ACTIONS)[number];

export type Code = 'Y' | 'N' | 'L' | 'O' | 'P' | 'S';

export interface Cell {
  code: Code;
  /** `L1` to `L6` of the plan, or null. */
  limit: string | null;
  max: number | null;
  per: string | null;
  note: string | null;
}

/** "Y", "N", "N:wall", "L2", "O", "P", "S", "Y:10", "Y:6/day", "Y:1440/min", "Y:space_30d". */
function cell(s: string): Cell {
  const [head, tail] = s.split(':') as [string, string | undefined];
  const code = head[0] as Code;
  const limit = head.length > 1 ? head : null;
  let max: number | null = null;
  let per: string | null = null;
  let note: string | null = null;
  if (tail !== undefined) {
    const m = /^(\d+)(?:\/(\w+))?$/.exec(tail);
    if (m) {
      max = Number(m[1]);
      per = m[2] ?? null;
    } else note = tail;
  }
  return { code, limit, max, per, note };
}

//        OW      GA      SA      MO      MP      TR      ME      NM      SJ      GU      MU      BA      U15     TM
type Row14 = readonly [string, string, string, string, string, string, string, string, string, string, string, string, string, string];
type Row5 = readonly [string, string, string, string, string];

const PARTICIPATION: Record<string, Row14> = {
  read_board: ['Y', 'Y', 'Y', 'Y', 'Y', 'Y', 'Y', 'Y', 'Y', 'Y', 'Y', 'Y', 'Y', 'Y'],
  read_chat: ['Y', 'Y', 'Y', 'Y', 'Y', 'Y', 'Y', 'Y', 'N:wall', 'N:wall', 'Y', 'N', 'N', 'N'],
  join_space: ['Y', 'Y', 'Y', 'Y', 'Y', 'Y', 'Y', 'Y', 'Y', 'N:sign_in', 'Y', 'N', 'N', 'N'],
  send_message: ['Y', 'Y', 'Y', 'Y', 'Y', 'Y', 'Y', 'L1', 'N', 'N', 'N', 'N', 'N', 'N'],
  mention: ['Y:10', 'Y:10', 'Y:10', 'Y:10', 'Y:10', 'Y:5', 'Y:3', 'L:1', 'N', 'N', 'N', 'N', 'N', 'N'],
  post_link: ['Y', 'Y', 'Y', 'Y', 'Y', 'L2', 'L2', 'N', 'N', 'N', 'N', 'N', 'N', 'N'],
  share_card: ['Y', 'Y', 'Y', 'Y', 'Y', 'Y', 'Y', 'Y', 'N', 'N', 'N', 'N', 'N', 'N'],
  react: ['Y', 'Y', 'Y', 'Y', 'Y', 'Y', 'Y', 'Y', 'N', 'N', 'N', 'N', 'N', 'N'],
  write_post: ['Y', 'Y', 'Y', 'Y', 'Y', 'Y:6/day', 'Y:3/day', 'L3', 'N', 'N', 'N', 'N', 'N', 'N'],
  create_poll: ['Y', 'Y', 'Y', 'Y', 'Y', 'Y:1/day', 'N', 'N', 'N', 'N', 'N', 'N', 'N', 'N'],
  comment: ['Y', 'Y', 'Y', 'Y', 'Y', 'Y', 'Y', 'L1', 'N', 'N', 'N', 'N', 'N', 'N'],
  edit_own: ['O', 'O', 'O', 'O', 'O', 'O', 'O', 'O', 'N', 'N', 'N', 'N', 'N', 'N'],
  delete_own: ['O', 'O', 'O', 'O', 'O', 'O', 'O', 'O', 'N', 'N', 'O', 'O', 'O', 'N'],
  report: ['Y', 'Y', 'Y', 'Y', 'Y', 'Y:2/weight', 'Y', 'Y', 'Y', 'L4', 'Y', 'Y', 'Y', 'N'],
  vote_space: ['Y', 'Y', 'Y', 'Y', 'Y', 'Y', 'Y', 'L5', 'L5', 'N', 'Y', 'Y', 'N', 'N'],
  apply_moderator: ['N', 'N', 'N', 'N', 'N', 'L6', 'L6', 'N', 'L6', 'N', 'N', 'N', 'N', 'N'],
  block_user: ['Y', 'Y', 'Y', 'Y', 'Y', 'Y', 'Y', 'Y', 'Y', 'N', 'Y', 'Y', 'Y', 'N'],
  // 17.8: "Post a GIF"
  post_gif: ['Y', 'Y', 'Y', 'Y', 'Y', 'Y', 'Y', 'N', 'N', 'N', 'N', 'N', 'N', 'N'],
};

//     OW     GA     SA     MO     MP
const MODERATION: Record<string, Row5> = {
  see_queue: ['Y', 'Y', 'Y', 'Y', 'Y'],
  hide_restore: ['Y', 'Y', 'Y', 'Y', 'Y'], // content of a staff member: space admin and above
  approve_held: ['Y', 'Y', 'Y', 'Y', 'Y'],
  warn: ['Y', 'Y', 'Y', 'Y', 'Y'],
  mute_short: ['Y', 'Y', 'Y', 'Y', 'Y'], // 1 h or 24 h
  mute_7d: ['Y', 'Y', 'Y', 'Y', 'N'],
  ban_temp: ['Y', 'Y', 'Y', 'Y', 'N'], // space ban 7 or 30 days
  ban_permanent: ['Y', 'Y', 'Y', 'N', 'N'],
  community_sanction: ['Y', 'Y', 'N', 'N', 'N'], // community-wide mute or ban
  platform_ban: ['Y', 'N', 'N', 'N', 'N'], // console only
  post_tools: ['Y', 'Y', 'Y', 'Y', 'Y'], // lock, unlock, mark spoiler, edit flair
  move_post: ['Y', 'Y', 'Y', 'Y', 'N'], // the "(no move)" of probation
  pin: ['Y', 'Y', 'Y', 'Y', 'N'],
  slow_temp: ['Y', 'Y', 'Y', 'Y', 'Y'], // up to 1 h
  slow_permanent: ['Y', 'Y', 'Y', 'N', 'N'],
  lockdown: ['Y:10080/min', 'Y:10080/min', 'Y:1440/min', 'Y:15/min', 'N'], // always notifies the owner; the owner and a global admin stop at 7 days, like the database (CM-1b)
  feature_post: ['Y', 'Y', 'Y', 'S', 'S'],
  manage_rooms: ['Y', 'Y', 'Y', 'N', 'N'],
  edit_space_texts: ['Y', 'Y', 'Y', 'N', 'N'],
  appoint_moderators: ['Y', 'Y', 'Y', 'N', 'N'], // owner notified, can veto within 7 days
  appoint_space_admins: ['Y', 'P', 'N', 'N', 'N'],
  appoint_global_admins: ['Y', 'N', 'N', 'N', 'N'],
  manage_space: ['Y', 'N', 'N', 'N', 'N'], // create, open, rest, reopen, close
  read_audit: ['Y:all', 'Y:all', 'Y:space', 'Y:space_30d', 'Y:own'],
  decide_appeal: ['Y', 'Y', 'Y', 'Y', 'N'], // never the staff member who acted
  edit_filters: ['Y', 'Y', 'P', 'P', 'N'], // terms and the link allowlist
  see_reporters: ['Y', 'Y', 'Y', 'Y', 'Y'],
  act_on_staff: ['Y', 'Y:not_owner', 'L:content_only', 'N', 'N'],
  // 17.8: "Block a GIF everywhere", "Unblock a GIF, edit blocked GIF words"
  block_gif: ['Y', 'Y', 'Y', 'Y', 'N'],
  unblock_gif: ['Y', 'Y', 'P', 'P', 'N'],
};

const NO: Cell = cell('N');

function build(): Record<Action, Record<Role, Cell>> {
  const out = {} as Record<Action, Record<Role, Cell>>;
  for (const a of ACTIONS) {
    const byRole = {} as Record<Role, Cell>;
    const p = PARTICIPATION[a];
    const m = MODERATION[a];
    ROLES.forEach((r, i) => {
      if (p) byRole[r] = cell(p[i]!);
      else if (m) byRole[r] = i < 5 ? cell(m[i]!) : NO;
      else throw new Error(`permissions: no row for ${a}`);
    });
    out[a] = byRole;
  }
  return out;
}

/** The matrix: `MATRIX[action][role]`. Roles absent from the plan's moderation table are N. */
export const MATRIX: Readonly<Record<Action, Readonly<Record<Role, Cell>>>> = build();

export type DenyReason =
  | 'not_allowed' //       the cell is N
  | 'not_own' //           O cell, not the author's own content
  | 'use_public_form' //   L4: signed-out visitors report through /community/report
  | 'account_too_new' //   L5, L6
  | 'unverified' //        L5 or L6 and the facts were not given
  | 'age' //               L6: 18+
  | 'recent_sanction' //   L6
  | 'propose_only' //      P cell
  | 'suggest_only' //      S cell
  | 'actor' //             decide_appeal: the staff member who acted
  | 'staff_content' //     hide_restore on a staff member's content needs space admin or above
  | 'not_owner_target' //  act_on_staff: a global admin cannot act on the owner
  | 'content_only'; //     act_on_staff: a space admin acts on content only

export interface Decision {
  allowed: boolean;
  code: Code;
  limit: string | null;
  max: number | null;
  per: string | null;
  note: string | null;
  reason: DenyReason | null;
}

/** Facts the conditions of the matrix need. All optional; a missing fact fails closed. */
export interface CanContext {
  /** O cells: the content is the actor's own. */
  own?: boolean;
  /** L5 and L6. */
  accountAgeDays?: number;
  ageYears?: number;
  /** Days since the last sanction (null or omitted with `neverSanctioned` = none). */
  daysSinceSanction?: number | null;
  neverSanctioned?: boolean;
  /** decide_appeal: the decider is the staff member who took the action. */
  isActor?: boolean;
  /** hide_restore, act_on_staff: who the target is. */
  targetRole?: Role | null;
  /** act_on_staff by a space admin: the target is a piece of content. */
  targetIsContent?: boolean;
}

function decision(c: Cell, allowed: boolean, reason: DenyReason | null): Decision {
  return { allowed, code: c.code, limit: c.limit, max: c.max, per: c.per, note: c.note, reason };
}

/** May `role` do `action`? Y: yes. L1, L2, L3: yes, the limit is enforced elsewhere (limits.ts, the
 *  filter, the hold rule). L4: no, use the public form. L5, L6: yes when the facts say so. O: only
 *  on own content. P and S: no, the role proposes or suggests. */
export function can(role: Role, action: Action, ctx: CanContext = {}): Decision {
  const c = MATRIX[action][role];
  switch (c.code) {
    case 'N':
      return decision(c, false, 'not_allowed');
    case 'O':
      return ctx.own === true ? decision(c, true, null) : decision(c, false, 'not_own');
    case 'P':
      return decision(c, false, 'propose_only');
    case 'S':
      return decision(c, false, 'suggest_only');
    case 'L':
      switch (c.limit) {
        case 'L4':
          return decision(c, false, 'use_public_form');
        case 'L5':
          return conditionL5(c, ctx);
        case 'L6':
          return conditionL6(c, ctx);
        default:
          if (c.note === 'content_only') return ctx.targetIsContent === true ? decision(c, true, null) : decision(c, false, 'content_only');
          return decision(c, true, null);
      }
    case 'Y':
    default:
      break;
  }
  if (action === 'decide_appeal' && ctx.isActor === true) return decision(c, false, 'actor');
  if (action === 'hide_restore' && ctx.targetRole && isStaffRole(ctx.targetRole) && isStaffRole(role) && STAFF_POWER[role] < STAFF_POWER.space_admin) {
    return decision(c, false, 'staff_content');
  }
  if (action === 'act_on_staff' && c.note === 'not_owner' && ctx.targetRole === 'owner') return decision(c, false, 'not_owner_target');
  return decision(c, true, null);
}

/** Shorthand when only the yes or no matters. */
export const canDo = (role: Role, action: Action, ctx: CanContext = {}): boolean => can(role, action, ctx).allowed;

function conditionL5(c: Cell, ctx: CanContext): Decision {
  if (ctx.accountAgeDays === undefined) return decision(c, false, 'unverified');
  return ctx.accountAgeDays >= EARNING.voteAccountDays ? decision(c, true, null) : decision(c, false, 'account_too_new');
}

function conditionL6(c: Cell, ctx: CanContext): Decision {
  if (ctx.accountAgeDays === undefined || ctx.ageYears === undefined || (ctx.daysSinceSanction === undefined && ctx.neverSanctioned !== true)) {
    return decision(c, false, 'unverified');
  }
  if (ctx.ageYears < EARNING.applyMinAge) return decision(c, false, 'age');
  if (ctx.accountAgeDays < EARNING.applyAccountDays) return decision(c, false, 'account_too_new');
  if (ctx.neverSanctioned !== true && ctx.daysSinceSanction != null && ctx.daysSinceSanction < EARNING.applySanctionFreeDays) {
    return decision(c, false, 'recent_sanction');
  }
  return decision(c, true, null);
}

/** Lockdown duration cap in minutes for a role (null: not allowed). Every role has a cap: 7 days at most, as `cm_mod_act` enforces (CM-1b). */
export function lockdownCapMinutes(role: Role): number | null {
  const c = MATRIX.lockdown[role];
  if (c.code !== 'Y') return null;
  return c.max ?? Infinity;
}

// ---------------------------------------------------------------------------------------------
// Which role column applies (plan 6.1: "states that override a role").

export interface RoleFacts {
  signedIn: boolean;
  /** An editorial (Team) account: `isEditorialUser()` on the server. */
  isTeam: boolean;
  /** Declared under 15 (community locked). */
  under15: boolean;
  /** `profiles.banned_at`, a community-wide ban, or a ban in this space. */
  banned: boolean;
  /** A mute in force here (space or community-wide). */
  muted: boolean;
  /** The highest staff role the fan holds for this space (a global admin or the owner hold it everywhere). */
  staff: StaffRole | null;
  /** Joined this space (and onboarded). */
  joined: boolean;
  /** The limit tier of a joined fan (tiers.ts `tierOf`). */
  tier: Tier;
}

/** The column of the matrix for a fan in a space. States beat roles: guest, Team, under 15,
 *  banned, muted, then staff, then the member tiers, then signed in but not joined. */
export function resolveRole(f: RoleFacts): Role {
  if (!f.signedIn) return 'guest';
  if (f.isTeam) return 'team';
  if (f.under15) return 'under15';
  if (f.banned) return 'banned';
  if (f.muted) return 'muted';
  if (f.staff) return f.staff;
  if (!f.joined) return 'signed_in';
  if (f.tier === 'trusted') return 'trusted';
  if (f.tier === 'member') return 'member';
  return 'new_member';
}

// ---------------------------------------------------------------------------------------------
// Appeals (corrections 2 and 3 of the lot): who may decide.

/** The minimum power an action needs from the person who reviews its appeal. */
export const ACTION_POWER: Record<string, number> = {
  warn: STAFF_POWER.probation,
  hide: STAFF_POWER.probation,
  mute_short: STAFF_POWER.probation,
  mute_7d: STAFF_POWER.moderator,
  ban_temp: STAFF_POWER.moderator,
  ban_permanent: STAFF_POWER.space_admin,
  community_sanction: STAFF_POWER.global_admin,
  platform_ban: STAFF_POWER.owner,
};

export interface AppealFacts {
  deciderRole: StaffRole;
  deciderIsActor: boolean;
  /** Key of ACTION_POWER (a bundle: the heaviest action of it). */
  actionKind: keyof typeof ACTION_POWER | string;
  /** The role of the staff member who acted. */
  actorRole: StaffRole;
  /** CM-1b MOD3: the decision under appeal was the site owner's. The owner then decides the appeal again, because nobody outranks the owner. */
  ownerDecision?: boolean;
}

/** 9.6 and correction 3: not the staff member who acted; a power at least equal to the action's
 *  (a probation moderator never decides a ban appeal); an appeal against a space admin goes to a
 *  global admin or the owner, against a global admin to the owner. A probation moderator never decides. */
export function canDecideAppeal(f: AppealFacts): boolean {
  if (f.deciderIsActor && !(f.ownerDecision === true && f.deciderRole === 'owner')) return false;
  // CM-1b CMB8: an appeal against a decision of the owner is decided by the owner alone (the SQL answers not_assigned to anyone else), so no one else is offered it.
  if (f.ownerDecision === true || f.actorRole === 'owner') return f.deciderRole === 'owner';
  const p = STAFF_POWER[f.deciderRole];
  if (!can(f.deciderRole, 'decide_appeal').allowed) return false;
  if (p < (ACTION_POWER[f.actionKind] ?? STAFF_POWER.moderator)) return false;
  if (f.actorRole === 'space_admin') return p >= STAFF_POWER.global_admin;
  if (f.actorRole === 'global_admin') return p >= STAFF_POWER.owner;
  return true;
}
