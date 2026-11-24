import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { evalPlugin } from './scripts/vite-eval-plugin.ts';

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), evalPlugin()],
});
