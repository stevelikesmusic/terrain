import { readFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';
import { DIARY } from '../client/testing/diary.ts';
import { drawn } from '../client/testing/see.ts';
import { newLink, openWithLink } from '../server/testing/sign-in-page.ts';

test('what is kept for a failed test explains it, and gives away no secret and no name', async ({
  page,
}) => {
  const link = await newLink('Bramble');
  await openWithLink(page, link, test.info());
  await drawn(page);
  const read = async () => {
    const kept = test.info().attachments.filter(({ name }) => name === DIARY);
    return (await Promise.all(kept.map(({ path }) => readFile(path ?? '', 'utf8')))).join('\n');
  };
  await expect.poll(read).toMatch(/\d+ frames a second, slowest \d+ ms/);
  // Errors can quote the page's address, and a sign-in link has its secret there.
  await page.evaluate(
    (quoted) => console.error(`planted: could not leave ${quoted} just now`),
    link,
  );
  await expect.poll(read).toMatch(/planted: could not leave \S+\/sign-in#… just now/);
  await page.locator('canvas').evaluate((canvas: HTMLCanvasElement) => {
    canvas.getContext('webgl2')?.getExtension('WEBGL_lose_context')?.loseContext();
  });
  await expect.poll(read).toContain('graphics lost');
  await drawn(page);
  // The same player on another page takes over.
  await (await page.context().newPage()).goto('/');
  await expect.poll(read).toContain('connection closed, 4001');
  const diary = await read();
  expect(diary).toContain('draws with webgl2');
  expect(diary).toContain('connection open');

  const [cookie] = await page.context().cookies();
  expect(cookie?.value).toMatch(/^[\w-]{43}$/);
  for (const secret of [link.split('#')[1] ?? '', cookie?.value ?? '', 'Bramble'])
    expect(diary).not.toContain(secret);
});
