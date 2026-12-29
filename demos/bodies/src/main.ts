import * as THREE from 'three/webgpu';
import * as TSL from 'three/tsl';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { ao } from 'three/addons/tsl/display/GTAONode.js';
import { bloom } from 'three/addons/tsl/display/BloomNode.js';
import { Q, forceWebGL } from './quality';
import { buildWorld, W } from './world';
import { Creature } from './creature';
import { U } from './skin';
import { height } from './terrain';
import './style.css';

const $ = <T extends HTMLElement>(s: string) => document.querySelector<T>(s)!, load = $('#load'), say = (s: string) => ($('#load span').textContent = s);
document.documentElement.dataset.q = Q.name;
async function main() {
  const renderer = new THREE.WebGPURenderer({ antialias: !Q.post, forceWebGL, powerPreference: 'high-performance' }); await renderer.init();
  const backend = (renderer.backend as any).isWebGPUBackend ? 'WebGPU' : 'WebGL2';
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 0.82; renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; $('#view').append(renderer.domElement);
  const world = await buildWorld(renderer, say), { scene, sun } = world, cam = new THREE.PerspectiveCamera(38, 1, 0.08, 220);
  say('growing the creature'); const cr = new Creature(); cr.obstacles = world.obstacles; try { const s = sessionStorage.getItem('p'); if (s) Object.assign(cr.params, JSON.parse(s)); } catch { /* fresh start */ } await cr.load(); scene.add(cr.group); cr.place(-0.4, 0, 0.6);

  const ctl = new OrbitControls(cam, renderer.domElement); ctl.enablePan = false; ctl.enableDamping = true; ctl.dampingFactor = 0.08; ctl.minDistance = 0.9; ctl.maxDistance = 14; ctl.maxPolarAngle = 1.62; ctl.rotateSpeed = 0.7;
  const target = new THREE.Vector3(), aim = () => target.set(cr.pos.x + Math.sin(cr.yaw) * 0.18, height(cr.pos.x, cr.pos.z) + cr.J[3][1] * 0.98 + 0.02 + (innerWidth < innerHeight ? 0.30 : 0), cr.pos.z + Math.cos(cr.yaw) * 0.18);
  let adapt = 1; // Low only: trade resolution for frame rate on slow devices
  const resize = () => { const w = innerWidth, h = innerHeight; renderer.setPixelRatio(Math.min(devicePixelRatio, Q.px) * adapt); renderer.setSize(w, h); cam.aspect = w / h; cam.fov = w < h ? 56 : 38; cam.updateProjectionMatrix(); }; addEventListener('resize', resize); resize();
  aim(); ctl.target.copy(target); cam.position.set(target.x + 2.5, target.y + 0.42, target.z + 3.1); ctl.update();

  let pipe: any = null;
  if (Q.post) { const { pass, vec3, vec4, uv, mix } = TSL as any;
    pipe = new (THREE as any).RenderPipeline(renderer); const sp = pass(scene, cam, { samples: 4 }), c = sp.getTextureNode(), depth = sp.getTextureNode('depth'), g: any = (ao as any)(depth, null, cam); g.resolutionScale = 0.5; g.radius.value = 0.32; g.thickness.value = 0.6; g.scale.value = 1.1; g.samples.value = 12;
    const at = g.getTextureNode(), px = TSL.vec2(1).div((TSL as any).screenSize).mul(2); let sum: any = TSL.float(0); // 3x3 bilinear taps span the 5x5 noise tile, so its grain averages out
    for (const i of [-1.6, 0, 1.6]) for (const j of [-1.6, 0, 1.6]) sum = sum.add(at.sample(uv().add(px.mul(TSL.vec2(i, j)))).r);
    const occ = mix(vec3(0.16, 0.10, 0.09), vec3(1), sum.div(9)), lit = c.rgb.max(0).min(6).mul(occ), b = bloom(vec4(lit, 1), 0.22, 0.55, 1.1), v = uv().sub(0.5).length().mul(1.15).pow(2.6).mul(0.42).oneMinus();
    pipe.outputNode = vec4(lit.add(b.rgb).mul(v), 1); }

  // --- input
  const keys = new Set<string>(), move = new THREE.Vector2(), stick = new THREE.Vector2(), fwd = new THREE.Vector3(); let stickRun = false; const typing = (e: KeyboardEvent) => (e.target as HTMLElement).tagName === 'INPUT';
  window.addEventListener('keydown', (e: KeyboardEvent) => { if (typing(e) && e.code.startsWith('Arrow')) return; if (e.code.startsWith('Arrow')) e.preventDefault(); keys.add(e.code); }); window.addEventListener('keyup', (e: KeyboardEvent) => keys.delete(e.code)); addEventListener('blur', () => keys.clear());
  const pad = $('#stick'), knob = $('#stick i'), run = $('#run'); let pid = -1;
  const drag = (e: PointerEvent) => { const r = pad.getBoundingClientRect(), k = r.width / 2; stick.set((e.clientX - r.left - k) / (k * 0.75), -(e.clientY - r.top - k) / (k * 0.75)); if (stick.length() > 1) stick.normalize(); knob.style.transform = `translate(${stick.x * k * 0.55}px,${-stick.y * k * 0.55}px)`; };
  pad.addEventListener('pointerdown', e => { pid = e.pointerId; pad.setPointerCapture(pid); drag(e); }); pad.addEventListener('pointermove', e => { if (e.pointerId === pid) drag(e); }); const up = (e: PointerEvent) => { if (e.pointerId === pid) { pid = -1; stick.set(0, 0); knob.style.transform = ''; } }; pad.addEventListener('pointerup', up); pad.addEventListener('pointercancel', up);
  run.addEventListener('pointerdown', e => { e.preventDefault(); stickRun = !stickRun; run.setAttribute('aria-pressed', String(stickRun)); });

  // --- sliders
  let settle = 0; const S = (['body', 'legs', 'heart'] as const).map(k => { const i = $<HTMLInputElement>('#' + k); i.value = String(cr.params[k]); const paint = () => i.style.setProperty('--v', String(cr.params[k])); paint();
    i.addEventListener('pointerup', () => i.blur()); i.addEventListener('input', () => { cr.params[k] = +i.value; paint(); cr.rebuild(Q.dragQ); clearTimeout(settle); settle = window.setTimeout(() => cr.rebuild(Q.bodyQ), 140); sessionStorage.setItem('p', JSON.stringify(cr.params)); }); return { k, i, paint }; });
  const kinds = [...document.querySelectorAll<HTMLButtonElement>('[data-kind]')], showKind = () => { kinds.forEach(b => b.setAttribute('aria-pressed', String(b.dataset.kind === cr.params.kind))); const s = cr.params.kind === 'serpent', e = $('#legs').previousElementSibling!; e.innerHTML = s ? 'Length<em>short</em><em>long</em>' : 'Legs<em>short</em><em>long</em>'; };
  kinds.forEach(b => b.addEventListener('click', () => { if (b.dataset.kind === 'serpent' && cr.params.kind !== 'serpent') cam.position.y += 1.1; /* it lies low: look down over the grass */ cr.params.kind = b.dataset.kind as any; showKind(); cr.rebuild(Q.bodyQ); sessionStorage.setItem('p', JSON.stringify(cr.params)); b.blur(); })); showKind();
  document.querySelectorAll<HTMLButtonElement>('[data-set]').forEach(b => { b.setAttribute('aria-pressed', String(b.dataset.set === Q.name)); b.addEventListener('click', () => { if (b.dataset.set === Q.name) return; sessionStorage.setItem('q', b.dataset.set!); const u = new URL(location.href); u.searchParams.delete('q'); location.href = u.href; }); });
  $('#fold').addEventListener('click', () => { const o = $('#panel').classList.toggle('shut'); $('#fold').setAttribute('aria-expanded', String(!o)); });

  // --- loop
  const st = $('#stat'), bar = $('#stam'), hb = $('#pulse'); let slow = 0, last = performance.now(), acc = 0, frames = 0, fps = 0, locked = false, auto = { x: 0, y: 0, run: false }; const prev = new THREE.Vector3(), info = { fps: 0, calls: 0, tris: 0 }, gaps: number[] = [];
  const right = new THREE.Vector3(1, 0, 0).cross(U.sun.value).normalize(), sup = U.sun.value.clone().cross(right);
  const frame = () => {
    const now = performance.now(), raw = (now - last) / 1000, dt = Math.min(0.05, raw); last = now; if (gaps.length < 4000) gaps.push(raw * 1000);
    let x = auto.x + stick.x, y = auto.y + stick.y; if (keys.has('KeyW') || keys.has('ArrowUp')) y++; if (keys.has('KeyS') || keys.has('ArrowDown')) y--; if (keys.has('KeyA') || keys.has('ArrowLeft')) x--; if (keys.has('KeyD') || keys.has('ArrowRight')) x++;
    cam.getWorldDirection(fwd); fwd.y = 0; fwd.normalize(); move.set(fwd.x * y - fwd.z * x, fwd.z * y + fwd.x * x); if (move.length() > 1) move.normalize();
    cr.update(dt, move, keys.has('ShiftLeft') || keys.has('ShiftRight') || stickRun || auto.run);
    if (!locked) { aim(); prev.copy(ctl.target); ctl.target.lerp(target, 1 - Math.exp(-dt * 7)); cam.position.add(ctl.target).sub(prev); ctl.update(); const fl = height(cam.position.x, cam.position.z) + 0.16; if (cam.position.y < fl) { cam.position.y = fl; cam.lookAt(ctl.target); } }
    W.focus.value.copy(ctl.target); W.body.value.set(cr.pos.x, height(cr.pos.x, cr.pos.z), cr.pos.z); { const pr = cr.press(); (W.feet.array as THREE.Vector4[]).forEach((f, i) => (pr[i] ? f.set(pr[i][0], pr[i][1], pr[i][2], pr[i][3] ?? 1) : f.set(0, -9, 0, 1))); }
    const tex = (world.shadowBox * 2) / Q.shadow, a = Math.round(ctl.target.dot(right) / tex) * tex, b = Math.round(ctl.target.dot(sup) / tex) * tex, d = ctl.target.dot(U.sun.value); sun.target.position.copy(right).multiplyScalar(a).addScaledVector(sup, b).addScaledVector(U.sun.value, d); sun.position.copy(sun.target.position).addScaledVector(U.sun.value, 32);
    renderer.info.reset(); pipe ? pipe.render() : renderer.render(scene, cam); info.calls = renderer.info.render.drawCalls; info.tris = renderer.info.render.triangles;
    acc += raw; frames++; if (acc > 0.5) { fps = frames / acc; info.fps = fps; acc = frames = 0; if (Q.low && now > 6000 && document.visibilityState === 'visible') { slow = fps < 42 ? slow + 1 : 0; if (slow >= 3 && adapt > 0.55) { adapt *= 0.86; slow = 0; resize(); } } st.textContent = `${fps.toFixed(0)} fps · ${backend} · ${renderer.domElement.width}×${renderer.domElement.height}`; }
    bar.style.transform = `scaleX(${cr.stamina.toFixed(3)})`; bar.parentElement!.classList.toggle('spent', cr.spent); hb.style.transform = `scale(${(0.72 + cr.params.heart * 0.4 + cr.beat * 0.22).toFixed(3)})`; $('#bpm').textContent = cr.bpm.toFixed(0);
  };
  renderer.info.autoReset = false; (window as any).__t = { cr, cam, ctl, renderer, scene, info, gaps, backend, auto, height, set(p: any, q = Q.bodyQ) { Object.assign(cr.params, p); S.forEach(s => { s.i.value = String(cr.params[s.k]); s.paint(); }); showKind(); cr.rebuild(q); }, view(p: number[] | null, t?: number[], fov = 38) { locked = !!p; if (p) { cam.fov = fov; cam.updateProjectionMatrix(); cam.position.fromArray(p); ctl.target.fromArray(t!); cam.lookAt(ctl.target); } } };
  renderer.setAnimationLoop(frame); setTimeout(() => load.classList.add('done'), 500);
}
main().catch(e => { console.error(e); say('Could not start: ' + e.message); });
