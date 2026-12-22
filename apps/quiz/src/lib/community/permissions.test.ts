import { describe, expect, it } from 'vitest';

import { ACTIONS, can, canDecideAppeal, lockdownCapMinutes, MATRIX, resolveRole, ROLES, ROLE_CODE } from './permissions';

import type { Action, Cell, Code, Role } from './permissions';

// The two tables of plan 6.2 and the GIF rows of 17.8, copied here as written in the plan: the
// test reads these strings, never the data under test. Every cell of every row is compared.

const PARTICIPATION = `
| Read board posts and comments | Y | Y | Y | Y | Y | Y | Y | Y | Y | Y | Y | Y | Y | Y |
| Read chat history | Y | Y | Y | Y | Y | Y | Y | Y | N (wall) | N (wall) | Y | N | N | N |
| Join the space | Y | Y | Y | Y | Y | Y | Y | Y | Y | N (sign in) | Y | N | N | N |
| Send chat message | Y | Y | Y | Y | Y | Y | Y | L1 | N | N | N | N | N | N |
| Mention (@) | Y (10) | Y (10) | Y (10) | Y (10) | Y (10) | Y (5) | Y (3) | L (1) | N | N | N | N | N | N |
| Post a link | Y | Y | Y | Y | Y | L2 | L2 | N | N | N | N | N | N | N |
| Share a quiz or result card | Y | Y | Y | Y | Y | Y | Y | Y | N | N | N | N | N | N |
| React (chat), heart (posts) | Y | Y | Y | Y | Y | Y | Y | Y | N | N | N | N | N | N |
| Write a board post | Y | Y | Y | Y | Y | Y (6/day) | Y (3/day) | L3 | N | N | N | N | N | N |
| Create a poll | Y | Y | Y | Y | Y | Y (1/day) | N | N | N | N | N | N | N | N |
| Comment | Y | Y | Y | Y | Y | Y | Y | L1 | N | N | N | N | N | N |
| Edit own content | O | O | O | O | O | O | O | O |  |  | N | N |  |  |
| Delete own content | O | O | O | O | O | O | O | O |  |  | O | O | O |  |
| Report content or a member | Y | Y | Y | Y | Y | Y (weight 2) | Y | Y | Y | L4 | Y | Y | Y | N |
| Vote for a new space (max 3 active per site) | Y | Y | Y | Y | Y | Y | Y | L5 | L5 | N | Y | Y | N | N |
| Apply to moderate |  |  |  |  |  | L6 | L6 | N | L6 | N | N | N | N | N |
| Block or mute another fan | Y | Y | Y | Y | Y | Y | Y | Y | Y | N | Y | Y | Y | N |
| Post a GIF | Y | Y | Y | Y | Y | Y | Y | N | N | N | N | N | N | N |
`;

const PARTICIPATION_ACTIONS: Action[] = [
  'read_board', 'read_chat', 'join_space', 'send_message', 'mention', 'post_link', 'share_card', 'react', 'write_post', 'create_poll',
  'comment', 'edit_own', 'delete_own', 'report', 'vote_space', 'apply_moderator', 'block_user', 'post_gif',
];

const MODERATION = `
| See the space queue | Y | Y | Y | Y | Y |
| Hide or restore a message, post or comment | Y | Y | Y | Y | Y |
| Approve a held item | Y | Y | Y | Y | Y |
| Warn | Y | Y | Y | Y | Y |
| Mute 1 h or 24 h | Y | Y | Y | Y | Y |
| Mute 7 days | Y | Y | Y | Y | N |
| Space ban 7 or 30 days | Y | Y | Y | Y | N |
| Space ban permanent | Y | Y | Y | N | N |
| Community-wide mute or ban | Y | Y | N | N | N |
| Platform ban (profiles.banned_at) | Y | N | N | N | N |
| Lock or unlock a post, mark spoiler, edit flair | Y | Y | Y | Y | Y |
| Move a post | Y | Y | Y | Y | N |
| Pin (chat 5 max, board 3 max) | Y | Y | Y | Y | N |
| Slow mode, temporary (up to 1 h) | Y | Y | Y | Y | Y |
| Slow mode, permanent setting | Y | Y | Y | N | N |
| Emergency lockdown (space read-only) | Y | Y | Y (24 h) | Y (15 min) | N |
| Feature a post | Y | Y | Y | suggest | suggest |
| Create, rename, archive rooms; event rooms | Y | Y | Y | N | N |
| Edit welcome line, 3 space rules, join notices | Y | Y | Y | N | N |
| Appoint or remove moderators | Y | Y | Y | N | N |
| Appoint space admins | Y | N (proposes) | N | N | N |
| Appoint global admins | Y | N | N | N | N |
| Create, open, rest, reopen, close a space | Y | N | N | N | N |
| Read the audit log | all | all | own space | own space, 30 days | own actions |
| Decide an appeal | Y | Y | Y | Y | N |
| Edit filter terms and the link allowlist | Y | Y | propose | propose | N |
| See who reported | Y | Y | Y | Y | Y |
| Act on another staff member | Y | Y (not owner) | content only | N | N |
| Block a GIF everywhere | Y | Y | Y | Y | N |
| Unblock a GIF, edit blocked GIF words | Y | Y | propose | propose | N |
`;

