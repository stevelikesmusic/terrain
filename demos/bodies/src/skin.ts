// Creature materials in TSL. One source compiles to WGSL (WebGPU) and GLSL (WebGL2).
import * as THREE from 'three/webgpu';
import * as TSL from 'three/tsl';
import { Q } from './quality';
const { attribute, uniform, texture, vec2, vec3, float, mix, smoothstep, normalize, dot, cross, clamp, max, abs, sin, exp, length, pow, saturate, varying, positionLocal, normalLocal, positionWorld, cameraPosition, normalView, tangentView, positionGeometry, normalGeometry, modelWorldMatrixInverse, mx_noise_float, mx_worley_noise_float, refract, atan, faceDirection, positionViewDirection } = TSL as any;
export const col = (h: number) => { const c = new THREE.Color(h); return vec3(c.r, c.g, c.b); };

export const U = {
  time: uniform(0), breath: uniform(0), beat: uniform(0), jig: uniform(0), beatT: uniform(0), heartP: uniform(new THREE.Vector3()), heartR: uniform(0.09), heartC: uniform(new THREE.Vector3()),
  heart: uniform(0.5), flush: uniform(0), sun: uniform(new THREE.Vector3(0, 1, 0)), chestR: uniform(0.25),
  flank: uniform(new THREE.Color(0xbf6a3c)), saddle: uniform(new THREE.Color(0x3a2440)), spot: uniform(new THREE.Color(0xf0b45e)), belly: uniform(new THREE.Color(0xf0c9a0)),
};

