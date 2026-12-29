import {
  abs,
  atan,
  attribute,
  cameraPosition,
  clamp,
  cos,
  cross,
  dot,
  exp,
  faceDirection,
  float,
  length,
  max,
  mix,
  modelWorldMatrixInverse,
  mx_noise_float,
  mx_worley_noise_float,
  normalGeometry,
  normalize,
  normalLocal,
  normalView,
  positionGeometry,
  positionLocal,
  positionViewDirection,
  positionWorld,
  pow,
  reflect,
  refract,
  saturate,
  sin,
  smoothstep,
  tangentView,
  texture,
  uniform,
  varying,
  vec2,
  vec3,
  vec4,
} from 'three/tsl';
import {
  Color,
  DoubleSide,
  type Material,
  MeshPhysicalNodeMaterial,
  MeshSSSNodeMaterial,
  type Node,
  type Texture,
  Vector3,
} from 'three/webgpu';
import type { Quality } from '../view/settings.ts';

// What the creature is painted with. The pattern, the scales, the glow of the heart and the light through its ears are
// all worked out for each point of the screen, from one picture of scales.

export interface Coat {
  flank: number;
  saddle: number;
  spot: number;
  belly: number;
}

const HEART_SIZE = 0.45;

const paint = (hex: number) => {
  const { r, g, b } = new Color(hex);
  return vec3(r, g, b);
};

/** What changes in the skin of one creature from frame to frame. */
export const skinSettings = (heart: { inPattern: Vector3; radius: number }) => ({
  seconds: uniform(0),
  breath: uniform(0),
  beat: uniform(0),
  sinceBeat: uniform(0),
  jiggle: uniform(0),
  heart: uniform(new Vector3()),
  heartRadius: uniform(heart.radius),
  heartInPattern: uniform(heart.inPattern),
  /** Toward the sun. */
  sun: uniform(new Vector3(-4, 2, -1).normalize()),
});
export type SkinSettings = ReturnType<typeof skinSettings>;