const MODERATION_ACTIONS: Action[] = [
  'see_queue', 'hide_restore', 'approve_held', 'warn', 'mute_short', 'mute_7d', 'ban_temp', 'ban_permanent', 'community_sanction',
  'platform_ban', 'post_tools', 'move_post', 'pin', 'slow_temp', 'slow_permanent', 'lockdown', 'feature_post', 'manage_rooms',
  'edit_space_texts', 'appoint_moderators', 'appoint_space_admins', 'appoint_global_admins', 'manage_space', 'read_audit',
  'decide_appeal', 'edit_filters', 'see_reporters', 'act_on_staff', 'block_gif', 'unblock_gif',
];

function parse(table: string): string[][] {
  return table
    .trim()
    .split('\n')
    .map((l) => l.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map((c) => c.trim()));
}

/** What the plan's cell text means, independently of the data file. */
function expected(text: string): Code {
  if (text === '') return 'N';
  if (text === 'suggest') return 'S';
  if (text === 'propose' || text === 'N (proposes)') return 'P';
  if (text === 'content only') return 'L';
  if (['all', 'own space', 'own space, 30 days', 'own actions'].includes(text)) return 'Y';
  const c = text[0] as Code;
  return c;
}

const FULL_FACTS = { own: true, accountAgeDays: 400, ageYears: 25, neverSanctioned: true, targetIsContent: true } as const;

describe('the plan rows are all covered', () => {
  it('every action of the matrix has exactly one plan row, and the other way round', () => {
    const covered = [...PARTICIPATION_ACTIONS, ...MODERATION_ACTIONS];
    expect([...covered].sort()).toEqual([...ACTIONS].sort());
    expect(new Set(covered).size).toBe(covered.length);
  });
  it('has 14 roles, in the plan order', () => {
    expect(ROLES.map((r) => ROLE_CODE[r])).toEqual(['OW', 'GA', 'SA', 'MO', 'MP', 'TR', 'ME', 'NM', 'SJ', 'GU', 'MU', 'BA', 'U15', 'TM']);
  });
});

describe('6.2 participation table, cell by cell', () => {
  const rows = parse(PARTICIPATION);
  it('has the 18 rows of 14 cells', () => {
    expect(rows.length).toBe(PARTICIPATION_ACTIONS.length);
    for (const r of rows) expect(r.length).toBe(15);
  });
  rows.forEach((row, i) => {
    const action = PARTICIPATION_ACTIONS[i]!;
    ROLES.forEach((role, j) => {
      const text = row[j + 1]!;
      const want = expected(text);
      it(`${action} x ${ROLE_CODE[role]}: "${text}"`, () => {
        const c: Cell = MATRIX[action][role];
        expect(c.code).toBe(want);
        const d = can(role, action, FULL_FACTS);
        if (want === 'Y' || want === 'O') expect(d.allowed).toBe(true);
        else if (want === 'N' || want === 'P' || want === 'S') expect(d.allowed).toBe(false);
        else if (/^L[123]$/.test(text) || text === 'L (1)' || /^L[56]$/.test(text)) expect(d.allowed).toBe(true);
        else if (text === 'L4') expect(d.allowed).toBe(false);
        // the limit key and the numbers
        const m = /^L(\d)$/.exec(text);
        if (m) expect(c.limit).toBe(text);
        const n = /^[YL] \((\d+)(?:\/(\w+))?\)$/.exec(text);
        if (n) {
          expect(c.max).toBe(Number(n[1]));
          expect(c.per).toBe(n[2] ?? null);
        }
        const w = /^Y \(weight (\d+)\)$/.exec(text);
        if (w) expect(c.max).toBe(Number(w[1]));
        const note = /^N \((wall|sign in)\)$/.exec(text);
        if (note) expect(c.note).toBe(note[1]!.replace(' ', '_'));
      });
    });
  });
});

