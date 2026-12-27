import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  // The Android app and AWS build output don't belong to the website.
  server: { watch: { ignored: ['**/mobile/**', '**/.amplify/**'] } },
});
