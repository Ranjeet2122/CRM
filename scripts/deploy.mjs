// Starts the Amplify build, waits for this version to be live, and checks it.
// If the live site is broken, the last version that passed is put back as a new commit on main and deployed again.
import { execFileSync } from 'node:child_process';
import { checkSite } from './check-site.mjs';

const { WEBHOOK, CRM_URL } = process.env;
const every = Number(process.env.POLL_MS ?? 20_000);
const limit = Number(process.env.WAIT_MS ?? 40 * 60_000);
const git = (...a) => execFileSync('git', a, { encoding: 'utf8' }).trim();
const start = async () => {
  const r = await fetch(WEBHOOK, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
  if (!r.ok) throw new Error(`Amplify refused the build (status ${r.status})`);
};
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

if (!WEBHOOK) {
  console.log('::notice::AMPLIFY_WEBHOOK_URL is not set yet, so nothing was deployed. See docs/SETUP.md.');
  process.exit(0);
}
const sha = git('rev-parse', 'HEAD');
await start();
if (!CRM_URL) {
  console.log('::notice::Amplify is building. Set the CRM_URL variable to have the live site checked as well.');
  process.exit(0);
}

const base = CRM_URL.replace(/\/$/, '');
const isLive = async () => (await fetch(`${base}/version.json?t=${Date.now()}`, { signal: AbortSignal.timeout(15_000) }).then((r) => r.json()).catch(() => null))?.commit === sha;
const giveUp = Date.now() + limit;
while (!(await isLive())) {
  if (Date.now() > giveUp) {
    // Amplify keeps serving the old version when a build fails, so there is nothing to undo.
    console.log('::error::The new version did not go live. The old one is still running. Look at the build in the Amplify console.');
    process.exit(1);
  }
  await wait(every);
}

let problems = [];
for (let i = 0; i < 3; i++) { // a hiccup is not a reason to roll back
  problems = await checkSite(base).catch((e) => [`The check failed: ${e.message}`]);
  if (!problems.length) break;
  await wait(every);
}
if (!problems.length) {
  git('tag', '-f', 'live', sha);
  git('push', '-f', 'origin', 'refs/tags/live');
  console.log(`${sha.slice(0, 7)} is live and healthy.`);
  process.exit(0);
}

console.log(`::error::The live site has problems: ${problems.join('. ')}`);
let good = '';
try { good = git('rev-parse', '--verify', '--quiet', 'refs/tags/live^{commit}'); } catch { /* the first deploy has nothing to go back to */ }
if (!good || good === sha) {
  console.log('::error::There is no earlier good version to go back to.');
  process.exit(1);
}
const who = ['-c', 'user.name=github-actions[bot]', '-c', 'user.email=41898282+github-actions[bot]@users.noreply.github.com'];
const undo = git(...who, 'commit-tree', `${good}^{tree}`, '-p', sha, '-m', `Roll back to ${good.slice(0, 7)}: the live check of ${sha.slice(0, 7)} failed`);
git('push', 'origin', `${undo}:refs/heads/main`); // refused if main has moved on, and then the newer push deploys itself
await start();
console.log(`::error::Rolled back to ${good.slice(0, 7)}. Nothing was lost: the broken version is still in the history.`);
process.exit(1);