export function skinMaterial(
  scales: Texture,
  at: SkinSettings,
  coat: Coat,
  quality: Quality,
): Material {
  const isLow = quality === 'low';
  const material = new MeshSSSNodeMaterial({ side: DoubleSide });
  const shape = attribute<'vec4'>('shape', 'vec4');
  const region = attribute<'vec4'>('region', 'vec4');
  const c = varying(attribute<'vec3'>('pattern', 'vec3'));
  /** How far it faces down, how deep inside the mouth it is, how thick it is, and how much light gets to it. */
  const a = varying(shape);
  /** How much it breathes, beats, and belongs to a leg or the head. */
  const d = varying(region);
  const n0 = normalize(varying(normalGeometry));
  const t0 = normalize(varying(attribute<'vec4'>('tangent', 'vec4').xyz));
  const swells = region.x.mul(at.breath).add(region.y.mul(at.beat).mul(HEART_SIZE * 0.02 + 0.004));
  const hangs = region.x.mul(shape.x.pow(2)).mul(at.jiggle);
  material.positionNode = positionLocal.add(normalLocal.mul(swells)).add(vec3(0, hangs, 0));

  // The scales are painted from three sides, and blended.
  const w3 = pow(abs(n0), vec3(4)).toVar();
  const w = w3.div(w3.x.add(w3.y).add(w3.z)).toVar();
  const finer = max(
    smoothstep(0.25, 0.75, d.w),
    max(smoothstep(0.55, 0.9, a.x).mul(0.8), smoothstep(0.75, 1, d.z)),
  );
  const tap = (p: Node<'vec2'>) => {
    const coarse = texture(scales, p.mul(isLow ? 5 : 4.1));
    return isLow ? coarse : mix(coarse, texture(scales, p.mul(8.7).add(0.23)), finer);
  };
  const tx = tap(c.zy);
  const ty = tap(c.xz.add(0.11));
  const tz = tap(c.xy.add(0.19));
  const h = tx.z.mul(w.x).add(ty.z.mul(w.y)).add(tz.z.mul(w.z)).toVar();
  const px = tx.xy.mul(2).sub(1);
  const py = ty.xy.mul(2).sub(1);
  const pz = tz.xy.mul(2).sub(1);
  const mouth = smoothstep(0.35, 0.95, a.y).toVar();
  const head = d.w;
  const leg = d.z;
  const scaly = vec3(0, px.y, px.x)
    .mul(w.x)
    .add(vec3(py.x, 0, py.y).mul(w.y))
    .add(vec3(pz.x, pz.y, 0).mul(w.z));
  const folds = mx_noise_float(c.mul(vec3(14, 9, 34))).mul(0.16);
  const slope = isLow ? scaly : scaly.add(vec3(0, 0, folds).mul(leg.mul(0.6).add(0.4)));
  const detail = mix(float(1), float(0.72), saturate(head.add(a.x.mul(0.45)))).mul(
    mouth.oneMinus(),
  );
  const nr = normalize(n0.add(slope.mul(detail).mul(0.85)));
  const b0 = normalize(cross(n0, t0));
  const nv = normalize(normalView);
  const tv = normalize(tangentView.sub(nv.mul(dot(tangentView, nv))));
  const bv = cross(nv, tv).mul(faceDirection);
  material.normalNode = normalize(
    tv
      .mul(dot(nr, t0))
      .add(bv.mul(dot(nr, b0)))
      .add(nv.mul(dot(nr, n0))),
  );

  // A dark saddle, warm flanks and a pale belly, with spots along the edge of the saddle.
  const wobble = isLow
    ? sin(c.z.mul(19))
        .mul(sin(c.y.mul(17).add(c.z.mul(5))))
        .mul(0.06)
    : mx_noise_float(c.mul(6.5))
        .mul(0.13)
        .add(mx_noise_float(c.mul(21)).mul(0.05));
  const down = a.x.add(wobble).toVar();
  const belly = smoothstep(0.5, 0.8, down).mul(leg.mul(0.6).oneMinus()).toVar();
  const saddle = smoothstep(0.47, 0.12, down.add(leg.mul(0.35)).add(head.mul(0.06))).toVar();
  const cell = mx_worley_noise_float(c.mul(10.5).add(vec3(3.1, 0.4, 1.7)));
  const besideSaddle = smoothstep(0.62, 0.4, down).mul(leg.mul(0.8).oneMinus());
  const spot = smoothstep(0.36, 0.27, cell)
    .mul(smoothstep(0.02, 0.22, down))
    .mul(besideSaddle)
    .mul(head.mul(0.55).oneMinus());
  const ring = smoothstep(0.5, 0.4, cell).mul(besideSaddle).mul(head.mul(0.8).oneMinus());
  const muzzle = head.mul(smoothstep(1.06, 1.24, c.z)).toVar();
  const flank = paint(coat.flank);
  const dark = paint(coat.saddle);
  let base = mix(flank, dark, saddle.mul(0.92));
  base = mix(base, mix(dark, paint(0x54233a), 0.5), ring.mul(0.55));
  base = mix(base, paint(coat.spot), spot.mul(0.92));
  base = mix(base, paint(coat.belly), belly);
  base = mix(base, dark, smoothstep(0.62, 1, leg).mul(0.82));
  base = mix(base, mix(flank, paint(0xd98a6a), 0.6), muzzle.mul(0.45));
  base = base.mul(
    mix(mix(0.66, 0.8, head), float(1.12), smoothstep(0.12, 0.6, h)).mul(mix(1, 0.96, head)),
  );
  base = mix(base, mix(paint(0x9a3440), paint(0x32080f), smoothstep(0.6, 1, a.y)), mouth);
  material.colorNode = base.mul(
    mix(vec3(0.62, 0.42, 0.4), vec3(1, 1, 1), smoothstep(0.1, 0.75, a.w)),
  );
  material.aoNode = a.w;
  material.roughnessNode = mix(
    mix(float(0.66), float(0.44), smoothstep(0.2, 0.75, h)),
    float(0.17),
    max(mouth, muzzle.mul(0.45)),
  );
  material.specularIntensityNode = float(0.75);
  if (!isLow) {
    material.sheenNode = vec3(0.22, 0.12, 0.1);
    material.sheenRoughnessNode = float(0.45);
  }

  // The heart shows through the thin skin of the chest: how near the look into the body comes to it.
  const ray = normalize(positionWorld.sub(cameraPosition));
  const toHeart = at.heart.sub(positionWorld);
  const near = length(toHeart.sub(ray.mul(max(dot(toHeart, ray), 0)))).toVar();
  const radius = at.heartRadius.mul(at.beat.mul(0.16).add(1));
  const thin = d.y
    .mul(mix(0.35, 1, belly.max(smoothstep(0.35, 0.6, down))))
    .mul(saddle.oneMinus())
    .toVar();
  const ribs = smoothstep(-0.25, 0.55, sin(c.z.mul(84).add(c.y.mul(26))))
    .mul(0.5)
    .add(0.5);
  const core = exp(pow(near.div(radius.mul(1.12)), 2).negate()).mul(1.15);
  const halo = exp(near.div(radius).mul(-1.15)).mul(0.5);
  const light = core.add(halo).mul(ribs).mul(at.beat.add(0.3)).mul(thin);
  let glow = mix(paint(0xff2a12), paint(0xffa050), saturate(core.mul(at.beat).mul(0.7)))
    .mul(light)
    .mul(HEART_SIZE * 1.5 + 0.55);
  if (!isLow) {
    // Blood vessels carry each beat away from the heart.
    const from = c.sub(at.heartInPattern);
    const far = length(from);
    const way = from.div(far.max(0.02));
    const winding = mx_noise_float(way.mul(5.5).add(c.mul(3.5)))
      .mul(0.5)
      .add(mx_noise_float(way.mul(13).add(c.mul(9))).mul(0.2));
    const line = smoothstep(0.034, 0, abs(winding)).mul(smoothstep(0.03, 0.12, far));
    const wave = exp(pow(far.sub(at.sinceBeat.mul(0.9)).mul(6), 2).negate());
    const vessels = line
      .mul(exp(far.mul(-6)))
      .mul(wave.mul(1.3).add(0.16))
      .mul(saddle.oneMinus())
      .mul(mouth.oneMinus())
      .mul(HEART_SIZE * 0.9 + 0.12)
      .mul(d.x.max(d.y));
    glow = glow.add(paint(0xff3a20).mul(vessels));
  }
  material.emissiveNode = glow;
  // Thin parts let sunlight through.
  material.thicknessColorNode = base
    .mul(vec3(1.35, 0.68, 0.48))
    .mul(mix(1, 0.1, smoothstep(0.2, 0.95, a.z)));
  material.thicknessDistortionNode = float(0.35);
  material.thicknessAmbientNode = float(0.035);
  material.thicknessAttenuationNode = float(0.8);
  material.thicknessPowerNode = float(3);
  material.thicknessScaleNode = float(2.2);
  return material;
}

