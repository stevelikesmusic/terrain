import type { Sky } from '@terrain/shared/world/sky.ts';
import { recall, remember } from './memory.ts';
import { skyWords } from './sky-words.ts';
import { frameRatePanel } from './view/frame-rate-panel.ts';
import { groundAt, plainHill } from './view/plain-hill.ts';
import { reopening } from './view/reopening.ts';
import { type Quality, viewSettings } from './view/settings.ts';
import { openView } from './view/view.ts';

const QUALITY = 'quality';
const LOST = 'graphics lost';

try {
  await openGame();
} catch (error) {
  console.error(error);
  tell('This device cannot draw Terrain. Try another browser or device.');
}

async function openGame() {
  const settings = viewSettings({
    address: location.search,
    saved: recall('localStorage', QUALITY),
    touch: matchMedia('(pointer: coarse)').matches,
    development: import.meta.env.DEV,
  });
  const choose = (quality: Quality) => {
    remember('localStorage', QUALITY, quality);
    // Everything is built for one quality, so the game opens again with the other.
    location.reload();
  };
  let showFrame = (_now: number) => {};
  const { camera, drawnWith } = await openView(settings, [plainHill()], {
    onFrame: (now) => showFrame(now),
    onLost: () => void openAgain(),
    onError(error) {
      console.error(error);
      askToOpenAgain();
    },
  });
  camera.position.set(0, groundAt(0, -7).height + 2.5, -7);
  camera.lookAt(0, groundAt(0, 0).height + 1.5, 0);
  if (settings.showFrameRate) {
    const show = frameRatePanel(settings.quality, choose);
    showFrame = (now) => show(now, drawnWith);
  }
}

/** Phones take the graphics away from pages in the background, and nothing drawn before survives that. */
async function openAgain() {
  while (document.visibilityState === 'hidden')
    await new Promise((change) =>
      document.addEventListener('visibilitychange', change, { once: true }),
    );
  const { allowed, remember: times } = reopening(recall('sessionStorage', LOST), Date.now());
  // Without a memory, it could not tell when it is going round in circles.
  if (allowed && remember('sessionStorage', LOST, times)) location.reload();
  else askToOpenAgain();
}

function askToOpenAgain() {
  const button = document.createElement('button');
  button.type = 'button';
  button.textContent = 'Open the game again';
  button.addEventListener('click', () => location.reload());
  tell('The picture stopped. Your place in Terrain is safe.', button);
}

function tell(text: string, ...more: Node[]) {
  const message = document.createElement('div');
  message.className = 'message';
  message.setAttribute('role', 'alert');
  const words = document.createElement('p');
  words.textContent = text;
  message.append(words, ...more);
  document.body.append(message);
}

const button = document.querySelector('main button');
const status = document.querySelector('[role=status]');

button?.addEventListener('click', async () => {
  const response = await fetch('/sky');
  const sky: Sky = await response.json();
  if (status) status.textContent = skyWords(sky);
});
