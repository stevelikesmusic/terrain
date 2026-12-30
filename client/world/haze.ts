import {
  cameraPosition,
  dot,
  exp,
  length,
  max,
  mix,
  normalize,
  positionWorld,
  positionWorldDirection,
  saturate,
  smoothstep,
  uniform,
  fog,
} from 'three/tsl';
import { Color, type Node, Vector3 } from 'three/webgpu';
import counts from './plant-counts.json' with { type: 'json' };
import { waterAir } from './water-air.ts';
import water from './water.json' with { type: 'json' };

/**
 * High's air: thicker low down than high up, so that the forest has depth and the ridge stands clear, and lit up
 * toward the sun. The sky takes the same colors near the horizon, so that far hills fade into it.
 */
export function makeHaze() {
  const { haze, thinsAbove, glow } = counts.high.light;
  const air = uniform(new Color());
  const sunlit = uniform(new Color());
  const toLight = uniform(new Vector3(0, 1, 0));
  const toward = (direction: Node<'vec3'>) =>
    mix(air, sunlit, saturate(dot(direction, toLight)).pow(5).mul(glow));

  const view = positionWorld.sub(cameraPosition);
  const thickness = exp(max(positionWorld.y, 0).mul(-thinsAbove)).mul(haze);
  const amount = exp(max(length(view).sub(7), 0).mul(thickness).negate())
    .oneMinus()
    .mul(0.92);
  const up = normalize(positionWorldDirection);
  // Under water, the same color fills everything that is far: brighter toward the surface than toward the bed.
  const murk = (direction: Node<'vec3'>) =>
    air.mul(mix(0.6, 1.35, smoothstep(-0.5, 0.8, direction.y)));
  const murkAmount = exp(length(view).mul(-water.murkPerMetre)).oneMinus();
  const { under } = waterAir;
  return {
    /** For every material that the air is in front of. */
    fogNode: fog(
      mix(toward(normalize(view)), murk(normalize(view)), under),
      mix(amount, murkAmount, under),
    ),
    background: mix(mix(toward(up), air, smoothstep(0, 0.35, up.y)), murk(up), under),
    /** The sky's color, the light's, and where the light is. */
    show(sky: Color, lamp: Color, from: Vector3, strength: number) {
      air.value.copy(sky);
      sunlit.value.copy(sky).lerp(lamp, saturate01(strength));
      toLight.value.copy(from);
    },
  };
}

const saturate01 = (x: number) => Math.min(1, Math.max(0, x));
