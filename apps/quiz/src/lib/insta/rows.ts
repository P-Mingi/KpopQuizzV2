// INSTA-1: the row types of the tables of docs/pending-migrations/insta/001-insta-core.sql (snake_case, as PostgREST returns them).
import type { AutoTypes, InstaCaps, Lane, LogKind, LogOutcome, PostFormat, PostPayload, PostStatus, PostType, PublishMode, QuizColor } from './contract';

export interface InstaPostRow {
  id: number;
  site_id: 'kpop';
  dedupe_key: string;
  post_type: PostType;
  format: PostFormat;
  lane: Lane;
  status: PostStatus;
  template: string | null;
  color: QuizColor | null;
  payload: PostPayload | Record<string, never>;
  numbers: Record<string, unknown>;
  caption: string;
  hashtags: string[];
  media: Array<{ path: string; sha256?: string; width?: number; height?: number; kind?: string }>;
  media_ready: boolean;
  publish_mode: PublishMode;
  asset_id: number | null;
  idea_id: number | null;
  slot_id: number | null;
  scheduled_at: string | null;
  rights: Record<string, unknown>;
  options: Record<string, unknown>;
  approved_by: string | null;
  approved_at: string | null;
  rejected_reason: string | null;
  claim_token: string | null;
  claimed_at: string | null;
  attempts: number;
  next_attempt_at: string | null;
  last_error: string | null;
  ig_container_id: string | null;
  ig_child_ids: string[];
  ig_media_id: string | null;
  ig_permalink: string | null;
  published_via: 'api' | 'hand' | null;
  published_at: string | null;
  insights: Record<string, unknown>;
  insights_at: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

/** What a draft needs to be created. Everything else takes its SQL default. */
export type NewPost = Pick<InstaPostRow, 'dedupe_key' | 'post_type' | 'format'> &
  Partial<Pick<InstaPostRow, 'template' | 'color' | 'payload' | 'numbers' | 'caption' | 'hashtags' | 'publish_mode' | 'asset_id' | 'idea_id' | 'slot_id' | 'scheduled_at' | 'created_by' | 'status'>>;

export interface InstaSlotRow {
  id: number;
  weekday: number;
  time_utc: string;
  lane: Lane;
  post_type: PostType | null;
  label: string | null;
  enabled: boolean;
}

export interface InstaAssetRow {
  id: number;
  kind: 'owner_upload' | 'commons';
  file_path: string;
  author: string | null;
  licence: 'cc0' | 'public_domain' | 'cc_by' | 'cc_by_sa' | 'owner' | null;
  source_url: string | null;
  commons_title: string | null;
  subject_adult: boolean;
  width: number | null;
  height: number | null;
  sha256: string | null;
  verified: boolean;
  verified_by: string | null;
  verified_at: string | null;
  created_by: string | null;
  created_at: string;
}

export interface InstaIdeaRow {
  id: number;
  source: 'yg_life_rss' | 'hello82_atom' | 'gdelt';
  source_title: string;
  source_url: string;
  source_date: string | null;
  status: 'new' | 'accepted' | 'dismissed';
  post_id: number | null;
  created_at: string;
}

export interface InstaLogRow {
  id: number;
  at: string;
  run_id: string;
  kind: LogKind;
  post_id: number | null;
  outcome: LogOutcome;
  detail: Record<string, unknown>;
  cost_usd: number | null;
}

export interface InstaSettingsRow {
  id: 1;
  paused: boolean;
  paused_reason: string | null;
  dry_run: boolean;
  caps: InstaCaps;
  auto_types: AutoTypes;
  auto_from: string | null;
  birthday_template: 'bday-1' | 'bday-2' | 'bday-3' | 'bday-4' | 'bday-5';
  account: Record<string, unknown>;
  quota: Record<string, unknown>;
  token_set_on: string | null;
  token_ok: boolean | null;
  token_checked_at: string | null;
  updated_at: string;
  updated_by: string | null;
}

/** idol_birth_facts: closed table. Nothing outside lib/insta/birthdays and the admin birthdays panel reads it. */
export interface IdolBirthFactRow {
  idol_id: number;
  wikidata_qid: string;
  musicbrainz_mbid: string | null;
  wikidata_birth_date: string | null;
  wikidata_precision: 9 | 10 | 11 | null;
  musicbrainz_birth_date: string | null;
  musicbrainz_precision: 9 | 10 | 11 | null;
  birth_date: string | null;
  resolution: 'sources' | 'owner';
  resolved_by: string | null;
  resolved_at: string | null;
  status: 'verified' | 'review';
  deceased: boolean;
  controversy: boolean;
  needs_review: boolean;
  review_reason: string | null;
  minor_at_check: boolean;
  checked_at: string | null;
  wikidata_checked_at: string | null;
  musicbrainz_checked_at: string | null;
}
