import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import { fileURLToPath } from 'url';

const rootDir = fileURLToPath(new URL('.', import.meta.url));

export default defineConfig({
  plugins: [react()],
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./vitest.setup.ts'],
    include: ['__tests__/**/*.test.{ts,tsx}'],
    coverage: {
      provider: 'v8',
      reporter: ['text', 'lcov'],
      include: [
        'app/actions/sendWaitlistEmail.ts',
        'app/actions/sendContactEmail.ts',
        'app/actions/unsubscribeWaitlist.ts',
        'components/WaitlistForm.tsx',
        'components/ContactSection.tsx',
      ],
    },
  },
  resolve: {
    alias: {
      '@': rootDir,
    },
  },
});
