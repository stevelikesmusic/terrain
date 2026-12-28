import { checkDownload } from './download-size.ts';

const { ok, message } = await checkDownload('client/dist');
console.log(`Download size: ${message}`);
if (!ok) process.exit(1);
