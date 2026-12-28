import * as fc from 'fast-check';
import { describe, expect, test } from 'vitest';
import { ribbon, strider, trundler } from './examples.ts';
import type { Design, PartOf, PartType } from './format.ts';
import { type Change, nearestValid } from './nearest.ts';
import { randomDesign, wildDraft } from './random-designs.ts';
import { loadDesign, saveDesign } from './save.ts';

const copy = (design: Design): Design => JSON.parse(JSON.stringify(design));

function altered(design: Design, alter: (draft: Design) => void): Design {
  const draft = copy(design);
  alter(draft);
  return draft;
}

function first<T extends PartType>(design: Design, type: T): PartOf<T> {
  return design.parts.find((part) => part.type === type) as PartOf<T>;
}

function segment(design: Design, index: number) {
  return design.spine[index] as Design['spine'][number];
}

const without = (design: Design, ...types: PartType[]) =>
  altered(design, (d) => {
    d.parts = d.parts.filter((part) => !types.includes(part.type));
  });

describe('correcting any draft', () => {
  test('a valid design comes back as it was', async () => {
    await fc.assert(
      fc.property(randomDesign, (design) => {
        expect(nearestValid(design)).toEqual({ design, changes: [] });
      }),
      { numRuns: 500 },
    );
  });

  test('the wildest draft becomes a valid design, and correcting it again changes nothing', async () => {
    await fc.assert(
      fc.property(wildDraft, (draft) => {
        const { design } = nearestValid(draft);
        expect(loadDesign(saveDesign(design))).toEqual({ ok: true, design });
        expect(nearestValid(design)).toEqual({ design, changes: [] });
      }),
      { numRuns: 2000 },
    );
  });

  test('an altered draft always says what changed', async () => {
    await fc.assert(
      fc.property(wildDraft, (draft) => {
        const wasValid = loadDesign(saveDesign(draft)).ok;
        expect(nearestValid(draft).changes.length > 0).toBe(!wasValid);
      }),
    );
  });

  test('the draft the player is holding is left alone', () => {
    const draft = without(strider, 'eye', 'leg');
    const before = copy(draft);
    nearestValid(draft);
    expect(draft).toEqual(before);
  });
});

