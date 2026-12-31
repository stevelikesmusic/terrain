/** What every kind of animal has a number for. */
const KIND = [
  'groupSize',
  'homeMetres',
  'togetherMetres',
  'staySeconds',
  'grazeSeconds',
  'mouthfulSeconds',
  'stepMetres',
  'restSeconds',
  'strollShare',
  'roomMetres',
  'noticeMetres',
  'watchSeconds',
  'startleSeconds',
  'fleeShare',
  'fleeMetres',
  'calmSeconds',
  'curiousMetres',
] as const;

/** Every setting the game needs. A name missing from the tuning file, or one it does not know, is a mistake. */
export const SETTINGS = {
  sky: ['dayLightSeconds', 'nightSeconds'],
  movement: ['walkMetresPerSecond', 'runMetresPerSecond', 'stopShortOfEdgeMetres'],
  swimming: ['metresPerSecond', 'underShare'],
  weather: ['mildDegrees'],
  drinking: ['reachMetres', 'seconds', 'stopsBeyondMetres', 'lastsLonger', 'leastMinutes'],
  eating: [
    'reachMetres',
    'seconds',
    'stopsBeyondMetres',
    'lastsLonger',
    'leastMinutes',
    'fruit',
    'regrowMinutes',
    'fullFrom',
  ],
  browsing: [
    'peckishBelow',
    'mostBites',
    'seconds',
    'regrowMinutes',
    'grassBites',
    'leafyBites',
    'treeBites',
  ],
  foodWorth: ['lanternpod', 'rubyberry', 'skyplum', 'tree', 'sapling', 'shrub', 'fern', 'grass'],
  passing: [
    'pushSeconds',
    'pauseSeconds',
    'forgetSeconds',
    'patienceSeconds',
    'awayMetres',
    'slowShare',
    'fullPaceSeconds',
    'clearSeconds',
  ],
  trunks: ['leastRoomMetres', 'mostRoomMetres', 'turnAsideMetres'],
  pace: ['spread', 'slowestShare', 'fastestShare'],
  connection: [
    'ticksPerSecond',
    'mostTicksToCatchUp',
    'stepsKeptWaiting',
    'waitsLessAfterSeconds',
    'silentAfterSeconds',
    'mostPlayers',
    'mostVisitors',
    'mostConnectionsEach',
    'slowestRequestSeconds',
    'friendsBehindSeconds',
    'othersRememberedSeconds',
    'wrongLinksEach',
    'wrongLinksInAll',
  ],
  body: [
    'fleshKgPerLitre',
    'hardKgPerLitre',
    'taperedShare',
    'thinShare',
    'soakedFurWeight',
    'skinWeight',
    'scaleWeight',
  ],
  bodyMovement: [
    'strideSpeed',
    'slitherSpeed',
    'goodLegShare',
    'clawDrag',
    'stiffRunLoss',
    'swimSpeed',
    'finPush',
    'furDrag',
    'bodyPush',
    'turnSpeed',
    'stiffTurnLoss',
    'climbSpeed',
    'digSpeed',
    'clawGrip',
    'teethDig',
    'bluntGrip',
    'strength',
    'leglessStrength',
    'bluntStrike',
    'steadyLegs',
    'leglessFooting',
    'climbFooting',
    'fewLegsTurn',
    'brace',
    'hardLegLoss',
    'slitherSlim',
    'leastBend',
    'slowestPace',
    'hoofSpeed',
    'pawGrip',
    'toeClimb',
    'kneeJump',
    'kneeSteady',
    'jump',
    'stepReach',
    'pawHush',
  ],
  age: [
    'thrivingLife',
    'peckishLife',
    'sufferingLife',
    'contentAbove',
    'ordinaryKg',
    'sizeLife',
    'coldLife',
    'leastLife',
    'babyMinutes',
    'youngMinutes',
    'elderFrom',
    'hatchSize',
    'elderPace',
  ],
  babyLook: ['head', 'eyes', 'snout', 'neck', 'tail', 'legs', 'thickLegs', 'feet', 'buds'],
  elderLook: ['legs', 'paleFace'],
  health: [
    'hardToughness',
    'skinToughness',
    'scaleToughness',
    'youngHealing',
    'elderHealing',
    'coldHealing',
    'healMinutes',
    'tendedHealing',
    'hungryHealing',
    'infectFrom',
    'infectMinutes',
    'cleanMinutes',
    'infectedHealing',
    'hurtPace',
    'infectedPace',
  ],
  learning: ['leastLearning', 'brainLearning', 'youngLearning'],
  senses: [
    'leastSight',
    'eyeSight',
    'leastNight',
    'leastHearing',
    'earHearing',
    'leastScent',
    'snoutScent',
  ],
  breath: [
    'restNeed',
    'gillsOnLand',
    'thinAirLoss',
    'shortestSprint',
    'sprintFromBreath',
    'heavySprintLoss',
    'shortestDive',
    'diveFromLungs',
    'callReach',
  ],
  climate: ['warmestDay', 'coldestNight', 'ridgeCooler'],
  heat: [
    'warmLow',
    'warmHigh',
    'coldLow',
    'coldHigh',
    'furWarmth',
    'furOverheat',
    'soakedFurLoss',
    'scaleShade',
    'scaleChill',
    'skinWarmth',
    'sunWarmth',
    'wetCooling',
    'warmPaceLoss',
    'coldPaceLoss',
    'slowest',
  ],
  needs: [
    'burn',
    'warmBurn',
    'brainBurn',
    'heartBurn',
    'shiver',
    'waterLoss',
    'warmWater',
    'lungWater',
    'scalesSave',
    'hotWater',
    'waterHeld',
    'movingBurn',
    'legBurn',
    'lungBurn',
    'senseBurn',
  ],
  organs: ['chestRoom'],
  legs: ['tallFrom', 'tallBurn'],
  growth: ['budget', 'perKilo', 'perLeg', 'perLegMetre', 'perSense', 'perOrgan'],
  food: [
    'stomachSize',
    'meat',
    'fish',
    'insects',
    'litter',
    'omnivoreShare',
    'digestSeconds',
    'herbivoreDigest',
    'detritivorePace',
  ],
  reserves: [
    'warnBelow',
    'starveMinutes',
    'parchMinutes',
    'recoverMinutes',
    'slowFrom',
    'weakFrom',
    'slowPace',
    'weakPace',
    'babyWeakest',
  ],
  foodDistance: [
    'riverbankWater',
    'riverbankPlants',
    'riverbankInsects',
    'riverbankLitter',
    'riverbankFish',
    'riverbankMeat',
    'deepWaterPlants',
    'deepWaterFish',
    'forestFloorWater',
    'forestFloorPlants',
    'forestFloorInsects',
    'forestFloorLitter',
    'forestFloorMeat',
    'canopyWater',
    'canopyPlants',
    'canopyInsects',
    'ridgeWater',
    'ridgePlants',
    'ridgeInsects',
    'ridgeLitter',
    'ridgeMeat',
  ],
  saving: ['saveEverySeconds', 'backUpEveryMinutes', 'latestBackupsToKeep', 'daysOfBackupsToKeep'],
  stride: ['sweep', 'onGround', 'crowdedSweep', 'leastReach'],
  liveliness: ['back', 'tail', 'head', 'breath', 'slither'],
  animals: [
    'turnSpeed',
    'gentleness',
    'apartMetres',
    'asideMetres',
    'asideShare',
    'briskness',
    'calmMetresPerSecond',
    'stillMetresPerSecond',
    'alarmSeconds',
    'fleeSeconds',
    'braveSeconds',
    'usedToSeconds',
    'trustsAfterSeconds',
    'boredSeconds',
  ],
  grazers: KIND,
  plodders: KIND,
  peepers: KIND,
} as const;

