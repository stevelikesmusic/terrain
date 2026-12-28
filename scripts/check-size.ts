import { folderSize } from './folder-size.ts';

const limitMegabytes = 30;
const megabytes = (await folderSize('client/dist')) / 1_000_000;

console.log(`The download is ${megabytes.toFixed(2)} MB. The limit is ${limitMegabytes} MB.`);
if (megabytes > limitMegabytes) process.exit(1);
