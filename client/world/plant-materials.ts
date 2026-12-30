import {
  attribute,
  bool,
  dot,
  float,
  fract,
  mix,
  normalWorld,
  positionLocal,
  positionWorld,
  saturate,
  screenCoordinate,
  sin,
  smoothstep,
  texture,
  transformNormalToView,
  type uniform,
  uv,
  varying,
  vec2,
  vec3,
} from 'three/tsl';
import {
  BufferGeometry,
  Color,
  DoubleSide,
  InstancedBufferAttribute,
  InstancedMesh,
  MeshLambertNodeMaterial,
  type Node,
  type Texture,
  type Vector3,
} from 'three/webgpu';
import { leavesShow, lowShows, type Sight, trunkShows } from './clearance.ts';
import { shining } from './shine.ts';
import { bent, type Gives, type Touch } from './touch/bend.ts';

export const linear = (hex: number) => {
  const { r, g, b } = new Color(hex);
  return vec3(r, g, b);
};

/**
 * True where this plant's share of this model covers the screen. The pattern differs from the one that clears the
 * way to your creature, so that the two do not thin the same points.
 */
function covered() {
  const share = varying(attribute('window', 'vec4'));
  const at = fract(sin(dot(screenCoordinate.xy.floor(), vec2(39.35, 11.14))).mul(24634.6));
  return at.greaterThanEqual(share.x).and(at.lessThan(share.y));
}

export interface Scene {
  /** Where your creature's middle is, or far below the ground while you have none. */
  focus: ReturnType<typeof uniform<'vec3', Vector3>>;
  /** Seconds, for the wind. */
  time: ReturnType<typeof uniform<'float', number>>;
  /** What must be seen past the plants. Without it, only what is right at the eye is cleared. */
  sight?: Sight;
  /** Where creatures have just been. Without it, nothing gives way. */
  touch?: Touch;
}

/** Moves the tops of plants in the wind, by their vertex colour's first part. */
export function swayed({ time }: Scene, at: Node<'vec3'>, amount: number) {
  const bend = attribute('color', 'vec3').x.mul(amount);
  const east = sin(time.mul(1.7).add(at.x.mul(0.35)).add(at.z.mul(0.2)));
  const south = sin(time.mul(1.3).add(at.z.mul(0.4)));
  return vec3(east.mul(bend), float(0), south.mul(bend).mul(0.6));
}

/** The place a point moves to when its plant gives way. Shadows are thrown from there too. */
function givingWay({ touch }: Scene, at: Node<'vec3'>, gives: Parts['gives']) {
  return touch && gives ? at.add(bent(touch, gives)) : at;
}

interface Parts {
  stem?: number;
  accent?: [number, number];
  veins?: boolean;
  /** Grows low, and so is never cleared for your creature. */
  low?: boolean;
  /** How it gives way to what touches it. */
  gives?: Exclude<Gives, 'grass'>;
}

