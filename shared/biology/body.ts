import type { Design, Organs, Part, PartOf, PartType, Segment } from '../design/format.ts';
import { KNEE, PARTS } from '../design/limits.ts';
import { copies } from '../design/rules.ts';
import type { Tuning } from '../tuning/tuning.ts';
import { workingOrgans } from './organs.ts';

/** Where a creature is and what is happening to it. */
export interface Conditions {
  /** 0 at the river, 1 on top of the ridge, where the air is thin. */
  altitude: number;
  /** 0 is dry, 1 is soaked. */
  wetness: number;
  /** 0 is firm and level, 1 is as steep or slippery as ground gets. */
  roughness: number;
}

/** What a body can do, in real units. */
export interface BodyTraits {
  weightKg: number;
  /** The same without water in its fur: the size of creature that food and drink have to fill. */
  dryWeightKg: number;
  /** Metres a second. */
  runSpeed: number;
  swimSpeed: number;
  climbSpeed: number;
  digSpeed: number;
  /** Degrees a second. */
  turnSpeed: number;
  /** How surely it stands, from 0 to 1. The share of its speed it keeps on the roughest ground. */
  footing: number;
  /** Kilograms of push it withstands before it is knocked back. */
  braceKg: number;
  /** Kilograms it can push. */
  strengthKg: number;
  /** Kilograms of force behind its best tooth, claw or horn. */
  strikeKg: number;
  /** How well it is supplied with oxygen at rest, from 0 to 1. Below 1 it is slow and gasping. */
  breathOnLand: number;
  breathInWater: number;
  sprintSecondsOnLand: number;
  sprintSecondsInWater: number;
  /** How long it can stay under before it needs air. Only matters when `breathInWater` is below 1. */
  diveSeconds: number;
  /** Metres away that its call can be heard. */
  callReach: number;
  /** Metres away that its steps can be heard. */
  stepReach: number;
  /** Metres it can jump straight up. */
  jumpHeight: number;
  /** Metres of its longest tooth, claw or horn: the longer strikes first and keeps danger further off. */
  reach: number;
}

export type BodyTuning = Pick<Tuning, 'body' | 'bodyMovement' | 'breath' | 'organs'>;

export function bodyTraits(design: Design, at: Conditions, tuning: BodyTuning): BodyTraits {
  const body = measure(design, at, tuning.body);
  const breath = breathing(workingOrgans(design, tuning), at, body, tuning.breath);
  const force = strength(body, tuning.bodyMovement);
  const footing = footingOf(design, body, tuning.bodyMovement);
  const grip = tuning.bodyMovement.bluntGrip;
  const claws = toolSize(design, 'claws', grip);
  const { bodyMovement: move } = tuning;
  const feet = feetOf(design);
  const atLeast = (speed: number) => Math.max(move.slowestPace, speed);
  return {
    weightKg: body.weight,
    dryWeightKg: body.dryWeight,
    runSpeed: atLeast(
      running(body, longest(design, 'claws'), move) *
        breath.breathOnLand *
        // Hooves are only fast where the ground is firm.
        (1 + move.hoofSpeed * feet.hoof * (1 - at.roughness)) *
        (1 - at.roughness * (1 - footing)),
    ),
    swimSpeed: atLeast(
      swimming(design, body, tuning) *
        // Wet fur catches the water.
        (design.covering.type === 'fur'
          ? 1 - (move.furDrag * design.covering.thickness) / 100
          : 1) *
        Math.max(breath.breathOnLand, breath.breathInWater),
    ),
    climbSpeed:
      ((tuning.bodyMovement.climbSpeed * force) / body.weight) *
      (1 + move.toeClimb * feet.toes) *
      (1 + tuning.bodyMovement.clawGrip * claws) *
      (1 + tuning.bodyMovement.climbFooting * footing),
    digSpeed:
      tuning.bodyMovement.digSpeed *
      Math.sqrt(force / tuning.bodyMovement.strength) *
      (1 +
        tuning.bodyMovement.clawGrip * claws +
        tuning.bodyMovement.teethDig * toolSize(design, 'teeth', grip)),
    turnSpeed: turning(body, tuning.bodyMovement),
    footing,
    braceKg: tuning.bodyMovement.brace * footing * body.weight,
    strengthKg: force,
    strikeKg: force * bestStrike(design, tuning.bodyMovement.bluntStrike),
    stepReach: move.stepReach * Math.cbrt(body.weight) * (1 - move.pawHush * feet.paw),
    jumpHeight: body.legs
      ? move.jump *
        body.legs.length *
        legPower(body.legs, move) *
        (1 - move.kneeJump * body.legs.kneeDrop)
      : 0,
    reach:
      Math.max(0, ...(['horn', 'teeth', 'claws'] as const).flatMap((t) => lengths(design, t))) /
      1000,
    ...breath,
  };
}

/** How heavy a design is without water in its fur, in kilograms. */
export const dryWeightOf = (design: Design, { body }: Pick<Tuning, 'body'>): number =>
  measure(design, { altitude: 0, wetness: 0, roughness: 0 }, body).dryWeight;

