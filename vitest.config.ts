import { resolve } from 'node:path';
import { defineConfig } from 'vitest/config';

// Unit tests for the front end's pure logic (the Brand Studio layout rules).
export default defineConfig({
    resolve: { alias: { '@': resolve(__dirname, 'resources/js') } },
    test: { include: ['resources/js/**/*.test.ts'], environment: 'node' },
});
