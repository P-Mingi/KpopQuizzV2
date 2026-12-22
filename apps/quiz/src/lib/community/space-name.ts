// The label of a space in lane D's screens and texts, one rule (lane C's `spaceLabel`): `fandom_name` is the full label ("STAY space"), so a label that already
// ends with "space" never gets a second one. Lane D's admin and notice shapes carry only `name` (and sometimes `fandom_name`): a name that already ends with "space"
// is kept as it is. Lane D (CMD).

import { spaceLabel } from './space-label';

export interface NamedSpace {
  kind?: 'fandom' | 'lounge' | undefined;
  name: string;
  fandom_name?: string | null | undefined;
}

export function labelOfSpace(s: NamedSpace): string {
  const kind = s.kind ?? 'fandom';
  if (kind === 'fandom' && !s.fandom_name?.trim() && /\bspace$/i.test(s.name.trim())) return s.name.trim();
  return spaceLabel({ kind, name: s.name, fandom_name: s.fandom_name ?? null });
}
