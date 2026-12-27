// Checks the live CRM from outside. Run it any time: node scripts/check-site.mjs https://your-address
import { request } from 'node:https';
import { request as plain } from 'node:http';
import { pathToFileURL } from 'node:url';

/** fetch() unpacks answers by itself, so use a raw request to see how the file was compressed. */
const encodingOf = (url) => new Promise((resolve, reject) => {
  const r = (url.startsWith('https') ? request : plain)(url, { headers: { 'accept-encoding': 'br' }, timeout: 15_000 }, (res) => { res.resume(); resolve(res.headers['content-encoding']); });
  r.on('timeout', () => r.destroy(new Error('timeout')));
  r.on('error', reject);
  r.end();
});

/** Returns a list of problems. Empty means healthy. */
export async function checkSite(address) {
  const base = address.replace(/\/$/, '');
  const get = (path, init) => fetch(new URL(path, `${base}/`), { signal: AbortSignal.timeout(15_000), ...init });
  const problems = [];
  const page = await get('');
  const html = await page.text();
  if (!page.ok || !html.includes('id="root"')) return [`The website doesn't open (status ${page.status})`];
  for (const h of ['content-security-policy', 'strict-transport-security', 'x-content-type-options']) {
    if (!page.headers.get(h)) problems.push(`The security header ${h} is missing`);
  }
  const script = /src="([^"]+\.js)"/.exec(html)?.[1];
  if (!script || !(await get(script)).ok) problems.push('The main script is missing');
  else if (await encodingOf(new URL(script, `${base}/`).href) !== 'br') problems.push('Files are not Brotli-compressed');
  const outputs = await get('amplify_outputs.json').then((r) => r.json()).catch(() => null);
  const server = outputs?.custom?.deviceSyncUrl;
  if (!server) problems.push('The connection details for AWS are missing');
  // Without a token the server must answer "signed out". That proves it runs and that it is locked.
  else {
    const r = await fetch(server, { method: 'POST', body: '{}', signal: AbortSignal.timeout(20_000) }).catch(() => null);
    if (r?.status !== 401) problems.push(`The server doesn't answer as it should (status ${r?.status ?? 'none'})`);
  }
  return problems;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const problems = await checkSite(process.argv[2] ?? '');
  console.log(problems.length ? problems.join('\n') : 'Healthy');
  process.exit(problems.length ? 1 : 0);
}
