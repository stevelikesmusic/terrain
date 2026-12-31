import type { Design } from '@terrain/shared/design/format.ts';
import type { Volume } from '@terrain/shared/movement/trunk.ts';
import { BufferAttribute, BufferGeometry, Mesh, MeshStandardNodeMaterial } from 'three/webgpu';
import { bodyShape, type Detail, type LitPart } from './body-shape.ts';
import { easeTo } from './easing.ts';
import { type Dress, dressOf, NUMBERS } from './skin/dress.ts';
import { wearSkin } from './skin/skin-material.ts';
import { Surface } from './surface.ts';

/** The one material of all bodies. A new one for each change would make the picture stop for a moment. */
const skin = new MeshStandardNodeMaterial();
wearSkin(skin);

/** One creature in the picture: a single mesh that is reshaped in place. */
export class BodyView {
  readonly object = new Mesh(new BufferGeometry(), skin);
  /** How fine it is drawn from the next time on. */
  detail: Detail;
  #design: Design | undefined;
  #volumes: Volume[] = [];
  #goal: Volume[] = [];
  #pace = 0;
  #chosen: number | undefined;
  #lit: LitPart | undefined;
  #isDrawn = false;
  /** What changes when it moves. Its skin is drawn on another one, only when that changes. */
  readonly #surface = new Surface(false);
  #dressed: unknown[] = [];
  /** The triangles that it has now. */
  #index: number[] | undefined;

  constructor(detail: Detail) {
    this.detail = detail;
    this.object.castShadow = true;
    this.object.receiveShadow = true;
    // Its size changes all the time, and it is nearly always in view.
    this.object.frustumCulled = false;
  }

  /** The pieces as they are drawn now, on their way to where they were told to be. */
  get volumes(): readonly Volume[] {
    return this.#volumes;
  }

  /** Changes the body. It goes to its new pose at this pace, and is there at once the first time. */
  show(design: Design, goal: Volume[], pace: number) {
    if (!this.#design) this.#volumes = goal;
    this.#design = design;
    this.#goal = goal;
    this.#pace = pace;
    this.#isDrawn = false;
  }

  /** Lights up a pair of legs, by its id. */
  choose(id: number | undefined) {
    this.#isDrawn &&= this.#chosen === id;
    this.#chosen = id;
  }

  /** Lights up the head, the tail, or the body between them. */
  light(part: LitPart | undefined) {
    this.#isDrawn &&= this.#lit === part;
    this.#lit = part;
  }

  update(seconds: number) {
    if (!this.#design || (this.#isDrawn && this.#volumes === this.#goal)) return;
    this.#volumes = easeTo(this.#volumes, this.#goal, seconds, this.#pace);
    this.#isDrawn = true;
    this.draw(this.#design, this.#volumes);
  }

  /** Draws these pieces at once. For a body that moves in every frame, which needs neither `show` nor `update`. */
  draw(design: Design, volumes: Volume[]) {
    this.#volumes = volumes;
    const { detail } = this;
    const look = [detail, this.#chosen, this.#lit] as const;
    const { positions, normals, index } = bodyShape(design, volumes, ...look, this.#surface);
    const { geometry } = this.object;
    const isNew = index !== this.#index;
    if (isNew) {
      this.#index = index;
      this.object.geometry = new BufferGeometry().setIndex(index);
      geometry.dispose();
    }
    this.#put('position', positions, 3);
    this.#put('normal', normals, 3);

    const wears = [design, ...look];
    if (!isNew && wears.every((one, i) => one === this.#dressed[i])) return;
    this.#dressed = wears;
    const dress = dressOf(design, volumes, ...look);
    for (const [name, each] of Object.entries(NUMBERS))
      this.#put(name, dress[name as keyof Dress], each);
  }

  /** Puts these numbers on its corners, so many for each, over the ones that were there. */
  #put(name: string, values: Float32Array, each: number) {
    const { geometry } = this.object;
    const known = geometry.getAttribute(name) as BufferAttribute | undefined;
    if (!known) geometry.setAttribute(name, new BufferAttribute(values.slice(), each));
    else {
      known.array.set(values);
      known.needsUpdate = true;
    }
  }

  /** Frees what it holds on the graphics card. Take it out of the picture first. All bodies share the material. */
  dispose() {
    this.object.geometry.dispose();
  }
}
