'use client';

// Still a client module (it has no hook any more) so the Flight data of every page that draws it keeps its shape: ["$L", "GroupLogo", props].

interface GroupLogoProps {
  groupName: string;
  displayColor: string;
  textColor: string;
  size?: number;
}

const ABBREVIATIONS: Record<string, string> = {
  'BTS': 'BTS',
  'BLACKPINK': 'BP',
  'Stray Kids': 'SKZ',
  'TWICE': 'TW',
  'aespa': 'ae',
  'NewJeans': 'NJ',
  'SEVENTEEN': 'SVT',
  'EXO': 'EXO',
  // KQ-FIX-1 P3: the group is i-dle now (lib/groups/renamed.ts); the old name stays until the table is renamed.
  'i-dle': 'IDLE',
  '(G)I-DLE': 'IDLE',
  'IVE': 'IVE',
  'LE SSERAFIM': 'LSF',
  'NCT': 'NCT',
  'Red Velvet': 'RV',
  'ATEEZ': 'ATZ',
  'ENHYPEN': 'ENH',
  'TXT': 'TXT',
  'ITZY': 'ITZY',
  'NMIXX': 'NMX',
  'STAYC': 'STC',
  'MONSTA X': 'MX',
  'GOT7': 'GOT7',
  'MAMAMOO': 'MMM',
  'SHINee': 'SHN',
  'TREASURE': 'TRSR',
  'General K-pop': 'K',
};

function getAbbreviation(name: string): string {
  const abbr = ABBREVIATIONS[name];
  if (abbr) return abbr;
  return name.replace(/[^a-zA-Z0-9]/g, '').slice(0, 3).toUpperCase();
}

/**
 * The tile of a group: its initials on its colour. SEO-2 A7-18 and P1-G3 (owner rule: no group, game or label logo; rulebook 6.6): the tile
 * never draws groups.logo_url (a group logo, or a picture on another host, with no recorded licence) and no longer draws the hand-made
 * BLACKPINK wordmark, so every page that shows it (the trivia pages, /trivia, /groups, the embed player and the legacy cards) shows the
 * initials only. No image, no network request, the same box at every size.
 */
export function GroupLogo({ groupName, displayColor, textColor, size = 52 }: GroupLogoProps): React.ReactElement {
  const radius = Math.round(size * 0.19);
  return (
    <div
      className="flex items-center justify-center flex-shrink-0 border border-default"
      style={{
        width: size,
        height: size,
        borderRadius: radius,
        backgroundColor: displayColor,
      }}
    >
      <span
        className="font-medium"
        style={{
          fontSize: Math.round(size * 0.28),
          color: textColor,
          letterSpacing: '0.02em',
        }}
      >
        {getAbbreviation(groupName)}
      </span>
    </div>
  );
}