/** Sizes in metres, weight in kilograms, everything else a share from 0 to 1. */
interface Body {
  length: number;
  /** The widest part of the body, which the water pushes against. */
  front: number;
  hardness: number;
  weight: number;
  dryWeight: number;
  /** Weight if it were all soft flesh and dry: the muscle that pushes, pulls and calls. */
  fleshKg: number;
  legs:
    | {
        count: number;
        length: number;
        hardness: number;
        muscleShare: number;
        /** Where the knees sit: -1 is as high as allowed, 0 half way down, 1 as low as allowed. */
        kneeDrop: number;
      }
    | undefined;
}

const TAPERED: PartType[] = ['tail', 'leg', 'horn', 'teeth', 'claws'];
const THIN: PartType[] = ['fin', 'ear'];

function measure(design: Design, { wetness }: Conditions, tuning: BodyTuning['body']): Body {
  const { spine, parts, covering } = design;
  const byId = new Map(parts.map((part) => [part.id, part]));
  const kilos = (litres: number, hardness: number) =>
    litres *
    (tuning.fleshKgPerLitre + ((tuning.hardKgPerLitre - tuning.fleshKgPerLitre) * hardness) / 100);

  const partLitres = (part: Part) => {
    const share = TAPERED.includes(part.type)
      ? tuning.taperedShare
      : THIN.includes(part.type)
        ? tuning.thinShare
        : 1;
    return copies(part, byId) * share * cylinderLitres(part.length, part.width, part.width);
  };
  const segmentLitres = (s: Segment) =>
    cylinderLitres(s.length, s.width, (s.width * s.depth) / 100);
  const litres = sum(spine.map(segmentLitres)) + sum(parts.map(partLitres));
  const dry =
    sum(spine.map((s) => kilos(segmentLitres(s), s.hardness))) +
    sum(parts.map((part) => kilos(partLitres(part), part.hardness)));
  const thickness = covering.thickness / 100;
  const soaked = covering.type === 'fur' ? tuning.soakedFurWeight * wetness * thickness : 0;
  // Fur is light until it is wet. Skin and scales are not.
  const hideWeight = { skin: tuning.skinWeight, scales: tuning.scaleWeight, fur: 0 };
  const hide = hideWeight[covering.type] * thickness;

  const length = sum(spine.map((s) => s.length));
  const legs = parts.filter((part) => part.type === 'leg');
  const weight = dry * (1 + hide + soaked);
  return {
    length: length / 1000,
    front: Math.max(...spine.map((s) => (s.width * s.width * s.depth) / 100)) / 1e6,
    hardness: sum(spine.map((s) => s.hardness * s.length)) / length / 100,
    weight,
    dryWeight: dry * (1 + hide),
    fleshKg: litres * tuning.fleshKgPerLitre,
    legs: legs.length
      ? {
          count: sum(legs.map((leg) => copies(leg, byId))),
          length: sum(legs.map((leg) => leg.length)) / legs.length / 1000,
          hardness: sum(legs.map((leg) => leg.hardness)) / legs.length / 100,
          kneeDrop:
            sum(legs.map((leg) => leg.knee - (KNEE.min + KNEE.max) / 2)) /
            legs.length /
            ((KNEE.max - KNEE.min) / 2),
          // Hard parts add no muscle, and a covering or the water in it is more for the legs to carry.
          muscleShare: sum(legs.map(partLitres)) / litres / (1 + hide + soaked),
        }
      : undefined,
  };
}

/** How close the legs are to being as strong as the body can use. */
const legPower = (legs: NonNullable<Body['legs']>, { goodLegShare }: BodyTuning['bodyMovement']) =>
  Math.sqrt(Math.min(1, legs.muscleShare / goodLegShare));

const GRAVITY = 9.8;

function running(body: Body, clawLength: number, tuning: BodyTuning['bodyMovement']): number {
  const stiffness = 1 - tuning.stiffRunLoss * body.hardness;
  if (!body.legs) {
    // A belly slides best when long for its weight.
    const slimness = body.length / Math.cbrt(body.weight);
    const slide = tuning.slitherSpeed * Math.sqrt(GRAVITY * body.length);
    return slide * slimness ** tuning.slitherSlim * stiffness;
  }
  // Legs swing like pendulums, so speed grows with the square root of their length.
  const stride = tuning.strideSpeed * Math.sqrt(GRAVITY * body.legs.length);
  const suppleLegs = 1 - tuning.hardLegLoss * body.legs.hardness;
  return (
    stride *
    legPower(body.legs, tuning) *
    stiffness *
    suppleLegs *
    (1 - tuning.clawDrag * clawLength)
  );
}

/** Each leg more adds less than the one before. Low knees and paws stand surer. */
function footingOf(design: Design, { legs }: Body, tuning: BodyTuning['bodyMovement']): number {
  if (!legs) return tuning.leglessFooting;
  const fromLegs = legs.count / (legs.count + tuning.steadyLegs);
  const kneed = surer(fromLegs, tuning.kneeSteady * legs.kneeDrop);
  return surer(kneed, tuning.pawGrip * feetOf(design).paw);
}