export function skinMaterial(tex: THREE.Texture) {
  const m: any = new THREE.MeshSSSNodeMaterial({ side: THREE.DoubleSide });
  const canon = attribute('canon', 'vec3'), A = attribute('dataA', 'vec4'), Bd = attribute('dataB', 'vec4');
  const c = varying(canon), a = varying(A), d = varying(Bd), n0 = normalize(varying(normalGeometry)), t0 = normalize(varying(attribute('tangent', 'vec4').xyz));
  // breathing and heartbeat push the skin outward
  m.positionNode = positionLocal.add(normalLocal.mul(Bd.x.mul(U.breath).add(Bd.y.mul(U.beat).mul(U.heart.mul(0.020).add(0.004))))).add(vec3(0, Bd.x.mul(A.x.pow(2)).mul(U.jig), 0));

  const w3 = pow(abs(n0), vec3(4)).toVar(), w = w3.div(w3.x.add(w3.y).add(w3.z)).toVar();
  const tap = (p: any) => { const lo = texture(tex, p.mul(Q.low ? 5 : 4.1)); return Q.low ? lo : mix(lo, texture(tex, p.mul(8.7).add(0.23)), max(smoothstep(0.25, 0.75, d.w), max(smoothstep(0.55, 0.9, a.x).mul(0.8), smoothstep(0.75, 1.0, d.z)))); }; // finer scales on the face
  const tx = tap(c.zy), ty = tap(c.xz.add(0.11)), tz = tap(c.xy.add(0.19));
  const h = tx.z.mul(w.x).add(ty.z.mul(w.y)).add(tz.z.mul(w.z)).toVar();
  const px = tx.xy.mul(2).sub(1), py = ty.xy.mul(2).sub(1), pz = tz.xy.mul(2).sub(1);
  let slope = vec3(0, px.y, px.x).mul(w.x).add(vec3(py.x, 0, py.y).mul(w.y)).add(vec3(pz.x, pz.y, 0).mul(w.z));
  const mouth = smoothstep(0.35, 0.95, a.y).toVar(), head = d.w, leg = d.z;
  const bodyDetail = mix(float(1.0), float(0.72), saturate(head.add(a.x.mul(0.45)))).mul(mouth.oneMinus());
  // soft folds, larger than the scales
  if (!Q.low) { const f = mx_noise_float(c.mul(vec3(14, 9, 34))); slope = slope.add(vec3(0, 0, f.mul(0.16)).mul(leg.mul(0.6).add(0.4))); }
  const nr = normalize(n0.add(slope.mul(bodyDetail).mul(0.85))), b0 = normalize(cross(n0, t0));
  const Nv = normalize(normalView), Tv = normalize(tangentView.sub(Nv.mul(dot(tangentView, Nv)))), Bv = cross(Nv, Tv).mul(faceDirection);
  m.normalNode = normalize(Tv.mul(dot(nr, t0)).add(Bv.mul(dot(nr, b0))).add(Nv.mul(dot(nr, n0))));

  // pattern: dark saddle -> warm flank -> pale belly, spots along the saddle edge
  const wob = Q.low ? sin(c.z.mul(19)).mul(sin(c.y.mul(17).add(c.z.mul(5)))).mul(0.06) : mx_noise_float(c.mul(6.5)).mul(0.13).add(mx_noise_float(c.mul(21)).mul(0.05));
  const down = a.x.add(wob).toVar();                                  // 0 facing up, 1 facing down
  const belly = smoothstep(0.50, 0.80, down).mul(leg.mul(0.6).oneMinus()).toVar(), saddle = smoothstep(0.47, 0.12, down.add(leg.mul(0.35)).add(head.mul(0.06))).toVar();
  const cell = mx_worley_noise_float(c.mul(vec3(10.5)).add(vec3(3.1, 0.4, 1.7)));
  const spot = smoothstep(0.36, 0.27, cell).mul(smoothstep(0.02, 0.22, down)).mul(smoothstep(0.62, 0.40, down)).mul(leg.mul(0.8).oneMinus()).mul(head.mul(0.55).oneMinus());
  const ring = smoothstep(0.50, 0.40, cell).mul(smoothstep(0.62, 0.40, down)).mul(leg.mul(0.8).oneMinus()).mul(head.mul(0.8).oneMinus());
  let base = mix(U.flank, U.saddle, saddle.mul(0.92));
  base = mix(base, mix(U.saddle, col(0x54233a), 0.5), ring.mul(0.55)); base = mix(base, U.spot, spot.mul(0.92));
  base = mix(base, U.belly, belly); base = mix(base, U.saddle, smoothstep(0.62, 1.0, leg).mul(0.82));
  const muzzle = head.mul(smoothstep(1.06, 1.24, c.z)).toVar();       // canon z of the snout
  base = mix(base, mix(U.flank, col(0xd98a6a), 0.6), muzzle.mul(0.45));
  base = base.mul(mix(mix(0.66, 0.80, head), float(1.12), smoothstep(0.12, 0.60, h)).mul(mix(1, 0.96, head)));
  const wet = mix(col(0x9a3440), col(0x32080f), smoothstep(0.6, 1.0, a.y));
  base = mix(base, wet, mouth);
  m.colorNode = base.mul(mix(vec3(0.62, 0.42, 0.40), vec3(1), smoothstep(0.1, 0.75, a.w)));
  m.aoNode = a.w;
  m.roughnessNode = mix(mix(float(0.66), float(0.44), smoothstep(0.2, 0.75, h)), float(0.17), max(mouth, muzzle.mul(0.45)));
  m.specularIntensityNode = float(0.75);
  if (!Q.low) { m.sheenNode = vec3(0.22, 0.12, 0.10); m.sheenRoughnessNode = float(0.45); }

  // the heart, seen through thin chest skin: closest approach of the view ray to a live organ
  const ray = normalize(positionWorld.sub(cameraPosition)), oc = U.heartP.sub(positionWorld), along = max(dot(oc, ray), 0), near = length(oc.sub(ray.mul(along))).toVar();
  const R = U.heartR.mul(U.beat.mul(0.16).add(1)), thin = d.y.mul(mix(0.35, 1, belly.max(smoothstep(0.35, 0.6, down)))).mul(saddle.oneMinus()).toVar();
  const ribs = smoothstep(-0.25, 0.55, sin(c.z.mul(84).add(c.y.mul(26)))).mul(0.5).add(0.5);
  const core = exp(pow(near.div(R.mul(1.12)), float(2)).negate()).mul(1.15), halo = exp(near.div(R).mul(-1.15)).mul(0.5);
  const lum = core.add(halo).mul(ribs).mul(U.beat.mul(1.0).add(0.30)).mul(thin);
  let glow = mix(col(0xff2a12), col(0xffa050), saturate(core.mul(U.beat).mul(0.7))).mul(lum).mul(U.heart.mul(1.5).add(0.55));
  if (!Q.low) { // blood vessels carry the pulse outward from the heart
    const rel = c.sub(U.heartC), dh = length(rel), dirv = rel.div(dh.max(0.02)); // stretched along the radius, so vessels run away from the heart
    const v = mx_noise_float(dirv.mul(5.5).add(c.mul(3.5))).mul(0.5).add(mx_noise_float(dirv.mul(13).add(c.mul(9))).mul(0.20)), line = smoothstep(0.034, 0.0, abs(v)).mul(smoothstep(0.03, 0.12, dh));
    const wave = exp(pow(dh.sub(U.beatT.mul(0.9)).mul(6), float(2)).negate());
    glow = glow.add(col(0xff3a20).mul(line).mul(exp(dh.mul(-6.0))).mul(wave.mul(1.3).add(0.16)).mul(saddle.oneMinus()).mul(mouth.oneMinus()).mul(U.heart.mul(0.9).add(0.12)).mul(d.x.max(d.y)));
  }
  m.emissiveNode = glow.add(base.mul(vec3(0.5, 0.05, 0.02)).mul(U.flush).mul(0.25));
  // thin parts let sunlight through
  m.thicknessColorNode = base.mul(vec3(1.35, 0.68, 0.48)).mul(mix(1.0, 0.10, smoothstep(0.2, 0.95, a.z)));
  m.thicknessDistortionNode = float(0.35); m.thicknessAmbientNode = float(0.035); m.thicknessAttenuationNode = float(0.8); m.thicknessPowerNode = float(3); m.thicknessScaleNode = float(2.2);
  return m;
}