/** For the ears, and for the fan at the end of the tail. */
export function earMaterial(scales: Texture, at: SkinSettings): Material {
  const material = new MeshSSSNodeMaterial({ side: DoubleSide });
  const color = attribute<'vec4'>('shape', 'vec4');
  const place = attribute<'vec4'>('region', 'vec4');
  /** The place on the ear, whichever ear it is. */
  const p = place.xyz.sub(0.5).mul(3);
  const v = varying(color).toVar();
  const flutter = sin(at.seconds.mul(2.3).add(p.x.mul(3)))
    .mul(0.012)
    .add(sin(at.seconds.mul(5.1).add(p.y.mul(4))).mul(0.006));
  const outward = normalLocal.mul(place.w.mul(2).sub(1));
  material.positionNode = positionLocal.add(outward.mul(flutter).mul(color.y.pow(2)));
  const u = varying(p).xy;
  const noise = mx_noise_float(vec3(v.z.mul(15), v.y.mul(2.6), 0.3))
    .mul(0.6)
    .add(mx_noise_float(vec3(v.z.mul(38), v.y.mul(8), 2.3)).mul(0.24));
  const vein = smoothstep(0.05, 0, abs(noise)).mul(smoothstep(1, 0.3, v.y));
  const h = texture(scales, u.mul(2.6)).z;
  const rib = v.x;
  const blot = mx_noise_float(vec3(u.mul(6), 4));
  const cell = mx_worley_noise_float(vec3(v.z.mul(10), v.y.mul(6), 0.5));
  const eye = smoothstep(0.42, 0.3, cell).mul(smoothstep(0.45, 0.62, v.y));
  const dark = paint(0x3a2440);
  let color3 = mix(
    paint(0xa8452b),
    paint(0xd98a58),
    smoothstep(0.25, 0.95, v.y.add(blot.mul(0.25))),
  );
  color3 = mix(color3, paint(0x5a2338), rib.mul(0.55).add(smoothstep(0.25, 0, v.y).mul(0.5)));
  color3 = mix(color3, paint(0x7a1426), vein.mul(0.65));
  color3 = mix(color3, dark, smoothstep(0.8, 1, v.y.add(blot.mul(0.16))).mul(0.85));
  color3 = mix(color3, dark, eye.mul(0.75));
  material.colorNode = color3.mul(h.mul(0.5).add(0.68));
  material.roughnessNode = mix(0.42, 0.62, h);
  material.specularIntensityNode = float(0.6);
  const thin = rib
    .mul(0.72)
    .oneMinus()
    .mul(smoothstep(0.02, 0.35, v.y))
    .mul(vein.mul(0.65).oneMinus())
    .mul(eye.mul(0.5).oneMinus());
  material.thicknessColorNode = mix(paint(0xc8402c), paint(0xe89868), v.y)
    .mul(thin)
    .mul(smoothstep(1, 0.86, v.y).mul(0.6).add(0.4));
  material.emissiveNode = paint(0xff3a1a)
    .mul(vein)
    .mul(at.beat)
    .mul(HEART_SIZE * 0.16);
  material.thicknessDistortionNode = float(0.25);
  material.thicknessAmbientNode = float(0.1);
  material.thicknessAttenuationNode = float(1);
  material.thicknessPowerNode = float(1.6);
  material.thicknessScaleNode = float(0.62);
  return material;
}

