// Fails the build if a secret ended up in the website, or if the first load got too heavy.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';

const LIMIT_KB = 250;
const SECRETS = [/\b(AKIA|ASIA)[A-Z0-9]{16}\b/, /-----BEGIN [A-Z ]*PRIVATE KEY-----/, /\bgh[pousr]_[A-Za-z0-9]{30,}/, /\bsk_live_[A-Za-z0-9]{16,}/, /aws_secret_access_key\s*[:=]\s*["'][^"']{20,}/i];

const files = readdirSync('dist', { recursive: true, withFileTypes: true }).filter((f) => f.isFile()).map((f) => join(f.parentPath, f.name));
const problems = [];
for (const f of files.filter((x) => /\.(js|css|html|json|map)$/.test(x))) {
  const text = readFileSync(f, 'utf8');
  if (SECRETS.some((s) => s.test(text))) problems.push(`${f} looks like it contains a secret`);
}
const html = readFileSync('dist/index.html', 'utf8');
const first = [...html.matchAll(/(?:src|href)="[./]*(assets\/[^"]+\.(?:js|css))"/g)].map((m) => join('dist', m[1]));
const kb = first.reduce((s, f) => s + gzipSync(readFileSync(f)).length, 0) / 1024;
if (!first.length) problems.push('No script found in index.html');
if (kb > LIMIT_KB) problems.push(`First load is ${Math.round(kb)} KB, over the ${LIMIT_KB} KB limit`);
if (problems.length) { console.error(problems.join('\n')); process.exit(1); }
console.log(`No secrets in ${files.length} files. First load: ${Math.round(kb)} KB compressed.`);
