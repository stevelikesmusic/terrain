import { type Plant, plantsOf } from '@terrain/shared/world/plants.ts';
import type { theValley } from '@terrain/shared/world/valley.ts';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import {
  attribute,
  cameraPosition,
  dot,
  float,
  fract,
  length,
  mix,
  positionGeometry,
  positionLocal,
  positionWorld,
  saturate,
  screenCoordinate,
  sin,
  smoothstep,
  texture,
  transformNormalToView,
  uniform,
  uv,
  varying,
  vec2,
  vec3,
} from 'three/tsl';
import {
  type BufferAttribute,
  BufferGeometry,
  CircleGeometry,
  Color,
  DataTexture,
  DataUtils,
  DoubleSide,
  Group,
  HalfFloatType,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  InstancedMesh,
  LinearFilter,
  Matrix4,
  Mesh,
  MeshBasicNodeMaterial,
  MeshLambertNodeMaterial,
  type Node,
  type Object3D,
  Quaternion,
  RepeatWrapping,
  RGFormat,
  SRGBColorSpace,
  type Texture,
  TextureLoader,
  Vector3,
} from 'three/webgpu';
import type { Frame, ScenePart } from '../view/view.ts';
import { cellsInSight } from './grass-cells.ts';
import { grassGround } from './grass-ground.ts';
import {
  AGAIN_METRES,
  type Entry,
  modelled,
  type Reach,
  type View,
  worthDrawing,
} from './plant-choice.ts';
import counts from './plant-counts.json' with { type: 'json' };
import { chance } from './sky-light.ts';

type Valley = ReturnType<typeof theValley>;
type Models = Map<string, BufferGeometry>;

/** How far round the line from the eye to your creature leaves and bark are cleared away, in metres. */
const CLEAR_METRES = 1.7;
/** What is in sight is also chosen again after the eye has turned this much. */
const AGAIN_TURN = Math.cos(0.15);
/** How far the eye moves before each plant's share of each model is worked out again. */
const STEP_METRES = 0.05;
const GRASS_SPARE_ANGLE = 0.2;
/** How much wider than the screen the plants are chosen, so that none appear at its edges while turning. */
const SPARE_ANGLE = 0.5;

const linear = (hex: number) => {
  const { r, g, b } = new Color(hex);
  return vec3(r, g, b);
};

/** A made-up number from 0 to 1 that differs from one point of the screen to the next. */
const speckle = () => fract(sin(dot(screenCoordinate.xy.floor(), vec2(12.99, 78.23))).mul(43758.5));

/**
 * True where this plant's share of this model covers the screen. The pattern differs from the one that clears the
 * way to your creature, so that the two do not thin the same points.
 */
function covered() {
  const share = varying(attribute('window', 'vec2'));
  const at = fract(sin(dot(screenCoordinate.xy.floor(), vec2(39.35, 11.14))).mul(24634.6));
  return at.greaterThanEqual(share.x).and(at.lessThan(share.y));
}

interface Scene {
  /** Where your creature's middle is, or far below the ground while you have none. */
  focus: ReturnType<typeof uniform<'vec3', Vector3>>;
  /** Seconds, for the wind. */
  time: ReturnType<typeof uniform<'float', number>>;
}

/** False where a point stands between the eye and your creature, so that nothing hides it. */
function outOfTheWay({ focus }: Scene) {
  const toPoint = positionWorld.sub(cameraPosition);
  const toFocus = focus.sub(cameraPosition);
  const share = dot(toPoint, toFocus).div(dot(toFocus, toFocus));
  const beside = length(toPoint.sub(toFocus.mul(saturate(share))));
  const thinned = beside.div(CLEAR_METRES).greaterThan(speckle().mul(0.4).add(0.6));
  // Behind the creature it hides nothing. Right in front of the eye it would fill the screen.
  return share
    .greaterThan(1)
    .or(thinned)
    .and(length(toPoint).greaterThan(speckle().add(0.8)));
}

/** Moves the tops of plants in the wind, by their vertex colour's first part. */
function swayed({ time }: Scene, at: Node<'vec3'>, amount: number) {
  const bend = attribute('color', 'vec3').x.mul(amount);
  const east = sin(time.mul(1.7).add(at.x.mul(0.35)).add(at.z.mul(0.2)));
  const south = sin(time.mul(1.3).add(at.z.mul(0.4)));
  return vec3(east.mul(bend), float(0), south.mul(bend).mul(0.6));
}

