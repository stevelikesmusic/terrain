import { foodInReach } from '@terrain/shared/movement/food-in-reach.ts';
import { waterInReach } from '@terrain/shared/movement/water-in-reach.ts';
import type { Camera } from 'three/webgpu';
import type { LivingBodies } from './creature/bodies.ts';
import { Controls } from './input/controls.ts';
import { pushFrom } from './input/push.ts';
import { canBrowse, leavesAt } from './needs/browse.ts';
import { needsView } from './needs/needs-view.ts';
import { Company } from './net/company.ts';
import { type ConnectionState, joinWorld, type Ticket } from './net/connection.ts';
import { openAgainButton, tell } from './ui/message.ts';
import type { Capsules } from './view/capsules.ts';
import { type CameraPlace, FollowCamera } from './view/follow-camera.ts';
import { fruitPlace } from './world/food/fruit-place.ts';

const STILL = { x: 0, z: 0, run: false };
const START = { x: 0, z: 0, heading: 0 };
/** Shorter troubles than this pass before anyone could read about them. */
const TELL_AFTER_MS = 1000;

/** Lets the player walk among the others. `before` is only for a page that opened itself again: its ticket then. */
export function startWalking(
  creatures: Capsules,
  groundAt: (x: number, z: number) => { height: number },
  before?: Ticket,
  cameraPlace?: CameraPlace,
  /** Draws the animals. Without it, nobody sees them. */
  animals?: LivingBodies,
  /** The height of any water's surface, which the camera keeps clear of. */
  waterAt?: (x: number, z: number) => number | undefined,
) {
  const surface = document.createElement('div');
  surface.className = 'surface';
  document.body.prepend(surface);
  const controls = new Controls(surface);
  const company = new Company();
  const follow = new FollowCamera(cameraPlace);
  const seconds = () => performance.now() / 1000;
  const news = connectionNews();
  let playing = false;
  const connection = joinWorld(
    {
      onMessage(message) {
        company.hear(message, seconds());
        const size = message.type === 'welcome' && creatures.become?.(message.creature);
        if (size) follow.fit(size);
      },
      onState(state) {
        playing = state === 'playing';
        news(state);
      },
    },
    before,
  );

  const needs = needsView((what) => {
    const own = company.needs();
    const type = what === 'graze' ? 'eat' : what;
    if (own) connection.send({ type, after: own.lastStep });
  });
  const fruitLeft = (plant: number) => company.fruitLeft(plant);
  /** The plant and the place on the ground, while your creature eats a fruit that has dropped. */
  const fallen = () => {
    const { eating: plant, fruit } = company.needs()?.food ?? {};
    const spot = creatures.drops?.();
    return plant !== undefined && fruit !== undefined && spot ? { plant, fruit, spot } : undefined;
  };

  /** Returns the time on the server. */
  const beforeFrame = (passed: number, camera: Camera): number => {
    const now = seconds();
    const asked = controls.read();
    const push = playing ? pushFrom(asked, follow.looking) : STILL;
    const steps = company.pass(passed, push, now);
    if (steps) connection.send(steps);

    const you = company.you();
    const walks = push.x !== 0 || push.z !== 0;
    follow.closer(controls.closer());
    follow.turn(passed, asked.look, walks ? you?.heading : undefined);
    const own = company.needs();
    const isNearWater = !!you && own?.reach !== undefined && waterInReach(you, own.reach);
    const isNearFood =
      !!you &&
      own?.eatReach !== undefined &&
      foodInReach(you, own.eatReach, (plant) => fruitLeft(plant)?.length !== 0) !== undefined;
    const mouth =
      own?.eatReach !== undefined && own.mouthTop !== undefined
        ? { metres: own.eatReach, top: own.mouthTop }
        : undefined;
    // Looked for only when it would be offered, since it is asked every frame.
    const isNearBrowse =
      !!you && !!mouth && !!own?.food?.peckish && canBrowse(you, mouth, company.bites());
    const reachable = { water: own?.water, food: own?.food, isNearWater, isNearFood, isNearBrowse };
    needs.show(reachable, own?.drinkSeconds);
    const eating = own?.food?.eating;
    const browsing = own?.food?.browsing;
    const eats = own?.water?.drinking || eating !== undefined || !!browsing;
    const fruit = own?.food?.fruit;
    const food =
      eating !== undefined && fruit !== undefined
        ? fruitPlace(eating, fruit)
        : browsing && you && mouth
          ? leavesAt(browsing, you, mouth)
          : undefined;
    const mind = { eats, food, droops: own?.isWorn };
    creatures.show(you, company.others(now), mind);
    animals?.show(company.animals(now));
    const { from, at } = follow.behind(
      you ? { ...you, y: creatures.yours.position.y } : START,
      groundAt,
      waterAt,
    );
    camera.position.set(from.x, from.y, from.z);
    camera.lookAt(at.x, at.y, at.z);
    return company.serverSeconds(now);
  };
  return {
    beforeFrame,
    ticket: connection.ticket,
    sky: () => company.sky(),
    fruitLeft,
    fallen,
    bites: () => company.bites(),
  };
}

/** Tells the player about the connection when there is something to know. */
function connectionNews() {
  let told: ConnectionState | undefined;
  let waiting: ReturnType<typeof setTimeout> | undefined;
  let takeAway = () => {};
  return (state: ConnectionState) => {
    // It says the same after every try, and a screen reader would speak each time.
    if (state === told) return;
    told = state;
    clearTimeout(waiting);
    const say = (text: string, ...more: Node[]) => {
      takeAway();
      takeAway = tell(text, ...more);
    };
    if (state === 'playing') takeAway();
    // The page for signing in takes the place of the game.
    if (state === 'signed out') location.reload();
    if (state === 'full') say('Terrain is full right now. You get in when someone leaves.');
    if (state === 'elsewhere')
      say("You're playing on another device now.", openAgainButton('Play here'));
    if (state === 'lost')
      waiting = setTimeout(() => say('Looking for Terrain. Your place is safe.'), TELL_AFTER_MS);
  };
}
