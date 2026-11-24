'use client';

// COMMUNITY-1, lane C (CMC). The community-wide ban on the community home and the space ban on a space page (request U1 #6 of lane D): lane D's SpaceBanNotice
// and CommunityBanNotice, picked with `mostRestrictive`. Nothing for a fan without a sanction, a guest or a mute (a mute is the composer's business).
import { CommunityBanNotice, SpaceBanNotice } from '../safety/sanction-banners';
import { mostRestrictive } from '../safety/sanction-model';
import { useCmViewer } from '../viewer';

export function BanNote({ spaceId, spaceLabel }: { spaceId: number | null; spaceLabel?: string }): React.ReactElement | null {
  const v = useCmViewer();
  if (v.status !== 'in') return null;
  const view = mostRestrictive(v.me.sanctions, spaceId);
  if (!view || (view.kind !== 'ban' && view.kind !== 'age_hold')) return null;
  return view.scope === 'community' || spaceId === null ? <CommunityBanNotice view={view} /> : <SpaceBanNotice view={view} {...(spaceLabel ? { spaceLabel } : {})} />;
}
