import { defineConfig } from 'vite';

/** The game's server, which looks for its port in the same place. */
const server = `127.0.0.1:${process.env.PORT ?? 3000}`;

export default defineConfig({
  server: {
    proxy: {
      // Only these exact addresses. The page's own files have some that start the same way, such as /world/meshes.ts.
      // Written out in full, the proxy leaves the host name alone, which has to match the page's own.
      '^/sign-in$': { target: `http://${server}` },
      '^/sky$': `http://${server}`,
      '^/world$': { target: `ws://${server}`, ws: true },
    },
  },
});
