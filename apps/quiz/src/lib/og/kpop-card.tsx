// SEO-2 A7-10 and A7-18 (audit A7; owner rules: no idol photo without a verified licence, no group logo, every number from a helper): the
// share cards of kpopquiz.org, /api/og/group/{slug} (the hubs, trivia and game pages of a group) and /api/og/{slug} (a quiz page). One text
// layout, the one the group card always had: the cream ground and its pink strip, the group's initials on the group's own colours, a heading,
// an optional line, the counts a helper gives, and the site's address. It draws no picture at all: no img node, no url() background, so no
// creator cover, group logo or third-party file can reach a share image. The kpop branches of the two routes call it; the other sites draw
// the Big mark family (big-mark.ts, BRAND-OG-1).

import type { ReactElement } from 'react';

/** One count of a card: a value a helper gave and its label ("12" and "quizzes"). */
export interface KpopCardStat {
  readonly value: string;
  readonly label: string;
}

export interface KpopCardSpec {
  /** The group's initials on the group's colours (groups.display_color, groups.text_color). */
  readonly pill: { readonly text: string; readonly background: string; readonly color: string; readonly size: number };
  readonly heading: string;
  readonly headingSize: number;
  /** The grey line under the heading, or null. */
  readonly line: string | null;
  /** Only counts a helper gave; an empty list draws no row. */
  readonly stats: readonly KpopCardStat[];
  /** The site's address (siteAddress()). */
  readonly address: string;
}

const ABBREVIATIONS: Readonly<Record<string, string>> = {
  'BTS': 'BTS', 'BLACKPINK': 'BP', 'Stray Kids': 'SKZ', 'TWICE': 'TW', 'aespa': 'ae',
  'NewJeans': 'NJ', 'SEVENTEEN': 'SVT', 'EXO': 'EXO', 'i-dle': 'IDLE', '(G)I-DLE': 'IDLE', 'IVE': 'IVE',
  'LE SSERAFIM': 'LSF', 'NCT': 'NCT', 'Red Velvet': 'RV', 'ATEEZ': 'ATZ', 'ENHYPEN': 'ENH',
  'TXT': 'TXT', 'ITZY': 'ITZY', 'General K-pop': 'K',
};

/** The initials a card prints for a group (the group card's table, else the first three letters or digits). */
export function groupAbbreviation(name: string): string {
  const abbr = ABBREVIATIONS[name];
  if (abbr) return abbr;
  return name.replace(/[^a-zA-Z0-9]/g, '').slice(0, 3).toUpperCase();
}

/** A heading size that keeps a long quiz title inside three lines of the 1,040 px text box. */
export function quizHeadingSize(title: string): number {
  return title.length > 80 ? 40 : title.length > 48 ? 48 : 56;
}

/** The card's tree for ImageResponse (satori: every div with more than one child sets display flex). */
export function kpopCard(spec: KpopCardSpec): ReactElement {
  const { pill } = spec;
  return (
    <div
      style={{
        width: '100%',
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: '#FAF9F6',
        fontFamily: 'sans-serif',
      }}
    >
      {/* Top accent strip */}
      <div style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 8, backgroundColor: '#D4537E' }} />

      {/* The group's initials on its colours: text, never a logo */}
      <div
        style={{
          width: pill.size,
          height: pill.size,
          borderRadius: Math.round(pill.size * 0.19),
          backgroundColor: pill.background,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          marginBottom: 24,
          border: '1px solid #E8E6E1',
          fontSize: Math.round(pill.size * 0.28),
          fontWeight: 500,
          color: pill.color,
        }}
      >
        {pill.text}
      </div>

      <div
        style={{
          display: 'flex',
          justifyContent: 'center',
          fontSize: spec.headingSize,
          fontWeight: 700,
          color: '#2C2C2A',
          marginBottom: spec.line ? 8 : 28,
          textAlign: 'center',
          maxWidth: 1040,
          lineHeight: 1.15,
          padding: '0 40px',
        }}
      >
        {spec.heading}
      </div>

      {spec.line ? (
        <div style={{ display: 'flex', justifyContent: 'center', fontSize: 24, color: '#888780', marginBottom: 36, textAlign: 'center' }}>
          {spec.line}
        </div>
      ) : null}

      {spec.stats.length > 0 ? (
        <div style={{ display: 'flex', gap: 56 }}>
          {spec.stats.map((s) => (
            <div key={s.label} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
              <div style={{ display: 'flex', fontSize: 40, fontWeight: 700, color: '#D4537E', fontVariantNumeric: 'tabular-nums' }}>{s.value}</div>
              <div style={{ display: 'flex', fontSize: 16, color: '#B4B2A9', textTransform: 'uppercase', letterSpacing: 1 }}>{s.label}</div>
            </div>
          ))}
        </div>
      ) : null}

      {/* Watermark */}
      <div style={{ display: 'flex', position: 'absolute', bottom: 32, fontSize: 18, color: '#B4B2A9' }}>{spec.address}</div>
    </div>
  );
}
