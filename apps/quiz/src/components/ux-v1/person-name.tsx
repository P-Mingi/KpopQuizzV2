import { IntentLink } from '@/components/ux-v1/intent-link';

import { isValidNameAccent, isValidNameFont, NAME_FONTS } from '@/lib/passport-flair';
import { isUxV12 } from '@/lib/ux-v12';

import { Icon } from './icon';
import { TeamTag } from './team';

import type { PickIcon } from '@/lib/site/types';

/** Identity flair as stored on profiles (DESIGN-SPEC 17.8). Pass the raw columns;
 *  unknown keys fall back to default (validated against lib/passport-flair.ts). */
export interface PersonFlair {
  /** Display name or username, exactly as the surface shows it today. */
  name: string;
  /** profiles.name_accent: default | pink | purple | blue | teal | amber | coral. */
  accent?: string | null | undefined;
  /** profiles.name_font: default | serif | mono. */
  font?: string | null | undefined;
  /** profiles.bias: free text, max 40. */
  bias?: string | null | undefined;
}

/** The accent class (ux-acc-<key>) or null for default. The colours are the
 *  passport-flair presets clamped to AA on every v11 ground, per theme (a0.css
 *  --ux-acc-*: 16.9 "contrast AA on every text pair in both themes"). */
function accentClass(accent: string | null | undefined): string | null {
  if (!accent || accent === 'default' || !isValidNameAccent(accent)) return null; // inherits ink
  return `ux-acc-${accent}`;
}

function fontFamily(font: string | null | undefined): string | undefined {
  if (!font || font === 'default' || !isValidNameFont(font)) return undefined;
  return NAME_FONTS[font]?.family;
}

/** Bias tag chip (17.8): heart + text, outlined in the accent colour (muted when
 *  the accent is default). Renders nothing for an empty bias. */
export function BiasTag({ bias, accent, tagIcon = 'heart' }: { bias?: string | null | undefined; accent?: string | null | undefined; tagIcon?: PickIcon | undefined }): React.ReactElement | null {
  const text = (bias ?? '').trim().slice(0, 40);
  if (!text) return null;
  return (
    <span className={`ux-bias ${accentClass(accent) ?? 'ux-acc-none'}`}>
      <Icon name={tagIcon} />{text}
    </span>
  );
}

interface PersonNameProps extends PersonFlair {
  /** Profile link (/u/{username}); plain text when absent. */
  href?: string | undefined;
  /** Hide the bias chip (tight rows). Default shown. */
  showBias?: boolean | undefined;
  className?: string | undefined;
  /** v12 editorial account (SYSTEM.md 5.6): the Team pill after the name, and none
   *  of a fan's flair (no accent, no name font, no bias tag). Ignored unless the v12
   *  flag is on. */
  isTeam?: boolean | undefined;
  /** The icon of the pick tag: 'heart' by default (kpop), 'star' for the oshi of a world site (contract PersonNameTagProps). */
  tagIcon?: PickIcon | undefined;
}

/**
 * A person's name with their identity flair, everywhere a person is named (posts,
 * comments, hall of fame, happening now, leaderboard, passport): accent colour +
 * font from profiles.name_accent / name_font (lib/passport-flair.ts), followed by
 * the BiasTag. Server-safe. Private data never reaches here: pass only what
 * /u/[username] already shows.
 */
export function PersonName({ name, accent, font, bias, href, showBias = true, className, isTeam, tagIcon }: PersonNameProps): React.ReactElement {
  if (isTeam && isUxV12()) {
    const teamCls = ['ux-who', className ?? ''].filter(Boolean).join(' ');
    return (
      <>
        {href ? <IntentLink href={href} className={teamCls}>{name}</IntentLink> : <b className={teamCls}>{name}</b>}
        <TeamTag />
      </>
    );
  }
  const f = fontFamily(font);
  const style = f ? { fontFamily: f } : undefined;
  const cls = ['ux-who', accentClass(accent) ?? '', className ?? ''].filter(Boolean).join(' ');
  return (
    <>
      {href
        ? <IntentLink href={href} className={cls} style={style}>{name}</IntentLink>
        : <b className={cls} style={style}>{name}</b>}
      {showBias ? <BiasTag bias={bias} accent={accent} {...(tagIcon ? { tagIcon } : {})} /> : null}
    </>
  );
}
