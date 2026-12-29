import { describe, expect, it } from 'vitest';
import { chosen, type Drawn, drawnAt, type View, type Window } from './plant-choice.ts';

/** Looking north from the middle. */
const view: View = { x: 0, z: 0, ahead: { x: 0, z: -1 }, widest: Math.cos(Math.PI / 4) };
const at = (x: number, z: number) => ({ x, z });
const reach = { near: 20, far: 100 };

describe('which plants are drawn', () => {
  it('draws those ahead in full up close and simply further off', () => {
    const plants = [at(0, -10), at(0, -50), at(0, -150)];
    expect(chosen(plants, view, reach)).toEqual({ near: [0], far: [1] });
  });

  it('leaves out what is behind or far to the side', () => {
    const plants = [at(0, 50), at(60, -10), at(-60, -10), at(30, -50)];
    expect(chosen(plants, view, reach)).toEqual({ near: [], far: [3] });
  });

  it('keeps what stands right beside the eye, whichever way it looks', () => {
    // Its leaves reach into the view although its trunk is behind.
    const plants = [at(0, 6), at(7, 0)];
    expect(chosen(plants, view, reach)).toEqual({ near: [0, 1], far: [] });
  });

  it('follows the eye', () => {
    const plants = [at(100, 100)];
    expect(chosen(plants, { ...view, x: 100, z: 110 }, reach)).toEqual({ near: [0], far: [] });
  });
});

describe('which models draw a plant at each distance', () => {
  /** Models swap between 15 and 25 m, and the plant fades away between 80 and 100 m. */
  const soft = { near: 20, far: 100, blend: 10, fade: 20 };
  /** How much of the screen's speckle a model covers. */
  const amount = (window: Window | undefined) => (window ? window[1] - window[0] : 0);
  const metres = Array.from({ length: 1201 }, (_, i) => i / 10);
  /** Whether a speckle of this value shows any of the plant. */
  const seen = ({ near, far }: Drawn, speckle: number) =>
    [near, far].some((window) => window && speckle >= window[0] && speckle < window[1]);
  const speckles = Array.from({ length: 50 }, (_, i) => (i + 0.5) / 50);

  it('draws the full model up close, the simple one further off, and nothing beyond', () => {
    expect(drawnAt(5, soft)).toEqual({ near: [0, 1], far: undefined });
    expect(drawnAt(50, soft)).toEqual({ near: undefined, far: [0, 1] });
    expect(drawnAt(101, soft)).toEqual({ near: undefined, far: undefined });
  });

  it('leaves no holes while one model takes over from the other', () => {
    for (const away of metres.filter((m) => m <= 80))
      for (const speckle of speckles) expect(seen(drawnAt(away, soft), speckle)).toBe(true);
  });

  it('never changes much from one step to the next, so nothing switches or vanishes at once', () => {
    for (const model of ['near', 'far'] as const)
      metres.slice(1).forEach((away, i) => {
        const before = amount(drawnAt(metres[i] as number, soft)[model]);
        // A creature running at 8 m/s moves about 0.1 m in a frame.
        expect(Math.abs(amount(drawnAt(away, soft)[model]) - before)).toBeLessThan(0.05);
      });
  });

  it('switches in one go where no blending is asked for', () => {
    const hard = { near: 20, far: 100 };
    expect(drawnAt(19.9, hard)).toEqual({ near: [0, 1], far: undefined });
    expect(drawnAt(20.1, hard)).toEqual({ near: undefined, far: [0, 1] });
    expect(drawnAt(100.1, hard)).toEqual({ near: undefined, far: undefined });
  });
});
