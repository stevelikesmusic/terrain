import type { Place } from '@terrain/shared/movement/walk.ts';
import { Vector3 } from 'three/webgpu';
import { Chase, wrap } from './numbers.ts';

/** How eagerly the drawn creature follows the server's word for where it is, and which way it faces. */
const FOLLOWS = 12;
const TURNS = 6;

/** Follows where the server says the creature is, without the jerks of sudden starts, stops and turns. */
export class Going {
  readonly #x: Chase;
  readonly #z: Chase;
  readonly #yaw: Chase;
  #goal = { x: 0, z: 0, heading: 0, speedX: 0, speedZ: 0 };

  constructor({ x, z, heading }: Place) {
    this.#x = new Chase(x, FOLLOWS);
    this.#z = new Chase(z, FOLLOWS);
    this.#yaw = new Chase(heading, TURNS);
    this.#goal = { x, z, heading, speedX: 0, speedZ: 0 };
  }

  /** Lets a short time pass, in which the server moved it here from where it was. */
  go(seconds: number, { x, z, heading }: Place) {
    const speedX = (x - this.#goal.x) / seconds;
    const speedZ = (z - this.#goal.z) / seconds;
    const shortWay = this.yaw + wrap(heading - this.yaw);
    this.#goal = { x, z, heading: shortWay, speedX, speedZ };
    this.#x.go(seconds, x, speedX);
    this.#z.go(seconds, z, speedZ);
    this.#yaw.go(seconds, shortWay, 0);
  }

  get x() {
    return this.#x.value;
  }
  get z() {
    return this.#z.value;
  }
  get yaw() {
    return this.#yaw.value;
  }
  get yawRate() {
    return this.#yaw.speed;
  }
  /** Where the server has it. */
  get goal() {
    return { x: this.#goal.x, z: this.#goal.z };
  }
  /** The way that it is changing to, as near to `yaw` as can be. */
  get goalYaw() {
    return this.#goal.heading;
  }
  get velocity() {
    return { x: this.#x.speed, z: this.#z.speed };
  }
  get speed() {
    return Math.hypot(this.#x.speed, this.#z.speed);
  }
  /** The speed that it is changing to. */
  get goalSpeed() {
    return Math.hypot(this.#goal.speedX, this.#goal.speedZ);
  }
  get forward() {
    return new Vector3(Math.sin(this.yaw), 0, Math.cos(this.yaw));
  }
  /** Toward its left. */
  get aside() {
    return new Vector3(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
  }

  /** Where it will be after this long, if nothing changes. */
  after(seconds: number) {
    const { x, z, heading, speedX, speedZ } = this.#goal;
    return {
      x: this.x + this.#x.after(seconds, x, speedX),
      z: this.z + this.#z.after(seconds, z, speedZ),
      yaw: this.yaw + this.#yaw.after(seconds, heading, 0),
    };
  }

  /** This far on in the direction that it is changing to. */
  onward(metres: number) {
    const { speedX, speedZ } = this.#goal;
    const each = metres / (this.goalSpeed || 1);
    return { x: speedX * each, z: speedZ * each };
  }
}