function leafMaterial(
  scene: Scene,
  from: number,
  to: number,
  wind: number,
  spray?: Texture,
): MeshLambertNodeMaterial {
  const material = new MeshLambertNodeMaterial({ side: DoubleSide });
  const painted = varying(attribute('color', 'vec3'));
  const part = saturate(painted.z.mul(2.2).add(painted.x.mul(0.3)));
  let color = mix(linear(from), linear(to), part);
  const stem = smoothstep(0.3, 0.45, painted.z);
  color = mix(color, linear(0x5a4a30), stem);
  material.maskNode = outOfTheWay(scene).and(covered());
  if (spray) {
    const card = texture(spray, uv());
    material.maskNode = outOfTheWay(scene).and(covered()).and(card.a.greaterThan(0.35));
    color = mix(color, linear(to), card.g.mul(0.4)).mul(card.r.mul(1.7).max(0.25));
  }
  material.colorNode = color.mul(painted.y.mul(0.75).add(0.3));
  // Light comes from the shape of the crown, the same from either side of a leaf.
  material.normalNode = transformNormalToView(vec3(0, 1, 0));
  // The position as already placed in the world, so that each plant stays where it is.
  material.positionNode = positionLocal.add(swayed(scene, positionLocal, wind));
  return material;
}

/** One model drawn in many places, each with its own share of the screen. */
function many(model: BufferGeometry, material: MeshLambertNodeMaterial, most: number) {
  // The model's own points, shared, with room beside them for the shares, which each mesh has to itself.
  const geometry = new BufferGeometry();
  geometry.index = model.index;
  for (const [name, attribute] of Object.entries(model.attributes))
    geometry.setAttribute(name, attribute);
  geometry.setAttribute('window', new InstancedBufferAttribute(new Float32Array(most * 2), 2));
  const mesh = new InstancedMesh(geometry, material, most);
  mesh.count = 0;
  // What is in view is chosen here, and the box round them all would be the whole valley.
  mesh.frustumCulled = false;
  return mesh;
}

interface Placed {
  x: number;
  z: number;
  shape: 0 | 1;
  matrix: Matrix4;
  shadow: Matrix4;
}

/** Where each plant's model and the dark patch under it go. */
function placed(valley: Valley, plants: readonly Plant[], shadowMetres: number): Placed[] {
  const up = new Vector3(0, 1, 0);
  return plants.map(({ x, z, size, turn, shape }) => {
    const { height, slope } = valley.groundAt(x, z);
    const at = new Vector3(x, height, z);
    const matrix = new Matrix4().compose(
      at,
      new Quaternion().setFromAxisAngle(up, turn * 2 * Math.PI),
      new Vector3(size, size, size),
    );
    const normal = new Vector3(-slope.x, 1, -slope.z).normalize();
    const shadow = new Matrix4().compose(
      at.clone().setY(height + 0.12),
      new Quaternion().setFromUnitVectors(up, normal),
      new Vector3(size, size, size).multiplyScalar(shadowMetres),
    );
    return { x, z, shape, matrix, shadow };
  });
}

function fill(
  mesh: InstancedMesh,
  plants: readonly Placed[],
  entries: readonly Entry[],
  part: 'matrix' | 'shadow' = 'matrix',
) {
  const shares = mesh.geometry.getAttribute('window') as InstancedBufferAttribute;
  mesh.count = entries.length;
  for (const [i, { plant, window }] of entries.entries()) {
    mesh.setMatrixAt(i, (plants[plant] as Placed)[part]);
    shares.setXY(i, ...window);
  }
  mesh.instanceMatrix.needsUpdate = true;
  shares.needsUpdate = true;
  mesh.visible = entries.length > 0;
}

interface Field {
  tile: number;
  /** Nothing grows nearer than this to the middle, where a finer field is. */
  inside: number;
  tall: number;
  /** How many blocks along each side it is cut into, to leave out those out of sight. */
  cells: number;
}

/** A field of grass, as blocks of tufts. */
interface Grass {
  meshes: Mesh[];
  /** Hides the blocks that are out of sight. */
  look(around: { x: number; z: number }, view: View): void;
}

/**
 * Tufts of grass that stay where they are in the world, while the square of them that is drawn moves with your
 * creature: a tuft that drops off one side comes back on the other.
 */
