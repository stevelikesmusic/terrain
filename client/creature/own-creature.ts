import type { Design } from '@terrain/shared/design/format.ts';
import { saveDesign } from '@terrain/shared/design/save.ts';
import { starter } from '@terrain/shared/design/starter.ts';
import type { Place } from '@terrain/shared/movement/walk.ts';
import type { Volume } from '@terrain/shared/movement/trunk.ts';
import { Object3D } from 'three/webgpu';
import type { Capsules } from '../view/capsules.ts';
import { BodyView } from './body-view.ts';
import { boundsOf } from './bounds.ts';
import { easeTo } from './easing.ts';
import { settling } from './settle.ts';
import { quickStanding } from './standing.ts';
import { type GroundAt, Stroll, type StrollOptions } from './strolling.ts';

/** Metres below the ground, where nobody sees a body. */
const HIDDEN = -1000;
/** How eagerly a body goes to its best pose once that is known, for each second, and how long that takes. */
const SETTLES = 9;
const SETTLES_FOR_SECONDS = 0.8;

/** Draws the player's own creature with the body they made. Everyone else is still a plain shape. */
export function ownCreature(
  shapes: Capsules,
  groundAt: GroundAt,
  options: StrollOptions = {},
  settler: typeof settling = settling,
): Capsules {
  const { object } = shapes;
  // Trees have to keep clear of the creature.
  const yours = new Object3D();
  yours.visible = false;
  let body: BodyView | undefined;
  let own: Place | undefined;
  let made: { design: Design; stroll: Stroll } | undefined;
  /** The pieces as they are drawn, while they go to a new pose. */
  let easing: { volumes: Volume[]; seconds: number } | undefined;

  // The best way to stand can take a quarter of a second to find, so until then it stands in a quick one.
  const { settle } = settler((design, best) => {
    if (made?.design !== design) return;
    const { volumes } = made.stroll;
    // On a quick computer, it can be found before the creature was ever drawn. Then there is nothing to go from.
    easing = volumes.length > 0 ? { volumes, seconds: SETTLES_FOR_SECONDS } : undefined;
    made.stroll.take(best);
  });

  return {
    object,
    yours,
    setup({ quality }) {
      body = new BodyView(quality);
      // A material takes a moment to get ready when it is first drawn. Drawn out of sight from the first frame on, that
      // is over before the creature appears.
      body.draw(starter, quickStanding(starter).volumes);
      body.object.position.y = HIDDEN;
      object.add(body.object);
    },
    become(design) {
      const standing = quickStanding(design);
      // The same creature comes again with every new connection, and just goes on.
      if (!made || saveDesign(made.design) !== saveDesign(design)) {
        made = { design, stroll: new Stroll(standing, options) };
        easing = undefined;
        settle(design);
      }
      const shape = boundsOf(standing.volumes);
      yours.userData.shape = shape;
      const { back, front, top } = shape;
      return { long: front - back, high: top };
    },
    show(you, others) {
      own = you;
      yours.visible = you !== undefined;
      if (you) {
        yours.position.set(you.x, groundAt(you.x, you.z).height, you.z);
        yours.rotation.y = you.heading;
      }
      shapes.show(undefined, others);
    },
    update({ seconds }) {
      if (!body) return;
      if (!own || !made) {
        body.object.position.y = HIDDEN;
        return;
      }
      const { design, stroll } = made;
      stroll.go(seconds, own, groundAt);
      body.object.position.copy(stroll.at);
      body.object.quaternion.copy(stroll.turn);
      if (easing && easing.seconds > 0) {
        const volumes = easeTo(easing.volumes, stroll.volumes, seconds, SETTLES);
        easing = { volumes, seconds: easing.seconds - seconds };
        body.draw(design, volumes);
      } else {
        easing = undefined;
        body.draw(design, stroll.volumes);
      }
    },
  };
}
