import {
  abs,
  attribute,
  cos,
  float,
  max,
  positionLocal,
  saturate,
  sin,
  smoothstep,
  texture,
  uniform,
  vec2,
  vec3,
} from 'three/tsl';
import {
  DataTexture,
  LinearFilter,
  type Node,
  RepeatWrapping,
  RGBAFormat,
  UnsignedByteType,
  Vector2,
} from 'three/webgpu';
import give from './give.json' with { type: 'json' };
import touch from './touch.json' with { type: 'json' };
import { TouchMap } from './touch-map.ts';

/* The touch map on the graphics card, and how each kind of plant gives way to it. */

export type Gives = keyof typeof give;

export interface TouchOptions {
  /** With reduced motion, and on Low, plants bend but don't wobble. */
  calm?: boolean;
  /** On Low a plant only feels what is at its own spot. */
  simple?: boolean;
}

export function newTouch({ calm = false, simple = false }: TouchOptions = {}) {
  const map = new TouchMap(touch.map, calm);
  const { texels } = touch.map;
  const sheet = (layer: 'ground' | 'body') => {
    const held = new DataTexture(map.data(layer), texels, texels, RGBAFormat, UnsignedByteType);
    held.wrapS = held.wrapT = RepeatWrapping;
    held.minFilter = held.magFilter = LinearFilter;
    held.needsUpdate = true;
    return held;
  };
  const ground = sheet('ground');
  const body = sheet('body');
  const middle = uniform(new Vector2());
  let shown = map.version;
  return {
    map,
    ground,
    body,
    middle,
    simple,
    /** Hands what has changed to the graphics card. */
    show(around: { x: number; z: number }) {
      middle.value.set(around.x, around.z);
      if (map.version === shown) return;
      shown = map.version;
      ground.needsUpdate = body.needsUpdate = true;
    },
  };
}

export type Touch = ReturnType<typeof newTouch>;

/** What is felt here: which way it is pushed, and how far over, from -0.5 to 1.5. */
function feltAt(touched: Touch, held: DataTexture, at: Node<'vec2'>) {
  const { metres } = touch.map;
  const here = texture(held, at.div(metres), 0);
  // The map repeats, so what is far from its middle would read a mark from somewhere else.
  const off = abs(at.sub(touched.middle));
  const inside = smoothstep(metres / 2 - 3, metres / 2 - 1, max(off.x, off.y)).oneMinus();
  const away = here.xy.mul(255).sub(128).div(127);
  return vec3(away, here.z.mul(255).sub(64).div(128).mul(inside));
}

/**
 * What is felt at this spot and, for a wide plant, round it. The places are blended, each counting for more the
 * further over it is, so that the plant never jumps from one to another.
 */
function felt(touched: Touch, held: DataTexture, spot: Node<'vec2'>, kind: Gives) {
  const reach = touched.simple ? 0 : give[kind].reachMetres;
  const middle = feltAt(touched, held, spot);
  if (!reach) return middle;
  const taps = [
    middle,
    ...[
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ].map(([east = 0, south = 0]) =>
      feltAt(touched, held, spot.add(vec2(east * reach, south * reach))),
    ),
  ];
  let sum: Node<'vec3'> = vec3(0, 0, 0);
  let count: Node<'float'> = float(0.0001);
  for (const tap of taps) {
    const counts = tap.z.mul(tap.z);
    sum = sum.add(tap.mul(counts));
    count = count.add(counts);
  }
  return sum.div(count);
}

/**
 * How far a plant's points move when it gives way. It tips over from where it stands, more the higher up, and each
 * plant of its kind goes as one.
 */
export function bent(touched: Touch, kind: Exclude<Gives, 'grass'>) {
  const spot = attribute('window', 'vec4').zw;
  const high = max(positionLocal.y.sub(attribute('root', 'float')), 0);
  const found = felt(touched, touched.body, spot, kind);
  const tipped = found.z.mul(give[kind].lean).mul(smoothstep(0, 0.5, high));
  const aside = found.xy.mul(sin(tipped)).mul(high);
  const down = cos(tipped).sub(1).mul(high).mul(found.xy.length().min(1));
  return vec3(aside.x, down, aside.y);
}

/** For a tuft of grass standing here: which way it is laid, and how far, from 0 to 1. */
export function trodden(touched: Touch, spot: Node<'vec2'>) {
  const found = felt(touched, touched.ground, spot, 'grass');
  // Even a small creature's trail shows: grass is soft.
  const lain = saturate(found.z.mul(2));
  return {
    flat: lain.mul(give.grass.flat),
    aside: found.xy.mul(lain).mul(give.grass.aside),
  };
}
