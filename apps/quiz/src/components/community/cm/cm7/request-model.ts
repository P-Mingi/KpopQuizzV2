// CM-7: the words of Request a space, kept out of the component so a test reads them. No sentence here names an age, an age band or a reason tied to who the fan is.

export const NAME_MAX = 60;
export const WHY_MAX = 140;
export const RULE_MAX = 80;

export const STATUS_LABEL = { pending: 'In review', opened: 'Opened', declined: 'Not opened' } as const;
export const STATUS_TONE = { pending: 'y', opened: 'done', declined: 'todo' } as const;

const DECLINE: Record<string, string> = {
  not_allowed: 'this kind of space is not allowed here',
  about_one_person: 'spaces about one person are not opened',
  meetups: 'no meetups here, online only',
  not_busy_yet: 'the open spaces are not busy enough yet',
  duplicate: 'a space like this already exists',
};
/** The one short reason of a decision; the "other" code and an unknown one say nothing more. */
export const declineWhy = (code: string | null | undefined): string | null => (code ? DECLINE[code] ?? null : null);

/** What the fan reads for each answer of the route. The same line for a refusal, whoever the fan is: nothing here tells why the account may not ask. */
export function sendError(status: number, error: string | undefined): string {
  switch (error) {
    case 'unauthenticated': return 'Sign in to send a request.';
    case 'rate_limited': return 'You have sent enough requests for now. Try again later.';
    case 'has_open_space': return 'This space is already open. Look for it in the list of spaces.';
    case 'bad_shape': return 'Check the name, the reason and the rules, then send again.';
    case 'not_eligible':
    case 'forbidden': return 'Requests are not available for your account right now.';
    case 'not_live': return 'Requests are not open yet. Try again soon.';
    case 'flag_off': return 'Requests are not open yet. Try again soon.';
    default: return status >= 500 || status === 0 ? 'We could not send your request. Nothing was lost, try again in a moment.' : 'Something went wrong. Try again.';
  }
}

export function canSend(name: string, why: string, rules: readonly string[]): boolean {
  return name.trim().length >= 2 && name.trim().length <= NAME_MAX && why.trim().length >= 10 && why.trim().length <= WHY_MAX && rules.some((r) => r.trim().length > 0) && rules.every((r) => r.trim().length <= RULE_MAX);
}

export const sentOn = (iso: string): string => `Sent ${new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' }).format(new Date(iso))}`;
