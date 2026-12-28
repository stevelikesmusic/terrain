import { askForAdministratorLink } from './commands.ts';
import { dataFolder } from './folders.ts';

const answer = await askForAdministratorLink(dataFolder);
if ('problem' in answer) {
  console.error(answer.problem);
  process.exit(1);
}
console.log(`Open this on this Mac to see who may play. It works once, for 10 minutes. Keep it to yourself:
${answer.link}`);
