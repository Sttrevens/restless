// The rules of one night, with no rendering or timing of its own.
// Sleep needs drowsiness and comfort over their thresholds and a finished
// posture at the current resting place. Getting up to fix comfort costs
// drowsiness. Dawn ends the night.

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

export function createNight(config) {
  return {
    config,
    clock: config.clock.start,
    drowsy: config.drowsy.start,
    spot: config.startSpot,
    origin: config.startSpot,
    posture: true,
    thoughts: 0,
    needs: config.needs.map((n) => ({ ...n, revealed: false, resolved: false })),
    visited: [config.startSpot],
    pill: null,
    ended: null,
  };
}

const appliesHere = (night, need) => !need.resolved && (!need.at || need.at === night.spot);

export function comfort(night) {
  let value = 100;
  for (const need of night.needs) if (appliesHere(night, need)) value -= need.penalty;
  if (!night.posture) value -= night.config.postureMissing;
  return clamp(value, 0, 100);
}

export function activeNeed(night) {
  return night.needs.find((n) => n.revealed && appliesHere(night, n)) ?? null;
}

// mode: 'rest' (lying at a resting place), 'walk' (in a corridor), or 'still'.
export function tick(night, dt, mode) {
  if (night.ended) return night;
  const { clock, drowsy } = night.config;
  night.clock += dt * clock.minutesPerSecond;
  if (mode === 'rest' && night.thoughts === 0 && night.posture) night.drowsy += drowsy.restRise * dt;
  if (mode === 'walk') night.drowsy -= drowsy.walkDrain * dt;
  if (night.pill !== null && night.pill < night.config.pill.seconds) {
    night.drowsy += night.config.pill.rise * Math.min(dt, night.config.pill.seconds - night.pill);
    night.pill += dt;
  }
  night.drowsy = clamp(night.drowsy, 0, 100);
  if (night.clock >= clock.dawn) night.ended = 'dawn';
  return night;
}

export function bump(night) {
  night.drowsy = clamp(night.drowsy - night.config.drowsy.bump, 0, 100);
}

// Closing your eyes asks the body what is still missing, in this order:
// a discomfort here, a racing mind, then not enough drowsiness.
export function trySleep(night) {
  if (night.ended) return { result: night.ended };
  const need = night.needs.find((n) => appliesHere(night, n));
  if (need) {
    need.revealed = true;
    return { result: 'need', need: need.id };
  }
  if (!night.posture) return { result: 'posture' };
  if (night.thoughts > 0) return { result: 'thoughts' };
  const t = night.config.thresholds;
  if (night.drowsy < t.drowsy || comfort(night) < t.comfort) return { result: 'drowsy' };
  night.ended = 'asleep';
  return { result: 'asleep' };
}

// One pill, taken once. It helps slowly and a little; it is not the answer.
export function takePill(night) {
  if (night.pill !== null || night.ended) return false;
  night.pill = 0;
  return true;
}

// Getting up leaves the resting place for the open rooms.
export function leave(night) {
  night.origin = night.spot;
  night.posture = false;
}

// Lying down somewhere makes it the place you try to sleep.
export function lieDown(night, spot) {
  night.spot = spot;
  night.posture = false;
  if (!night.visited.includes(spot)) night.visited.push(spot);
}

// A corridor either fixes a discomfort (resolves) or takes you to another
// resting place (leadsTo). A trip helped if the discomfort you felt before
// it no longer applies after it; otherwise the walk was for nothing.
export function arrive(night, corridor) {
  const felt = activeNeed(night);
  const need = night.needs.find((n) => n.id === corridor.resolves);
  if (need && need.revealed) need.resolved = true;
  if (corridor.leadsTo) lieDown(night, corridor.leadsTo);
  return { helped: !!felt && !appliesHere(night, felt), still: activeNeed(night)?.id ?? null };
}

export function choosePose(night, poseId, targetId) {
  if (poseId !== targetId) return false;
  night.posture = true;
  return true;
}

export function clockLabel(minutes) {
  const m = Math.floor(minutes) % (24 * 60);
  const h = Math.floor(m / 60);
  const mm = String(m % 60).padStart(2, '0');
  return `${h === 0 ? 12 : h > 12 ? h - 12 : h}:${mm} AM`;
}

export function nightProgress(night) {
  const { start, dawn } = night.config.clock;
  return clamp((night.clock - start) / (dawn - start), 0, 1);
}
