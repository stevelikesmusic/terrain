/**
 * A page for looking at skins, beside the creature of the first demo. It is only there in `pnpm dev`, and never part of
 * the built game. `?body=1,5,14` chooses the bodies, `&skin=Sunset,Berry` what they wear in turn (`own` for what they
 * have), `&covering=scales`, `&demo` puts the demo's creature first, and `&low` draws as Low does. `&angle`, `&height`
 * and `&away` place the camera, `&detail=far` draws all as from far away, and `&age=baby` shows them at that age.
 */
import type { Design } from '@terrain/shared/design/format.ts';
import {
  Color,
  DirectionalLight,
  Group,
  HemisphereLight,
  Mesh,
  MeshStandardNodeMaterial,
  PCFShadowMap,
  PlaneGeometry,
} from 'three/webgpu';
import { type AgeName, asItIsAt } from '../../builder/ages.ts';
import { SKINS, wear } from '../../builder/skins.ts';
import { BodyView } from '../../creature/body-view.ts';
import { boundsOf } from '../../creature/bounds.ts';
import type { Detail } from '../../creature/fineness.ts';
import { loadGrain } from '../../creature/skin/skin-material.ts';
import { BODIES } from '../../look-creature/body.ts';
import { loadModel } from '../../look-creature/model.ts';
import { Motion } from '../../look-creature/motion.ts';
import { openView, type ScenePart } from '../../view/view.ts';
import { different } from '../moving/different.ts';

const settings = new URLSearchParams(location.search);
const number = (name: string, usual: number) => Number(settings.get(name) ?? usual);
const list = (name: string, usual: string) => (settings.get(name) ?? usual).split(',');
const quality = settings.has('low') ? 'low' : 'high';
const detail = (settings.get('detail') ?? quality) as Detail;
const angle = number('angle', 1.05);
const GAP = 0.35;

const skins = list('skin', 'own');
const covering = settings.get('covering') as Design['covering']['type'] | null;
const designs = list('body', '1,5,14').map((which, i): Design => {
  const design = different[Number(which) - 1] as Design;
  const skin = SKINS[skins[i % skins.length] as keyof typeof SKINS];
  const dressed = skin ? wear(design, skin) : design;
  return covering ? { ...dressed, covering: { ...design.covering, type: covering } } : dressed;
});

const object = new Group();
let end = 0;
/** Puts the next one behind the last, all looking the same way. */
const line = (long: number) => {
  const middle = end + long / 2;
  end += long + GAP;
  return middle;
};
await loadGrain(quality);
if (settings.has('demo')) {
  const model = await loadModel('four', quality);
  const place = { x: 0, z: line(1.9), heading: 0 };
  const motion = new Motion(BODIES.four, () => ({ height: 0 }));
  for (let i = 0; i < 30; i++) motion.follow(1 / 30, place);
  model.show(motion);
  object.add(model.object);
}
for (const design of designs) {
  const { body, volumes } = asItIsAt(design, (settings.get('age') ?? 'grown') as AgeName);
  const { back, front } = boundsOf(volumes);
  const view = new BodyView(detail);
  view.draw(body, volumes);
  view.object.position.z = line(front - back) - (front + back) / 2;
  object.add(view.object);
}
const middle = (end - GAP) / 2;

const ground = new Mesh(
  new PlaneGeometry(60, 60).rotateX(-Math.PI / 2),
  new MeshStandardNodeMaterial({ color: 0x86a866, roughness: 1 }),
);
ground.receiveShadow = true;
const sun = new DirectionalLight(0xfff1dc, 3.2);
sun.position.set(6, 9, middle + 4);
sun.target.position.set(0, 0, middle);
sun.castShadow = true;
sun.shadow.mapSize.setScalar(2048);
Object.assign(sun.shadow.camera, { left: -7, right: 7, top: 7, bottom: -7, far: 40 });
sun.shadow.normalBias = 0.01;
object.add(ground, sun, sun.target, new HemisphereLight(0xdcecff, 0x6b7a4c, 1.8));

const scene: ScenePart = {
  object,
  setup({ renderer, scene }) {
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = PCFShadowMap;
    scene.background = new Color(0xbfdcf2);
  },
};
await openView({ quality, forceWebGL: settings.has('webgl'), showFrameRate: false }, [scene], {
  beforeFrame(_, camera) {
    const away = number('away', end * 1.05);
    const height = number('height', 0.22);
    const across = Math.cos(height) * away;
    const at = number('at', middle);
    camera.position.set(
      Math.sin(angle) * across,
      Math.sin(height) * away + number('up', 0.45),
      at + Math.cos(angle) * across,
    );
    camera.lookAt(0, number('up', 0.45), at);
    return 0;
  },
  onFrame() {},
  onLost: () => location.reload(),
  onError(error) {
    throw error;
  },
});
