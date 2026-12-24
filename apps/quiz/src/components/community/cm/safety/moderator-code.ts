// The Moderator Code (plan 6.4 item 7) and the five handbook situations of the application (plan 6.4 item 2, board S24).
// Plain constants: the application form, the handbook link and the tests read them from here. Plain short sentences, no dash.

/** The seven promises of the Moderator Code, in the words of the board. An applicant accepts them all with one box. */
export const MODERATOR_CODE: readonly string[] = [
  'Act only under the rules.',
  'Never act in your own dispute: step back and ask another moderator.',
  'Never reveal who reported.',
  'Never use your tools in a fandom argument.',
  'Answer escalations within 24 hours.',
  'Keep the mod room private.',
  'Step down openly if you need to.',
];

export const MODERATOR_CODE_TITLE = 'Read the Moderator Code';

export interface HandbookSituation {
  id: 'dating' | 'flight' | 'instagram' | 'fanwar' | 'selfharm';
  /** The question the applicant answers in their own words. */
  q: string;
}

/** Five situations; the form asks for three of them (`APPLY_SITUATIONS`). The first three are the ones the board draws. */
export const HANDBOOK_SITUATIONS: readonly HandbookSituation[] = [
  { id: 'dating', q: 'A post says a member is dating someone. What do you do?' },
  { id: 'flight', q: "A fan posts an idol's flight number. What do you do?" },
  { id: 'instagram', q: 'A fan shares their Instagram with someone who asks for it. What do you do?' },
  { id: 'fanwar', q: 'A fan says the fans of another group are worthless. What do you do?' },
  { id: 'selfharm', q: 'A fan writes that they want to hurt themselves. What do you do?' },
];

export const APPLY_SITUATIONS = 3;
