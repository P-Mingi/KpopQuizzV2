// With the switch off the build must hold no course CSS and no course client code on the home, a group page or a quiz
// page. Read from the sources: no static import there, and each import() sits behind the env read as a literal (which
// next.config.ts always inlines). The build proof is docs/chantier/hangul/proof-off-build.sh.
import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';

const src = (f: string): string => readFileSync(new URL(f, import.meta.url), 'utf8');
const GUARD = "(process.env.NEXT_PUBLIC_KOREAN_COURSE === '1' || process.env.NEXT_PUBLIC_KOREAN_COURSE === 'true')";

describe('the course in a build with its switch off', () => {
  const files = ['../home/ux-v1/ux-home.tsx', '../group/ux-v1/hub.tsx', '../quiz/ux-v1/results.tsx', '../home/ux-v1/today-block.tsx', '../layout/ux-v1/ux-footer.tsx'];

  it('has no static import of a course component, its CSS or its data on those pages', () => {
    for (const f of files) expect(src(f), f).not.toMatch(/^import [^;]*(learn-korean|learn\/korean\/(?!flag'))/m);
    expect(src('../../styles/ux-v1/a0.css')).not.toContain('ux-fgrid-learn');
  });

  it('asks for a course module only behind the literal env', () => {
    for (const f of files.slice(0, 3)) {
      const text = src(f);
      expect(text, f).toContain(GUARD);
      expect(text.indexOf("import('@/components/learn-korean/"), f).toBeGreaterThan(text.indexOf(GUARD));
    }
    expect(src('../layout/ux-v1/ux-footer.tsx')).toContain(`const COURSE = ${GUARD} && KPOP;`);
    expect(src('../../../next.config.ts')).toContain("NEXT_PUBLIC_KOREAN_COURSE: process.env.NEXT_PUBLIC_KOREAN_COURSE ?? ''");
  });
});

describe('the address of the course in the route list, which browser code reaches', () => {
  const load = async (): Promise<readonly string[]> => {
    vi.resetModules();
    return (await import('@/lib/route-allowlist')).UX_V1_ROUTES;
  };
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it('is left out in a browser while the course is off, and in while it is on', async () => {
    vi.stubGlobal('window', {});
    vi.stubEnv('NEXT_PUBLIC_KOREAN_COURSE', '');
    expect(await load()).not.toContain('/learn-hangul');
    vi.stubEnv('NEXT_PUBLIC_KOREAN_COURSE', '1');
    expect(await load()).toContain('/learn-hangul');
  });

  it('stays in outside a browser, so the build guard skips the pages of a course that is off', async () => {
    vi.stubEnv('NEXT_PUBLIC_KOREAN_COURSE', '');
    expect(await load()).toContain('/learn-hangul');
  });
});
