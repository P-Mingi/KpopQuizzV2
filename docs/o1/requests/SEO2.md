# Requests of SEO2 (agent 2 of SEO-2A)

## T-04 part 2: warm the cache after each production deploy (not a path of SEO2)
The audit A2 asks for a step in `.github/workflows/indexnow.yml` that requests the home, the hubs, then the top `/q/` URLs after a deploy, at most 2 per second.
`.github/workflows/**` is not in the globs of SEO2. ORCH or the owner decides whether to add it. The code part of T-04 (`prefetch={false}` on the quiz cards and rows) is done.
