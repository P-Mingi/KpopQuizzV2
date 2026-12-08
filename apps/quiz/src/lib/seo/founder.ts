// Who runs kpopquiz.org and Bunnyverse, as the visible About pages say it (SEO Mission 1, owner 2026-10-14; rulebook section 12). Its own file so that lib/site/jsonld.ts (the hub Organization) and
// lib/seo/org.ts (the kpopquiz.org one, which imports jsonld.ts) can both read it with no import cycle (SEO-2 S6). No import here.

/** The origin of kpopquiz.org. lib/seo/org.ts exports it as SITE_URL. */
// site-scope: the kpopquiz.org origin by design, read by both Organizations (registry.test.ts pins org.ts to the same literal, SEO-2 S6).
export const KPOPQUIZ_ORIGIN = 'https://kpopquiz.org';

export const FOUNDER = {
  name: 'Louis',
  // site-scope: the founder's public role names the site, as the About pages say it (SEO-2 S6).
  role: 'Founder of kpopquiz.org',
  url: `${KPOPQUIZ_ORIGIN}/about`,
} as const;

/** The one stable @id of the founder: every Organization, article and data page that names him points at this node (SEO-2 S6). */
export const FOUNDER_ID = `${KPOPQUIZ_ORIGIN}/about#founder`;

/** The founder as a Person node, the same inline object everywhere (a reader of one block alone still sees who he is). */
export function founderPerson(): Record<string, unknown> {
  return { '@type': 'Person', '@id': FOUNDER_ID, name: FOUNDER.name, jobTitle: FOUNDER.role, url: FOUNDER.url };
}
