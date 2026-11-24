'use client';

// S40 staff part: the confirm sheet "Block this GIF everywhere?" (texts gif.block.*), rule and reason, modApi.blockGif, and the toast.
// Not shown to a moderator on probation (the menu does not offer it). Lane D (CMD), U2.

import { useId, useState } from 'react';

import { UxButton } from '@/components/ux-v1/button';
import { GIF_BLOCK_TEXT, GIF_RULE_ORDER, gifBlockDone, validateGifBlock } from '@/lib/community/action-sheet';
import { errorText } from '@/lib/community/mod-errors';
import { ruleText } from '@/lib/community/rules-text';
import { SIZES } from '@/lib/community/types';

import { ModGifChip } from './mod-gif-chip';
import { CARD, cx, defaultApi, FIELD, Live, MUTED, ToggleChip } from './mod-ui';

import type { GifStored } from '@/lib/community/contract.types';
import type { RuleCode } from '@/lib/community/types';
import type { ModApi } from './mod-ui';

export interface BlockGifSheetProps {
  /** The GIF as the message carries it (a ref: provider, id, alt). */
  gif: Extract<GifStored, { w: number }>;
  spaceRules: readonly string[];
  reportId?: number | null;
  api?: Pick<ModApi, 'blockGif'>;
  /** Board state: the reason the sheet opens with. */
  reason?: string;
  rule?: RuleCode | null;
  onClose: () => void;
  /** The toast text, "GIF blocked. Removed from 4 places." */
  onDone?: (message: string) => void;
}

export function BlockGifSheet({ gif, spaceRules, reportId = null, api = defaultApi, reason: r0 = '', rule: rule0 = null, onClose, onDone }: BlockGifSheetProps): React.ReactElement {
  const [rule, setRule] = useState<RuleCode | null>(rule0);
  const [reason, setReason] = useState(r0);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const id = useId();
  const issues = validateGifBlock({ rule, reason }, spaceRules);
  const rules: RuleCode[] = [...GIF_RULE_ORDER, ...(['S1', 'S2', 'S3'] as const).filter((_, i) => i < spaceRules.length)];

  const confirm = async (): Promise<void> => {
    if (issues.length || busy) return;
    setBusy(true);
    setErr(null);
    const res = await api.blockGif({ provider: gif.p, id: gif.id, rule: rule!, reason: reason.trim(), ...(reportId ? { report: reportId } : {}) });
    setBusy(false);
    if (!res.ok) { setErr(errorText(res.error)); return; }
    onDone?.(gifBlockDone(res.data.places));
  };

  return (
    <section role="alertdialog" aria-labelledby={`${id}-t`} aria-describedby={`${id}-b`} className={cx(CARD, 'grid max-w-md gap-4 p-5')} data-testid="block-gif-sheet">
      <h2 id={`${id}-t`} className="text-[18px] font-semibold">{GIF_BLOCK_TEXT.title}</h2>
      <p id={`${id}-b`} className="text-[14px]">{GIF_BLOCK_TEXT.body}</p>
      <ModGifChip gif={gif} compact />
      <fieldset className="grid gap-2 border-0 p-0">
        <legend className="mb-1 text-[13px] font-semibold uppercase tracking-wide text-[var(--ux-muted)]">Rule</legend>
        <div className="flex flex-wrap gap-2">
          {rules.map((c) => (
            <ToggleChip key={c} on={rule === c} onClick={() => setRule(c)} why={c.startsWith('S') ? spaceRules[Number(c.slice(1)) - 1] : undefined}>
              {c.startsWith('S') ? c : `${c} ${ruleText(c)?.title.replace(/\.$/, '') ?? ''}`}
            </ToggleChip>
          ))}
        </div>
      </fieldset>
      <div className="grid gap-1">
        <label htmlFor={`${id}-r`} className="text-[13px] font-semibold uppercase tracking-wide text-[var(--ux-muted)]">Reason shown to the fan</label>
        <textarea id={`${id}-r`} rows={3} maxLength={SIZES.reason} className={FIELD} value={reason} onChange={(e) => setReason(e.target.value)} />
        <span className={cx('text-right text-[13px]', MUTED)}>{reason.length} / {SIZES.reason}</span>
      </div>
      {err ? <Live role="alert" className="text-[var(--ux-no)]">{err}</Live> : null}
      <div className="flex justify-end gap-2">
        <UxButton variant="ghost" onClick={onClose}>{GIF_BLOCK_TEXT.cancel}</UxButton>
        <UxButton variant="primary" onClick={() => void confirm()} disabled={issues.length > 0 || busy}>{GIF_BLOCK_TEXT.confirm}</UxButton>
      </div>
    </section>
  );
}
