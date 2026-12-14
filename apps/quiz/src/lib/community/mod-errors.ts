// What a fan or a moderator reads for each error code of CONTRACT.md section 5 that lane D's screens can meet. Plain, short, no dash, no emoji.
// A code with no entry reads `GENERIC`. Components of lane D use `errorText(body)`.

import type { CmErrorBody } from './contract.types';

export const GENERIC = 'Something went wrong. Try again in a moment.';

const TEXT: Partial<Record<string, string>> = {
  unauthenticated: 'Sign in to do this.',
  unauthorized: 'Sign in to do this.',
  flag_off: 'This is not available yet.',
  bad_origin: GENERIC,
  bad_shape: 'Check the form and try again.',
  rate_limited: 'Too many tries. Try again later.',
  not_found: 'We could not find that.',
  not_your_notice: 'We could not find that notice.',
  reason_invalid: 'Pick a reason.',
  already_reported: 'You already reported this. Thanks.',
  report_paused: 'Your reports are paused for now.',
  cannot_report_self: 'You cannot report yourself.',
  too_long: 'That is too long.',
  body_invalid: 'Check the text and try again.',
  appeal_expired: 'The appeal window is closed.',
  appeal_exists: 'You already sent an appeal for this notice.',
  appeal_closed: 'This appeal is already decided.',
  note_required: 'Write a short note for the log.',
  rule_required: 'Pick a rule.',
  reason_required: 'Write the reason the fan will read.',
  action_invalid: 'This action does not apply here.',
  duration_invalid: 'Pick a duration from the list.',
  target_protected: 'You cannot act on this person.',
  undo_expired: 'Too late to undo.',
  forbidden: 'You cannot do this.',
  not_eligible: 'You cannot do this yet.',
  application_open: 'You already have an application open.',
  unlock_incomplete: 'This space is not ready to open.',
  slug_invalid: 'Use 2 to 60 letters, digits or hyphens.',
  slug_taken: 'That address is taken.',
  slug_reserved: 'That address is reserved.',
  group_taken: 'This group already has a space.',
  not_live: 'The community is not live yet.',
};

export function errorText(e: Pick<CmErrorBody, 'error'> | { error: string }): string {
  return TEXT[e.error] ?? GENERIC;
}
