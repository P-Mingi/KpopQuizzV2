'use client';

import dynamic from 'next/dynamic';

// The only P3 client code in the eager bundles of /groups and /<slug>-quiz: a few
// bytes of loaders. The islands are separate chunks, server-rendered and preloaded
// only where they render (flag on), so the flag-off pages never download them
// (A0's UxShellLoader pattern, also used by P6).

export const GroupsBrowserLoader = dynamic(() => import('./groups-browser').then((m) => m.GroupsBrowser));
// UX-1 T5: kpopquiz.org's /groups body ("Find a group", the generation chips).
export const GroupsFinderLoader = dynamic(() => import('./groups-finder').then((m) => m.GroupsFinder));
export const HubQuizzesLoader = dynamic(() => import('./hub-quizzes').then((m) => m.HubQuizzes));
export const HubNotifyLoader = dynamic(() => import('./hub-notify').then((m) => m.HubNotify));
// V12 (G8): the Fans picked section, rendered only when isUxV12() and the group is ranked.
export const HubFansPickedLoader = dynamic(() => import('./hub-fans-picked').then((m) => m.HubFansPicked));
