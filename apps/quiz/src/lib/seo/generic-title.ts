// SEO-2 A7-01: which fan quiz titles say only what the hub /{group}-quiz already says. Pure and light (no site or topic import), so a client
// component (the hub quiz list) can use it as well as the quiz page. quiz-meta.ts re-exports these names.

/** Lowercase, accents folded, every run of non-alphanumerics one space. */
export function normalizeTitle(s: string): string {
  return s.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

/**
 * The narrow test of audit 04 (rulebook 1.5): the title is only "{group} quiz", "{group} test" or "quiz {group}". Kept as it was for the
 * pages whose head is frozen (top-clicks-freeze.ts): SEO-2 A7-01 widens the test for every other page, and a frozen page keeps this one.
 */
export function isGenericGroupTitleNarrow(title: string, groupName: string, groupSlug?: string | null): boolean {
  const t = normalizeTitle(title);
  const names = new Set([normalizeTitle(groupName), groupSlug ? normalizeTitle(groupSlug) : ''].filter(Boolean));
  for (const n of names) {
    if (t === `${n} quiz` || t === `${n} test` || t === `quiz ${n}`) return true;
  }
  return false;
}

// SEO-2 A7-01 (audit A7): the hub is the only page whose title says "{Group} Quiz". The words a creator puts next to the group name that
// still mean "the quiz of this group": quiz, quizz, test, trivia, quizzes. "kpop" or "k-pop" may follow, a number may end the title.
const QUIZ_WORD = '(?:quiz|quizz|quizzes|test|trivia)';

/**
 * True when the title says nothing the hub does not already say (SEO-2 A7-01). Besides the narrow forms: the bare group name ("Katseye"),
 * "{group} quizz", "{group} quiz 2", "{group} quiz kpop", "{group} trivia", "{group} test 3", "quiz {group} kpop", with an optional leading
 * "the", and the fandom name in place of the group when a quiz word goes with it ("eyekon quiz", "the coer quiz"). A bare fandom name is not
 * generic: it can be a real song or a real topic.
 */
export function isGenericGroupTitle(title: string, groupName: string, groupSlug?: string | null, fandomName?: string | null): boolean {
  const t = normalizeTitle(title);
  if (t === '') return false;
  const esc = (s: string): string => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const names = [...new Set([normalizeTitle(groupName), groupSlug ? normalizeTitle(groupSlug) : ''].filter(Boolean))];
  const fandoms = fandomName ? [normalizeTitle(fandomName)].filter((f) => f && !names.includes(f)) : [];
  const tail = '(?: k ?pop)?(?: \\d{1,3})?';
  for (const n of names) {
    const g = esc(n);
    if (new RegExp(`^(?:the )?(?:${g}(?: ${QUIZ_WORD})?|${QUIZ_WORD} ${g})${tail}$`).test(t)) return true;
  }
  for (const f of fandoms) {
    const g = esc(f);
    if (new RegExp(`^(?:the )?(?:${g} ${QUIZ_WORD}|${QUIZ_WORD} ${g})${tail}$`).test(t)) return true;
  }
  return false;
}


/** What a quiz of a given format is called in a qualified title (when its questions name no topic). */
export const TYPE_QUALIFIER: Record<string, string> = {
  true_false: 'true or false',
  guess_from_clues: 'guess from clues',
  image: 'picture',
  intruder: 'odd one out',
};

/**
 * The number that ends a generic title ("ILLIT quiz 2" gives " 2", "ILLIT quiz" gives ""). A qualified title keeps it, so two quizzes of one
 * group with the same format and topic still get two different titles and two different card anchors (SEO-2 A7-01). A number that belongs to
 * the name ("NCT 127") is not counted: the name is taken out first.
 */
export function genericTitleNumber(title: string, groupName: string, groupSlug?: string | null, fandomName?: string | null): string {
  let t = ' ' + normalizeTitle(title);
  const names = [groupName, groupSlug ?? '', fandomName ?? ''].map(normalizeTitle).filter(Boolean).sort((a, b) => b.length - a.length);
  for (const n of names) {
    const at = t.indexOf(' ' + n);
    if (at >= 0) { t = t.slice(0, at) + t.slice(at + 1 + n.length); break; }
  }
  const m = /(?:^| )(\d{1,3})$/.exec(t.trim());
  return m ? ` ${m[1]}` : '';
}
