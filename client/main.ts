import type { Sky } from '@terrain/shared/world/sky.ts';
import { skyWords } from './sky-words.ts';
import { frameRatePanel } from './view/frame-rate-panel.ts';
import { groundAt, plainHill } from './view/plain-hill.ts';
import { type Quality, viewSettings } from './view/settings.ts';
import { openView } from './view/view.ts';

const QUALITY = 'quality';

try {
  await openGame();
} catch (error) {
  console.error(error);
  const problem = document.createElement('p');
  problem.setAttribute('role', 'alert');
  problem.textContent = 'This device cannot draw Terrain. Try another browser or device.';
  document.querySelector('main')?.append(problem);
}

async function openGame() {
  const settings = viewSettings({
    address: location.search,
    saved: localStorage.getItem(QUALITY),
    touch: matchMedia('(pointer: coarse)').matches,
    development: import.meta.env.DEV,
  });
  const choose = (quality: Quality) => {
    localStorage.setItem(QUALITY, quality);
    // Everything is built for one quality, so the game opens again with the other.
    location.reload();
  };
  let showFrame = (_now: number) => {};
  const { camera, drawnWith } = await openView(settings, [plainHill()], {
    onFrame: (now) => showFrame(now),
    onLost() {},
    onError() {},
  });
  camera.position.set(0, groundAt(0, -7).height + 2.5, -7);
  camera.lookAt(0, groundAt(0, 0).height + 1.5, 0);
  if (settings.showFrameRate) {
    const show = frameRatePanel(settings.quality, choose);
    showFrame = (now) => show(now, drawnWith);
  }
}

const button = document.querySelector('main button');
const status = document.querySelector('[role=status]');

button?.addEventListener('click', async () => {
  const response = await fetch('/sky');
  const sky: Sky = await response.json();
  if (status) status.textContent = skyWords(sky);
});
