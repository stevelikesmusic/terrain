import { defineConfig, type Plugin } from 'vite';

/** The game's server, which looks for its port in the same place. */
const server = `127.0.0.1:${process.env.PORT ?? 3000}`;

/** The game's server knows this address, and vite only the file. */
const createPage: Plugin = {
  name: 'create-page',
  configureServer({ middlewares }) {
    middlewares.use((request, _response, next) => {
      if (request.url === '/create') request.url = '/create.html';
      next();
    });
  },
};

export default defineConfig({
  plugins: [createPage],
  build: { rollupOptions: { input: ['index.html', 'create.html'] } },
  server: {
    proxy: {
      // Only these exact addresses. The page's own files have some that start the same way, such as /world/meshes.ts.
      // Written out in full, the proxy leaves the host name alone, which has to match the page's own.
      '^/sign-in$': { target: `http://${server}` },
      '^/creature$': { target: `http://${server}` },
      '^/sky$': `http://${server}`,
      '^/world$': { target: `ws://${server}`, ws: true },
    },
  },
});