/** A share closes part of the gap to perfect footing, or, below zero, gives up part of what there is. */
const surer = (footing: number, share: number) =>
  footing + Math.max(0, share) * (1 - footing) + Math.min(0, share) * footing;

/** The share of legs that end in each kind of foot. */
function feetOf({ parts }: Design): Record<PartOf<'foot'>['style'], number> {
  const byId = new Map(parts.map((part) => [part.id, part]));
  const legs = sum(parts.map((part) => (part.type === 'leg' ? copies(part, byId) : 0)));
  // Only feet have these styles.
  const share = (style: string) =>
    legs && sum(parts.map((part) => (part.style === style ? copies(part, byId) : 0))) / legs;
  return { paw: share('paw'), toes: share('toes'), hoof: share('hoof') };
}

/** Long and stiff bodies turn slowly. Two legs pivot easily, and more legs get in each other's way. */
function turning(body: Body, tuning: BodyTuning['bodyMovement']): number {
  const supple = 1 - tuning.stiffTurnLoss * body.hardness;
  const pivot = body.legs ? 1 + (tuning.fewLegsTurn * 2) / body.legs.count : 1;
  return (tuning.turnSpeed * supple * pivot) / Math.sqrt(body.length);
}

/** Speed settles where what pushes the water balances what the water holds back. */
function swimming(design: Design, body: Body, tuning: BodyTuning): number {
  const { swimSpeed, finPush, bodyPush } = tuning.bodyMovement;
  const byId = new Map(design.parts.map((part) => [part.id, part]));
  const area = (type: PartType) => {
    const parts = design.parts.filter((part) => part.type === type);
    return sum(parts.map((part) => copies(part, byId) * part.length * part.width)) / 1e6;
  };
  const side = sum(design.spine.map((s) => s.length * s.width)) / 1e6;
  // Even the stiffest body wriggles a little, so every creature can swim.
  const bend = Math.max(tuning.bodyMovement.leastBend, 1 - body.hardness);
  const push = area('tail') + finPush * area('fin') + bodyPush * bend * side;
  return swimSpeed * Math.sqrt(push / body.front);
}

function strength(body: Body, tuning: BodyTuning['bodyMovement']): number {
  // Muscle pulls by its thickness, so strength grows more slowly than weight.
  const whole = tuning.strength * body.fleshKg ** (2 / 3);
  const legs = body.legs ? legPower(body.legs, tuning) : 0;
  return whole * (tuning.leglessStrength + (1 - tuning.leglessStrength) * legs);
}

function breathing(organs: Organs, at: Conditions, body: Body, tuning: BodyTuning['breath']) {
  const air =
    (organs.lungs + tuning.gillsOnLand * organs.gills) * (1 - tuning.thinAirLoss * at.altitude);
  const sprint = (oxygen: number) =>
    tuning.shortestSprint +
    (tuning.sprintFromBreath * Math.sqrt((organs.heart / 100) * (oxygen / 100))) /
      body.weight ** tuning.heavySprintLoss;
  return {
    breathOnLand: Math.min(1, air / tuning.restNeed),
    breathInWater: Math.min(1, organs.gills / tuning.restNeed),
    sprintSecondsOnLand: sprint(air),
    sprintSecondsInWater: sprint(organs.gills),
    diveSeconds: tuning.shortestDive + (tuning.diveFromLungs * organs.lungs) / 100,
    callReach: ((tuning.callReach * organs.lungs) / 100) * Math.cbrt(body.fleshKg),
  };
}

/** From the share a blunt edge manages, up to 1 for the sharpest. */
const sharpnessShare = (sharpness: number, blunt: number) =>
  blunt + ((1 - blunt) * sharpness) / 100;

/** The longest part of a type, compared with the longest allowed. */
const longest = (design: Design, type: PartType) =>
  Math.max(0, ...lengths(design, type)) / PARTS[type].length.max;

const lengths = ({ parts }: Design, type: PartType) =>
  parts.filter((part) => part.type === type).map(({ length }) => length);

/** How useful claws or teeth are as tools, compared with the longest and sharpest. */
const toolSize = (design: Design, type: 'claws' | 'teeth', blunt: number) =>
  Math.max(
    0,
    ...design.parts.map((part) =>
      part.type === type
        ? (part.length / PARTS[type].length.max) * sharpnessShare(part.sharpness, blunt)
        : 0,
    ),
  );

/** Share of the body's strength behind its best weapon. */
const bestStrike = ({ parts }: Design, blunt: number) =>
  Math.max(
    0,
    ...parts.map((part) =>
      part.type === 'claws' || part.type === 'teeth' || part.type === 'horn'
        ? (part.length / PARTS[part.type].length.max) *
          (part.hardness / 100) *
          sharpnessShare(part.sharpness, blunt)
        : 0,
    ),
  );

const sum = (numbers: number[]) => numbers.reduce((total, n) => total + n, 0);

/** Litres in a cylinder with an oval end, from millimetres. */
const cylinderLitres = (length: number, width: number, height: number) =>
  (Math.PI / 4) * length * width * height * 1e-6;
