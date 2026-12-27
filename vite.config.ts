import { execSync } from 'node:child_process';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vite';

function commit() {
  try { return execSync('git rev-parse HEAD', { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim(); } catch { return process.env.AWS_COMMIT_ID ?? 'unknown'; }
}

/** Loads the two fonts early, so text doesn't shift, and writes version.json so a deploy can be checked. */
function release(): Plugin {
  return {
    name: 'release',
    apply: 'build',
    generateBundle() {
      this.emitFile({ type: 'asset', fileName: 'version.json', source: JSON.stringify({ commit: commit(), builtAt: new Date().toISOString() }) });
    },
    transformIndexHtml: {
      order: 'post',
      handler: (_, ctx) => Object.keys(ctx.bundle ?? {})
        .filter((f) => /(figtree|baloo-2)-latin-wght-normal.*\.woff2$/.test(f))
        .map((f) => ({ tag: 'link', attrs: { rel: 'preload', href: `./${f}`, as: 'font', type: 'font/woff2', crossorigin: true }, injectTo: 'head' as const })),
    },
  };
}

export default defineConfig({
  plugins: [react(), tailwindcss(), release()],
  // Files stay files: the security headers don't allow fonts packed into the CSS.
  build: { assetsInlineLimit: 0, chunkSizeWarningLimit: 600 },
  // The Android app and AWS build output don't belong to the website.
  server: { watch: { ignored: ['**/mobile/**', '**/.amplify/**'] } },
});
