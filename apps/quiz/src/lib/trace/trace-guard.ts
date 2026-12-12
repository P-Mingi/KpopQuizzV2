// HOTFIX-1: what scripts/trace-guard.mts reads in the output of next build (the .nft.json of each server entry lists the files its function ships).
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';

export interface TraceProblem { readonly entry: string; readonly files: string[]; readonly total: number }

function traceFiles(dir: string): string[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir, { withFileTypes: true }).flatMap((f) => {
    const p = path.join(dir, f.name);
    if (f.isDirectory()) return traceFiles(p);
    return f.name.endsWith('.nft.json') ? [p] : [];
  });
}

const isModule = (file: string): boolean => {
  try { return (JSON.parse(readFileSync(file, 'utf8')) as { type?: string }).type === 'module'; } catch { return false; }
};

/** The entries of <dist>/server that trace a package.json of type "module" above <dist>, or the project's next.config (the sign of a whole-project trace). */
export function traceProblems(dist: string): { entries: number; problems: TraceProblem[] } {
  const bad = new Set<string>();
  const app = path.dirname(dist);
  for (const ext of ['js', 'mjs', 'ts', 'mts']) bad.add(path.join(app, `next.config.${ext}`));
  for (let d = app; ; d = path.dirname(d)) {
    if (isModule(path.join(d, 'package.json'))) bad.add(path.join(d, 'package.json'));
    if (path.dirname(d) === d) break;
  }
  const all = traceFiles(path.join(dist, 'server'));
  const problems = all.flatMap((file) => {
    const { files } = JSON.parse(readFileSync(file, 'utf8')) as { files: string[] };
    const hit = files.map((f) => path.resolve(path.dirname(file), f)).filter((f) => bad.has(f));
    return hit.length > 0 ? [{ entry: path.relative(dist, file).replace(/\.nft\.json$/, ''), files: hit.map((f) => path.relative(app, f)).sort(), total: files.length }] : [];
  });
  return { entries: all.length, problems };
}
