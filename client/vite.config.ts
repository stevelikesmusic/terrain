import { defineConfig } from 'vite';

export default defineConfig({
  server: {
    proxy: {
      '/sign-in': 'http://127.0.0.1:3000',
      '/sky': 'http://127.0.0.1:3000',
      '/world': { target: 'ws://127.0.0.1:3000', ws: true },
    },
  },
});
