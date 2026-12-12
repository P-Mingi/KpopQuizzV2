// INSTA-1 lane C: why a post cannot be drawn, in a code the panel turns into one French sentence.
export type ComposeCode =
  | 'payload_mismatch'
  | 'template_unavailable'
  | 'options_count'
  | 'hint_missing'
  | 'idol_age_unknown'
  | 'image_missing'
  | 'asset_unverified'
  | 'rights'
  | 'overlay_not_allowed'
  | 'empty_text'
  | 'too_many_slides';

export class ComposeRefused extends Error {
  readonly code: ComposeCode;
  constructor(code: ComposeCode, message: string) {
    super(message);
    this.name = 'ComposeRefused';
    this.code = code;
  }
}
