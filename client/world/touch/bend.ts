import {
  abs,
  attribute,
  cos,
  exp,
  float,
  max,
  mix,
  positionLocal,
  sin,
  smoothstep,
  step,
  texture,
  uniform,
  vec2,
  vec3,
  vec4,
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
  const map = new TouchMap(touch.map);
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
    calm,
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

/** What is felt here: which way it was pushed, how hard and how many seconds ago. */
function feltAt(touched: Touch, held: DataTexture, at: Node<'vec2'>) {
  const { metres, memorySeconds } = touch.map;
  const here = texture(held, at.div(metres), 0);
  // The map repeats, so what is far from its middle would read a mark from somewhere else.
  const off = abs(at.sub(touched.middle));
  const inside = step(max(off.x, off.y), float(metres / 2 - 1));
  const away = here.xy.mul(255).sub(128).div(127);
  return vec4(away, here.z.mul(inside), here.w.mul(memorySeconds));
}

/** From 1 while it is held down to 0 once it has come back up. */
const still = (age: Node<'float'>, { holdSeconds, backSeconds }: (typeof give)[Gives]) =>
  smoothstep(holdSeconds, backSeconds, age).oneMinus();

/** The strongest of what is felt at this spot and, for a wide plant, round it. */
function felt(touched: Touch, held: DataTexture, spot: Node<'vec2'>, kind: Gives) {
  const numbers = give[kind];
  const reach = touched.simple ? 0 : numbers.reachMetres;
  let best: Node<'vec4'> = feltAt(touched, held, spot);
  if (!reach) return best;
  for (const [east, south] of [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ] as const) {
    const tap = feltAt(touched, held, spot.add(vec2(east * reach, south * reach)));
    const stronger = step(best.z.mul(still(best.w, numbers)), tap.z.mul(still(tap.w, numbers)));
    best = mix(best, tap, stronger);
  }
  return best;
}

/**
 * How far a plant's points move when it gives way. It tips over from where it stands, more the higher up, and each
 * plant of its kind goes as one.
 */
export function bent(touched: Touch, kind: Exclude<Gives, 'grass'>) {
  const numbers = give[kind];
  const spot = attribute('window', 'vec4').zw;
  const high = max(positionLocal.y.sub(attribute('root', 'float')), 0);
  const found = felt(touched, touched.body, spot, kind);
  const age = found.w;
  let angle = found.z.mul(still(age, numbers)).mul(numbers.lean);
  if (!touched.calm)
    angle = angle.add(
      found.z
        .mul(numbers.wobble)
        .mul(sin(age.mul(11)))
        .mul(exp(age.mul(-1.6)))
        .mul(smoothstep(0, 0.2, age)),
    );
  const tipped = angle.mul(smoothstep(0, 0.5, high));
  const aside = found.xy.mul(sin(tipped)).mul(high);
  const down = cos(tipped).sub(1).mul(high).mul(found.xy.length().min(1));
  return vec3(aside.x, down, aside.y);
}

/** For a tuft of grass standing here: which way it is laid, and how far, from 0 to 1. */
export function trodden(touched: Touch, spot: Node<'vec2'>) {
  const found = felt(touched, touched.ground, spot, 'grass');
  const lain = found.z.mul(still(found.w, give.grass));
  return {
    flat: lain.mul(give.grass.flat),
    aside: found.xy.mul(lain).mul(give.grass.aside),
  };
}
