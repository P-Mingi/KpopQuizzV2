// COMMUNITY-1 lane B, GIFs (plan 17.2, S39 callout f): the provider mark in the picker footer, in every state. The mark comes from the
// provider's brand kit once K-G1 and K-G2 give it to us (the attribution page did not render when the plan was written); until then
// the footer is the provider's name in text and the fixture provider says so. Never a provider URL.

import type { GifProvider } from '@/lib/community/types';

const NAME: Record<GifProvider, string> = { klipy: 'KLIPY', fixture: 'Fixture GIFs' };

export function GifAttribution({ provider }: { provider: GifProvider }): React.ReactElement {
  return (
    <p className="cmg-attr" data-provider={provider}>
      <span className="cmg-attr-mark" aria-hidden="true" />
      <span>Powered by {NAME[provider]}</span>
    </p>
  );
}
