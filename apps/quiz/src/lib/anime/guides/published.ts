// ADSENSE-2 lot C: the one publication day of the 20 series guides. The guide hubs print it, their JSON-LD gives it as
// datePublished and dateModified, and the sitemap reads it.
//
// MERGE-DAY: set this to the real day the guides go live (YYYY-MM-DD, Europe/Paris), in the last commit before the merge.
// Never a future day (guides.test.ts fails on one) and never an earlier day than the real one. After the go-live it never changes.
export const GUIDES_PUBLISHED_DATE = '2026-12-30';
