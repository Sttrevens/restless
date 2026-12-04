// Everything the night is made of. Rules live in night.js; obstacle
// behaviour lives in play/obstacles.js. This file is the editable layer.
// Doors in the bedroom are named by room, never by need: the player works
// out where to go, and a wrong door costs the walk.

export const NIGHT = {
  clock: { start: 2 * 60 + 47, dawn: 6 * 60, minutesPerSecond: 0.5 },
  thresholds: { drowsy: 70, comfort: 75 },
  drowsy: { start: 38, restRise: 6, walkDrain: 1.4, bump: 7 },
  postureMissing: 30,
  startSpot: 'bed',
  // The pill on the nightstand: a small, slow rise in drowsiness, once.
  pill: { seconds: 60, rise: 0.25 },

  // Discomforts in the order the body reveals them. `at` binds a discomfort
  // to one resting place; leaving that place leaves the discomfort behind.
  needs: [
    { id: 'thirst', penalty: 20 },
    { id: 'toilet', penalty: 20 },
    { id: 'place', penalty: 30, at: 'bed' },
  ],
};

export const NEEDS = {
  thirst: { chip: 'Thirsty', reveal: 'Throat is dry.', detail: 'The bedside glass is empty.' },
  toilet: { chip: 'Bathroom', reveal: 'Need the bathroom.', detail: 'Can’t sleep through it.' },
  place: { chip: 'Uncomfortable', reveal: 'The bed isn’t working.', detail: 'Try somewhere else.' },
};

// view: how the posture screen frames the body. 'top' looks down at a
// lying body; 'side' looks at a seated body in profile.
export const SPOTS = {
  bed: { label: 'Bed', target: 'stretch', view: 'top', room: 'bedroom' },
  sofa: { label: 'Sofa', target: 'curl', view: 'top', room: 'living' },
  chair: { label: 'Chair', target: 'sit', view: 'side', room: 'living', seated: true },
  floor: { label: 'Floor', target: 'stretch', view: 'top', room: 'living' },
};

// Each pose has its own key so a change can be timed against a panel.
export const POSES = [
  { id: 'stretch', key: '←', codes: ['ArrowLeft', 'KeyA', 'Digit1'], label: 'Stretch out' },
  { id: 'curl', key: '↓', codes: ['ArrowDown', 'KeyS', 'Digit2'], label: 'Curl up' },
  { id: 'sit', key: '↑', codes: ['ArrowUp', 'KeyW', 'Digit3'], label: 'Sit up' },
];

// Settling into a place: panels with a pose-shaped hole press down one
// after another. The last one is the pose this place needs; the ones before
// it are the body tossing and turning. Seconds for each panel to arrive.
export const PANELS = { count: 3, approach: [3.2, 2.6, 2.2], retry: 2.8 };

// One movement rule for every corridor. Each corridor changes destination,
// feeling and one main obstacle, listed under the obstacle's kind.
// room: the label on the bedroom door. A corridor either fixes a
// discomfort (resolves) or leads to another resting place (leadsTo).
// pace: walking speeds, normal and with Space held (steady).
export const CORRIDORS = {
  water: {
    room: 'Kitchen', theme: 'aquarium', light: '#9fe8ff', floor: 'hard',
    title: 'Kitchen', feeling: 'Just a glass of water.',
    length: 58, width: 4.6, resolves: 'thirst',
    wallBump: { sfx: 'bumpGlass', text: 'Hit the glass.' },
    current: [
      { from: 13, to: 21, push: 1, teach: true },
      { from: 30, to: 40, push: -1 },
      { from: 44, to: 51, push: 1 },
    ],
    arrive: 'Cold water.', arriveSfx: 'drink',
  },
  toilet: {
    room: 'Bathroom', theme: 'hallway', light: '#ffe2b8', floor: 'soft',
    title: 'Bathroom', feeling: 'Don’t rush.',
    length: 36, width: 2.8, resolves: 'toilet', pace: { walk: 2.5, steady: 1.6 },
    recede: { rate: 0.9, settle: 2.2 },
    swing: [
      { at: 9, side: 1, teach: true },
      { at: 14, side: -1 },
      { at: 18.5, side: 1 },
      { at: 22.5, side: -1 },
      { at: 26, side: 1 },
      { at: 29.5, side: -1 },
    ],
    arrive: 'Done.', arriveSfx: 'flush',
  },
  sofa: {
    room: 'Living room', theme: 'sinking', light: '#ffb877', floor: 'soft',
    title: 'Living Room', feeling: 'Try the sofa.',
    length: 54, width: 4.2, leadsTo: 'sofa',
    climb: [
      { at: 17, height: 0.8, teach: true },
      { at: 35, height: 1.35 },
    ],
    arrive: 'The sofa.',
  },
  chair: {
    room: 'Study', theme: 'stacks', light: '#ffd08a', floor: 'hard',
    title: 'Study', feeling: 'Try sitting up.',
    length: 44, width: 3.2, leadsTo: 'chair',
    beam: [
      { from: 11, to: 20, width: 0.95, sway: 2.6, teach: true },
      { from: 27, to: 38, width: 0.75, sway: 3.4 },
    ],
    arrive: 'The chair.',
  },
  floor: {
    room: 'Low door', theme: 'lowroom', light: '#cfe4ff', floor: 'hard',
    title: 'The Floor', feeling: 'Try the floor.',
    length: 46, width: 4.4, leadsTo: 'floor',
    ceiling: { from: 3.2, to: 0.85 },
    duck: [
      { at: 10, clear: 1.25, teach: true },
      { at: 19, clear: 1.2 },
      { at: 28, clear: 1.05 },
    ],
    arrive: 'Cold, flat floor.',
  },
};

// What the end of a trip says when it did not help.
export const WASTED = {
  notYet: 'Nothing needed here.',
  still: (chip) => `Still ${chip.toLowerCase()}.`,
};

export const THOUGHTS = [
  'Is the alarm set?',
  'Six hours left. Five and a half.',
  'That thing I said today…',
  'Did they read my message?',
  'What if I can’t sleep again?',
  'The drop came in a beat late.',
  'One more track wouldn’t hurt.',
  'Should be asleep by now.',
  'Why is it so quiet?',
  'Stop thinking. Stop thinking.',
  'Was the door locked?',
  'Everyone else is asleep.',
];
