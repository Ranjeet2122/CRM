// Plays a whole deploy against a pretend Amplify and a real throwaway Git repository.
import { execFile, execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { brotliCompressSync } from 'node:zlib';
import { afterEach, beforeEach, expect, it } from 'vitest';

let dir, server, url, broken, builds;
const git = (...a) => execFileSync('git', a, { cwd: join(dir, 'work'), encoding: 'utf8' }).trim();
const commit = (text) => { writeFileSync(join(dir, 'work', 'page.txt'), text); git('add', '.'); git('commit', '-qm', text); git('push', '-q', 'origin', 'HEAD:main'); };
const remote = (ref) => execFileSync('git', ['--git-dir', join(dir, 'origin.git'), 'rev-parse', ref], { encoding: 'utf8' }).trim();
const deploy = (env = {}) => new Promise((done) => {
  execFile('node', [resolve('scripts/deploy.mjs')], { cwd: join(dir, 'work'), env: { ...process.env, WEBHOOK: `${url}/hook`, CRM_URL: url, POLL_MS: '5', WAIT_MS: '400', ...env } },
    (e, out) => done({ code: e?.code ?? 0, out }));
});

beforeEach(async () => {
  dir = mkdtempSync(join(tmpdir(), 'crm-deploy-'));
  execFileSync('git', ['init', '-q', '--bare', '-b', 'main', join(dir, 'origin.git')]);
  execFileSync('git', ['clone', '-q', join(dir, 'origin.git'), join(dir, 'work')], { stdio: 'ignore' });
  git('config', 'user.name', 'T'); git('config', 'user.email', 't@example.com'); git('config', 'commit.gpgsign', 'false');
  broken = false;
  builds = [];
  server = createServer((req, res) => {
    const path = req.url.split('?')[0];
    if (path === '/hook') { builds.push(remote('main')); res.end('{}'); return; }
    if (path === '/version.json') { res.end(JSON.stringify({ commit: builds.at(-1) })); return; }
    if (path === '/amplify_outputs.json') { res.end(JSON.stringify({ custom: { deviceSyncUrl: `${url}/server` } })); return; }
    if (path === '/server') { res.statusCode = broken ? 500 : 401; res.end('{}'); return; }
    for (const h of ['content-security-policy', 'strict-transport-security', 'x-content-type-options']) res.setHeader(h, 'x');
    if (path === '/app.js') { res.setHeader('content-encoding', 'br'); res.end(brotliCompressSync('1')); return; }
    res.end('<div id="root"></div><script src="/app.js"></script>');
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  url = `http://127.0.0.1:${server.address().port}`;
});
afterEach(() => { server.close(); rmSync(dir, { recursive: true, force: true }); });

it('marks a healthy version, and puts it back when the next one is broken', async () => {
  commit('good');
  const good = git('rev-parse', 'HEAD');
  expect(await deploy()).toMatchObject({ code: 0 });
  expect(remote('refs/tags/live')).toBe(good);

  commit('bad');
  const bad = git('rev-parse', 'HEAD');
  broken = true;
  const r = await deploy();
  expect(r.code).toBe(1);
  expect(r.out).toContain('Rolled back');
  expect(remote('main^{tree}')).toBe(remote(`${good}^{tree}`)); // same files as the good version
  expect(remote('main^')).toBe(bad); // with the history kept
  expect(builds.at(-1)).toBe(remote('main'));
  expect(remote('refs/tags/live')).toBe(good);
}, 20_000);

it('does nothing without a webhook, and leaves the old version alone when a build never arrives', async () => {
  commit('one');
  expect(await deploy({ WEBHOOK: '' })).toMatchObject({ code: 0 });
  expect(builds).toEqual([]);
  builds.push = () => 0; // the build fails: version.json never changes
  expect(await deploy()).toMatchObject({ code: 1 });
  expect(remote('main')).toBe(git('rev-parse', 'HEAD'));
}, 20_000);
