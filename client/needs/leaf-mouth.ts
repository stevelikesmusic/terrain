import type { Design } from '@terrain/shared/design/format.ts';
import type { Mouth } from '@terrain/shared/movement/browse-in-reach.ts';
import { mouthAhead } from '@terrain/shared/movement/mouth-ahead.ts';
import { mouthTop } from '@terrain/shared/movement/mouth-top.ts';

const worked = new WeakMap<Design, Pick<Mouth, 'ahead' | 'top'>>();

/** Where this body's mouth goes for leaves. The server works it out the same way. It is asked every frame, so it is kept. */
export function leafMouth(design: Design): Pick<Mouth, 'ahead' | 'top'> {
  let mouth = worked.get(design);
  if (!mouth) {
    mouth = { ahead: mouthAhead(design), top: mouthTop(design) };
    worked.set(design, mouth);
  }
  return mouth;
}
