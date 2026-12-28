// Writes the headers in customHttp.yml to dist/_headers, the format Cloudflare Pages reads.
import { readFileSync, writeFileSync } from 'node:fs';

const out = [];
let key = '';
let match;
for (const line of readFileSync('customHttp.yml', 'utf8').split('\n')) {
  if ((match = /^\s*- pattern: '(.+)'\s*$/.exec(line))) out.push(`/${match[1].replace(/\*+/g, '*')}`);
  else if ((match = /^\s*- key: (.+?)\s*$/.exec(line))) key = match[1];
  else if ((match = /^\s*value: (.+?)\s*$/.exec(line))) out.push(`  ${key}: ${match[1].replace(/^"(.*)"$/, '$1')}`);
}
if (!out.some((l) => l.includes('Content-Security-Policy'))) throw new Error('No security headers found in customHttp.yml');
writeFileSync('dist/_headers', `${out.join('\n')}\n`);
