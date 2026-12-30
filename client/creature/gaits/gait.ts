/** How far a body moves with its steps, as shares of the length of its legs, or in radians. */
export interface Moves {
  /** How much each pair of legs lifts the back above it as it pushes off. */
  rises: number;
  /** How far the back goes to the side, over the foot that stands. */
  sways: number;
  /** How much a hip is lifted by the weight on the other one. */
  rolls: number;
  /** How much hips and shoulders turn with the legs. */
  twists: number;
  /** How much the middle of the back sags while its feet carry it. */
  sags: number;
  /** How high a foot is lifted. */
  lifts: number;
}
