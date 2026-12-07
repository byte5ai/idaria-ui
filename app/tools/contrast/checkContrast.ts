/**
 * Prints the visual-spec §8 contrast table for the shipped Lume tokens and
 * exits non-zero when a §8 floor (`gate`) is missed.
 *
 *   npm run check:contrast            # reads src/renderer/src/theme/lume.css
 *   npm run check:contrast -- <path>  # any lume.css-shaped file
 */
import { evaluateFloors, type FloorResult } from './floors.js';
import { loadLumeTokens } from './lumeTokens.js';

function row(r: FloorResult): string {
  const verdict = r.pass ? 'pass' : r.kind === 'gate' ? '**FAIL**' : 'below (info)';
  return `| ${r.scheme} | ${r.palette} | ${r.check} | ${r.kind} | ${r.floor} | ${r.ratio.toFixed(2)} | ${verdict} |`;
}

const results = evaluateFloors(loadLumeTokens(process.argv[2]));
const lines = [
  '| Scheme | Palette | Check | Kind | Floor | Ratio | Result |',
  '|---|---|---|---|---|---|---|',
  ...results.map(row),
];
process.stdout.write(`${lines.join('\n')}\n`);

const failed = results.filter((r) => r.kind === 'gate' && !r.pass);
if (failed.length > 0) {
  process.stderr.write(`\n${failed.length} §8 floor(s) missed.\n`);
  process.exitCode = 1;
}
