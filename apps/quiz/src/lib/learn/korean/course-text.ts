// The texts of /learn-hangul that the server page and the client course share. Counts and ranges come from the data.
import { LESSONS } from './lessons';
import { rangeText } from './numbers';
import { LESSON_TOTAL } from './part-steps';

export const COURSE_NAME = 'Learn Hangul';
export const COURSE_H1 = 'Learn Hangul with K-pop';
export const COURSE_ANSWER = `This free course has ${LESSON_TOTAL} short lessons. The first ${LESSONS.length} teach you to read Hangul with K-pop names: start with ${LESSONS[0]!.name}, build syllable blocks and read group names. First words and numbers follow. Mistakes come back at the end, with no timer and no account.`;
export const COURSE_DESCRIPTION = `Learn Hangul with K-pop names in free short lessons: read idol and group names in Korean, then first words and numbers from ${rangeText(1)}.`;
