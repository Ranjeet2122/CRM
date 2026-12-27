// Copies the AWS connection details written by Amplify into the app before each build.
import { copyFileSync, existsSync, writeFileSync } from 'node:fs';

const from = new URL('../../amplify_outputs.json', import.meta.url);
const to = new URL('../src/config/amplify_outputs.json', import.meta.url);
if (process.env.AMPLIFY_OUTPUTS) writeFileSync(to, JSON.stringify(JSON.parse(process.env.AMPLIFY_OUTPUTS)));
else if (existsSync(from)) copyFileSync(from, to);
else if (!existsSync(to)) {
  writeFileSync(to, '{}\n');
  console.warn('No amplify_outputs.json found: this build will not be able to sign in.');
}