describe('6.2 moderation table, cell by cell (the other roles are N)', () => {
  const rows = parse(MODERATION);
  it('has the 30 rows of 5 cells', () => {
    expect(rows.length).toBe(MODERATION_ACTIONS.length);
    for (const r of rows) expect(r.length).toBe(6);
  });
  rows.forEach((row, i) => {
    const action = MODERATION_ACTIONS[i]!;
    ROLES.forEach((role, j) => {
      const text = j < 5 ? row[j + 1]! : '';
      const want = expected(text);
      it(`${action} x ${ROLE_CODE[role]}: "${text}"`, () => {
        expect(MATRIX[action][role].code).toBe(want);
        const d = can(role, action, FULL_FACTS);
        expect(d.allowed).toBe(want === 'Y' || want === 'L');
      });
    });
  });
  it('lockdown caps: owner and global admin 7 days (the database cap, no open end), space admin 24 h, moderator 15 min, none for probation', () => {
    expect(lockdownCapMinutes('owner')).toBe(7 * 24 * 60);
    expect(lockdownCapMinutes('global_admin')).toBe(7 * 24 * 60);
    expect(lockdownCapMinutes('space_admin')).toBe(1440);
    expect(lockdownCapMinutes('moderator')).toBe(15);
    expect(lockdownCapMinutes('probation')).toBeNull();
    expect(lockdownCapMinutes('member')).toBeNull();
  });
  it('audit log scope', () => {
    expect(MATRIX.read_audit.space_admin.note).toBe('space');
    expect(MATRIX.read_audit.moderator.note).toBe('space_30d');
    expect(MATRIX.read_audit.probation.note).toBe('own');
    expect(MATRIX.read_audit.owner.note).toBe('all');
  });
});

