'use client';

import { useState } from 'react';

import { UxButton } from '@/components/ux-v1/button';

export interface PulseChart {
  heading: string;
  source: string;
  fileName: string;
  rows: Array<{ label: string; value: string; width: number }>;
}

const W = 1200;
const PAD = 64;
const ROW = 78;

/** Text and bars only (no cover, no photo), in the colours of the theme on screen. Drawn in the browser: no server cost. */
function drawChart(canvas: HTMLCanvasElement, chart: PulseChart, from: Element): void {
  const css = getComputedStyle(from);
  const token = (name: string): string => css.getPropertyValue(name).trim();
  const font = token('--ux-font') || 'system-ui, sans-serif';
  canvas.width = W;
  canvas.height = 220 + chart.rows.length * ROW + PAD;
  const g = canvas.getContext('2d');
  if (!g) return;
  const text = (s: string, x: number, y: number, size: number, weight: number, color: string, max: number): void => {
    g.font = `${weight} ${size}px ${font}`;
    g.fillStyle = token(color);
    g.fillText(s, x, y, max);
  };
  g.fillStyle = token('--ux-raised');
  g.fillRect(0, 0, W, canvas.height);
  text(chart.heading, PAD, 110, 40, 700, '--ux-ink', W - 2 * PAD);
  chart.rows.forEach((r, i) => {
    const y = 190 + i * ROW;
    g.textAlign = 'left';
    text(`${i + 1}. ${r.label}`, PAD, y, 28, 500, '--ux-ink', W - 2 * PAD - 170);
    g.textAlign = 'right';
    text(r.value, W - PAD, y, 28, 700, '--ux-ink', 150);
    g.fillStyle = token('--ux-pink-fill');
    g.fillRect(PAD, y + 16, (W - 2 * PAD) * r.width, 10);
  });
  g.textAlign = 'left';
  text(chart.source, PAD, canvas.height - 40, 22, 500, '--ux-muted', W - 2 * PAD);
}

export function PulseActions({ citation, chart, className }: { citation: string; chart: PulseChart | null; className?: string | undefined }): React.ReactElement {
  const [copy, setCopy] = useState<'idle' | 'done' | 'failed'>('idle');

  async function copyCitation(): Promise<void> {
    try {
      await navigator.clipboard.writeText(citation);
      setCopy('done');
    } catch {
      setCopy('failed');
    }
    window.setTimeout(() => setCopy('idle'), 1800);
  }

  function download(from: Element): void {
    if (!chart) return;
    const canvas = document.createElement('canvas');
    drawChart(canvas, chart, from);
    canvas.toBlob((blob) => {
      if (!blob) return;
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = chart.fileName;
      a.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    }, 'image/png');
  }

  return (
    <div className={className}>
      <UxButton onClick={copyCitation}>{copy === 'done' ? 'Copied' : copy === 'failed' ? 'Select the source line to copy it' : 'Copy the citation'}</UxButton>
      {chart ? <UxButton variant="ghost" onClick={(e) => download(e.currentTarget)}>Get the chart</UxButton> : null}
    </div>
  );
}
