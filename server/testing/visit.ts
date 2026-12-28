import { askForLink } from '../commands.ts';

/** Asks the real server that uses this folder for a link, as the person who runs it would. */
export async function linkFor(folder: string, nickname: string, isNew = true): Promise<string> {
  const answer = await askForLink(folder, { nickname, isNew });
  if ('problem' in answer) throw new Error(answer.problem);
  return answer.link;
}

/** Signs in as a new player on the real server, and returns the cookie. */
export async function signInAt(address: string, folder: string, nickname: string) {
  const link = new URL(await linkFor(folder, nickname)).hash.slice(1);
  const answer = await fetch(`${address}/sign-in`, {
    method: 'POST',
    headers: { origin: address },
    body: JSON.stringify({ link }),
  });
  const cookie = answer.headers.get('set-cookie')?.split(';')[0];
  if (!cookie) throw new Error('The link did not work');
  return cookie;
}
