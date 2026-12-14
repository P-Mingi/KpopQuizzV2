// UX-2 B: the script that runs before the first paint of the home (placed first in the page by app/(site)/page.tsx). It reads this device's
// storage and sets two attributes on <html>: data-kq-played (the games played today, space separated) and data-kq-hero (the first game not played, or
// "none"), so the CSS lays Today out in its final shape with no shift (spec 4.7, 4.9). data-kq-cont is set when a run is saved on this device (ux:continue:v1, same rules as readContinueRuns: under 14 days old, started and not finished), for the room of the Continue playing row. data-kq-group is the slug of the remembered group (kq_home_group, lib/home/group-memory.ts), for the saved ring and the room of the group corner.
// `games` are the games this render offers, in page order. Any failure leaves the page in its first-visit state.
import { SAVED_RING_CSS, SAVED_STYLE_ID } from '@/lib/home/group-memory';

import { TODAY_KEYS } from './today-state';

import type { TodayGame } from './today-state';

export function todayHeadScript(games: readonly TodayGame[]): string {
  const keys = JSON.stringify(Object.fromEntries(games.map((g) => [g, TODAY_KEYS[g]])));
  return `(function(){var d=new Date().toISOString().slice(0,10),K=${keys},G=${JSON.stringify(games)},p=[],h=document.documentElement;try{var s=localStorage;p=G.filter(function(g){return s.getItem(K[g])===d});var m=JSON.parse(s.getItem("kq_home_group")||"null");if(m&&m.v===1&&/^[a-z0-9][a-z0-9-]{0,80}$/.test(m.slug)){h.setAttribute("data-kq-group",m.slug);var st=document.createElement("style");st.id=${JSON.stringify(SAVED_STYLE_ID)};st.textContent=${JSON.stringify(SAVED_RING_CSS)}.split("%s").join(m.slug);document.head.appendChild(st)}var c=JSON.parse(s.getItem("ux:continue:v1")||"[]"),n=Date.now();if(Array.isArray(c)&&c.some(function(e){return e&&e.slug&&typeof e.quizId==="string"&&typeof e.savedAt==="number"&&n-e.savedAt<1209600000&&e.run&&Array.isArray(e.run.questions)&&e.total>0&&e.answered>0&&e.answered<e.total}))h.setAttribute("data-kq-cont","1")}catch(e){}`
    + `if(p.length)h.setAttribute("data-kq-played",p.join(" "));`
    + `h.setAttribute("data-kq-hero",G.filter(function(g){return p.indexOf(g)<0})[0]||"none")})()`;
}