export function earMaterial(tex: THREE.Texture) {
  const m: any = new THREE.MeshSSSNodeMaterial({ side: THREE.DoubleSide }), v = varying(attribute('color')).toVar(), p = positionGeometry;
  const flut = sin(U.time.mul(2.3).add(p.x.mul(3))).mul(0.012).add(sin(U.time.mul(5.1).add(p.y.mul(4))).mul(0.006));
  m.positionNode = positionLocal.add(vec3(0, 0, flut.mul(attribute('color').y.pow(2))));
  const u = varying(p).xy, n = mx_noise_float(vec3(v.z.mul(15), v.y.mul(2.6), 0.3)).mul(0.6).add(mx_noise_float(vec3(v.z.mul(38), v.y.mul(8), 2.3)).mul(0.24)), vein = smoothstep(0.050, 0.0, abs(n)).mul(smoothstep(1.0, 0.30, v.y));
  const h = texture(tex, u.mul(2.6)).z, rib = v.x;
  const blot = mx_noise_float(vec3(u.mul(6), 4)); let c = mix(col(0xa8452b), col(0xd98a58), smoothstep(0.25, 0.95, v.y.add(blot.mul(0.25)))); c = mix(c, col(0x5a2338), rib.mul(0.55).add(smoothstep(0.25, 0.0, v.y).mul(0.5)));
  c = mix(c, col(0x7a1426), vein.mul(0.65)); c = mix(c, col(0x3a2440), smoothstep(0.80, 1.0, v.y.add(blot.mul(0.16))).mul(0.85)); 
  const cell = mx_worley_noise_float(vec3(v.z.mul(10), v.y.mul(6), 0.5)), eye = smoothstep(0.42, 0.30, cell).mul(smoothstep(0.45, 0.62, v.y));
  c = mix(c, col(0x3a2440), eye.mul(0.75));
  m.colorNode = c.mul(h.mul(0.5).add(0.68)); m.roughnessNode = mix(0.42, 0.62, h); m.specularIntensityNode = float(0.6);
  const thin = rib.mul(0.72).oneMinus().mul(smoothstep(0.02, 0.35, v.y)).mul(vein.mul(0.65).oneMinus()).mul(eye.mul(0.5).oneMinus());
  m.thicknessColorNode = mix(col(0xc8402c), col(0xe89868), v.y).mul(thin).mul(smoothstep(1.0, 0.86, v.y).mul(0.6).add(0.4)); m.emissiveNode = col(0xff3a1a).mul(vein).mul(U.beat).mul(U.heart).mul(0.16);
  m.thicknessDistortionNode = float(0.25); m.thicknessAmbientNode = float(0.10); m.thicknessAttenuationNode = float(1); m.thicknessPowerNode = float(1.6); m.thicknessScaleNode = float(0.62);
  return m;
}

