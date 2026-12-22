// SOCIAL-1: what a social post may link to (kq-guardian S1d FAIL, kq-seo-lead condition 4: only indexable targets). Pure, safe in the browser.
// A Pin links only to a fan quiz page /q/<slug>: the feed then checks that the quiz is published and not under the UGC quality floor, the
// same two rules as the page's own robots (app/(site)/q/[slug]/page.tsx). Instagram and Reddit links may also point to other pages, but
// never to a path robots.txt disallows or a signed-in page that is noindex by design.
export const QUIZ_PATH = /^\/q\/([a-z0-9]+(?:-[a-z0-9]+)*)$/;

/** Prefixes that are never a social link target: robots.txt Disallow (app/robots.ts) and the account pages that carry noindex. */
export const NOT_LINKABLE = ['/api', '/auth', '/admin', '/settings', '/onboarding', '/login', '/signup', '/me', '/notifications', '/banned', '/profile', '/create', '/search', '/embed', '/feeds', '/sitemaps', '/build'] as const;

/** The slug of a /q/<slug> path, else null. */
export const quizSlugOfPath = (pathname: string): string | null => QUIZ_PATH.exec(pathname)?.[1] ?? null;

/** True when no refused prefix owns the path (the prefix itself, or the prefix followed by a slash). */
export const linkablePath = (pathname: string): boolean =>
  !NOT_LINKABLE.some((p) => pathname === p || pathname.startsWith(`${p}/`));
