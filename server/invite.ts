import { parseArgs } from 'node:util';
import { askForLink } from './commands.ts';
import { dataFolder } from './folders.ts';

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: { new: { type: 'boolean', default: false } },
});
const nickname = positionals.join(' ');

if (nickname === '') {
  console.error('Say who it is for: pnpm invite Fern. For a new player: pnpm invite Fern --new');
  process.exit(1);
}
const answer = await askForLink(dataFolder, { nickname, isNew: values.new });
if ('problem' in answer) {
  console.error(answer.problem);
  process.exit(1);
}
console.log(`Open this on the device that ${nickname} will play on. It works once, for 10 minutes:
${answer.link}`);
