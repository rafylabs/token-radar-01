import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildRadar, makeDataScript } from './lib/model.ts';
import { buildDossier } from './vendor/makefun-board.ts';

const root = dirname(fileURLToPath(import.meta.url));

function option(name: string, fallback: string): string {
  const prefix = `--${name}=`;
  const joined = process.argv.find((arg) => arg.startsWith(prefix));
  if (joined !== undefined) return joined.slice(prefix.length);
  const at = process.argv.indexOf(`--${name}`);
  return at >= 0 && process.argv[at + 1] ? process.argv[at + 1]! : fallback;
}

const inputArg = option('input', '/input');
const input = resolve(inputArg.endsWith('.json') ? inputArg : join(inputArg, 'snapshot.json'));
const out = resolve(option('output', process.env.MAKEFUN_OUTPUT_DIR ?? '/output'));
if (!existsSync(input)) throw new Error(`Snapshot not found at ${input}.`);

const { rows, radar } = buildRadar(readFileSync(input, 'utf8'));
mkdirSync(out, { recursive: true });
for (const name of ['board.json', 'data.js', 'dossier.json']) rmSync(join(out, name), { force: true });
for (const name of ['dashboard', 'screenshots']) rmSync(join(out, name), { recursive: true, force: true });
writeFileSync(join(out, 'board.json'), `${JSON.stringify({ rows }, null, 2)}\n`);
writeFileSync(join(out, 'data.js'), makeDataScript(radar));
cpSync(join(root, 'dashboard'), join(out, 'dashboard'), { recursive: true });
cpSync(join(root, 'screenshots'), join(out, 'screenshots'), { recursive: true });
writeFileSync(join(out, 'dossier.json'), buildDossier(out, {
  text_max_bytes: 65_536,
  screenshots: { max: 4, max_bytes: 524_288 },
  dashboard: { max_files: 400, max_bytes: 4_194_304 },
}));

process.stdout.write(`token radar: ${radar.watchlist_size} watchlist protocols covered; ${rows.length} ranked rows (${radar.early_size} early discoveries); ${radar.live.length} live benchmarks.\n`);
process.stdout.write(`wrote ${join(out, 'board.json')}, ${join(out, 'data.js')}, dashboard/, screenshots/ and dossier.json\n`);
