// Rest-mesh check over many bodies: holes, loose pieces, tunnels. node topology.mjs bundleDir q step kinds
import path from 'node:path'; import { pathToFileURL } from 'node:url'; import { topology } from './topo.mjs';
let R; globalThis.self = globalThis; globalThis.postMessage = m => (R = m); await import(pathToFileURL(path.join(process.argv[2], 'mesher.js')));
const q = +process.argv[3], st = +process.argv[4]; let n = 0; const bad = [], most = [0, 0];
for (const kind of process.argv[5].split(',')) for (let b = 0; b <= 1.001; b += st) for (let l = 0; l <= 1.001; l += st) for (const h of [0, 1]) { onmessage({ data: { p: { kind, body: Math.min(1, b), legs: Math.min(1, l), heart: h }, q, id: 0 } }); const t = topology(R.index, R.n, R.position); n++; most[0] = Math.max(most[0], R.n); most[1] = Math.max(most[1], R.index.length / 3); if (t.open || t.tunnels || t.pieces !== 1) bad.push(`${kind} ${b.toFixed(2)} ${l.toFixed(2)} ${h} ${JSON.stringify(t)}`); }
console.log(`q ${q} ${process.argv[5]}: ${n} bodies, ${bad.length} bad, most vertices ${most[0]} triangles ${most[1]}\n  ${bad.slice(0, 12).join('\n  ')}`);
