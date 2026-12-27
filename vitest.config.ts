import { defineConfig } from 'vitest/config';

export default defineConfig({ test: { include: ['scripts/**/*.test.mjs', 'amplify/**/*.test.ts', 'shared/**/*.test.ts', 'src/**/*.test.ts'] } });
