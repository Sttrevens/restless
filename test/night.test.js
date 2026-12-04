import test from 'node:test';
import assert from 'node:assert/strict';
import { NIGHT, NEEDS, SPOTS, POSES, CORRIDORS } from '../src/core/content.js';
import { createNight, comfort, tick, bump, trySleep, leave, lieDown, arrive, choosePose, takePill } from '../src/core/night.js';

const fresh = () => createNight(structuredClone(NIGHT));
const settle = (n) => choosePose(n, SPOTS[n.spot].target, SPOTS[n.spot].target);

test('racing thoughts block drowsiness; a quiet mind lets it build', () => {
  const n = fresh();
  n.thoughts = 2; tick(n, 5, 'rest');
  assert.equal(n.drowsy, NIGHT.drowsy.start);
  n.thoughts = 0; tick(n, 5, 'rest');
  assert.ok(n.drowsy > NIGHT.drowsy.start);
});

test('walking and bumping cost drowsiness', () => {
  const n = fresh();
  tick(n, 10, 'walk');
  const walked = n.drowsy;
  assert.ok(walked < NIGHT.drowsy.start);
  bump(n);
  assert.ok(n.drowsy < walked);
});

test('the right door fixes what you felt; going back to bed asks for a new posture', () => {
  const n = fresh();
  assert.deepEqual(trySleep(n), { result: 'need', need: 'thirst' });
  leave(n);
  assert.equal(arrive(n, CORRIDORS.water).helped, true);
  lieDown(n, 'bed');
  assert.equal(trySleep(n).result === 'posture' || trySleep(n).result === 'need', true);
});

test('a wrong door costs the walk and fixes nothing', () => {
  const n = fresh();
  trySleep(n);
  leave(n);
  const r = arrive(n, CORRIDORS.toilet);
  assert.equal(r.helped, false);
  assert.equal(r.still, 'thirst');
  assert.equal(n.needs.find((x) => x.id === 'toilet').resolved, false, 'a need you have not felt yet cannot be fixed');
});

test('moving to another place early leaves the bed problem behind', () => {
  const n = fresh();
  leave(n);
  arrive(n, CORRIDORS.sofa);
  assert.equal(n.spot, 'sofa');
  for (const id of ['thirst', 'toilet']) n.needs.find((x) => x.id === id).resolved = true;
  settle(n);
  assert.equal(comfort(n), 100);
});

test('a full night: thirst, the bathroom, then the bed itself, ending at any other place', () => {
  for (const place of ['sofa', 'chair', 'floor']) {
    const n = fresh(); n.drowsy = 100;
    const fix = { thirst: 'water', toilet: 'toilet', place };
    const trips = [];
    for (let guard = 0; guard < 12; guard++) {
      const r = trySleep(n);
      if (r.result === 'asleep') break;
      if (r.result === 'posture') { settle(n); continue; }
      assert.equal(r.result, 'need');
      trips.push(fix[r.need]);
      leave(n);
      assert.equal(arrive(n, CORRIDORS[fix[r.need]]).helped, true);
      if (!CORRIDORS[fix[r.need]].leadsTo) lieDown(n, n.origin);
    }
    assert.equal(n.ended, 'asleep');
    assert.deepEqual(trips, ['water', 'toilet', place]);
    assert.equal(n.spot, place);
  }
});

test('a wrong pose costs nothing and changes nothing', () => {
  const n = fresh();
  leave(n); lieDown(n, 'bed');
  assert.equal(choosePose(n, 'curl', 'stretch'), false);
  assert.equal(n.posture, false);
  assert.equal(choosePose(n, 'stretch', 'stretch'), true);
});

test('the pill helps a little, slowly, and only once', () => {
  const n = fresh();
  assert.equal(takePill(n), true);
  assert.equal(takePill(n), false);
  tick(n, 1000, 'still');
  const gain = NIGHT.pill.seconds * NIGHT.pill.rise;
  assert.ok(Math.abs(n.drowsy - Math.min(100, NIGHT.drowsy.start + gain)) < 1e-6);
  assert.ok(gain < NIGHT.thresholds.drowsy - NIGHT.drowsy.start, 'the pill alone never reaches the drowsiness line');
});

test('only drowsiness missing: stay and settle; thoughts come before sleep', () => {
  const n = fresh();
  for (const id of ['thirst', 'toilet', 'place']) n.needs.find((x) => x.id === id).resolved = true;
  n.drowsy = 40;
  assert.equal(trySleep(n).result, 'drowsy');
  n.drowsy = 90; n.thoughts = 1;
  assert.equal(trySleep(n).result, 'thoughts');
  n.thoughts = 0;
  assert.equal(trySleep(n).result, 'asleep');
});

test('content is consistent', () => {
  const poseIds = new Set(POSES.map((p) => p.id));
  for (const c of Object.values(CORRIDORS)) {
    assert.ok(c.room && (c.resolves || c.leadsTo), c.title);
    if (c.resolves) assert.ok(NEEDS[c.resolves] && NIGHT.needs.some((x) => x.id === c.resolves), c.title);
    if (c.leadsTo) assert.ok(SPOTS[c.leadsTo], c.title);
  }
  for (const s of Object.values(SPOTS)) assert.ok(poseIds.has(s.target));
});

test('dawn ends the night', () => {
  const n = fresh();
  tick(n, (NIGHT.clock.dawn - NIGHT.clock.start) / NIGHT.clock.minutesPerSecond + 1, 'still');
  assert.equal(n.ended, 'dawn');
  assert.equal(trySleep(n).result, 'dawn');
});
