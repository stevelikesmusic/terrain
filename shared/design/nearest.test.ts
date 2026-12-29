import * as fc from 'fast-check';
import { describe, expect, test } from 'vitest';
import { ribbon, strider, trundler } from '../testing/examples.ts';
import type { Design, PartOf, PartType } from './format.ts';
import { altered, first, limitCases, segment } from '../testing/limit-cases.ts';
import { type Change, type Changed, nearestValid } from './nearest.ts';
import { draggedLegs, randomDesign, wildDraft } from '../testing/random-designs.ts';
import { randomRuns } from '../testing/random-runs.ts';
import { loadDesign, saveDesign } from './save.ts';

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
      randomRuns(500),
    );
  });

  test('the wildest draft becomes a valid design, and correcting it again changes nothing', async () => {
    await fc.assert(
      fc.property(wildDraft, (draft) => {
        const { design } = nearestValid(draft);
        expect(loadDesign(saveDesign(design))).toEqual({ ok: true, design });
        expect(nearestValid(design)).toEqual({ design, changes: [] });
      }),
      randomRuns(500),
    );
  });

  test('an altered draft always says what changed', async () => {
    await fc.assert(
      fc.property(wildDraft, (draft) => {
        const wasValid = loadDesign(saveDesign(draft)).ok;
        expect(nearestValid(draft).changes.length > 0).toBe(!wasValid);
      }),
      randomRuns(100),
    );
  });

  test('what the player is told matches what really changed', async () => {
    await fc.assert(
      fc.property(fc.oneof(wildDraft, draggedLegs), (draft) => {
        const { design, changes } = nearestValid(draft);
        const kept = comparable(draft, design, changes);
        const real = kept.flatMap(({ what, before, after }) =>
          Object.keys(after)
            .filter((field) => before[field] !== after[field])
            .map((field) => ({ what, field, from: plain(before[field]), to: after[field] })),
        );
        const told = changes.flatMap((change) => {
          if (change.did !== 'changed') return [];
          const { what, field, from, to } = change;
          return nameOf(what) === 'unclear' || kept.some((k) => nameOf(k.what) === nameOf(what))
            ? [{ what, field, from: plain(from), to }]
            : [];
        });
        const inOrder = (list: typeof told) =>
          list.toSorted((a, b) => (nameOf(a.what) + a.field < nameOf(b.what) + b.field ? -1 : 1));
        expect(inOrder(told)).toEqual(inOrder(real));
      }),
      randomRuns(500),
    );
  });

  test('a leg pushed forward and then back again is not reported', () => {
    const draft = altered(trundler, (d) => {
      const places = [60, 95, 100];
      for (const part of d.parts) if (part.type === 'leg') part.along = places.shift() ?? 0;
    });
    const { design, changes } = nearestValid(draft);
    const along = design.parts.filter((part) => part.type === 'leg').map((leg) => leg.along);
    expect(along).toEqual([60, 88, 100]);
    expect(changes).toMatchObject([{ field: 'along', from: 95, to: 88, why: 'legs-too-close' }]);
  });

  test('the draft the player is holding is left alone', () => {
    const draft = without(strider, 'eye', 'leg');
    const before = altered(draft, () => {});
    nearestValid(draft);
    expect(draft).toEqual(before);
  });
});

type Fields = Record<string, unknown>;
/** Minus zero and zero are the same to a player. */
const plain = (value: unknown) => (value === 0 ? 0 : value);
const nameOf = (what: Changed) => {
  if (typeof what === 'string') return what || 'unclear';
  if ('segment' in what) return `segment ${what.segment}`;
  return 'part' in what ? `part ${what.part}` : 'unclear';
};

/** Everything that is in both the draft and the result, so that its fields can be compared. */
function comparable(draft: Design, design: Design, changes: Change[]) {
  const pair = (what: Changed, before: object, after: object) => ({
    what,
    before: before as Fields,
    after: after as Fields,
  });
  const added = changes.filter((change) => change.did === 'added').map(({ what }) => nameOf(what));
  return [
    pair('covering', draft.covering, design.covering),
    pair('organs', draft.organs, design.organs),
    pair('color', draft.color, design.color),
    ...design.spine
      .slice(0, draft.spine.length)
      .map((after, i) => pair({ segment: i }, segment(draft, i), after)),
    ...design.parts.flatMap((after) => {
      const what = { part: after.id, type: after.type };
      const [before, another] = draft.parts.filter((part) => part.id === after.id);
      // With two parts of one number, only the code under test knows which one it kept.
      return before && !another && !added.includes(nameOf(what)) ? [pair(what, before, after)] : [];
    }),
  ];
}