function grass(
  scene: Scene,
  model: BufferGeometry,
  count: number,
  { tile, inside, tall, cells }: Field,
  ground: { texture: Texture; side: number; half: number; spacing: number },
): Grass {
  const each = Math.round(count / (cells * cells));
  /**
   * The tufts of one block, the same every time. Where they stand is spread evenly, by stepping round each side
   * with numbers that never line up. How they are turned and how tall they are is scattered, or the tufts that
   * end early would line up in stripes.
   */
  const blockGeometry = (block: number) => {
    const geometry = new InstancedBufferGeometry();
    geometry.index = model.index;
    for (const name of ['position', 'color'])
      geometry.setAttribute(name, model.getAttribute(name) as BufferAttribute);
    geometry.instanceCount = each;
    const corner = [block % cells, Math.floor(block / cells)];
    const tufts = Float32Array.from({ length: each * 4 }, (_, i) => {
      const n = block * each + Math.floor(i / 4);
      if (i % 4 >= 2) return chance(2 * n + (i % 4));
      const share = (n * ([0.7548776662, 0.5698402909][i % 4] as number)) % 1;
      return ((corner[i % 4] as number) + share) / cells;
    });
    return geometry.setAttribute('tuft', new InstancedBufferAttribute(tufts, 4));
  };

  const tuft = attribute('tuft', 'vec4');
  const around = scene.focus.xz;
  const at = fract(tuft.xy.sub(around.div(tile)))
    .sub(0.5)
    .mul(tile)
    .add(around);
  const where = at.add(ground.half).div(ground.spacing).add(0.5).div(ground.side);
  const here = texture(ground.texture, where, 0);
  const away = length(at.sub(around));
  // Each tuft has its own distance to end at, so that the grass thins out and has no edge.
  const end = fract(tuft.z.mul(7.31)).mul(0.24).add(0.26).mul(tile);
  const edge = smoothstep(end, end.sub(tile * 0.12), away).mul(
    inside > 0 ? smoothstep(inside * 0.22, inside * 0.46, away) : 1,
  );
  const grows = smoothstep(0, 0.2, here.g.sub(tuft.w.mul(0.9)));
  const size = grows.mul(edge).mul(tuft.w.mul(0.5).add(0.8)).mul(tall);
  const turn = tuft.z.mul(6.283);
  const [cos, sine] = [turn.cos(), turn.sin()];
  const p = positionGeometry;
  const turned = vec3(p.x.mul(cos).add(p.z.mul(sine)), p.y, p.z.mul(cos).sub(p.x.mul(sine)));
  const foot = vec3(at.x, here.r, at.y);

  const material = new MeshLambertNodeMaterial({ side: DoubleSide });
  material.positionNode = foot.add(turned.mul(size)).add(swayed(scene, foot, 0.07).mul(size));
  const painted = varying(attribute('color', 'vec3'));
  const lush = varying(tuft.w);
  // Some tufts have gone a little yellow, as in any meadow.
  const tip = mix(
    mix(linear(0x8fa443), linear(0x558a36), lush),
    linear(0xb9b45a),
    smoothstep(0.72, 1, fract(lush.mul(5.7))).mul(0.7),
  );
  material.colorNode = mix(linear(0x26401a), tip, painted.x.mul(0.9).add(0.06)).mul(
    painted.z.mul(0.8).add(0.85),
  );
  material.normalNode = transformNormalToView(vec3(0, 1, 0));
  // Too short to hide anything, so none of it is cleared out of the way.
  const meshes = Array.from({ length: cells * cells }, (_, block) => {
    const mesh = new Mesh(blockGeometry(block), material);
    mesh.frustumCulled = false;
    return mesh;
  });
  return {
    meshes,
    look(around, view) {
      const seen = new Set(cellsInSight(cells, tile, around, view));
      for (const [block, mesh] of meshes.entries()) mesh.visible = seen.has(block);
    },
  };
}

async function loadModels(file: string): Promise<Models> {
  const { scene } = await new GLTFLoader().loadAsync(file);
  const models: Models = new Map();
  scene.traverse((part) => {
    if (part instanceof Mesh) models.set(part.name, part.geometry);
  });
  return models;
}

/** How the plants are drawn, once their files are here. */
interface Grown {
  /** Chooses what is in sight. */
  choose(view: View): void;
  /** Gives each model its plants, with the eye here. */
  draw(eye: { x: number; z: number }): void;
  /** Leaves out the grass out of sight, which is gathered about your creature. */
  grass(around: { x: number; z: number }, view: View): void;
}

