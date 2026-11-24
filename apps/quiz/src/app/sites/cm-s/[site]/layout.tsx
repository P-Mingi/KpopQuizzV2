// COMMUNITY-1, lane C (CMC). The community pages of the anime and hub builds live here (app/sites/cm-s/[site]/community), in a folder no URL reaches:
// with NET_COMMUNITY off the files of app/sites/[site] are today's. next.config.ts (beforeFiles, only with NET_COMMUNITY on) rewrites /community/** to
// /sites/cm-s/<site>/community/**; a direct /sites/... request becomes /sites/<site>/sites/..., which no page matches (404). The shell is the layout of
// app/sites/[site] itself, not a copy.
export { default, dynamicParams, generateStaticParams, metadata } from '../../[site]/layout';
