// INSTA-1 lane C: public surface of the compose module (the client-safe parts only; kit.ts and photo.ts are server only, import them by path).
export { compose, composeCaption, composeMessage, allowedPrinted, hashtagsOf, twoLines, nLines } from './compose';
export type { Composed, ComposeMode, ComposeOptions, PostLike, SlideSpec, CaptionDraft } from './compose';
export { ComposeRefused } from './errors';
export type { ComposeCode } from './errors';
