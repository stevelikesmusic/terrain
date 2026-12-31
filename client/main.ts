import { readyTrunks, trunksNear } from '@terrain/shared/world/trunks.ts';
import { theValley } from '@terrain/shared/world/valley.ts';
import { livingBodies } from './creature/bodies.ts';
import { ownCreature } from './creature/own-creature.ts';
import { loadGrain } from './creature/skin/skin-material.ts';
import { log } from './log.ts';
import { chosenBody, LOOK_CAMERAS, lookCreature } from './look-creature/look-creature.ts';
import { recall, recallOnce, remember } from './memory.ts';
import type { Ticket } from './net/connection.ts';
import { openAgainButton, tell } from './ui/message.ts';
import { capsules } from './view/capsules.ts';
import { frameRatePanel } from './view/frame-rate-panel.ts';
import { reopening } from './view/reopening.ts';
import { type Quality, viewSettings } from './view/settings.ts';
import { openView } from './view/view.ts';
import { startWalking } from './walk.ts';
import { foodView } from './world/food/food-view.ts';
import { plantsView } from './world/plants-view.ts';
import { ripplesView } from './world/ripples/ripples-view.ts';
import { sprayView } from './world/ripples/spray-view.ts';
import { skyView } from './world/sky-view.ts';
import { valleyView } from './world/valley-view.ts';
import { clearWaterView } from './world/water-clear.ts';
import { depthUnder } from './world/water-light.ts';

const QUALITY = 'quality';
const LOST = 'graphics lost';
const TICKET = 'ticket';
const BODY = 'body';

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
  void loadGrain(settings.quality);
  let showFrame = (_now: number) => {};
  const valley = theValley();
  readyTrunks();
  const shapes = capsules(valley.groundAt, valley.surfaceAt);
  const body = chosenBody(location.search, recall('localStorage', BODY));
  const isLookTest = body !== undefined && body !== 'own';
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let creatures = shapes;
  if (isLookTest) creatures = lookCreature(body, shapes, valley.groundAt);
  else if (body)
    creatures = ownCreature(shapes, valley.groundAt, {
      calm,
      trunksNear,
      waterAt: valley.surfaceAt,
    });
  // The animals and the other players' creatures. Browser tests that show plain shapes look for those by their colors, and
  // an animal could be taken for one.
  const bodies = body
    ? livingBodies(valley.groundAt, { calm, trunksNear, waterAt: valley.surfaceAt })
    : undefined;
  const walking = startWalking(
    creatures,
    valley.groundAt,
    ticketBefore(),
    isLookTest ? LOOK_CAMERAS[body] : undefined,
    bodies,
    (x, z) => valley.waterAt(x, z)?.level,
  );
  const swimmers = () => [...(creatures.swimmers?.() ?? []), ...(bodies?.swimmers() ?? [])];
  const inPicture = () => [...(creatures.inPicture?.() ?? []), ...(bodies?.inPicture() ?? [])];
  const { drawnWith } = await openView(
    settings,
    [
      skyView(settings.skyHeldAt, walking.sky, (place) => depthUnder(valley, place)),
      valleyView(valley, { calm }),
      plantsView(valley, creatures.yours, {
        calm,
        bites: walking.bites,
        touchers: inPicture,
      }),
      foodView(valley, walking.fruitLeft, walking.fallen),
      creatures,
      ...(bodies ? [bodies] : []),
      clearWaterView(valley, inPicture),
      ripplesView(swimmers, { calm }),
      sprayView(swimmers),
    ],
    {
      beforeFrame: walking.beforeFrame,
      onFrame: (now) => showFrame(now),
      onLost() {
        log('graphics lost');
        void openAgain(walking.ticket);
      },
      onError(error) {
        console.error(error);
        askToOpenAgain();
      },
    },
  );
  log('drawn with', drawnWith);
  if (settings.showFrameRate) {
    const show = frameRatePanel(settings.quality, choose);
    showFrame = (now) => show(now, drawnWith);
  }
}

/** Phones take the graphics away from pages in the background, and nothing drawn before survives that. */
async function openAgain(ticket: Ticket) {
  while (document.visibilityState === 'hidden')
    await new Promise((change) =>
      document.addEventListener('visibilitychange', change, { once: true }),
    );
  const { allowed, remember: times } = reopening(recall('sessionStorage', LOST), Date.now());
  // Nobody chose to play here just now, so this must not take the game from another device.
  remember('sessionStorage', TICKET, JSON.stringify(ticket));
  // Without a memory, it could not tell when it is going round in circles.
  if (allowed && remember('sessionStorage', LOST, times)) location.reload();
  else askToOpenAgain();
}

/** The ticket that this page had before it opened itself again. */
function ticketBefore(): Ticket | undefined {
  const kept = recallOnce('sessionStorage', TICKET);
  return kept === null ? undefined : JSON.parse(kept);
}

function askToOpenAgain() {
  tell(
    'The picture stopped. Your place in Terrain is safe.',
    openAgainButton('Open the game again'),
  );
}
