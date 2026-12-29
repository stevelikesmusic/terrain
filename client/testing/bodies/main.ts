/** A page for looking at many bodies at once. It is only there in `pnpm dev`, and never part of the built game. */
import type { Design } from '@terrain/shared/design/format.ts';
import { ribbon, strider, trundler } from '@terrain/shared/testing/examples.ts';
import { crowdedLegs, randomDesign } from '@terrain/shared/testing/random-designs.ts';
import * as fc from 'fast-check';
import {
  Color,
  DirectionalLight,
  Group,
  HemisphereLight,
  Mesh,
  MeshStandardNodeMaterial,
  PlaneGeometry,
} from 'three/webgpu';
import { standing } from '../../creature/standing.ts';
import { openView, type ScenePart } from '../../view/view.ts';
import { stickBody } from './stick-body.ts';

const COLUMNS = 6;
const settings = new URLSearchParams(location.search);
const seed = Number(settings.get('seed') ?? 1);

/** The same bodies every time for the same seed. */
async function some(arbitrary: fc.Arbitrary<Design>, count: number): Promise<Design[]> {
  const designs: Design[] = [];
  const keep = (design: Design) => void designs.push(design);
  await fc.assert(fc.property(arbitrary, keep), { numRuns: count, seed });
  return designs;
}

const ORDINARY = 18;
const CROWDED = 12;
const designs = [
  ...[strider, trundler, ribbon],
  ...(await some(randomDesign, ORDINARY - 3)),
  ...(await some(crowdedLegs, CROWDED)),
];
/** Metres between one body and the next. */
const APART = 4;
/** Crowded bodies stand on their own, further back. */
const GAP = 2;

function herd(): ScenePart {
  const object = new Group();
  const ground = new Mesh(
    new PlaneGeometry(200, 200).rotateX(-Math.PI / 2),
    new MeshStandardNodeMaterial({ color: 0x8fae70, roughness: 1 }),
  );
  ground.receiveShadow = true;
  const sun = new DirectionalLight(0xffffff, 3);
  sun.position.set(-8, 20, 4);
  sun.target.position.set(0, 0, -8);
  sun.castShadow = true;
  sun.shadow.mapSize.set(4096, 4096);
  Object.assign(sun.shadow.camera, { left: -16, right: 16, top: 16, bottom: -16, far: 60 });
  sun.shadow.normalBias = 0.03;
  object.add(ground, sun, sun.target, new HemisphereLight(0xdcecff, 0x55643c, 2));
  designs.forEach((design, i) => {
    const body = stickBody(standing(design), design);
    // Nearly side on, so that legs are easy to see.
    body.rotation.y = Math.PI / 2 - 0.5;
    const column = (i % COLUMNS) - (COLUMNS - 1) / 2;
    const row = Math.floor(i / COLUMNS);
    body.position.set(column * APART, 0, -row * APART - (i < ORDINARY ? 0 : GAP));
    object.add(body);
  });
  return {
    object,
    setup({ renderer, scene }) {
      renderer.shadowMap.enabled = true;
      scene.background = new Color(0xbfdcf2);
    },
  };
}

let angle = 0;
let height = 0.5;
let away = 26;
addEventListener('pointermove', (event) => {
  if (event.buttons === 0) return;
  angle -= event.movementX * 0.005;
  height = Math.max(0.05, Math.min(1.5, height + event.movementY * 0.005));
});
addEventListener('wheel', (event) => {
  away = Math.max(3, Math.min(60, away * (1 + event.deltaY * 0.001)));
});

const { camera } = await openView(
  { quality: 'high', forceWebGL: settings.has('webgl'), showFrameRate: false },
  [herd()],
  {
    beforeFrame(_, looking) {
      const across = Math.cos(height) * away;
      looking.position.set(
        Math.sin(angle) * across,
        Math.sin(height) * away + 0.8,
        Math.cos(angle) * across - 10,
      );
      looking.lookAt(0, 0.8, -10);
      return 0;
    },
    onFrame() {},
    onLost: () => location.reload(),
    onError(error) {
      throw error;
    },
  },
);
camera.updateProjectionMatrix();