export function eyeMaterial(at: SkinSettings): Material {
  const material = new MeshPhysicalNodeMaterial({
    clearcoat: 1,
    clearcoatRoughness: 0.015,
    roughness: 0.32,
  });
  // The look goes through the clear front of the eye to a flat iris behind it.
  const p = varying(positionGeometry);
  const eye = modelWorldMatrixInverse.mul(vec4(cameraPosition, 1)).xyz;
  const bent = refract(normalize(p.sub(eye)), normalize(varying(normalGeometry)), float(1 / 1.34));
  const far = float(0.7).sub(p.z).div(bent.z.min(-0.12));
  const q = p.xy.add(bent.xy.mul(clamp(far, 0, 0.7))).toVar();
  const r = length(q);
  const front = smoothstep(0.5, 0.6, p.z);
  const angle = atan(q.y, q.x);
  const streaks = (many: number, along: number) =>
    mx_noise_float(vec3(sin(angle).mul(many), cos(angle).mul(many), r.mul(along)));
  const fiber = streaks(9, 2.2).mul(0.5).add(streaks(22, 4).mul(0.4));
  const pupil = smoothstep(0.385, 0.35, length(vec2(q.x.mul(1.22), q.y)));
  const sun = normalize(modelWorldMatrixInverse.mul(vec4(at.sun, 0)).xyz);
  const caught = saturate(dot(q, sun.xy).negate().mul(1.7).add(0.25)).mul(
    smoothstep(0.24, 0.45, r),
  );
  const iris = mix(
    mix(paint(0xf0a030), paint(0x3a5a3c), smoothstep(0.36, 0.74, r.add(fiber.mul(0.14))))
      .mul(fiber.mul(0.75).add(0.95))
      .mul(smoothstep(0.8, 0.64, r).mul(0.95).add(0.05))
      .mul(caught.mul(1.6).add(0.75)),
    vec3(0.004, 0.004, 0.004),
    pupil,
  );
  const isIris = front.mul(smoothstep(0.83, 0.77, r));
  const white = mix(paint(0x9a6f58), paint(0x3a1a18), smoothstep(0.62, 0.25, p.z));
  material.colorNode = mix(white, iris, isIris);
  // A soft spark in the eye, as in a photographer's studio.
  const mirrored = reflect(positionViewDirection.negate(), normalView);
  const spark = (x: number, y: number, z: number, from: number, to: number) =>
    smoothstep(from, to, dot(mirrored, normalize(vec3(x, y, z))));
  const sparks = spark(-0.42, 0.62, 0.66, 0.955, 0.985).add(
    spark(0.45, -0.25, 0.85, 0.985, 0.996).mul(0.25),
  );
  material.emissiveNode = vec3(1, 0.97, 0.9).mul(sparks).mul(1.5).add(iris.mul(isIris).mul(0.38));
  return material;
}

/** For claws, spikes, teeth and the tongue. Each point knows its own colors. */
export function hardMaterial(): Material {
  const material = new MeshPhysicalNodeMaterial({ clearcoat: 0.35, clearcoatRoughness: 0.3 });
  const root = varying(attribute<'vec4'>('shape', 'vec4'));
  const tip = varying(attribute<'vec4'>('region', 'vec4'));
  const streak = mx_noise_float(varying(positionGeometry).mul(400)).mul(0.08);
  const color = mix(root.xyz, tip.xyz, smoothstep(0.05, 0.85, tip.w.add(streak)));
  material.colorNode = color.mul(streak.add(1));
  material.roughnessNode = root.w.add(streak);
  return material;
}
