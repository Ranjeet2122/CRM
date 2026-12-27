// Builds the AWS templates locally, the same way a deploy would, without touching an AWS account.
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const out = mkdtempSync(join(tmpdir(), 'crm-backend-'));
const r = spawnSync('npx', ['tsx', 'amplify/backend.ts'], {
  encoding: 'utf8',
  shell: process.platform === 'win32',
  env: {
    ...process.env, AWS_BRANCH: 'main', CDK_OUTDIR: out, AWS_REGION: 'ap-south-1', CDK_DEFAULT_REGION: 'ap-south-1',
    CDK_CONTEXT_JSON: JSON.stringify({ 'amplify-backend-namespace': 'check', 'amplify-backend-name': 'main', 'amplify-backend-type': 'branch' }),
  },
});
const built = readdirSync(out).filter((f) => f.endsWith('.template.json')).length;
rmSync(out, { recursive: true, force: true });
if (r.status !== 0 || !built) {
  console.error(r.stdout, r.stderr);
  process.exit(1);
}
console.log(`Backend builds: ${built} CloudFormation templates.`);
