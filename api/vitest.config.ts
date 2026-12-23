import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['tests/**/*.test.ts'],
    globalSetup: ['tests/globalSetup.ts'],
    setupFiles: ['tests/setup.ts'],
    // Các file test dùng chung 1 MongoDB trong bộ nhớ nhưng mỗi file 1 CSDL riêng.
    fileParallelism: true,
    testTimeout: 30_000,
    hookTimeout: 120_000,
    coverage: {
      provider: 'v8',
      include: ['src/**/*.ts'],
      exclude: ['src/server.ts'],
      // lcov ghi đường dẫn tính từ gốc repo (api/src/...) để SonarQube khớp được file.
      reporter: ['text-summary', 'html', 'json-summary', ['lcov', { projectRoot: '..' }]],
    },
  },
});
