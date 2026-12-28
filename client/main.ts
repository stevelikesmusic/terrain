import type { Sky } from '@terrain/shared/world/sky.ts';
import { skyWords } from './sky-words.ts';

const button = document.querySelector('button');
const status = document.querySelector('[role=status]');

button?.addEventListener('click', async () => {
  const response = await fetch('/sky');
  const sky: Sky = await response.json();
  if (status) status.textContent = skyWords(sky);
});

throw new Error('broken on purpose');
