import { defineConfig } from 'vite';

export default defineConfig({
  server: {
    proxy: {
      // Written out in full, the proxy leaves the host name alone, which has to match the page's own.
      '/sign-in': { target: 'http://127.0.0.1:3000' },
      '/sky': 'http://127.0.0.1:3000',
      '/world': { target: 'ws://127.0.0.1:3000', ws: true },
    },
  },
});
