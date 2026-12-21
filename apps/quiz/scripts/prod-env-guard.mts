// CHANTIER-1 lot T1: fails a PRODUCTION build on Vercel when a variable its site cannot live without is missing or wrong
// (src/lib/site/prod-env-guard.ts has the list, the reasons and the lines printed here). Anywhere else (preview, local, CI) it
// checks nothing. Names only: no value is ever printed.
//   tsx scripts/prod-env-guard.mts   (run by "npm run build", before next build)
import { prodEnvGuardReport } from '../src/lib/site/prod-env-guard';

const report = prodEnvGuardReport(process.env, new Date().toISOString().slice(0, 10));
for (const line of report.lines) console[line.level](line.text);
process.exit(report.exit);