describe('conditions', () => {
  it('O: own content only', () => {
    expect(can('member', 'edit_own', { own: true }).allowed).toBe(true);
    expect(can('member', 'edit_own', { own: false })).toMatchObject({ allowed: false, reason: 'not_own' });
    expect(can('member', 'edit_own')).toMatchObject({ allowed: false, reason: 'not_own' });
    expect(can('muted', 'delete_own', { own: true }).allowed).toBe(true);
    expect(can('muted', 'edit_own', { own: true }).allowed).toBe(false);
  });
  it('L4: a guest uses the public notice form', () => {
    expect(can('guest', 'report')).toMatchObject({ allowed: false, reason: 'use_public_form' });
  });
  it('L5: 7 days to vote for a space', () => {
    expect(can('new_member', 'vote_space', { accountAgeDays: 6 })).toMatchObject({ allowed: false, reason: 'account_too_new' });
    expect(can('new_member', 'vote_space', { accountAgeDays: 7 }).allowed).toBe(true);
    expect(can('signed_in', 'vote_space')).toMatchObject({ allowed: false, reason: 'unverified' });
  });
  it('L6: 18+, 30 days, no sanction in 90 days', () => {
    const ok = { accountAgeDays: 30, ageYears: 18, daysSinceSanction: 90 };
    expect(can('member', 'apply_moderator', ok).allowed).toBe(true);
    expect(can('member', 'apply_moderator', { ...ok, ageYears: 17 })).toMatchObject({ allowed: false, reason: 'age' });
    expect(can('member', 'apply_moderator', { ...ok, accountAgeDays: 29 })).toMatchObject({ allowed: false, reason: 'account_too_new' });
    expect(can('member', 'apply_moderator', { ...ok, daysSinceSanction: 89 })).toMatchObject({ allowed: false, reason: 'recent_sanction' });
    expect(can('member', 'apply_moderator', { accountAgeDays: 30, ageYears: 18, neverSanctioned: true }).allowed).toBe(true);
    expect(can('member', 'apply_moderator', { accountAgeDays: 30, ageYears: 18 })).toMatchObject({ allowed: false, reason: 'unverified' });
  });
  it('P and S say why', () => {
    expect(can('space_admin', 'edit_filters')).toMatchObject({ allowed: false, code: 'P', reason: 'propose_only' });
    expect(can('moderator', 'feature_post')).toMatchObject({ allowed: false, code: 'S', reason: 'suggest_only' });
    expect(can('global_admin', 'appoint_space_admins')).toMatchObject({ allowed: false, code: 'P' });
  });
  it('hiding a staff member content needs a space admin or above', () => {
    expect(can('moderator', 'hide_restore', { targetRole: 'moderator' })).toMatchObject({ allowed: false, reason: 'staff_content' });
    expect(can('space_admin', 'hide_restore', { targetRole: 'moderator' }).allowed).toBe(true);
    expect(can('moderator', 'hide_restore', { targetRole: 'member' }).allowed).toBe(true);
  });
  it('acting on staff: a global admin never on the owner, a space admin on content only', () => {
    expect(can('global_admin', 'act_on_staff', { targetRole: 'owner' })).toMatchObject({ allowed: false, reason: 'not_owner_target' });
    expect(can('global_admin', 'act_on_staff', { targetRole: 'moderator' }).allowed).toBe(true);
    expect(can('space_admin', 'act_on_staff', { targetIsContent: false })).toMatchObject({ allowed: false, reason: 'content_only' });
    expect(can('space_admin', 'act_on_staff', { targetIsContent: true }).allowed).toBe(true);
  });
  it('an appeal is never decided by the staff member who acted', () => {
    expect(can('moderator', 'decide_appeal', { isActor: true })).toMatchObject({ allowed: false, reason: 'actor' });
    expect(can('moderator', 'decide_appeal', { isActor: false }).allowed).toBe(true);
  });
  it('the Team account reads boards and nothing else', () => {
    const open = ACTIONS.filter((a) => can('team', a, FULL_FACTS).allowed);
    expect(open).toEqual(['read_board']);
  });
  it('a muted fan can read, delete, report, vote, block, and nothing that writes', () => {
    const open = ACTIONS.filter((a) => can('muted', a, { ...FULL_FACTS, own: true }).allowed);
    expect(open).toEqual(['read_board', 'read_chat', 'join_space', 'delete_own', 'report', 'vote_space', 'block_user']);
  });
  it('under 15, banned and guest cannot send, post, comment or GIF', () => {
    for (const r of ['under15', 'banned', 'guest', 'signed_in'] as const) {
      for (const a of ['send_message', 'write_post', 'comment', 'post_gif', 'react'] as const) expect(can(r, a).allowed, `${r} ${a}`).toBe(false);
    }
  });
  it('a new member cannot post a GIF or a link, a member and a trusted one can GIF', () => {
    expect(can('new_member', 'post_gif').allowed).toBe(false);
    expect(can('new_member', 'post_link').allowed).toBe(false);
    expect(can('member', 'post_gif').allowed).toBe(true);
    expect(can('probation', 'post_gif').allowed).toBe(true);
    expect(can('probation', 'block_gif').allowed).toBe(false);
    expect(can('moderator', 'block_gif', { own: false }).allowed).toBe(true);
  });
});

describe('which column applies', () => {
  const base = { signedIn: true, isTeam: false, under15: false, banned: false, muted: false, staff: null, joined: true, tier: 'member' } as const;
  it('follows the plan: states beat roles', () => {
    expect(resolveRole({ ...base, signedIn: false })).toBe('guest');
    expect(resolveRole({ ...base, isTeam: true, staff: 'moderator' })).toBe('team');
    expect(resolveRole({ ...base, under15: true })).toBe('under15');
    expect(resolveRole({ ...base, banned: true, muted: true })).toBe('banned');
    expect(resolveRole({ ...base, muted: true, staff: 'moderator' })).toBe('muted');
    expect(resolveRole({ ...base, staff: 'probation' })).toBe('probation');
    expect(resolveRole({ ...base, joined: false })).toBe('signed_in');
    expect(resolveRole({ ...base, tier: 'trusted' })).toBe('trusted');
    expect(resolveRole({ ...base, tier: 'member' })).toBe('member');
    expect(resolveRole({ ...base, tier: 'new' })).toBe('new_member');
    expect(resolveRole({ ...base, tier: 'staff' })).toBe('new_member'); // a staff tier without a staff role is a data error: lowest writer
  });
});