describe('at each limit', () => {
  test.each(limitCases)('$name is left alone inside and corrected outside', (limit) => {
    expect(nearestValid(limit.inside)).toEqual({ design: limit.inside, changes: [] });
    const { design, changes } = nearestValid(limit.outside);
    expect(loadDesign(saveDesign(design)).ok).toBe(true);
    expect(changes).not.toEqual([]);
  });

  // A part's number is not something a player sets, so it is dropped rather than corrected.
  test.each(limitCases.filter(({ problem }) => !problem.includes('.id:')))(
    '$name gives the same reason as when it is refused: $problem',
    ({ outside, problem }) => {
      const reasons = nearestValid(outside).changes.map(({ why }) => why);
      expect(reasons).toContain(problem.split(': ')[1]);
    },
  );

  test.each([0, -3, 1.5])('a part numbered %d is dropped, as it could not be saved', (id) => {
    const draft = altered(trundler, (d) => {
      first(d, 'horn').id = id;
    });
    expect(nearestValid(draft)).toMatchObject({
      design: without(trundler, 'horn'),
      changes: [{ did: 'removed', what: { part: id, type: 'horn' }, why: 'repeated-id' }],
    });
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

  test('a body is not shortened further than it has to be', () => {
    const draft = altered(ribbon, (d) => {
      d.spine = Array.from({ length: 10 }, () => ({ ...segment(ribbon, 0), length: 430 }));
    });
    expect(nearestValid(draft).design.spine.map((s) => s.length)).toEqual(Array(10).fill(400));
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

  test('segments beyond the most are taken from the head end', () => {
    const draft = altered(ribbon, (d) => {
      d.spine = Array.from({ length: 14 }, (_, i) => ({ ...segment(ribbon, 0), hardness: i }));
    });
    const { design, changes } = nearestValid(draft);
    expect(design.spine.map((s) => s.hardness)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]);
    expect(changes).toEqual([
      { did: 'removed', what: { segment: 13 }, why: 'too-many' },
      { did: 'removed', what: { segment: 12 }, why: 'too-many' },
    ]);
  });

  test('a spine of one segment gains another like it', () => {
    const draft = altered(ribbon, (d) => {
      d.spine = d.spine.slice(0, 1);
    });
    expectCorrection(draft, [{ did: 'added', what: { segment: 1 }, why: 'too-few' }], (d) => {
      d.spine.push(segment(ribbon, 0));
    });
  });

  test('when a part is dropped to make room, what sat on it goes too', () => {
    const draft = altered(trundler, (d) => {
      const horn = first(d, 'horn');
      const eye = first(d, 'eye');
      for (let i = 0; i < 11; i++) d.parts.push({ ...horn, id: 100 + i });
      for (let i = 0; i < 7; i++)
        d.parts.push({ ...first(ribbon, 'fin'), id: 200 + i, on: 'spine' });
      d.parts.push({ ...eye, id: 300 });
      // The tail is newest, and its fin is listed before it.
      d.parts.unshift({ ...first(ribbon, 'fin'), id: 400, on: 401 });
      d.parts.push({ ...first(ribbon, 'tail'), id: 401 });
    });
    expect(draft.parts).toHaveLength(33);
    expect(nearestValid(draft).changes).toEqual([
      { did: 'removed', what: { part: 401, type: 'tail' }, why: 'too-many' },
      { did: 'removed', what: { part: 400, type: 'fin' }, why: 'no-such-part' },
    ]);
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

  test('a leg keeps its first foot when a second is put on it', () => {
    const foot = first(strider, 'foot');
    const draft = altered(strider, (d) => {
      d.parts.push({ ...foot, id: 60, length: 100 });
    });
    expect(nearestValid(draft)).toEqual({
      design: strider,
      changes: [{ did: 'removed', what: { part: 60, type: 'foot' }, why: 'too-many' }],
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

  test('a part that cannot have a twin loses it', () => {
    const draft = altered(strider, (d) => {
      first(d, 'head').mirrored = true;
    });
    expect(nearestValid(draft)).toMatchObject({
      design: strider,
      changes: [{ field: 'mirrored', from: true, to: false, why: 'no-twin' }],
    });
  });

  test('a color that cannot be read becomes grey', () => {
    const draft = altered(strider, (d) => {
      d.color.belly = 'red';
    });
    expect(nearestValid(draft).changes).toEqual([
      {
        did: 'changed',
        what: 'color',
        field: 'belly',
        from: 'red',
        to: '#808080',
        why: 'not-a-color',
      },
    ]);
  });

  test('a mirrored part dragged to the left becomes the same pair', () => {
    const draft = altered(trundler, (d) => {
      first(d, 'ear').around = -45;
    });
    expect(nearestValid(draft)).toMatchObject({
      design: trundler,
      changes: [{ field: 'around', from: -45, to: 45, why: 'too-near-middle' }],
    });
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
    const { design, changes } = nearestValid(draft);
    const legs = design.parts.filter((part) => part.type === 'leg');
    expect(changes).toContainEqual(
      expect.objectContaining({ field: 'width', from: 350, to: 291, why: 'legs-too-close' }),
    );
    expect(legs.map((leg) => leg.width)).toEqual([291, 291, 291]);
    expect(legs.map((leg) => leg.along)).toEqual([0, 50, 100]);
  });

  /** Trundler with a shorter spine, and its three pairs of legs or feet, from the rump, in these lengths. */
  const shortBody = (spine: number, type: 'leg' | 'foot', lengths: number[]) =>
    altered(trundler, (d) => {
      d.spine.length = 2;
      for (const s of d.spine) Object.assign(s, { length: spine / 2, width: 150, bend: 0 });
      d.parts
        .filter((p) => p.type === type)
        .forEach((p, i) => {
          p.length = lengths[i] ?? 0;
        });
    });

  // Both gaps together can be no longer than the spine. What is left alone keeps its size, so nothing else is told.
  test.each([
    ['long legs', 'leg', 300, [1500, 1500, 1500], [1000, 1000, 1000]],
    ['long legs beside a shorter pair', 'leg', 300, [1500, 1200, 1500], [1500, 1000, 1500]],
    ['three different pairs of long legs', 'leg', 300, [1500, 1400, 1300], [1500, 1000, 1300]],
    ['long feet', 'foot', 250, [400, 400, 70], [390, 390, 70]],
    ['long feet beside shorter ones', 'foot', 250, [400, 300, 400], [324, 300, 324]],
  ] as const)(
    '%s that find no room are shortened as little as needed, and the player is told',
    (_, type, spine, before, after) => {
      const draft = shortBody(spine, type, [...before]);
      const { design, changes } = nearestValid(draft);
      expect(design.parts.filter((p) => p.type === type).map((p) => p.length)).toEqual(after);
      const shortened = before.flatMap((from, i) => {
        const to = after[i];
        return from === to ? [] : [{ field: 'length', from, to, why: 'legs-too-close' }];
      });
      expect(changes.filter((c) => c.did !== 'changed' || c.field !== 'along')).toMatchObject(
        shortened,
      );
      expect(loadDesign(saveDesign(design))).toEqual({ ok: true, design });
    },
  );

  test('a thick leg is not thinned when only the length of the legs is in the way', () => {
    const draft = altered(shortBody(300, 'leg', [1500, 1500, 1500]), (d) => {
      first(d, 'leg').width = 200;
    });
    const legs = nearestValid(draft).design.parts.filter((part) => part.type === 'leg');
    expect(legs.map((leg) => leg.width)).toEqual([200, 70, 70]);
    expect(legs.map((leg) => leg.length)).toEqual([1000, 1000, 1000]);
  });

  test('long legs without feet are shortened too', () => {
    const draft = without(shortBody(300, 'leg', [1500, 1500, 1500]), 'foot');
    const legs = nearestValid(draft).design.parts.filter((part) => part.type === 'leg');
    expect(legs.map((leg) => leg.length)).toEqual([1000, 1000, 1000]);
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

  test('the only mouth stays even when it is the newest of too many parts', () => {
    const draft = altered(trundler, (d) => {
      const mouth = first(d, 'mouth');
      const horn = first(d, 'horn');
      d.parts = d.parts.filter((part) => part !== mouth && part !== horn);
      for (let i = 0; i < 12; i++) d.parts.push({ ...horn, id: 100 + i });
      const fin = { ...first(ribbon, 'fin'), on: 'spine', mirrored: false } as const;
      for (let i = 0; i < 8; i++) d.parts.push({ ...fin, id: 200 + i });
      d.parts.push({ ...first(d, 'ear'), id: 300 }, { ...first(d, 'eye'), id: 301 });
      expect(d.parts).toHaveLength(32);
      d.parts.push(mouth);
    });
    const { design, changes } = nearestValid(draft);
    expect(design.parts).toContainEqual(first(trundler, 'mouth'));
    expect(changes).toMatchObject([
      { did: 'removed', what: { part: 301, type: 'eye' }, why: 'too-many' },
    ]);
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
