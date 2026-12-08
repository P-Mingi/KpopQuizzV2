// SEO-2 T-09: does this browser hold a Supabase sign-in cookie? Same test as lib/auth/use-me.ts (hasAuthCookie): the cookie `sb-<ref>-auth-token`.
// A null cookie string (no document, a privacy mode that throws) cannot tell, so it answers true: the request is made, as before.
export function hasAuthCookie(cookie: string | null): boolean {
  if (cookie === null) return true;
  return /(?:^|;\s*)sb-[a-z0-9-]+-auth-token/i.test(cookie);
}