describe('what the player is told', () => {
  /** Expects exactly these changes, and a result that differs from the draft only as `expected` does. */
  function expectCorrection(draft: Design, changes: Change[], expected: (d: Design) => void) {
    expect(nearestValid(draft)).toEqual({ design: altered(draft, expected), changes });
  }

  test('a part stretched too far stops at its limit', () => {
    const draft = altered(strider, (d) => {
      first(d, 'tail').length = 9000;
    });
    expectCorrection(
      draft,
      [
        {
          did: 'changed',
          what: { part: 2, type: 'tail' },
          field: 'length',
          from: 9000,
          to: 2500,
          why: 'too-big',
        },
      ],
      (d) => {
        first(d, 'tail').length = 2500;
      },
    );
  });

  test('a size between two whole numbers is rounded', () => {
    const draft = altered(strider, (d) => {
      first(d, 'tail').length = 700.6;
    });
    expect(nearestValid(draft).changes).toEqual([
      {
        did: 'changed',
        what: { part: 2, type: 'tail' },
        field: 'length',
        from: 700.6,
        to: 701,
        why: 'not-whole',
      },
    ]);
  });

  test('a value corrected for two reasons is reported once, from where the player left it', () => {
    // Its neighbor is 150 wide, so 2.5 times that is the most, well below the general limit of 900.
    const draft = altered(ribbon, (d) => {
      d.spine = d.spine.slice(0, 3).map((s) => ({ ...s, width: 150 }));
      segment(d, 0).width = 2000;
    });
    expectCorrection(
      draft,
      [
        {
          did: 'changed',
          what: { segment: 0 },
          field: 'width',
          from: 2000,
          to: 375,
          why: 'too-wide-for-neighbor',
        },
      ],
      (d) => {
        segment(d, 0).width = 375;
      },
    );
  });

  test('a thick segment is straightened until it can bend', () => {
    const draft = altered(strider, (d) => {
      segment(d, 0).bend = -40;
    });
    expectCorrection(
      draft,
      [
        {
          did: 'changed',
          what: { segment: 0 },
          field: 'bend',
          from: -40,
          to: -15,
          why: 'too-thick-to-bend',
        },
      ],
      (d) => {
        segment(d, 0).bend = -15;
      },
    );
  });

  test('a body that is too long is shortened at its longest segments only', () => {
    // 300 + 300 + 7 x 500 = 4100. Taking the seven long ones down to 485 leaves 3995.
    const draft = altered(ribbon, (d) => {
      const lengths = [300, 300, 500, 500, 500, 500, 500, 500, 500];
      d.spine = lengths.map((length) => ({ ...segment(ribbon, 0), length }));
    });
    const { design, changes } = nearestValid(draft);
    expect(design.spine.map((s) => s.length)).toEqual([
      300, 300, 485, 485, 485, 485, 485, 485, 485,
    ]);
    expect(changes).toHaveLength(7);
    expect(changes[0]).toMatchObject({ what: { segment: 2 }, field: 'length', why: 'too-long' });
  });

  test('a body that is too short is lengthened at its shortest segment', () => {
    const draft = altered(ribbon, (d) => {
      d.spine = [segment(d, 0), { ...segment(d, 1), length: 40 }].map((s) => ({ ...s, width: 60 }));
      segment(d, 0).length = 150;
    });
    expect(nearestValid(draft)).toMatchObject({
      design: { spine: [{ length: 150 }, { length: 100 }] },
      changes: [{ what: { segment: 1 }, from: 40, to: 100, why: 'too-short' }],
    });
  });

  test('removing a leg also removes the foot and claws that were on it', () => {
    expect(nearestValid(without(strider, 'leg'))).toEqual({
      design: without(strider, 'leg', 'foot', 'claws'),
      changes: [
        { did: 'removed', what: { part: 4, type: 'foot' }, why: 'no-such-part' },
        { did: 'removed', what: { part: 5, type: 'claws' }, why: 'no-such-part' },
      ],
    });
  });

  test('removing the only eyes puts a pair back', () => {
    const { design, changes } = nearestValid(without(strider, 'eye'));
    expect(first(design, 'eye')).toMatchObject({ on: 1, mirrored: true });
    const added = first(design, 'eye').id;
    expect(changes).toEqual([
      { did: 'added', what: { part: added, type: 'eye' }, why: 'needs-eye' },
    ]);
  });

  test('a leg gets its missing twin', () => {
    const draft = altered(strider, (d) => {
      first(d, 'leg').mirrored = false;
    });
    expect(nearestValid(draft)).toEqual({
      design: strider,
      changes: [
        {
          did: 'changed',
          what: { part: 3, type: 'leg' },
          field: 'mirrored',
          from: false,
          to: true,
          why: 'needs-twin',
        },
      ],
    });
  });

  test('a mirrored part dragged to the left becomes the same pair', () => {
    const draft = altered(trundler, (d) => {
      first(d, 'ear').around = -45;
    });
    expect(nearestValid(draft).design).toEqual(trundler);
  });

  test('a leg dragged against its neighbor pushes the neighbor along', () => {
    // Trundler's leg pairs need 12% of its length between them.
    const draft = altered(trundler, (d) => {
      first(d, 'leg').along = 45;
    });
    expectCorrection(
      draft,
      [
        {
          did: 'changed',
          what: { part: 5, type: 'leg' },
          field: 'along',
          from: 50,
          to: 57,
          why: 'legs-too-close',
        },
      ],
      (d) => {
        (d.parts.find((part) => part.id === 5) as PartOf<'leg'>).along = 57;
      },
    );
  });

  test('legs pushed off the front of the body move back instead', () => {
    const draft = altered(trundler, (d) => {
      for (const part of d.parts) if (part.type === 'leg') part.along = 95;
    });
    const legs = nearestValid(draft).design.parts.filter((part) => part.type === 'leg');
    expect(legs.map((leg) => leg.along)).toEqual([76, 88, 100]);
  });

  test('legs too thick to fit side by side become thinner, not fewer', () => {
    const draft = altered(trundler, (d) => {
      for (const part of d.parts) {
        if (part.type === 'leg') Object.assign(part, { width: 350, length: 1500 });
      }
    });
    // Two gaps in 700 mm. At 291 mm wide each gap is 49.9%, so 50%; one more and both need 51%.
    const legs = nearestValid(draft).design.parts.filter((part) => part.type === 'leg');
    expect(legs.map((leg) => leg.width)).toEqual([291, 291, 291]);
    expect(legs.map((leg) => leg.along)).toEqual([0, 50, 100]);
  });

  test('a leg too thick to fold is thinned', () => {
    const draft = altered(strider, (d) => {
      first(d, 'leg').width = 300;
    });
    expect(nearestValid(draft).changes).toMatchObject([
      { field: 'width', from: 300, to: 240, why: 'too-thick-to-fold' },
    ]);
  });

  test('a creature that could not breathe gets a little lung', () => {
    const draft = altered(strider, (d) => {
      d.organs.lungs = 0;
    });
    expect(nearestValid(draft).changes).toEqual([
      {
        did: 'changed',
        what: 'organs',
        field: 'lungs',
        from: 0,
        to: 10,
        why: 'cannot-breathe',
      },
    ]);
  });

  test('a swimmer short of breath has its gills helped, not lungs it barely uses', () => {
    const draft = altered(ribbon, (d) => {
      d.organs.lungs = 0;
      d.organs.gills = 8;
    });
    expect(nearestValid(draft).design.organs).toMatchObject({ lungs: 0, gills: 10 });
  });

  test('with too many parts, the newest go and the face stays', () => {
    const draft = without(trundler, 'horn', 'eye');
    const horn = first(trundler, 'horn');
    for (let id = 100; id < 112; id++) draft.parts.push({ ...horn, id });
    const fin = first(ribbon, 'fin');
    for (let id = 200; id < 208; id++) draft.parts.push({ ...fin, id, on: 'spine' });
    const face = trundler.parts.filter((part) => part.type === 'eye');
    draft.parts.push(...face);
    const total = draft.parts.length;
    const { design, changes } = nearestValid(draft);
    expect(total).toBe(31);
    expect(changes).toEqual([]);

    design.parts.push(
      { ...first(trundler, 'eye'), id: 300 },
      { ...first(trundler, 'eye'), id: 301 },
    );
    const trimmed = nearestValid(design);
    expect(trimmed.design.parts).toHaveLength(32);
    expect(trimmed.design.parts).toContainEqual(face[0]);
    expect(trimmed.changes).toEqual([
      { did: 'removed', what: { part: 301, type: 'eye' }, why: 'too-many' },
    ]);
  });
});