export function eyeMaterial() {
  const m: any = new THREE.MeshPhysicalNodeMaterial({ clearcoat: 1, clearcoatRoughness: 0.015, roughness: 0.32 });
  const p = varying(positionGeometry), cam = modelWorldMatrixInverse.mul(TSL.vec4(cameraPosition, 1)).xyz, v = normalize(p.sub(cam)), rf = refract(v, normalize(varying(normalGeometry)), float(1 / 1.34));
  const t = float(0.70).sub(p.z).div(rf.z.min(-0.12)), q = p.xy.add(rf.xy.mul(t.clamp(0, 0.7))).toVar();   // look through the cornea to a flat iris behind it
  const r = length(q), front = smoothstep(0.50, 0.60, p.z), ang = atan(q.y, q.x);
  const fib = mx_noise_float(vec3(sin(ang).mul(9), TSL.cos(ang).mul(9), r.mul(2.2))).mul(0.5).add(mx_noise_float(vec3(sin(ang).mul(22), TSL.cos(ang).mul(22), r.mul(4))).mul(0.4));
  const lens = length(vec2(q.x.mul(1.22), q.y)), pupil = smoothstep(0.385, 0.350, lens);
  let iris = mix(col(0xf0a030), col(0x3a5a3c), smoothstep(0.36, 0.74, r.add(fib.mul(0.14)))).mul(fib.mul(0.75).add(0.95));
  iris = iris.mul(smoothstep(0.80, 0.64, r).mul(0.95).add(0.05)); const sl = normalize(modelWorldMatrixInverse.mul(TSL.vec4(U.sun, 0)).xyz);
  const caustic = saturate(dot(q, sl.xy).negate().mul(1.7).add(0.25)).mul(smoothstep(0.24, 0.45, r)); iris = iris.mul(caustic.mul(1.6).add(0.75));
  iris = mix(iris, vec3(0.004), pupil);
  const white = mix(col(0x9a6f58), col(0x3a1a18), smoothstep(0.62, 0.25, p.z)); m.colorNode = mix(white, iris, front.mul(smoothstep(0.83, 0.77, r)));
  const Rv = TSL.reflect(positionViewDirection.negate(), normalView), card = smoothstep(0.955, 0.985, dot(Rv, normalize(vec3(-0.42, 0.62, 0.66)))).add(smoothstep(0.985, 0.996, dot(Rv, normalize(vec3(0.45, -0.25, 0.85)))).mul(0.25)); // soft catchlight, a studio trick
  m.emissiveNode = vec3(1, 0.97, 0.9).mul(card).mul(1.5).add(iris.mul(front).mul(smoothstep(0.83, 0.77, r)).mul(0.38)); m.envMapIntensity = 1.25; return m;
}
export function hornMaterial(dark: number, tip: number) {
  const m: any = new THREE.MeshPhysicalNodeMaterial({ clearcoat: 0.35, clearcoatRoughness: 0.3 }); const u = varying(attribute('color')).x, p = varying(positionGeometry);
  const str = mx_noise_float(vec3(p.x.mul(30), p.y.mul(30), p.z.mul(3))).mul(0.12); m.colorNode = mix(col(dark), col(tip), smoothstep(0.05, 0.85, u.add(str))).mul(str.add(1)); m.roughnessNode = float(0.42).add(str); return m;
}
export function wetMaterial(a: number, b: number, rough = 0.2) { const m: any = new THREE.MeshPhysicalNodeMaterial({ clearcoat: 0.8, clearcoatRoughness: 0.12 }); m.colorNode = mix(col(a), col(b), varying(attribute('color')).x); m.roughnessNode = float(rough); return m; }
