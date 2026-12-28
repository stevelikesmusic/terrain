import { existsSync } from 'node:fs';
import { folderSize } from './folder-size.ts';

const limitMegabytes = 30;
if (!existsSync('client/dist/index.html')) {
  console.error('There is no built game in client/dist. Run pnpm build first.');
  process.exit(1);
}
const megabytes = (await folderSize('client/dist')) / 1_000_000;

console.log(`The download is ${megabytes.toFixed(2)} MB. The limit is ${limitMegabytes} MB.`);
if (megabytes > limitMegabytes) process.exit(1);
