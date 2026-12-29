// The texts of /learn-hangul that the server page and the client course share. Counts and ranges come from the data.
import { LESSONS } from './lessons';
import { rangeText } from './numbers';

export const COURSE_NAME = 'Learn Hangul';
export const COURSE_H1 = 'Learn Hangul with K-pop';
export const COURSE_ANSWER = `This free course teaches you to read Hangul with K-pop names in ${LESSONS.length} short lessons. Start with ${LESSONS[0]!.name}, build syllable blocks, then read group names, first words and numbers. Mistakes come back at the end, and there is no timer and no account.`;
export const COURSE_DESCRIPTION = `Learn Hangul with K-pop names in free short lessons: read idol and group names in Korean, then first words and numbers from ${rangeText(1)}.`;