/** Builds the plants once their files are here. */
async function grow(
  object: Group,
  valley: Valley,
  quality: Frame['quality'],
  scene: Scene,
  folder: string,
): Promise<Grown> {
  const [models, spray, bark] = await Promise.all([
    loadModels(`${folder}${quality === 'low' ? 'plants_low' : 'plants'}.glb`),
    new TextureLoader().loadAsync(`${folder}spray.png`),
    new TextureLoader().loadAsync(`${folder}bark.jpg`),
  ]);
  bark.wrapS = bark.wrapT = RepeatWrapping;
  bark.colorSpace = SRGBColorSpace;
  // The lighter set has only the simpler leaves, so up close it draws those too.
  const model = (name: string, instead = name) => {
    const found = models.get(name) ?? models.get(instead);
    if (!found) throw new Error(`no plant model called ${name}`);
    return found;
  };
  const amounts = counts[quality];

  const wood = new MeshLambertNodeMaterial();
  wood.colorNode = texture(bark, uv().mul(vec2(1.5, 0.55))).rgb.mul(
    varying(attribute('color', 'vec3')).y,
  );
  wood.maskNode = outOfTheWay(scene);
  const leaves = [
    leafMaterial(scene, 0x35661a, 0x8aa838, 0.05, spray),
    leafMaterial(scene, 0x215c34, 0x57984a, 0.05, spray),
  ] as const;
  const bush = leafMaterial(scene, 0x2c5a1c, 0x6c9438, 0.04, spray);
  const frond = leafMaterial(scene, 0x2f6a1c, 0x7fae35, 0.05);

  const trees = placed(valley, plantsOf(valley, 'tree'), 2.8);
  const shrubs = placed(valley, plantsOf(valley, 'shrub'), 1);
  const share = 'share' in amounts.ferns ? amounts.ferns.share : 1;
  const ferns = placed(
    valley,
    plantsOf(valley, 'fern').filter((_, i) => (i * 0.618) % 1 < share),
    0.6,
  );

  const sets = ([0, 1] as const).map((shape) => ({
    shape,
    near: [
      many(model(`trunk${shape}`), wood, trees.length),
      many(model(`canopy${shape}`, `canopyFar${shape}`), leaves[shape], trees.length),
    ],
    far: [
      many(model(`trunkFar${shape}`), wood, trees.length),
      many(model(`canopyFar${shape}`), leaves[shape], trees.length),
    ],
  }));
  const nearShrubs = many(model('shrub', 'shrubFar'), bush, shrubs.length);
  const farShrubs = many(model('shrubFar'), bush, shrubs.length);
  const fronds = many(model('fern'), frond, ferns.length);

  const shade = new MeshBasicNodeMaterial({
    color: 0x000000,
    transparent: true,
    depthWrite: false,
  });
  // Comes and goes with its plant.
  shade.opacityNode = smoothstep(1, 0.15, length(positionGeometry.xz))
    .mul(0.5)
    .mul(varying(attribute('window', 'vec2')).y);
  const patches = many(
    new CircleGeometry(1, 16).rotateX(-Math.PI / 2),
    shade as unknown as MeshLambertNodeMaterial,
    trees.length + shrubs.length,
  );

  const { side, data } = grassGround(valley);
  // Blending smoothly between the grid's points needs the smaller kind of number.
  const halves = Uint16Array.from(data, (value) => DataUtils.toHalfFloat(value));
  const map = new DataTexture(halves, side, side, RGFormat, HalfFloatType);
  map.minFilter = map.magFilter = LinearFilter;
  map.needsUpdate = true;
  const ground = { texture: map, side, half: valley.half, spacing: valley.spacing };
  const { tufts, tile } = amounts.grass;
  const { cells } = amounts.grass;
  const far = amounts.farGrass;
  const fine = { tile, inside: 0, cells };
  const fields = [
    grass(scene, model('grassA'), Math.round(tufts * 0.7), { ...fine, tall: 1.1 }, ground),
    grass(scene, model('grassB'), Math.round(tufts * 0.3), { ...fine, tall: 1 }, ground),
    grass(
      scene,
      model('grassFar'),
      far.tufts,
      { tile: far.tile, inside: tile, tall: 1.5, cells: far.cells },
      ground,
    ),
  ];

  object.add(
    patches,
    ...sets.flatMap((set) => [...set.near, ...set.far]),
    nearShrubs,
    farShrubs,
    fronds,
    ...fields.flatMap((field) => field.meshes),
  );

  const reach: Record<'trees' | 'shrubs' | 'ferns', Reach> = {
    trees: amounts.trees,
    shrubs: amounts.shrubs,
    ferns: { ...amounts.ferns, near: amounts.ferns.metres, far: amounts.ferns.metres },
  };
  let inSight = { trees: [] as number[], shrubs: [] as number[], ferns: [] as number[] };
  /** A plant's dark patch is as clear as the plant itself, whichever models draw it. */
  const patched = ({ near, far }: { near: Entry[]; far: Entry[] }) => {
    const clearest = new Map(near.map(({ plant, window }) => [plant, window[1]]));
    for (const { plant, window } of far) clearest.set(plant, window[1]);
    return [...clearest].map(([plant, most]): Entry => ({ plant, window: [0, most] }));
  };

  return {
    grass(around, view) {
      for (const field of fields) field.look(around, view);
    },
    choose(view) {
      inSight = {
        trees: worthDrawing(trees, view, reach.trees.far),
        shrubs: worthDrawing(shrubs, view, reach.shrubs.far),
        ferns: worthDrawing(ferns, view, reach.ferns.far),
      };
    },
    draw(eye) {
      const tree = modelled(trees, inSight.trees, eye, reach.trees);
      const shrub = modelled(shrubs, inSight.shrubs, eye, reach.shrubs);
      for (const { shape, near, far } of sets) {
        const of = (entries: Entry[]) =>
          entries.filter(({ plant }) => trees[plant]?.shape === shape);
        for (const mesh of near) fill(mesh, trees, of(tree.near));
        for (const mesh of far) fill(mesh, trees, of(tree.far));
      }
      fill(nearShrubs, shrubs, shrub.near);
      fill(farShrubs, shrubs, shrub.far);
      fill(fronds, ferns, modelled(ferns, inSight.ferns, eye, reach.ferns).near);
      // Trees and shrubs share one mesh of patches.
      const both = [...trees, ...shrubs];
      const after = patched(shrub).map((entry) => ({
        ...entry,
        plant: entry.plant + trees.length,
      }));
      fill(patches, both, [...patched(tree), ...after], 'shadow');
    },
  };
}

