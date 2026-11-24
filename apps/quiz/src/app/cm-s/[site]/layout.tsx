// COMMUNITY-1, lane C (CMC). The community pages of the anime and hub builds live here (app/cm-s/[site]/community), in a folder no URL reaches:
// with NET_COMMUNITY off the files of app/sites/[site] are today's. next.config.ts (beforeFiles, only with NET_COMMUNITY on) rewrites /community/** to
// /cm-s/<site>/community/**; a direct /cm-s/... request is the unknown-URL answer of the build (routing.ts middlewareStep: not-found). The shell is the layout of
// app/sites/[site] itself, not a copy.
export { default, dynamicParams, generateStaticParams, metadata } from '../../sites/[site]/layout';
