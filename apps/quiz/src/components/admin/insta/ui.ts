// INSTA-1 lane C: the few class strings every panel component shares (Tailwind tokens of the site: bg-surface, text-primary, border-default, bg-btn).
// Targets of at least 44 px for the controls, a visible focus ring, no colour as the only signal.
const FOCUS = 'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--text-primary)]';
export const BTN = `inline-flex min-h-[44px] items-center justify-center rounded-lg border border-default bg-surface px-4 text-sm font-semibold text-primary hover:bg-elevated disabled:opacity-60 ${FOCUS}`;
export const BTN_PRIMARY = `inline-flex min-h-[44px] items-center justify-center rounded-lg bg-btn px-4 text-sm font-semibold text-white hover:bg-btn-hover disabled:opacity-60 ${FOCUS}`;
export const BTN_DANGER = `inline-flex min-h-[44px] items-center justify-center rounded-lg border-2 border-[#9b1c1c] bg-surface px-4 text-sm font-semibold text-[#9b1c1c] hover:bg-elevated disabled:opacity-60 ${FOCUS}`;
export const INPUT = `min-h-[44px] w-full rounded-lg border border-default bg-surface px-3 py-2 text-sm text-primary ${FOCUS}`;
export const LABEL = 'flex flex-col gap-1 text-sm font-medium text-primary';
export const HINT = 'text-xs text-secondary';
export const PANEL = 'rounded-xl border border-default bg-surface p-4';
export const H2 = 'mb-3 text-lg font-bold text-primary';
export const CHIP = 'inline-flex items-center rounded-full border border-default bg-elevated px-2 py-0.5 text-xs font-semibold text-primary';
export const NOTE_OK = 'rounded-lg border border-default bg-elevated p-3 text-sm text-primary';
export const NOTE_WARN = 'rounded-lg border-2 border-[#8a5a00] bg-[#fff4d6] p-3 text-sm font-medium text-[#4a3000]';
export const NOTE_ALERT = 'rounded-lg border-2 border-[#9b1c1c] bg-[#fde8e8] p-3 text-sm font-medium text-[#5c0f0f]';
