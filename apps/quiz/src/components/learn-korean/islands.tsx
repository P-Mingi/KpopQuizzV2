'use client';

// Loaded only when the course is on: with its switch off, neither chunk is asked for.
import dynamic from 'next/dynamic';

import { isKoreanCourseOn } from '@/lib/learn/korean/flag';

const Off = (): null => null;
const ON = isKoreanCourseOn();

export const CourseResume = ON ? dynamic(() => import('./course-resume').then((m) => m.CourseResume)) : Off;
export const QuizEndQuestion: React.ComponentType<{ groupSlug: string; quizId: string }> = ON ? dynamic(() => import('./quiz-end-question').then((m) => m.QuizEndQuestion)) : Off;
