// Rewrites src/database/migrations/index.ts to list every migration file, in timestamp order.
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
const dir = new URL('../src/database/migrations/', import.meta.url);
const files = readdirSync(dir).filter((f) => /^\d+-.+\.ts$/.test(f)).sort();
const entries = files.map((f) => {
  const cls = /export class (\w+)/.exec(readFileSync(new URL(f, dir), 'utf8'))[1];
  return { cls, file: f.replace(/\.ts$/, '.js') };
});
writeFileSync(
  new URL('index.ts', dir),
  `// Every migration, in order. Listed explicitly (no glob) so the same code runs from src/ and dist/.\n` +
    `// Regenerate with: node scripts/register-migrations.mjs\n` +
    entries.map((e) => `import { ${e.cls} } from './${e.file}';`).join('\n') +
    `\n\nexport const MIGRATIONS = [${entries.map((e) => e.cls).join(', ')}];\n`,
);
console.log(entries.map((e) => e.cls).join(', '));
