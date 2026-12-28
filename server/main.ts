import { fileURLToPath } from 'node:url';
import tuning from '@terrain/shared/tuning/tuning.json' with { type: 'json' };
import { createApp, listenLocally } from './app.ts';

const port = Number(process.env.PORT ?? 3000);

const app = createApp({
  clientFolder: fileURLToPath(new URL('../client/dist', import.meta.url)),
  lengths: tuning.sky,
  now: Date.now,
});

console.log(`Terrain is at ${await listenLocally(app, port)}`);