describe('who decides an appeal (corrections 2 and 3)', () => {
  const f = { deciderIsActor: false, actionKind: 'mute_short', actorRole: 'moderator' } as const;
  it('never the actor, never a probation moderator', () => {
    expect(canDecideAppeal({ ...f, deciderRole: 'moderator', deciderIsActor: true })).toBe(false);
    expect(canDecideAppeal({ ...f, deciderRole: 'probation' })).toBe(false);
  });
  it('power at least equal to the action', () => {
    expect(canDecideAppeal({ ...f, deciderRole: 'moderator', actionKind: 'ban_temp' })).toBe(true);
    expect(canDecideAppeal({ ...f, deciderRole: 'moderator', actionKind: 'ban_permanent' })).toBe(false);
    expect(canDecideAppeal({ ...f, deciderRole: 'space_admin', actionKind: 'ban_permanent' })).toBe(true);
    expect(canDecideAppeal({ ...f, deciderRole: 'space_admin', actionKind: 'community_sanction' })).toBe(false);
  });
  it('an appeal against a space admin goes to a global admin or the owner, against a global admin to the owner', () => {
    expect(canDecideAppeal({ ...f, deciderRole: 'space_admin', actorRole: 'space_admin' })).toBe(false);
    expect(canDecideAppeal({ ...f, deciderRole: 'global_admin', actorRole: 'space_admin' })).toBe(true);
    expect(canDecideAppeal({ ...f, deciderRole: 'global_admin', actorRole: 'global_admin' })).toBe(false);
    expect(canDecideAppeal({ ...f, deciderRole: 'owner', actorRole: 'global_admin' })).toBe(true);
  });
  it('CM-1b CMB8: an appeal against a decision of the owner is decided by the owner alone', () => {
    for (const role of ['moderator', 'space_admin', 'global_admin', 'probation'] as const) {
      expect(canDecideAppeal({ ...f, deciderRole: role, ownerDecision: true }), role).toBe(false);
      expect(canDecideAppeal({ ...f, deciderRole: role, actorRole: 'owner' }), `${role} (actor owner)`).toBe(false);
    }
    expect(canDecideAppeal({ ...f, deciderRole: 'owner', ownerDecision: true })).toBe(true);
    expect(canDecideAppeal({ ...f, deciderRole: 'owner', ownerDecision: true, deciderIsActor: true })).toBe(true); // the owner re-examines their own decision
    expect(canDecideAppeal({ ...f, deciderRole: 'owner', actorRole: 'owner' })).toBe(true);
    // a decision of someone else is unchanged
    expect(canDecideAppeal({ ...f, deciderRole: 'moderator', ownerDecision: false })).toBe(true);
  });
});

describe('every role row is a role', () => {
  it('the matrix has all 14 roles for every action', () => {
    for (const a of ACTIONS) expect(Object.keys(MATRIX[a]).sort()).toEqual([...ROLES].sort() as Role[]);
  });
});

describe('CM-1b MOD3: the owner decides the appeal against a decision the owner took', () => {
  const f = { deciderIsActor: true, actionKind: 'ban_permanent', actorRole: 'owner' } as const;
  it('only the owner, only when the decision was the owner\'s', () => {
    expect(canDecideAppeal({ ...f, deciderRole: 'owner', ownerDecision: true })).toBe(true);
    expect(canDecideAppeal({ ...f, deciderRole: 'owner' })).toBe(false);
    expect(canDecideAppeal({ ...f, deciderRole: 'global_admin', ownerDecision: true })).toBe(false);
    expect(canDecideAppeal({ ...f, deciderRole: 'moderator', actorRole: 'moderator', ownerDecision: false })).toBe(false);
  });
});