export function leafMaterial(
  scene: Scene,
  from: number,
  to: number,
  wind: number,
  spray?: Texture,
  /** Whether the sun shines through the leaves, as on High. */
  translucent = false,
  /**
   * The colors of the stem, and of a flower's bells or a mushroom's cap, from shaded to lit. A big leaf shows its
   * veins.
   */
  { stem: stalk = 0x5a4a30, accent, veins = false, low = false, gives }: Parts = {},
): MeshLambertNodeMaterial {
  const material = new MeshLambertNodeMaterial({ side: DoubleSide });
  const painted = varying(attribute('color', 'vec3'));
  const part = saturate(painted.z.mul(2.2).add(painted.x.mul(0.3)));
  let color = mix(linear(from), linear(to), part);
  const stem = smoothstep(0.3, 0.45, painted.z);
  color = mix(color, linear(stalk), stem);
  if (accent) {
    const [shaded, lit] = accent;
    const flower = mix(linear(shaded), linear(lit), smoothstep(0.5, 1, painted.y));
    color = mix(color, flower, smoothstep(0.72, 0.9, painted.z));
  }
  if (veins) {
    const aside = uv().x.sub(0.5).abs();
    const rib = smoothstep(0.03, 0.008, aside);
    const sides = smoothstep(0.8, 0.98, sin(uv().y.sub(aside.mul(0.9)).mul(78)));
    color = color.mul(sides.mul(0.4).add(rib.mul(0.8)).mul(stem.oneMinus()).add(0.92));
  }
  const shows = () => (low ? lowShows() : leavesShow(scene.sight));
  material.maskNode = shows().and(covered());
  // A shadow is of the whole leaf, however much of it is cleared from the eye's view.
  material.maskShadowNode = bool(true);
  if (spray) {
    const card = texture(spray, uv());
    material.maskNode = shows().and(covered()).and(card.a.greaterThan(0.35));
    material.maskShadowNode = card.a.greaterThan(0.35);
    color = mix(color, linear(to), card.g.mul(0.4)).mul(card.r.mul(1.7).max(0.25));
  }
  material.colorNode = color.mul(painted.y.mul(0.75).add(0.3));
  if (translucent) material.emissiveNode = shining(color);
  // Light comes from the shape of the crown, the same from either side of a leaf.
  material.normalNode = transformNormalToView(vec3(0, 1, 0));
  // The position as already placed in the world, so that each plant stays where it is.
  material.positionNode = givingWay(
    scene,
    positionLocal.add(swayed(scene, positionLocal, wind)),
    gives,
  );
  return material;
}

export function woodMaterial(
  scene: Scene,
  bark: Texture,
  /** Whether it is a tree's trunk, which is see-through as a whole. Other wood thins like leaves. */
  isTrunk = false,
  gives?: Parts['gives'],
): MeshLambertNodeMaterial {
  const wood = new MeshLambertNodeMaterial();
  wood.colorNode = texture(bark, uv().mul(vec2(1.5, 0.55))).rgb.mul(
    varying(attribute('color', 'vec3')).y,
  );
  wood.maskNode = (isTrunk ? trunkShows(scene.sight) : leavesShow(scene.sight)).and(covered());
  wood.maskShadowNode = bool(true);
  if (gives) wood.positionNode = givingWay(scene, positionLocal, gives);
  return wood;
}

/** Grey stone, with moss wherever it faces the sky. */
export function rockMaterial(stone: Texture): MeshLambertNodeMaterial {
  const material = new MeshLambertNodeMaterial();
  const at = positionWorld.mul(0.55);
  const facing = normalWorld.abs().pow(4);
  const share = facing.div(facing.x.add(facing.y).add(facing.z));
  const grain = texture(stone, at.zy)
    .mul(share.x)
    .add(texture(stone, at.xz).mul(share.y))
    .add(texture(stone, at.xy).mul(share.z)).rgb;
  const moss = smoothstep(0.35, 0.8, normalWorld.y.add(grain.y.mul(0.9)).sub(0.15));
  const green = mix(linear(0x3f6a1c), linear(0x74962c), grain.y.mul(2).min(1));
  material.colorNode = mix(grain.mul(vec3(1.5, 1.4, 1.25)), green, moss.mul(0.9)).mul(
    varying(attribute('color', 'vec3')).y,
  );
  material.maskNode = lowShows().and(covered());
  material.maskShadowNode = bool(true);
  return material;
}

/** One model drawn in many places, each with its own share of the screen. */
export function many(model: BufferGeometry, material: MeshLambertNodeMaterial, most: number) {
  // The model's own points, shared, with room beside them for the shares, which each mesh has to itself.
  const geometry = new BufferGeometry();
  geometry.index = model.index;
  for (const [name, attribute] of Object.entries(model.attributes))
    geometry.setAttribute(name, attribute);
  // Each plant's share of the screen, and where it stands.
  geometry.setAttribute('window', new InstancedBufferAttribute(new Float32Array(most * 4), 4));
  // The height of the ground it stands on.
  geometry.setAttribute('root', new InstancedBufferAttribute(new Float32Array(most), 1));
  const mesh = new InstancedMesh(geometry, material, most);
  mesh.count = 0;
  // What is in view is chosen here, and the box round them all would be the whole valley.
  mesh.frustumCulled = false;
  return mesh;
}
