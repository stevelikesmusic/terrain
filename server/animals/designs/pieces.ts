/** What most parts of an animal have in common. */
export const plain = { mirrored: false, hardness: 30 };
export const segment = (length: number, width: number, bend: number) => ({
  ...{ length, width, bend },
  depth: 100,
  hardness: 30,
});
