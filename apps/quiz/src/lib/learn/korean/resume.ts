// The line of Continue playing: the next lesson of someone who finished at least one.
import { LESSONS } from './lessons';
import { NUMBER_LESSONS } from './numbers';
import { knownDone, lessonHash, type LessonId } from './part-steps';
import { WORD_LESSONS } from './words';

export function resumeLine(done: readonly string[]): { text: string; href: string } | null {
  const known = knownDone(done);
  if (!known.length) return null;
  const todo = (part: 'l' | 'w' | 'n', length: number): number => Array.from({ length }, (_, i) => i).findIndex((i) => !known.includes(`${part}${i}`));
  const at = (id: LessonId, text: string): { text: string; href: string } => ({ text, href: `/learn-hangul${lessonHash(id)}` });
  const l = todo('l', LESSONS.length);
  if (l >= 0) return at(`l${l}`, `Lesson ${l + 1} of ${LESSONS.length}: read "${LESSONS[l]!.name}"`);
  const w = todo('w', WORD_LESSONS.length);
  if (w >= 0) return at(`w${w}`, `Words, lesson ${w + 1} of ${WORD_LESSONS.length}`);
  const n = todo('n', NUMBER_LESSONS.length);
  return n >= 0 ? at(`n${n}`, `Numbers, lesson ${n + 1} of ${NUMBER_LESSONS.length}`) : null;
}
