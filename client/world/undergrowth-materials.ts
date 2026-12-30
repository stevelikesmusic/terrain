import { leafMaterial, type Scene } from './plant-materials.ts';

/*
 * What the low plants are made of: flowers, big leaves, mushrooms and clover. Big leaves can hide a small creature,
 * so they alone thin where they cover yours.
 */

export function undergrowthMaterials(scene: Scene) {
  const flowers = (from: number, to: number) =>
    leafMaterial(scene, 0x3f7a2a, 0x8abc44, 0.1, undefined, true, {
      accent: [from, to],
      low: true,
      gives: 'flowers',
    });
  return {
    flowers: [flowers(0x8a44d6, 0xe6a8fa), flowers(0xd44a92, 0xffc4e0)] as const,
    bigleaf: leafMaterial(scene, 0x2f8a48, 0x86d65c, 0.05, undefined, true, {
      stem: 0x8a3a4a,
      veins: true,
      gives: 'bigleaves',
    }),
    capshroom: leafMaterial(scene, 0xd8703a, 0xe89a58, 0, undefined, false, {
      stem: 0xe9d8b8,
      accent: [0xc4461f, 0xffb04c],
      low: true,
    }),
    clover: leafMaterial(scene, 0x41902a, 0x93cc44, 0.012, undefined, true, {
      stem: 0x4d7a2a,
      low: true,
    }),
  };
}
