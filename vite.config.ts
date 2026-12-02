import { execSync } from 'node:child_process';
import { defineConfig } from 'vitest/config';

function commitSha(): string {
  const fromCi = process.env.GITHUB_SHA;
  if (fromCi) return fromCi.slice(0, 7);
  try {
    return execSync('git rev-parse --short=7 HEAD', { stdio: ['ignore', 'pipe', 'ignore'] })
      .toString()
      .trim();
  } catch {
    return 'dev';
  }
}

export default defineConfig({
  base: './',
  resolve: {
    // One three.js instance for everything: core + WebGPU renderer (with WebGL2 fallback).
    // Examples under three/examples/jsm import 'three', so they share it too.
    alias: [{ find: /^three$/, replacement: 'three/webgpu' }],
  },
  define: {
    __BUILD_SHA__: JSON.stringify(commitSha()),
    __BUILD_TIME__: JSON.stringify(new Date().toISOString()),
  },
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 1200,
  },
  test: {
    include: ['tests/**/*.test.ts'],
    environment: 'node',
  },
});
