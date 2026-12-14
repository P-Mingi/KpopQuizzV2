// UX-2 B: the script that runs before the first paint of the home (placed first in the page by app/(site)/page.tsx). It reads this device's
// storage and sets two attributes on <html>: data-kq-played (the games played today, space separated) and data-kq-hero (the first game not played, or
// "none"), so the CSS lays Today out in its final shape with no shift (spec 4.7, 4.9). The group memory (data-kq-group) is added by commit 8.
// `games` are the games this render offers, in page order. Any failure leaves the page in its first-visit state.
import { TODAY_KEYS } from './today-state';

import type { TodayGame } from './today-state';

export function todayHeadScript(games: readonly TodayGame[]): string {
  const keys = JSON.stringify(Object.fromEntries(games.map((g) => [g, TODAY_KEYS[g]])));
  return `(function(){var d=new Date().toISOString().slice(0,10),K=${keys},G=${JSON.stringify(games)},p=[],h=document.documentElement;try{var s=localStorage;p=G.filter(function(g){return s.getItem(K[g])===d})}catch(e){}`
    + `if(p.length)h.setAttribute("data-kq-played",p.join(" "));`
    + `h.setAttribute("data-kq-hero",G.filter(function(g){return p.indexOf(g)<0})[0]||"none")})()`;
}
