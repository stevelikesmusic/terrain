import type { Design } from '@terrain/shared/design/format.ts';
import { saveDesign } from '@terrain/shared/design/save.ts';
import type { Place } from '@terrain/shared/movement/walk.ts';
import { Group } from 'three/webgpu';
import type { InWater } from '../world/ripples/ripples.ts';
import type { ScenePart } from '../view/view.ts';
import { BodyView } from './body-view.ts';
import { detailsFor } from './crowd.ts';
import type { Detail } from './fineness.ts';
import { floorOf, type WaterAt } from './floor.ts';
import type { Mind } from './mind.ts';
import { Moving } from './moving.ts';
import { InSight } from './sight.ts';
import { bestStance } from './stances.ts';
import type { GroundAt, StrollOptions } from './strolling.ts';

/** A creature somewhere, and the body it has. Whether a player or the server leads it makes no difference. */
export interface Living {
  place: Place;
  creature: Design;
  /** What it does with its head. */
  mind?: Mind;
  /** A player's creature goes into the water, which animals keep out of, and is drawn finely before any of them. */
  isPlayer?: boolean;
}

export interface LivingBodies extends ScenePart {
  /** Says where everyone is now, by their numbers in the world. Anyone who is not mentioned is gone. */
  show(all: ReadonlyMap<number, Living>): void;
  /** The bodies that are in the picture now. */
  inPicture(): BodyView[];
  /** Those in the picture that water carries now, which it answers with rings and a wake. */
  swimmers(): InWater[];
  /** Where on the ground what this one eats has dropped to, if it has. */
  drops(id: number): { x: number; z: number } | undefined;
}

interface Body {
  creature: Design;
  place: Place;
  mind?: Mind | undefined;
  isPlayer?: boolean | undefined;
  /** What it stands on. */
  floor: GroundAt;
  /** Undefined until its stance is known, and for good when it can't be drawn. */
  moving?: Moving | undefined;
  view?: BodyView;
  detail?: Detail;
}

/** Draws creatures that aren't the player's own, each with its body. Until a body is ready, nobody is seen there. */
export function livingBodies(
  groundAt: GroundAt,
  { waterAt, ...options }: StrollOptions & { waterAt?: WaterAt } = {},
  stanceOf: typeof bestStance = bestStance,
): LivingBodies {
  const object = new Group();
  const bodies = new Map<number, Body>();
  const sight = new InSight();

  const remove = ({ view }: Body) => {
    if (!view) return;
    object.remove(view.object);
    view.dispose();
  };
  /** It stays in the list, so that nobody tries again in the next frame. */
  const giveUp = (body: Body, error: unknown) => {
    remove(body);
    body.moving = undefined;
    console.error(error);
  };
  const begin = ({ place, creature, isPlayer }: Living) => {
    const body: Body = { place, creature, isPlayer, floor: groundAt };
    stanceOf(creature).then(
      (stance) => {
        try {
          if (isPlayer) body.floor = floorOf(creature, groundAt, waterAt);
          body.moving = new Moving(creature, stance, options);
        } catch (error) {
          giveUp(body, error);
        }
      },
      (error) => giveUp(body, error),
    );
    return body;
  };
  const draw = (body: Body, detail: Detail) => {
    if (!body.view) {
      body.view = new BodyView(detail);
      object.add(body.view.object);
    }
    body.view.detail = body.detail = detail;
    body.moving?.drawOn(body.view);
  };

  return {
    object,
    inPicture: () =>
      [...bodies.values()].flatMap(({ view }) => (view?.object.visible ? [view] : [])),
    swimmers: () =>
      [...bodies].flatMap(([id, { view, moving }]) =>
        view?.object.visible && moving?.inWater ? [{ ...moving.inWater, id }] : [],
      ),
    drops: (id) => bodies.get(id)?.moving?.drops,
    show(all) {
      for (const [id, body] of bodies) {
        if (all.has(id)) continue;
        remove(body);
        bodies.delete(id);
      }
      for (const [id, living] of all) {
        const known = bodies.get(id);
        if (known && isSame(known, living)) {
          known.place = living.place;
          known.mind = living.mind;
          continue;
        }
        if (known) remove(known);
        bodies.set(id, begin(living));
      }
    },
    update({ seconds, camera, quality }) {
      sight.look(camera);
      const seen: Body[] = [];
      for (const body of bodies.values()) {
        if (!body.moving) continue;
        try {
          // Also out of sight, or it would come into the picture in the middle of a jump.
          body.moving.go(seconds, body.place, body.floor, body.mind);
          const isSeen = sight.has(body.moving);
          if (body.view) body.view.object.visible = isSeen;
          if (isSeen) seen.push(body);
        } catch (error) {
          giveUp(body, error);
        }
      }
      const details = detailsFor(seen, sight, quality);
      let isMade = false;
      for (const [body, detail] of details) {
        // Making one takes longer than moving it, so a herd appears one by one.
        if (!body.view && isMade) continue;
        isMade ||= !body.view;
        try {
          draw(body, detail);
        } catch (error) {
          giveUp(body, error);
        }
      }
    },
  };
}

/** The same creature comes again with every new connection, and just goes on. */
function isSame(known: Body, { creature }: Living) {
  if (known.creature === creature) return true;
  if (saveDesign(known.creature) !== saveDesign(creature)) return false;
  known.creature = creature;
  return true;
}
