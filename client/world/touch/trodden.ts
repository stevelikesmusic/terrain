import { abs, max, saturate, smoothstep, texture, uniform } from 'three/tsl';
import {
  DataTexture,
  LinearFilter,
  type Node,
  RepeatWrapping,
  RGBAFormat,
  UnsignedByteType,
  Vector2,
} from 'three/webgpu';
import touch from './touch.json' with { type: 'json' };
import { TouchMap } from './touch-map.ts';

/* The touch map on the graphics card, and how the grass gives way to it. */

export function newTouch() {
  const map = new TouchMap(touch.map);
  const { texels } = touch.map;
  const sheet = new DataTexture(map.data, texels, texels, RGBAFormat, UnsignedByteType);
  sheet.wrapS = sheet.wrapT = RepeatWrapping;
  sheet.minFilter = sheet.magFilter = LinearFilter;
  sheet.needsUpdate = true;
  const middle = uniform(new Vector2());
  let shown = map.version;
  return {
    map,
    sheet,
    middle,
    /** Hands what has changed to the graphics card. */
    show(around: { x: number; z: number }) {
      middle.value.set(around.x, around.z);
      if (map.version === shown) return;
      shown = map.version;
      sheet.needsUpdate = true;
    },
  };
}

export type Touch = ReturnType<typeof newTouch>;

/** For a tuft of grass standing here: which way it is laid, and how far, from 0 to 1. */
export function trodden(touched: Touch, spot: Node<'vec2'>) {
  const { metres } = touch.map;
  const here = texture(touched.sheet, spot.div(metres), 0);
  // The map repeats, so what is far from its middle would read a mark from somewhere else.
  const off = abs(spot.sub(touched.middle));
  const inside = smoothstep(metres / 2 - 3, metres / 2 - 1, max(off.x, off.y)).oneMinus();
  const away = here.xy.mul(255).sub(128).div(127);
  // Even a small creature's trail shows: grass is soft.
  const lain = saturate(here.z.mul(inside).mul(2));
  return {
    flat: lain.mul(touch.grass.flat),
    aside: away.mul(lain).mul(touch.grass.aside),
  };
}
