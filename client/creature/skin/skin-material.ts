import {
  abs,
  attribute,
  cross,
  dFdx,
  dFdy,
  dot,
  float,
  fwidth,
  length,
  max,
  mix,
  normalView,
  normalize,
  positionView,
  pow,
  select,
  smoothstep,
  texture,
  varying,
  vec3,
} from 'three/tsl';
import {
  DataTexture,
  LinearFilter,
  LinearMipmapLinearFilter,
  type MeshStandardNodeMaterial,
  type Node,
  RepeatWrapping,
  Texture,
} from 'three/webgpu';
import type { Quality } from '../../view/settings.ts';
import { GONE, PAINTED_FROM, patternPicture } from './pattern-picture.ts';

// How a skin is painted, for each point of the screen, from what each corner of a body wears (`dress.ts`). All bodies
// share it, so a creature with another skin never makes the picture wait.

const PATTERN_POINTS = 256;
/** Scales stand out no further than this, as a slope. */
const STEEPEST = 1.2;

const repeated = <T extends Texture>(picture: T): T => {
  picture.wrapS = picture.wrapT = RepeatWrapping;
  picture.minFilter = LinearMipmapLinearFilter;
  picture.magFilter = LinearFilter;
  picture.generateMipmaps = true;
  picture.needsUpdate = true;
  return picture;
};

/** Which way each scale leans, and how high it stands. Even skin, until the picture has come. */
const grain = texture(repeated(new DataTexture(new Uint8Array([128, 128, 160, 255]), 1, 1)));
const patterns = texture(
  repeated(new DataTexture(patternPicture(PATTERN_POINTS), PATTERN_POINTS, PATTERN_POINTS)),
);

const GRAINS: Record<Quality, string> = {
  high: new URL('./files/grain-high.jpg', import.meta.url).href,
  low: new URL('./files/grain-low.jpg', import.meta.url).href,
};
let coming: Promise<void> | undefined;

/** Fetches the grain of the skin, once for all bodies. Without it, skins are only smoother, so nobody has to wait. */
export function loadGrain(quality: Quality): Promise<void> {
  coming ??= fetchPicture(GRAINS[quality]).then(
    (picture) => {
      grain.value = repeated(picture);
      grain.value.anisotropy = quality === 'high' ? 8 : 2;
    },
    (error) => console.error(error),
  );
  return coming;
}

/** Not with three's TextureLoader: the page would not count as loaded until its picture has come. */
async function fetchPicture(address: string): Promise<Texture> {
  const answer = await fetch(address);
  if (!answer.ok) throw new Error(`The grain of the skin was answered with ${answer.status}`);
  const picture = await createImageBitmap(await answer.blob(), {
    imageOrientation: 'flipY',
    premultiplyAlpha: 'none',
    colorSpaceConversion: 'none',
  });
  const loaded = new Texture(picture);
  loaded.flipY = false;
  return loaded;
}

/** Paints this material with whatever skin the body wears that is drawn with it. */
export function wearSkin(material: MeshStandardNodeMaterial): void {
  const color = varying(attribute<'vec3'>('color', 'vec3'));
  const accent = varying(attribute<'vec4'>('accent', 'vec4'));
  const chart = varying(attribute<'vec4'>('chart', 'vec4'));
  const marks = varying(attribute<'vec4'>('marks', 'vec4'));
  const place = varying(attribute<'vec3'>('place', 'vec3'));
  const facing = varying(attribute<'vec3'>('facing', 'vec3'));
  const [shows, leg, stands] = [marks.x, marks.y, marks.z];
  const isSkin = smoothstep(0, 0.1, stands);

  // The grain is laid on from three sides. It lies still on the skin, since `place` doesn't move with the body.
  const sides = pow(abs(facing), vec3(4)).toVar();
  const share = sides.div(sides.x.add(sides.y).add(sides.z).max(0.0001)).toVar();
  const [x, y, z] = [
    grain.sample(place.zy),
    grain.sample(place.xz.add(0.11)),
    grain.sample(place.xy.add(0.19)),
  ] as const;
  const height = x.z.mul(share.x).add(y.z.mul(share.y)).add(z.z.mul(share.z)).toVar();
  const lean = (one: Node<'vec4'>) => one.xy.mul(2).sub(1);
  const [leanX, leanY, leanZ] = [lean(x), lean(y), lean(z)];
  const slope = vec3(0, leanX.y, leanX.x)
    .mul(share.x)
    .add(vec3(leanY.x, 0, leanY.y).mul(share.y))
    .add(vec3(leanZ.x, leanZ.y, 0).mul(share.z))
    .toVar();
  material.normalNode = raised(slope.mul(stands), place.mul(marks.w));

  // The two places on the skin are mixed before anything is painted, so a spot flows from the body onto a leg.
  const inside = mix(patterns.sample(chart.xy), patterns.sample(chart.zw), leg).toVar();
  const which = accent.w;
  const isSpots = which.lessThan(1.5);
  const isStripes = which.lessThan(2.5);
  const deep = select(isSpots, inside.x, select(isStripes, inside.y, inside.z)).toVar();
  const from = select(
    isSpots,
    float(PAINTED_FROM.spots),
    select(isStripes, float(PAINTED_FROM.stripes), float(PAINTED_FROM.bands)),
  );
  const edge = mix(float(GONE), from, shows).toVar();
  const soft = fwidth(deep).mul(0.75).add(0.025).min(0.3).toVar();
  const hasPattern = smoothstep(0.4, 0.6, which);
  const painted = smoothstep(edge.sub(soft), edge.add(soft), deep).mul(hasPattern);
  // The skin is a little darker round each spot, as on a real animal.
  const rim = smoothstep(edge.sub(soft).sub(0.14), edge, deep).mul(hasPattern).mul(0.25);
  const skin = mix(color.mul(rim.oneMinus()), accent.xyz, painted);
  const light = mix(float(0.62), float(1.12), smoothstep(0.1, 0.6, height)).mul(
    inside.w.mul(0.22).add(0.89),
  );
  material.colorNode = skin.mul(mix(float(1), light, isSkin));
  // The top of each scale is smoother than the skin between them, so that it catches the light.
  const rough = mix(float(0.68), float(0.4), smoothstep(0.2, 0.75, height));
  material.roughnessNode = mix(float(0.62), rough, isSkin);
}

/**
 * The way a surface faces whose grain leans like `slope`. Both are measured on the skin at rest, where `place` is, and
 * turned along with it to where it is now, by how both change from one point of the screen to the next.
 */
function raised(slope: Node<'vec3'>, place: Node<'vec3'>) {
  const [right, down] = [dFdx(positionView), dFdy(positionView)];
  // How the surface itself lies. The way it takes the light is another where a leg melts into the body, and of no use.
  const flat = normalize(cross(right, down));
  const [across, along] = [cross(down, flat), cross(flat, right)];
  const rises = across
    .mul(dot(slope, dFdx(place)))
    .add(along.mul(dot(slope, dFdy(place))))
    .div(dot(right, across));
  // Skin that is squeezed together in a fold would get endlessly steep scales.
  const steep = max(length(rises).div(STEEPEST), 1);
  return normalize(normalize(normalView).add(rises.div(steep)));
}
