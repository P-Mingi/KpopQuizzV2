// KpopCards glossary (UX-1 GLOSS, prototype B, W6, HE10 and W1). One noun for a second copy of a card, "duplicate", and one verb, "Recycle" (the screens said
// extras, spares, extra copies and duplicates for the same thing). And one sentence for the account every sign-in invitation names: a fan who comes from
// KpopQuiz does not know the name Bunnyverse and thinks a second account is needed, so the line names the two sites the fan knows.
export const ACCOUNT_LINE = "It's the same free account on KpopQuiz and KpopCards.";

/** "1 duplicate", "12 duplicates". */
export const duplicates = (n: number): string => `${n} ${n === 1 ? 'duplicate' : 'duplicates'}`;
