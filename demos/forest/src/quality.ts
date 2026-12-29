export const HIGH = { name: 'high', low: false, px: 1.5, scale: 1, shadow: 3072, grass: 52000, grassTile: 15, far: 26000, farTile: 52, plants: 1, bodyQ: 1, dragQ: 1.55, sky: 'sky.hdr', post: true, aniso: 8, dust: 260, trees: 110, shrubs: 620 };
export const LOW: typeof HIGH = { name: 'low', low: true, px: 1.5, scale: 1, shadow: 1024, grass: 6500, grassTile: 8.5, far: 4200, farTile: 34, plants: 0.42, bodyQ: 1.6, dragQ: 2.2, sky: 'sky_1k.hdr', post: false, aniso: 2, dust: 40, trees: 34, shrubs: 240 };
const q = new URLSearchParams(location.search);
const want = q.get('q') ?? sessionStorage.getItem('q') ?? (matchMedia('(pointer: coarse)').matches ? 'low' : 'high');
export const Q = want === 'low' ? LOW : HIGH;
export const forceWebGL = q.has('webgl');
