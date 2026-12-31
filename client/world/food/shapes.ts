/* The pieces that the plants to eat are shaped from. Every point carries its own color. */
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import {
  BufferAttribute,
  type BufferGeometry,
  CatmullRomCurve3,
  Color,
  LatheGeometry,
  PlaneGeometry,
  SphereGeometry,
  TubeGeometry,
  Vector2,
  Vector3,
} from 'three/webgpu';

export type Point = [x: number, y: number, z: number];

/** Colors a piece from `below` at its lowest point to `above` at its highest. */
export function painted(piece: BufferGeometry, below: number, above = below): BufferGeometry {
  const position = piece.getAttribute('position');
  piece.computeBoundingBox();
  const { min, max } = piece.boundingBox ?? { min: new Vector3(), max: new Vector3() };
  const [low, high] = [new Color(below), new Color(above)];
  const color = new Color();
  const colors = new Float32Array(position.count * 3);
  for (let i = 0; i < position.count; i++) {
    const share = (position.getY(i) - min.y) / (max.y - min.y || 1);
    color.lerpColors(low, high, share).toArray(colors, i * 3);
  }
  return piece.setAttribute('color', new BufferAttribute(colors, 3));
}

/** A stem through these points. */
export function stem(points: Point[], thick: number, color: number): BufferGeometry {
  const curve = new CatmullRomCurve3(points.map((point) => new Vector3(...point)));
  return painted(new TubeGeometry(curve, 8, thick, 5), color);
}

/**
 * A blade of a leaf that starts at the foot, leans out towards `way` (a share of a whole turn), and ends `out` from the
 * foot and `up` high.
 */
export function blade(
  way: number,
  { out, up, wide, arch = 0.25 }: { out: number; up: number; wide: number; arch?: number },
  below: number,
  above: number,
): BufferGeometry {
  const piece = new PlaneGeometry(1, 1, 2, 6);
  const position = piece.getAttribute('position');
  for (let i = 0; i < position.count; i++) {
    const along = position.getY(i) + 0.5;
    const across = position.getX(i);
    const width = wide * Math.sin(Math.PI * (0.12 + along * 0.88));
    // Folded a little along the middle, so that it is seen from the side too.
    position.setXYZ(
      i,
      across * width,
      up * along + arch * Math.sin(Math.PI * along) + Math.abs(across) * width * 0.4,
      out * along,
    );
  }
  piece.rotateY(way * 2 * Math.PI);
  piece.computeVertexNormals();
  return painted(piece, below, above);
}

export function ball(at: Point, radius: number, below: number, above: number): BufferGeometry {
  return painted(new SphereGeometry(radius, 10, 8).translate(...at), below, above);
}

/** A shape turned round an upright line, from the radius and height of each step of its outline. */
export function turned(
  at: Point,
  outline: [radius: number, height: number][],
  below: number,
  above: number,
): BufferGeometry {
  const points = outline.map(([radius, height]) => new Vector2(radius, height));
  return painted(new LatheGeometry(points, 10).translate(...at), below, above);
}

export function joined(pieces: BufferGeometry[]): BufferGeometry {
  const whole = mergeGeometries(pieces);
  for (const piece of pieces) piece.dispose();
  return whole;
}
