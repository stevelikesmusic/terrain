import { defineConfig } from 'vite';

export default defineConfig({
  server: { proxy: { '/sky': 'http://127.0.0.1:3000' } },
});
