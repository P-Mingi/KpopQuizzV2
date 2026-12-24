// CM-4: /community of kpopquiz.org, the Spaces screen (prototype V2, variant A). Server component, ISR (revalidate = 30 on the route): the public
// parts only. The viewer island adds the joined spaces, the unread dot, the last messages and the bell. A failed read says so, never "empty".

import { UxPage } from '@/components/ux-v1/page';
import { LoadError } from '../ui';
import { CmViewerProvider } from '../viewer';
import { SPACES_ERROR } from '../copy';
import { dayOneOf, hotPosts, lastLineOfPost, orderSpaces, stampDate } from '@/lib/community/spaces-hub';
import { readBoard, readSpaces } from '@/lib/community/server/reads';
import { spaceLabel } from '@/lib/community/space-label';
import { P8ViewerProvider } from '@/components/community/ux-v1/viewer';

import { HubIsland } from '../spaces/hub-island';

import type { CmBoardPage } from '@/lib/community/contract.types';
import type { HubSpace } from '../spaces/hub-island';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'] as const;

function openedLabel(iso: string | null, nowMs: number): string | null {
  if (!iso) return null;
  const d = new Date(iso); const n = new Date(nowMs);
  if (d.getUTCFullYear() === n.getUTCFullYear() && d.getUTCMonth() === n.getUTCMonth() && d.getUTCDate() === n.getUTCDate()) return 'Opened today';
  return `Opened ${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`;
}

export async function SpacesHubPage(): Promise<React.ReactElement> {
  const nowMs = Date.now();
  const spaces = await readSpaces('kpop');
  if (spaces === null) {
    return <UxPage width="wide" className="p8-page cm-page"><h1 className="cm-h1">Community</h1><LoadError message={SPACES_ERROR} href="/community" /></UxPage>;
  }
  const open = orderSpaces(spaces.filter((s) => s.status === 'open' || s.status === 'resting'));
  const boards: Array<CmBoardPage | null> = await Promise.all(open.map((s) => readBoard({ space: s.id, sort: 'new', window: 'week', flair: null, q: null, cursor: null })));

  const rows: HubSpace[] = open.map((s, i) => {
    const b = boards[i] ?? null;
    const newest = b?.posts.filter((p) => p.status === 'visible' && !p.held_for_viewer).sort((x, y) => Date.parse(y.created_at) - Date.parse(x.created_at))[0] ?? null;
    return {
      id: s.id, slug: s.slug, name: s.name, label: spaceLabel(s), kind: s.kind, access: s.access, tagline: s.tagline,
      chat_channel_id: s.chat_channel_id, last_message_at: s.last_message_at, talking: s.recent_writers_10m ?? 0,
      board: { line: newest ? lastLineOfPost(newest) : null, at: newest?.created_at ?? null, failed: b === null },
    };
  });
  const hot = hotPosts(open.map((s, i) => ({ space: s, posts: boards[i]?.posts ?? [] })), nowMs);
  const dayOne = dayOneOf(open, nowMs);
  const lounge = open.find((s) => s.slug === 'lounge');

  return (
    <UxPage width="wide" className="p8-page cm-page">
      <P8ViewerProvider>
        <CmViewerProvider>
          <HubIsland
            spaces={rows} pulse={null} hot={hot} hotFailed={open.length > 0 && boards.every((b) => b === null)} nowMs={nowMs} dateLabel={stampDate(nowMs)}
            dayOne={{ on: dayOne.on, openedLabel: openedLabel(lounge?.opened_at ?? null, nowMs) }}
          />
        </CmViewerProvider>
      </P8ViewerProvider>
    </UxPage>
  );
}
