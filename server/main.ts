import { fileURLToPath } from 'node:url';
import tuning from '@terrain/shared/tuning/tuning.json' with { type: 'json' };
import { createApp } from './app.ts';

const port = Number(process.env.PORT ?? 3000);

const app = createApp({
  clientFolder: fileURLToPath(new URL('../client/dist', import.meta.url)),
  lengths: tuning.sky,
  now: Date.now,
});

// There is no sign-in yet, so only this computer may connect.
app.listen(port, '127.0.0.1', () => console.log(`Terrain is at http://127.0.0.1:${port}`));
