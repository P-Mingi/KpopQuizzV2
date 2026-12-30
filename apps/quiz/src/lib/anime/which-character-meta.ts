// The meta description of a "which character are you" page (rulebook 2.3: 120 to 160 characters). Long series names
// (The Apothecary Diaries, Kaguya-sama: Love Is War) passed 160 with the first wording (ORCH 30/12): the first wording that fits wins.
export function whichCharacterDescription(name: string): string {
  const wordings = [
    `Eight questions about you, no right answers, no timer. Find out which ${name} character matches how you move through life, then see how other fans came out.`,
    `Eight questions, no right answers, no timer. Find out which ${name} character you are, then see how other fans came out.`,
    `Eight questions, no right answers. Find out which ${name} character you are.`,
  ];
  return wordings.find((w) => w.length <= 160) ?? wordings[wordings.length - 1]!;
}
