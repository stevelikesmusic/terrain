import { saveDesign } from '@terrain/shared/design/save.ts';
import { starter } from '@terrain/shared/design/starter.ts';
import type { Place } from '@terrain/shared/movement/walk.ts';
import { Object3D } from 'three/webgpu';
import type { Capsules } from '../view/capsules.ts';
import { BodyView } from './body-view.ts';
import { boundsOf } from './bounds.ts';
import { floorOf, type WaterAt } from './floor.ts';
import type { Mind } from './mind.ts';
import { Moving } from './moving.ts';
import { settling } from './settle.ts';
import { quickStanding } from './standing.ts';
import type { GroundAt, StrollOptions } from './strolling.ts';

/** Metres below the ground, where nobody sees a body. */
const HIDDEN = -1000;

/** Draws the player's own creature with the body they made. Everyone else is still a plain shape. */
export function ownCreature(
  shapes: Capsules,
  groundAt: GroundAt,
  { waterAt, ...options }: StrollOptions & { waterAt?: WaterAt } = {},
  settler: typeof settling = settling,
): Capsules {
  const { object } = shapes;
  // Trees have to keep clear of the creature.
  const yours = new Object3D();
  yours.visible = false;
  let body: BodyView | undefined;
  let own: Place | undefined;
  let minds: Mind | undefined;
  let made: Moving | undefined;
  let floor = groundAt;
  let isDrawn = false;

  // The best way to stand can take a quarter of a second to find, so until then it stands in a quick one.
  const { settle } = settler((design, best) => {
    if (made?.design === design) made.take(best);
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
        made = new Moving(design, standing, options);
        floor = floorOf(design, groundAt, waterAt);
        settle(design);
      }
      const shape = boundsOf(standing.volumes);
      yours.userData.shape = shape;
      const { back, front, top } = shape;
      return { long: front - back, high: top, reach: Math.max(front, -back) };
    },
    show(you, others, mind) {
      own = you;
      minds = mind;
      yours.visible = you !== undefined;
      if (you) {
        yours.position.set(you.x, floor(you.x, you.z).height, you.z);
        yours.rotation.y = you.heading;
      }
      shapes.show(undefined, others);
    },
    swimmers: () => (isDrawn && made?.inWater ? [made.inWater] : []),
    drops: () => (own ? made?.drops : undefined),
    inPicture: () => (isDrawn && body ? [body] : []),
    update({ seconds }) {
      if (!body) return;
      isDrawn = own !== undefined && made !== undefined;
      if (!own || !made) {
        body.object.position.y = HIDDEN;
        return;
      }
      made.go(seconds, own, floor, minds);
      made.drawOn(body);
    },
  };
}
