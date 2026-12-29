// what every body is put through: [name, seconds, stick, running, turn rate]
export const SCRIPT = [['idle', 1, 0, 0, 0], ['start', 2, 1, 0, 0], ['walk>run', 2.2, 1, 1, 0], ['run turn', 1.6, 1, 1, 1.1], ['run>walk', 1.8, 1, 0, 0], ['walk turn', 1.8, 1, 0, -1.2], ['stop', 1.4, 0, 0, 0], ['run from rest', 1.8, 1, 1, 0], ['run stop', 1.4, 0, 0, 0],
  // rough handling: sixth value is [heading jump in radians, every so many seconds, 1 = back and forth] or [0, on seconds, off seconds] for taps
  ['spin', 2.6, 1, 0, 0, [0.5, 0.12, 0]], ['rest', 0.6, 0, 0, 0], ['taps', 3, 1, 0, 0, [0, 0.25, 0.35]], ['reversals', 3.2, 1, 0, 0, [Math.PI, 0.8, 1]], ['zigzag', 3, 1, 0, 0, [Math.PI / 2, 0.5, 1]], ['run reversals', 3.2, 1, 1, 0, [Math.PI, 0.8, 1]], ['run spin', 2, 1, 1, 0, [0.5, 0.12, 0]], ['skid', 1.4, 0, 0, 0]];
/** heading change and stick for frame i of a segment */
export const drive = ([, , mag, , turn, rough], i) => { if (!rough) return { dh: turn / 60, mag }; const [jump, a, b] = rough; if (!jump) return { dh: 0, mag: (i / 60) % (a + b) < a ? mag : 0 }; const n = Math.round(a * 60), k = Math.floor(i / n); return { dh: i % n ? 0 : b && k % 2 ? -jump : jump, mag }; };