/**
 * Trees, shrubs, ferns and grass. They are only scenery, so the game does not wait for them, and goes on
 * without them if their files do not arrive.
 */
export function plantsView(
  valley: Valley,
  your: Object3D,
  { calm = false, folder = 'plants/' } = {},
): ScenePart {
  const object = new Group();
  const scene: Scene = { focus: uniform(new Vector3()), time: uniform(0) };
  let grown: Grown | undefined;
  let last: View | undefined;
  let drawnFrom: View | undefined;
  const ahead = new Vector3();

  return {
    object,
    setup({ quality, renderer }) {
      grow(object, valley, quality, scene, folder).then(
        (plants) => {
          grown = plants;
          // Says on the page that they are there, as `data-drawn` does for the first picture.
          renderer.domElement.dataset.planted = '';
        },
        (error: unknown) => console.warn('playing without plants', error),
      );
    },
    update({ camera, serverSeconds }) {
      const { x, y, z } = your.position;
      // With no creature of your own yet, nothing needs clearing, and the grass is under the eye.
      if (your.visible) scene.focus.value.set(x, y + 0.9, z);
      else scene.focus.value.set(camera.position.x, -1000, camera.position.z);
      scene.time.value = calm ? 0 : serverSeconds % 3600;
      if (!grown) return;
      camera.getWorldDirection(ahead);
      const flat = Math.hypot(ahead.x, ahead.z) || 1;
      const view = {
        x: camera.position.x,
        z: camera.position.z,
        ahead: { x: ahead.x / flat, z: ahead.z / flat },
        widest: widestOf(camera),
      };
      const around = { x: scene.focus.value.x, z: scene.focus.value.z };
      // Worked out every frame, so it needs far less to spare than what is chosen now and then.
      grown.grass(around, { ...view, widest: widestOf(camera, GRASS_SPARE_ANGLE) });
      const same =
        last &&
        Math.hypot(view.x - last.x, view.z - last.z) < AGAIN_METRES &&
        view.ahead.x * last.ahead.x + view.ahead.z * last.ahead.z > AGAIN_TURN &&
        view.widest === last.widest;
      if (!same) {
        grown.choose(view);
        last = view;
      } else if (drawnFrom && Math.hypot(view.x - drawnFrom.x, view.z - drawnFrom.z) < STEP_METRES)
        return;
      grown.draw(view);
      drawnFrom = view;
    },
  };
}

/** The cosine of the angle from straight ahead to the side of the screen, with some to spare. */
function widestOf(camera: Frame['camera'], spare = SPARE_ANGLE): number {
  const { elements } = camera.projectionMatrix;
  const toSide = Math.atan(1 / (elements[0] as number));
  return Math.cos(Math.min(Math.PI, toSide + spare));
}
