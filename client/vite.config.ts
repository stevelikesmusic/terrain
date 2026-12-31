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

/**
 * Vite gives its pages to anybody, while the game's server gives a device that is not signed in only the page that says
 * how to get in. Without that here, the game would open itself again and again to get to it.
 */
const signInFirst: Plugin = {
  name: 'sign-in-first',
  configureServer({ middlewares }) {
    middlewares.use(async (request, response, next) => {
      const { pathname } = new URL(request.url ?? '/', 'http://localhost');
      if (!['/', '/create'].includes(pathname)) return next();
      const answer = await fetch(`http://${server}/sky`, {
        headers: { cookie: request.headers.cookie ?? '' },
      }).catch(() => undefined);
      // When the server is not up yet, the game itself says that it is looking for it.
      if (answer?.status !== 401) return next();
      response.writeHead(401, { 'content-type': 'text/html; charset=utf-8' });
      response.end(await answer.text());
    });
  },
};

export default defineConfig({
  plugins: [signInFirst, createPage],
  build: { rollupOptions: { input: ['index.html', 'create.html'] } },
  server: {
    proxy: {
      // Only these exact addresses. The page's own files have some that start the same way, such as /world/meshes.ts.
      // Written out in full, the proxy leaves the host name alone, which has to match the page's own.
      '^/sign-in$': { target: `http://${server}` },
      '^/creature$': { target: `http://${server}` },
      '^/sky$': `http://${server}`,
      // The page says which one it is after a question mark.
      '^/world([?]|$)': { target: `ws://${server}`, ws: true },
    },
  },
});
