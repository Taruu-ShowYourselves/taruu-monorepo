/**
 * Refuses a production build whose NEXT_PUBLIC_* values are placeholders.
 *
 * Next inlines NEXT_PUBLIC_* at build time, so a placeholder that reaches the
 * build ships to every client. This happened once: `.env.local.disabled`
 * (which exists to park dummy values) was copied into place for local dev,
 * and the next `pnpm run deploy` baked placeholder.supabase.co into the live
 * worker. The guard reads the same files Next would and fails loudly first.
 */
import { readFileSync, existsSync } from 'node:fs';

const SUSPECT = /placeholder|example\.com|changeme|dummy|xxx/i;
const FILES = ['.env.local', '.env.production', '.env'];

const offenders = [];
for (const file of FILES) {
  if (!existsSync(file)) continue;
  for (const line of readFileSync(file, 'utf8').split('\n')) {
    const m = line.match(/^(NEXT_PUBLIC_[A-Z0-9_]+)=(.*)$/);
    if (m && SUSPECT.test(m[2])) offenders.push(`${file}: ${m[1]}=${m[2]}`);
  }
}

if (offenders.length > 0) {
  console.error('✖ Refusing to build for deploy - placeholder NEXT_PUBLIC_* values would be inlined:');
  for (const line of offenders) console.error('  ' + line);
  console.error('Fix the env (or remove the file) and re-run.');
  process.exit(1);
}
console.log('✓ env looks real - proceeding with build');
