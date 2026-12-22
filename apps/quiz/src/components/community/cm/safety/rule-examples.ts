// One OK and one Not OK example per rule, in the words of board S38. Invented sentences, no real handle, no real person.

export const RULE_EXAMPLES: Readonly<Record<string, { ok: string; no: string }>> = {
  R1: { ok: '"I disagree, the B-side is stronger than the title track."', no: '"You have no taste, just leave."' },
  R2: { ok: '"The MANIAC stage was incredible."', no: '"Is she dating him?"' },
  R3: { ok: '"The tour dates are on the official site now."', no: '"Which hotel are they staying at tonight?"' },
  R4: { ok: '"The styling for this era is so sharp."', no: 'Sexual stories or jokes about a real idol.' },
  R5: { ok: '"Both comebacks this week are great."', no: '"Their group flopped, ours is better."' },
  R6: { ok: '"See you at Friday quiz night in the Lounge."', no: '"Add me on Insta, my handle is in my bio."' },
  R7: { ok: '"The official MV is on YouTube."', no: 'Pasting the full lyrics of a song, or a leaked track.' },
  R8: { ok: '"Wrap it like this: ||the twist at the end||."', no: "The ending of yesterday's chapter, with no tag." },
  R9: { ok: 'Sharing your quiz score card once.', no: '"Follow me and I follow back!"' },
  R10: { ok: '"I think this was a mistake, so I will appeal."', no: 'Arguing with a moderator in #general after a removal.' },
};

/** The sections of the page, in order: the contents list and the anchors read this. */
export const RULES_SECTIONS: ReadonlyArray<{ id: string; label: string }> = [
  { id: 'rules', label: 'The 10 rules' },
  { id: 'space-rules', label: 'Space rules' },
  { id: 'enforce', label: 'How we enforce' },
  { id: 'appeals', label: 'Appeals' },
  { id: 'moderators', label: 'Who moderates' },
  { id: 'transparency', label: 'Transparency' },
  { id: 'contact', label: 'Contact' },
];

export const LADDER: ReadonlyArray<{ t: string; s: string }> = [
  { t: 'A warning', s: 'a first minor slip' },
  { t: '24-hour mute', s: 'the next time' },
  { t: '7-day mute', s: 'then' },
  { t: '30-day space ban', s: 'then' },
];

export const APPEAL_STEPS: readonly string[] = [
  'Appeal from your notice page, within 6 months, in up to 1,000 characters.',
  'Someone who did not take the decision reviews it within 7 days.',
  'If we were wrong, your content comes back, the sanction is lifted, and the notice says so.',
];

/** The rules page: version and the date of that version. Moves together with `RULES_VERSION` (lib/community/types.ts). */
export const RULES_UPDATED = '2026-11-23';
