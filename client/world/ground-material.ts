import type { theValley } from '@terrain/shared/world/valley.ts';
import {
  attribute,
  dot,
  float,
  mix,
  normalize,
  normalWorldGeometry,
  positionWorld,
  smoothstep,
  texture,
  transformNormalToView,
  vec2,
  vec3,
} from 'three/tsl';
import {
  MeshStandardNodeMaterial,
  RepeatWrapping,
  SRGBColorSpace,
  TextureLoader,
} from 'three/webgpu';
import { theCover } from './cover-texture.ts';
import counts from './plant-counts.json' with { type: 'json' };

type Valley = ReturnType<typeof theValley>;

const BRIGHTNESS = vec3(0.2126, 0.7152, 0.0722);

async function load(file: string, isColor = false) {
  const loaded = await new TextureLoader().loadAsync(`ground/${file}.jpg`);
  loaded.wrapS = loaded.wrapT = RepeatWrapping;
  loaded.anisotropy = 8;
  if (isColor) loaded.colorSpace = SRGBColorSpace;
  return loaded;
}

/** The ground of High: fallen leaves and short growth, dirt paths, and the soft shade under trees. */
export async function groundMaterial(valley: Valley): Promise<MeshStandardNodeMaterial> {
  const [leaves, leavesNormal, dirt, dirtNormal] = await Promise.all([
    load('leaves', true),
    load('leaves-normal'),
    load('dirt', true),
    load('dirt-normal'),
  ]);
  const look = counts.high.ground;
  const cover = theCover(valley);
  const place = positionWorld.xz;
  const under = cover.sampled(place);

  const near = texture(leaves, place.mul(look.leavesPerMetre)).rgb;
  const soil = texture(dirt, place.mul(look.dirtPerMetre)).rgb;
  // The same picture again, far larger, so that its repeating cannot be seen.
  const broad = texture(leaves, place.mul(look.broadPerMetre)).rgb;
  // The zone's own color, made lighter and darker by what lies on it.
  const grain = dot(near, BRIGHTNESS).div(look.leavesBrightness);
  const patches = dot(broad, BRIGHTNESS).div(look.leavesBrightness).mul(0.5).add(0.5);
  const zone = attribute<'vec3'>('color', 'vec3');
  const grown = mix(zone.mul(grain), near.mul(vec3(...look.leavesTint)), look.litter).mul(patches);
  // Stones and clumps break the edge of a path.
  const bare = smoothstep(0.3, 0.62, under.x.add(soil.g.sub(0.2).mul(0.6)));
  const color = mix(grown, soil.mul(vec3(...look.dirtTint)), bare);

  const material = new MeshStandardNodeMaterial({ roughness: 0.95 });
  material.colorNode = color.mul(float(1).sub(under.y.mul(look.shade)));
  const bumps = mix(
    texture(leavesNormal, place.mul(look.leavesPerMetre)).xyz,
    texture(dirtNormal, place.mul(look.dirtPerMetre)).xyz,
    bare,
  )
    .mul(2)
    .sub(1);
  const tilted = vec2(bumps.x, bumps.y.negate()).mul(look.bumps);
  material.normalNode = transformNormalToView(
    normalize(normalWorldGeometry.add(vec3(tilted.x, 0, tilted.y))),
  );
  return material;
}