type SettingNames = Record<string, readonly string[]>;
type Numbers<S extends SettingNames> = { [G in keyof S]: { [N in S[G][number]]: number } };
/** The numbers that affect play, by group and name. */
export type Tuning = Numbers<typeof SETTINGS>;

type TuningRead<S extends SettingNames> =
  { ok: true; tuning: Numbers<S> } | { ok: false; problems: string[] };

/** Reads the game's tuning file. Problems are written for the person who edited it. */
export const readTuning = (text: string) => readSettings(text, SETTINGS);

/** Reads a tuning file that must hold exactly these settings. */
export function readSettings<S extends SettingNames>(text: string, expected: S): TuningRead<S> {
  const file = parseObject(text);
  if (!file) return { ok: false, problems: [UNREADABLE] };

  const problems: string[] = [];
  const tuning: Record<string, Record<string, number | undefined>> = {};
  for (const [group, names] of Object.entries(expected)) {
    const settings = file[group];
    if (!isObject(settings)) {
      problems.push(`${group} is missing.`);
      continue;
    }
    const values: Record<string, number | undefined> = {};
    for (const name of names)
      values[name] = readSetting(`${group}.${name}`, settings[name], problems);
    tuning[group] = values;
    problems.push(...unknownNames(settings, names, `${group}.`));
  }
  problems.push(...unknownNames(file, Object.keys(expected), ''));
  // Every group and name was read above, or there is a problem.
  return problems.length === 0
    ? { ok: true, tuning: tuning as Numbers<S> }
    : { ok: false, problems };
}

const UNREADABLE = 'The tuning file cannot be read. Look for a missing comma, quote or bracket.';

function readSetting(name: string, setting: unknown, problems: string[]): number | undefined {
  if (setting === undefined) {
    problems.push(`${name} is missing.`);
    return undefined;
  }
  if (!isObject(setting)) {
    problems.push(`${name} needs a "value", "min", "max" and "about".`);
    return undefined;
  }
  const { value, min, max, about } = setting;
  const missing = Object.entries({ value, min, max }).find(([, n]) => typeof n !== 'number');
  if (missing) problems.push(`${name} needs a number as its "${missing[0]}".`);
  else if (typeof about !== 'string' || about.trim() === '')
    problems.push(`${name} needs an "about" that says what it does.`);
  else if (Number(value) >= Number(min) && Number(value) <= Number(max)) return Number(value);
  else problems.push(`${name} is ${value}, but must be from ${min} to ${max}.`);
  return undefined;
}

const unknownNames = (found: object, known: readonly string[], before: string) =>
  Object.keys(found)
    .filter((name) => !known.includes(name))
    .map((name) => `${before}${name} is not a setting the game knows. Check the spelling.`);

function parseObject(text: string): Record<string, unknown> | undefined {
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    // It stays undefined, which is no object either.
  }
  return isObject(value) ? value : undefined;
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
