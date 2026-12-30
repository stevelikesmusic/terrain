import { plantsOf } from '@terrain/shared/world/plants.ts';
import type { theValley } from '@terrain/shared/world/valley.ts';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import {
  attribute,
  fract,
  length,
  mix,
  positionGeometry,
  sin,
  smoothstep,
  texture,
  transformNormalToView,
  uniform,
  varying,
  vec3,
} from 'three/tsl';
import {
  type BufferAttribute,
  type BufferGeometry,
  CircleGeometry,
  DataTexture,
  DataUtils,
  DoubleSide,
  Group,
  HalfFloatType,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  LinearFilter,
  Mesh,
  MeshBasicNodeMaterial,
  MeshLambertNodeMaterial,
  type Node,
  type Object3D,
  RepeatWrapping,
  RGFormat,
  SRGBColorSpace,
  type Texture,
  TextureLoader,
  Vector3,
} from 'three/webgpu';
import type { Frame, ScenePart } from '../view/view.ts';
import { theCover } from './cover-texture.ts';
import { distanceView } from './distance-view.ts';
import { cellsInSight } from './grass-cells.ts';
import { grassGround } from './grass-ground.ts';
import { fill, placed } from './instances.ts';
import {
  AGAIN_METRES,
  type Entry,
  modelled,
  type Reach,
  refills,
  type View,
  worthDrawing,
} from './plant-choice.ts';
import counts from './plant-counts.json' with { type: 'json' };
import { leafMaterial, linear, many, type Scene, swayed, woodMaterial } from './plant-materials.ts';
import { SHADOWS_ONLY } from './shadow-place.ts';
import { shining } from './shine.ts';
import { chance } from './sky-light.ts';
import { undergrowthView } from './undergrowth-view.ts';

type Valley = ReturnType<typeof theValley>;
type Models = Map<string, BufferGeometry>;

/** What is in sight is also chosen again after the eye has turned this much. */
const AGAIN_TURN = Math.cos(0.15);
const GRASS_SPARE_ANGLE = 0.2;
/** How much wider than the screen the plants are chosen, so that none appear at its edges while turning. */
const SPARE_ANGLE = 0.5;

interface Field {
  tile: number;
  /** Nothing grows nearer than this to the middle, where a finer field is. */
  inside: number;
  tall: number;
  /** How many blocks along each side it is cut into, to leave out those out of sight. */
  cells: number;
  edge: Edge;
}

/**
 * How a field thins out, in shares of its width. Each tuft ends somewhere within `scatter` of half the width, and
 * shrinks away over `over`. A field around a finer one grows in between the two shares in `inside`.
 */
interface Edge {
  scatter: number;
  over: number;
  inside: number[];
}

/** A field of grass, as blocks of tufts. */
interface Grass {
  meshes: Mesh[];
  /** Hides the blocks that are out of sight. */
  look(around: { x: number; z: number }, view: View): void;
}

/** Broad patches of fresher and of drier grass, as a meadow has: what the color is multiplied by. */
function patches(at: Node<'vec2'>) {
  const patch = varying(
    sin(at.x.mul(0.21).add(sin(at.y.mul(0.13)).mul(2))).mul(
      sin(at.y.mul(0.17).add(at.x.mul(0.07))),
    ),
  );
  const fresher = patch.mul(0.22).add(1);
  return vec3(fresher, fresher, patch.mul(-0.2).add(1));
}

/**
 * Tufts of grass that stay where they are in the world, while the square of them that is drawn moves with your
 * creature: a tuft that drops off one side comes back on the other.
 */
function grass(
  scene: Scene,
  model: BufferGeometry,
  count: number,
  { tile, inside, tall, cells, edge: thins }: Field,
  ground: { texture: Texture; side: number; half: number; spacing: number },
  lush: boolean,
  dirtAt?: (place: Node<'vec2'>) => Node<'float'>,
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
  // Where tufts are many, each ends at its own distance, so that the grass has no edge to see. Where they are
  // few, that would leave too little of it.
  const end = fract(tuft.z.mul(7.31))
    .mul(thins.scatter)
    .add(0.5 - thins.scatter)
    .mul(tile);
  const [bare = 0, grown = 0] = thins.inside;
  const edge = smoothstep(end, end.sub(tile * thins.over), away).mul(
    inside > 0 ? smoothstep(inside * bare, inside * grown, away) : 1,
  );
  // None grows on a path.
  const share = dirtAt ? here.g.mul(dirtAt(at).mul(2).oneMinus().max(0)) : here.g;
  const grows = smoothstep(0, 0.2, share.sub(tuft.w.mul(0.9)));
  const size = grows.mul(edge).mul(tuft.w.mul(0.5).add(0.8)).mul(tall);
  const turn = tuft.z.mul(6.283);
  const [cos, sine] = [turn.cos(), turn.sin()];
  const p = positionGeometry;
  const turned = vec3(p.x.mul(cos).add(p.z.mul(sine)), p.y, p.z.mul(cos).sub(p.x.mul(sine)));
  const foot = vec3(at.x, here.r, at.y);

  const material = new MeshLambertNodeMaterial({ side: DoubleSide });
  material.positionNode = foot.add(turned.mul(size)).add(swayed(scene, foot, 0.07).mul(size));
  const painted = varying(attribute('color', 'vec3'));
  const own = varying(tuft.w);
  // Fresher and brighter on High.
  const [pale, deep, yellowed, root] = lush
    ? [0xa9c94a, 0x63a838, 0xc4c058, 0x35581c]
    : [0x8fa443, 0x558a36, 0xb9b45a, 0x26401a];
  // Some tufts have gone a little yellow, as in any meadow.
  const tip = mix(
    mix(linear(pale), linear(deep), own),
    linear(yellowed),
    smoothstep(0.72, 1, fract(own.mul(5.7))).mul(0.7),
  );
  const blade = mix(linear(root), tip, painted.x.mul(0.9).add(0.06)).mul(
    painted.z.mul(0.8).add(0.85),
  );
  material.colorNode = lush ? blade.mul(patches(at)) : blade;
  material.normalNode = transformNormalToView(vec3(0, 1, 0));
  // The sun comes through the blades, most at their thin tips.
  if (lush) material.emissiveNode = shining(tip).mul(painted.x);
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
  /** How far each kind of plant is drawn, and how it blends. */
  reaches: readonly Reach[];
  /** Gathers what casts shadows round here. */
  shade(around: { x: number; z: number }): void;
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
  const thin = quality === 'high';
  const [models, spray, bark, rock] = await Promise.all([
    loadModels(`${folder}${quality === 'low' ? 'plants_low' : 'plants'}.glb`),
    new TextureLoader().loadAsync(`${folder}spray.png`),
    new TextureLoader().loadAsync(`${folder}bark.jpg`),
    thin ? new TextureLoader().loadAsync(`${folder}rock.jpg`) : undefined,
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

  const wood = woodMaterial(scene, bark);
  if (rock) {
    rock.wrapS = rock.wrapT = RepeatWrapping;
    rock.colorSpace = SRGBColorSpace;
  }
  const leaves = [
    leafMaterial(scene, 0x35661a, 0x8aa838, 0.05, spray, thin),
    leafMaterial(scene, 0x215c34, 0x57984a, 0.05, spray, thin),
  ] as const;
  const bush = leafMaterial(scene, 0x2c5a1c, 0x6c9438, 0.04, spray, thin);
  const frond = leafMaterial(scene, 0x2f6a1c, 0x7fae35, 0.05, undefined, thin);

  const offPaths = ({ x, z }: { x: number; z: number }) =>
    quality !== 'high' || theCover(valley).at(x, z).dirt === 0;
  const vine = leafMaterial(scene, 0x3a6a1c, 0x86aa38, 0.09, undefined, thin);

  // High has four crowns for its trees, and Low two.
  const forms: number[] = thin ? [0, 1, 2, 3] : [0, 1];
  const grownTrees = plantsOf(valley, 'tree');
  const trees = placed(
    valley,
    thin ? grownTrees.map((tree) => ({ ...tree, shape: tree.crown })) : grownTrees,
    2.8,
  );
  const shrubs = placed(valley, plantsOf(valley, 'shrub').filter(offPaths), 1);
  const share = 'share' in amounts.ferns ? amounts.ferns.share : 1;
  const ferns = placed(
    valley,
    plantsOf(valley, 'fern')
      .filter((_, i) => (i * 0.618) % 1 < share)
      .filter(offPaths),
    0.6,
  );

  const sets = forms.map((shape) => {
    const crown = leaves[shape % 2] as MeshLambertNodeMaterial;
    return {
      shape,
      near: [
        many(model(`trunk${shape}`), wood, trees.length),
        many(model(`canopy${shape}`, `canopyFar${shape}`), crown, trees.length),
        ...(thin ? [many(model(`vines${shape}`), vine, trees.length)] : []),
      ],
      far: [
        many(model(`trunkFar${shape}`), wood, trees.length),
        many(model(`canopyFar${shape}`), crown, trees.length),
      ],
    };
  });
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
  const fine = { tile, inside: 0, cells, edge: amounts.grassEdge };
  const cover = thin ? theCover(valley) : undefined;
  const dirtAt = cover && ((place: Node<'vec2'>) => cover.sampled(place).x);
  const thick = 'thickGrass' in amounts ? amounts.thickGrass : undefined;
  const distant = quality === 'high' && distanceView(valley, grownTrees, counts.high.distance);
  const low =
    rock &&
    undergrowthView(valley, scene, model, rock, grownTrees, {
      wood,
      leaves: leaves[0],
      bush,
    });
  const fields = [
    // Close round your creature, more of it again.
    ...(thick
      ? [
          grass(
            scene,
            model('grassA'),
            thick.tufts,
            { ...fine, ...thick, tall: 1.2 },
            ground,
            thin,
            dirtAt,
          ),
        ]
      : []),
    grass(
      scene,
      model('grassA'),
      Math.round(tufts * 0.7),
      { ...fine, tall: 1.1 },
      ground,
      thin,
      dirtAt,
    ),
    grass(
      scene,
      model('grassB'),
      Math.round(tufts * 0.3),
      { ...fine, tall: 1 },
      ground,
      thin,
      dirtAt,
    ),
    grass(
      scene,
      model('grassFar'),
      far.tufts,
      { tile: far.tile, inside: tile, tall: 1.5, cells: far.cells, edge: amounts.grassEdge },
      ground,
      thin,
      dirtAt,
    ),
  ];

  /** Trees and shrubs round the focus that only cast shadows, so that those behind the eye cast them too. */
  const shadowCasters = () => {
    const only = (name: string, material: Parameters<typeof many>[1], most: number) => {
      const mesh = many(model(name), material, most);
      mesh.layers.set(SHADOWS_ONLY);
      mesh.castShadow = true;
      return mesh;
    };
    const kinds = [
      ...forms.map((shape) => ({
        plants: trees.filter((tree) => tree.shape === shape),
        meshes: [
          only(`trunkFar${shape}`, wood, trees.length),
          only(`canopyFar${shape}`, leaves[shape % 2] as MeshLambertNodeMaterial, trees.length),
        ],
      })),
      { plants: shrubs, meshes: [only('shrubFar', bush, shrubs.length)] },
    ];
    let filledAt: { x: number; z: number } | undefined;
    return {
      meshes: kinds.flatMap(({ meshes }) => meshes),
      about({ x, z }: { x: number; z: number }) {
        if (filledAt && Math.hypot(x - filledAt.x, z - filledAt.z) < AGAIN_METRES) return;
        filledAt = { x, z };
        const reach = counts.high.shadows.trees;
        for (const { plants, meshes } of kinds) {
          const near = plants.flatMap((plant, i): Entry[] =>
            Math.hypot(plant.x - x, plant.z - z) < reach ? [{ plant: i, window: [0, 1] }] : [],
          );
          for (const mesh of meshes) fill(mesh, plants, near);
        }
      },
    };
  };
  const casters = quality === 'high' ? shadowCasters() : undefined;
  for (const field of fields)
    for (const mesh of field.meshes) mesh.receiveShadow = casters !== undefined;
  // Trunks, shrubs and ferns lie in shade like the ground round them. Crowns don't: their leaves would streak.
  for (const set of sets)
    for (const mesh of [...set.near.slice(0, 1), ...set.far.slice(0, 1)]) mesh.receiveShadow = true;
  for (const mesh of [nearShrubs, farShrubs, fronds]) mesh.receiveShadow = true;

  object.add(
    ...(casters?.meshes ?? []),
    patches,
    ...sets.flatMap((set) => [...set.near, ...set.far]),
    nearShrubs,
    farShrubs,
    fronds,
    ...(low?.meshes ?? []),
    ...(distant ? distant.meshes : []),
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
    reaches: [...Object.values(reach), ...(low?.reaches ?? [])],
    shade(around) {
      casters?.about(around);
      low?.shade(around);
    },
    grass(around, view) {
      for (const field of fields) field.look(around, view);
    },
    choose(view) {
      low?.choose(view);
      inSight = {
        trees: worthDrawing(trees, view, reach.trees.far),
        shrubs: worthDrawing(shrubs, view, reach.shrubs.far),
        ferns: worthDrawing(ferns, view, reach.ferns.far),
      };
    },
    draw(eye) {
      low?.draw(eye);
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
      // High shades the ground itself, so only shrubs keep their patch.
      fill(patches, both, thin ? after : [...patched(tree), ...after], 'shadow');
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
      grown.shade(around);
      grown.grass(around, { ...view, widest: widestOf(camera, GRASS_SPARE_ANGLE) });
      const same =
        last &&
        Math.hypot(view.x - last.x, view.z - last.z) < AGAIN_METRES &&
        view.ahead.x * last.ahead.x + view.ahead.z * last.ahead.z > AGAIN_TURN &&
        view.widest === last.widest;
      if (!same) {
        grown.choose(view);
        last = view;
      }
      const moved = drawnFrom ? Math.hypot(view.x - drawnFrom.x, view.z - drawnFrom.z) : 0;
      if (!refills({ chose: !same, moved }, grown.reaches)) return;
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
