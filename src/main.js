import './styles.css';
import * as THREE from 'three';
import { NIGHT, NEEDS, SPOTS, POSES, PANELS, CORRIDORS, WASTED, THOUGHTS } from './core/content.js';
import { dreamOrder, encounters, newPassage, stepPassage } from './core/dream.js';
import { createDreams } from './view/dream.js';
import * as N from './core/night.js';
import { runObstacles } from './play/obstacles.js';
import { createStage } from './view/stage.js';
import { createHome } from './view/home.js';
import { createCorridors } from './view/corridors.js';
import { createPanel } from './view/panels.js';
import * as Rig from './view/rig.js';
import {loadSleeper} from './view/sleeper.js';
import { createBubbles } from './view/bubbles.js';
import { createAudio } from './browser/audio.js';

const startButton=document.getElementById('primary');
if(startButton)startButton.disabled=true;
loadSleeper().then(startGame).catch(error=>{
  console.error(error);
  const text=document.getElementById('overlay-copy');
  if(text)text.textContent='Failed to load. Refresh to try again.';
});
function startGame(template){
if(startButton)startButton.disabled=false;
const { createRig, shapeFor, standing, walking, bracing, climbing, stagger, drinking, lowWalk, ducking, balancing, falling, flinch } = Rig;
const $ = (id) => document.getElementById(id);
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const stage = createStage($('world'));
const { scene } = stage;
const home = createHome(scene, CORRIDORS);
const corridors = createCorridors(scene, CORRIDORS);
const dreams = createDreams(scene);
const audio = createAudio();
const rig = createRig(template);
const panel = createPanel(stage.renderer,template);
const night = N.createNight(structuredClone(NIGHT));
const stats = { thoughts: 0, trips: 0 };
const HOME_BG = new THREE.Color('#05070f');
const V = (x, y, z) => new THREE.Vector3(x, y, z);

let popIndex = 0;
const bubbles = createBubbles(scene, stage.camera, $('thoughts'), THOUGHTS, {
  onSpawn: () => audio.sfx.spawn(),
  onPop: (b, left) => {
    stats.thoughts++;
    audio.sfx.pop(popIndex++ % 6);
    if (left === 0 && bubbles.count === 0) { popIndex = 0; audio.sfx.quiet(); cause(mode === 'dream' ? 'Path clear.' : 'Head clear.'); }
  },
});
const BUBBLE_AREAS = {
  bed: { origin: V(-0.15, 0.95, -1.5), size: V(1.6, 0.45, 0.7), rise: 0.12 },
  sofa: { origin: V(39.4, 0.9, -1.5), size: V(1.4, 0.45, 0.6), rise: 0.12 },
  chair: { origin: V(42.0, 1.2, 0.7), size: V(1.2, 0.35, 0.9), rise: 0.05 },
  floor: { origin: V(39.7, 0.4, 0.85), size: V(1.6, 0.4, 0.6), rise: 0.12 },
};
const S = home.shots;
const SHOTS = {
  bed: { rest: S.bed, panel: S.bedPanel, wide: S.wide },
  sofa: { rest: S.sofa, panel: S.sofaPanel, wide: S.sofaWide },
  chair: { rest: S.chair, panel: S.chairPanel, wide: S.sofaWide },
  floor: { rest: S.floor, panel: S.floorPanel, wide: S.sofaWide },
};
// The door that leads to each resting place, so getting up walks you out of it.
const DOOR_OF = Object.fromEntries(Object.entries(CORRIDORS).filter(([, c]) => c.leadsTo).map(([id, c]) => [c.leadsTo, id]));

// ---------- input ----------
const keys = new Set(), pressed = new Set();
let spaceBuffer = 0;
addEventListener('keydown', (e) => {
  if (e.code === 'Escape' && mode !== 'title' && mode !== 'end' && !e.repeat) { setPaused(!paused); return; }
  if (paused || e.target.matches('input') || (e.target.matches('button') && ['Space','Enter'].includes(e.code))) return;
  if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code) && e.target.tagName !== 'INPUT') e.preventDefault();
  if (e.repeat) return;
  keys.add(e.code); pressed.add(e.code);
  if (e.code === 'Space') spaceBuffer = 0.16;
});
addEventListener('keyup', (e) => keys.delete(e.code));
addEventListener('blur', () => { keys.clear(); pressed.clear(); spaceBuffer = 0; if (!['title','end'].includes(mode)) setPaused(true); });
document.addEventListener('visibilitychange', () => { if (document.hidden && !['title','end'].includes(mode)) setPaused(true); });
const down = (...c) => c.some((k) => keys.has(k));
const hit = (...c) => c.some((k) => pressed.has(k));
const consumeSpace = () => {
  if (hit('Space') || spaceBuffer > 0) { spaceBuffer = 0; return true; }
  return false;
};
const axis = () => ({
  f: (down('KeyW', 'ArrowUp') ? 1 : 0) - (down('KeyS', 'ArrowDown') ? 1 : 0),
  s: (down('KeyD', 'ArrowRight') ? 1 : 0) - (down('KeyA', 'ArrowLeft') ? 1 : 0),
});

// ---------- small helpers ----------
let tasks = [];
const after = (s, fn) => tasks.push({ t: s, fn });
const shot = (s, rate = 2.2, extra = {}) => stage.frame(s.pos, s.look, { fov: s.fov, rate, ...extra });
let fadeV = 0, fadeTarget = 0, fadeSpeed = 2;
const fadeTo = (v, sec = 0.5) => { fadeTarget = v; fadeSpeed = 1 / Math.max(0.01, sec); };
// Fade out, run fn while black, fade back in.
const cut = (fn, out = 0.4, back = 0.5) => { fadeTo(1, out); after(out + 0.05, () => { fn(); fadeTo(0, back); }); };
let lid = 0, lidTarget = null;

function setPrompt(html) { const p = $('prompt'); if (p.dataset.v !== html) { p.dataset.v = html; p.innerHTML = html; } }
let toastUntil = 0, causeUntil = 0;
function toast(text, sec = 2.4) {
  const el = $('toast'); el.removeAttribute('aria-hidden'); el.textContent = text;
  el.classList.add('show'); toastUntil = elapsed + sec;
}
function cause(text) {
  const el = $('cause'); el.textContent = text; el.classList.remove('fade');
  causeUntil = elapsed + 5;
}
function updateMessages(t) {
  if (toastUntil && t >= toastUntil) {
    toastUntil = 0; $('toast').classList.remove('show'); $('toast').setAttribute('aria-hidden','true');
  }
  if (causeUntil && t >= causeUntil) { causeUntil = 0; $('cause').classList.add('fade'); }
}
function pulse(id, cls) { const m = $(id); m.classList.remove(cls); void m.offsetWidth; m.classList.add(cls); }
function banner(eyebrow, title, line) { const b = $('banner'); $('banner-eyebrow').textContent = eyebrow; $('banner-title').textContent = title; $('banner-line').textContent = line; b.hidden = true; void b.offsetWidth; b.hidden = false; }
function chips() {
  const need = N.activeNeed(night);
  const where = mode === 'room' || mode === 'door' || mode === 'pill' ? 'Bedroom' : mode === 'dream' ? 'Hallway' : mode === 'corridor' || mode === 'arrive' ? 'Corridor' : SPOTS[night.spot].label;
  const html = (need ? `<span class="chip">${NEEDS[need.id].chip}</span>` : '') + `<span class="chip place">${where}</span>`;
  if ($('chips').dataset.v !== html) { $('chips').dataset.v = html; $('chips').innerHTML = html; }
}
function setMeter(id, v, th) {
  const m = $(id); m.querySelector('i').style.width = `${v}%`; m.querySelector('b').style.left = `${th}%`; m.classList.toggle('met', v >= th);
}
let lastComfort = null;
function hud() {
  const t = night.config.thresholds, c = N.comfort(night);
  setMeter('m-drowsy', night.drowsy, t.drowsy); setMeter('m-comfort', c, t.comfort);
  if (lastComfort !== null && c > lastComfort + 0.5) pulse('m-comfort', 'rise');
  lastComfort = c;
  $('clock').textContent = N.clockLabel(night.clock);
  $('night-fill').style.width = `${N.nightProgress(night) * 100}%`;
  chips();
}
function bumpFx(sfx, text) {
  N.bump(night);
  stage.shake(0.45);
  pulse('vignette', 'flash'); pulse('m-drowsy', 'drop');
  audio.sfx[sfx]?.();
  if (text) cause(text);
}

function showScene(which) {
  home.root.visible = which === 'home';
  for (const c of [...Object.values(corridors), ...Object.values(dreams)]) c.group.visible = c === which;
  if (which === 'home') { scene.fog = null; scene.background = HOME_BG; stage.renderer.toneMappingExposure = 1.05; }
  else { scene.fog = which.fog; scene.background = which.background; stage.renderer.toneMappingExposure = which.exposure; }
}
function placeAt(spot, poseId, rate = Infinity) {
  const a = home.anchors[spot];
  a.add(rig.root); rig.root.position.set(0, 0, 0); rig.root.rotation.set(0, 0, 0);
  rig.set(shapeFor(poseId, SPOTS[spot].seated), rate);
}

let mode = 'title', lock = true, needRelease = false, returns = 0;

// ---------- the open bedroom ----------
// Up and about: walk anywhere, Space uses what is close. Doors are named
// by room; the player decides which one fixes what they feel.
let opening = 'bed', paused = false, anomalies = 0, journey = 0, order = dreamOrder();
function setPaused(value) {
  if (paused === value || (value && ['title','end'].includes(mode))) return;
  paused = value; $('banner').style.animationPlayState = value ? 'paused' : 'running'; keys.clear(); pressed.clear(); needRelease = false;
  $('pause-screen').hidden = !value; audio.setPaused(value);
  if (value) $('resume').focus(); else $('resume').blur();
}
$('pause-game').addEventListener('click', () => setPaused(true));
$('resume').addEventListener('click', () => setPaused(false));
const room = home.room;
const me = { x: 0, z: 0, vx: 0, vz: 0, yaw: Math.PI, phase: 0, step: 0 };
const RADIUS = 0.22;
const blocked = (x, z) => room.solid.some((b) => x > b.x[0] - RADIUS && x < b.x[1] + RADIUS && z > b.z[0] - RADIUS && z < b.z[1] + RADIUS);
const distRect = (r, x, z) => Math.hypot(Math.max(r.x[0] - x, 0, x - r.x[1]), Math.max(r.z[0] - z, 0, z - r.z[1]));
const doorYaw = (d) => d.face - Math.PI;
const roomCam = new THREE.Vector3(), roomLook = new THREE.Vector3();

function enterRoom(pos, yaw) {
  showScene('home'); home.closeDoors(); home.nearWall.visible = false;
  audio.setScene('bedroom'); audio.setTicking(true);
  home.root.add(rig.root);
  Object.assign(me, { x: pos.x, z: pos.z, vx: 0, vz: 0, yaw });
  rig.root.position.set(me.x, 0, me.z); rig.root.rotation.set(0, yaw, 0);
  rig.set(standing(0), Infinity);
  roomCamera(Infinity);
  mode = 'room'; lock = true;
  after(0.35, () => { lock = false; });
}

function roomCamera(rate = 2.4) {
  roomCam.set(me.x * 0.45, 3.1, me.z + 3.1);
  roomLook.set(me.x * 0.7, 0.6, me.z - 1.1);
  stage.frame(roomCam, roomLook, { fov: 50, rate });
}

// What Space would do right here, nearest first.
function nearby() {
  const options = [];
  if (opening === 'bottle' && night.pill === null) options.push({ d: Math.hypot(me.x - room.pill.x, me.z - room.pill.z) - 0.75, label: 'Take a pill', go: takePill });
  if (opening !== 'bottle') options.push({ d: distRect(room.bed, me.x, me.z) - 0.56, label: 'Lie down', go: () => {
    lock = true; setPrompt('');
    cut(() => {
      if (opening === 'bed') { opening = 'trying'; home.nearWall.visible = true; placeAt('bed','stretch'); enterRest(0); }
      else { N.lieDown(night, 'bed'); startPanels('bed'); }
    });
  } });
  if (opening === 'night') for (const d of Object.values(home.doors)) {
    options.push({ d: Math.hypot(me.x - d.stand.x, me.z - d.stand.z) - 0.5, label: `Open: ${d.room}`, go: () => openDoor(d) });
  }
  return options.filter((o) => o.d < 0).sort((a, b) => a.d - b.d)[0] ?? null;
}

function updateRoom(dt) {
  const { f, s } = lock ? { f: 0, s: 0 } : axis();
  const k = 1 - Math.exp(-8 * dt), len = Math.hypot(f, s) || 1;
  me.vx += ((s / len) * 1.7 - me.vx) * k;
  me.vz += ((-f / len) * 1.7 - me.vz) * k;
  const nx = clamp(me.x + me.vx * dt, room.bounds.x[0], room.bounds.x[1]);
  if (!blocked(nx, me.z)) me.x = nx; else me.vx = 0;
  const nz = clamp(me.z + me.vz * dt, room.bounds.z[0], room.bounds.z[1]);
  if (!blocked(me.x, nz)) me.z = nz; else me.vz = 0;
  const moving = Math.hypot(me.vx, me.vz);
  if (moving > 0.2) me.yaw += Math.atan2(Math.sin(Math.atan2(me.vx, me.vz) - me.yaw), Math.cos(Math.atan2(me.vx, me.vz) - me.yaw)) * Math.min(1, dt * 10);
  me.phase += moving * dt * 3.6;
  const step = Math.floor(me.phase / Math.PI);
  if (step !== me.step) { me.step = step; audio.sfx.step(true); }
  rig.root.position.set(me.x, 0, me.z); rig.root.rotation.y = me.yaw;
  rig.set(moving > 0.15 ? walking(me.phase, Math.min(1, moving / 1.6), 0) : standing(0), 12);
  roomCamera();
  if (lock) { setPrompt(''); return; }
  const use = nearby();
  setPrompt(use ? `<kbd>Space</kbd> ${use.label}` : opening === 'bed' ? '<kbd>W A S D</kbd> Go to bed' : opening === 'bottle' ? '<kbd>W A S D</kbd> Nightstand' : '<kbd>W A S D</kbd> Pick a door');
  if (use && hit('Space','KeyE')) use.go();
}

function takePill() {
  if (!N.takePill(night)) return;
  mode = 'pill'; lock = true; setPrompt('');
  me.yaw = Math.atan2(room.pill.x - me.x, room.pill.z - me.z) + 0; rig.root.rotation.y = me.yaw;
  pillT = 0;
  after(0.5, () => audio.sfx.pill());
  after(2.6, () => {
    opening = 'night'; home.setDream(1);
    const first = N.trySleep(night);
    toast('Light under the doors.', 3.2);
    cause(first.need ? NEEDS[first.need].reveal : '');
    mode = 'room'; lock = false;
  });
}
let pillT = -1;

function openDoor(d) {
  mode = 'door'; lock = true; setPrompt('');
  const def = CORRIDORS[d.id], skip = def.leadsTo && night.visited.includes(def.leadsTo);
  doorFrom = { x: me.x, z: me.z, t: 0, to: d };
  after(0.5, () => { home.openDoor(d.id); audio.sfx.door(); stage.frame(d.cam, d.look, { fov: 46, rate: 1.4 }); });
  after(1.9, () => fadeTo(1, 0.5));
  after(2.5, () => {
    if (!skip) return enterDream(corridors[d.id]);
    N.arrive(night, def);
    cause(`Back to the ${SPOTS[def.leadsTo].label.toLowerCase()}.`);
    startPanels(def.leadsTo);
  });
}
let doorFrom = null;

function updateDoorWalk(dt) {
  const w = doorFrom; if (!w) return;
  w.t = Math.min(1, w.t + dt / 0.5);
  const e = w.t * w.t * (3 - 2 * w.t);
  me.x = w.x + (w.to.stand.x - w.x) * e; me.z = w.z + (w.to.stand.z - w.z) * e;
  rig.root.position.set(me.x, 0, me.z); rig.root.rotation.y = w.to.face;
  rig.set(w.t < 1 ? walking(w.t * 8, 0.6, 0) : standing(0), 10);
}

// ---------- corridors ----------
// One walk for every corridor; play/obstacles.js adds each corridor's twist.
const P = { x: 0, z: 1, vx: 0, vz: 0, phase: 0, step: 0, cd: 0, stagger: 0, act: null, arrive: -1, run: {} };
let active = null;
const tmp = new THREE.Vector3(), tmp2 = new THREE.Vector3();
const DEFAULT_CAM = { y: 2.3, back: 4.3, lookY: 1.0, fov: 50 };

let passage, nextRoom, dreamX, dreamZ, vaultTime, vaultLanding;
function enterDream(destination) {
  const kind = order[journey % order.length];
  journey++; if (journey % order.length === 0) order = dreamOrder();
  passage = newPassage(kind); nextRoom = destination;
  dreamX = 0; dreamZ = 1; vaultTime = 0; vaultLanding = 1; stats.trips++;
  const view = dreams[kind];
  showScene(view); view.group.add(rig.root); rig.root.rotation.set(0,0,0);
  audio.setScene(destination.id); audio.setTicking(kind === 'thoughts');
  mode = 'dream'; lock = false; fadeTo(0,.5);
  banner(destination.def.room, encounters[kind].title, encounters[kind].line);
  updateDream(0,0);
}
function updateDream(dt,t) {
  const kind = passage.kind, view = dreams[kind];
  if (hit('KeyE')) bubbles.releaseOne();
  const r = stepPassage(passage,{x:dreamX,z:dreamZ},{ dt,lift:hit('Space') || spaceBuffer > 0,quiet:bubbles.count===0 });
  if (r.vault) spaceBuffer = 0;
  if (r.thought) {
    const origin=view.group.localToWorld(V(dreamX,1.15,dreamZ+.5));
    bubbles.wave(2,{origin,size:V(1.35,.5,.6),rise:.26},.42);
    audio.sfx.creak();
  }
  if (r.contact) bumpFx('bumpGlass','Stepped on a tile.');
  if (r.vault) { vaultTime=.62; vaultLanding=r.landing; audio.sfx.climb(); }
  const {f,s} = axis();
  const move = lock ? 0 : Math.min(1,Math.max(-1,f));
  dreamX=clamp(dreamX-(lock||passage.caught>=0?0:s)*dt*2.5,-1.9,1.9);
  const stride=passage.caught>=0 ? 0 : r.stop ? Math.min(move,0) : move;
  if(vaultTime>0) dreamZ+=(vaultLanding-dreamZ)*Math.min(1,dt/vaultTime);
  else dreamZ=clamp(dreamZ+stride*dt*2.8*r.speed*(1-.4*passage.distortion),.7,20);
  vaultTime=Math.max(0,vaultTime-dt);
  rig.root.position.set(dreamX,-passage.sink+.52*Math.sin(Math.PI*vaultTime/.62),dreamZ);
  rig.set(vaultTime>0?climbing(1-vaultTime/.62,0,.65):passage.caught>=0||passage.sink>.35?bracing(0,.5):walking(t*(passage.sink>.3?4:7),Math.min(1,Math.abs(move)+Math.abs(s)),0),12);
  view.render(passage,t,stage.shot.gentle);
  const skew=stage.shot.gentle?0:passage.distortion*Math.sin(t*3.1)*.065;
  stage.frame(view.group.localToWorld(tmp.set(dreamX*.46,2.05,dreamZ-3.4)),view.group.localToWorld(tmp2.set(dreamX*.5,.94,dreamZ+3.8)),{fov:51+passage.distortion*5,roll:skew,rate:dt?4:Infinity});
  $('game').style.setProperty('--dream-color',String(passage.distortion*.6));
  setPrompt(r.hint || '<kbd>W</kbd> Walk toward the doorway');
  N.tick(night,dt,move&&!r.stop?'walk':'still');
  if (!lock && dreamZ>=19.8) { lock=true; setPrompt(''); cut(()=>{ bubbles.clear(); $('game').style.setProperty('--dream-color','0'); enterCorridor(nextRoom); },.28,.45); }
}
function enterCorridor(c) {
  active = c;
  home.closeDoors(); setPrompt('');
  showScene(c);
  Object.assign(P, { x: 0, z: 1.2, vx: 0, vz: 0, phase: 0, step: 0, cd: 0, stagger: 0, act: null, arrive: -1, run: {} });
  c.group.add(rig.root); rig.root.rotation.set(0, 0, 0); rig.root.position.set(0, 0, P.z); rig.set(standing(0), Infinity);
  if (c.glass) c.glass.position.set(0, 1.0, c.endZ + 0.6);
  c.update(0, 0, P);
  corridorCamera(Infinity);
  audio.setScene(c.id); audio.setTicking(false);
  fadeTo(0, 0.8);
  banner(N.clockLabel(night.clock), c.def.title, c.def.feeling);
  mode = 'corridor'; lock = true;
  after(1.6, () => { lock = false; });
}

function corridorCamera(rate = 3.2) {
  const g = active.group, cam = { ...DEFAULT_CAM, x: P.x * 0.55, ...active.camera?.(P) };
  stage.frame(g.localToWorld(tmp.set(cam.x, cam.y, P.z - cam.back)), g.localToWorld(tmp2.set(P.x * 0.8, cam.lookY, P.z + 4.5)), { fov: cam.fov, rate, roll: active.roll ?? 0 });
}

function context(dt, t) {
  return {
    P, def: active.def, t, dt,
    space: !lock && down('Space'), spaceHit: !lock && (hit('Space') || spaceBuffer > 0),
    steady: false, prompt: P.z < 6 && !lock ? '<kbd>W A S D</kbd> Walk' : '', lean: 0, low: 0, speed: 1, style: null,
    bump(sfx, text) { if (P.cd > 0) return; bumpFx(sfx, text); P.stagger = 0.45; P.cd = 1.0; },
    act(a) { if (P.act || lock) return; spaceBuffer = 0; P.act = { ...a, t: 0 }; if (a.sfx) audio.sfx[a.sfx]?.(); if (a.then) fadeTo(1, a.dur * 0.8); },
    sfx(name) { audio.sfx[name]?.(); },
  };
}

// A scripted move (climb, duck, fall) owns the body until it ends.
function updateAct(dt) {
  const a = P.act;
  a.t += dt / a.dur;
  const k = Math.min(1, a.t), e = k * k * (3 - 2 * k);
  P.z = a.from + (a.to - a.from) * e;
  if (a.kind === 'climb') rig.set(climbing(k, 0, a.height), 14);
  else if (a.kind === 'duck') rig.set(ducking(k), 14);
  else if (a.kind === 'fall') rig.set(falling(k), 10);
  if (a.t < 1) return;
  P.act = null;
  if (a.then) { P.x = a.then.x; P.z = a.then.z; P.vx = P.vz = 0; rig.set(standing(0), Infinity); fadeTo(0, 0.5); }
}

function updateCorridor(dt, t) {
  const c = active, def = c.def, half = def.width / 2 - 0.32;
  P.cd -= dt; P.stagger -= dt;
  const k = context(dt, t);
  if (P.act) updateAct(dt);
  else if (P.arrive < 0) {
    runObstacles('pre', k);
    const { f, s } = lock ? { f: 0, s: 0 } : axis();
    const pace = def.pace ?? { walk: 2.5, steady: 1.2 };
    const speed = (k.steady && k.space ? pace.steady : pace.walk) * k.speed;
    const e = 1 - Math.exp(-6 * dt);
    P.vz += (f * speed - P.vz) * e;
    P.vx += (-s * 1.9 - P.vx) * e;
    if (k.space && k.steady && !P.wasSteady) audio.sfx.brace();
    P.wasSteady = k.space && k.steady;
    P.x += P.vx * dt; P.z += P.vz * dt;
    if (Math.abs(P.x) > half) {
      const impact = Math.abs(P.vx);
      P.x = Math.sign(P.x) * half;
      if (impact > 1.1 && def.wallBump) { k.bump(def.wallBump.sfx, def.wallBump.text); P.vx = -Math.sign(P.x) * 1.6; }
      else P.vx *= 0.2;
    }
    P.z = Math.max(0.6, P.z);
    runObstacles('post', k);
    const moving = Math.hypot(P.vx, P.vz);
    P.phase += moving * dt * 3.4;
    const step = Math.floor(P.phase / Math.PI);
    if (step !== P.step) { P.step = step; audio.sfx.step(def.floor === 'soft'); }
    const yaw = moving > 0.3 ? Math.atan2(P.vx, Math.max(0.3, P.vz)) * 0.6 : 0, amount = Math.min(1, moving / 2.2);
    if (P.act) { /* an obstacle just started a move */ }
    else if (P.stagger > 0) rig.set(stagger(yaw), 12);
    else if (k.style === 'brace' && k.space) rig.set(bracing(yaw, k.lean), 10);
    else if (k.style === 'balance') rig.set(balancing(P.phase, amount, yaw, k.space ? 0.3 * k.lean : k.lean), 10);
    else if (k.low > 0.02) rig.set(lowWalk(P.phase, amount, yaw, k.low), 10);
    else rig.set(walking(P.phase, amount, yaw), 18);
  }
  rig.root.position.set(P.x, c.heightAt(P.x, P.z, t), P.z);
  c.follow(P);
  if (!lock) setPrompt(k.prompt);
  N.tick(night, dt, 'walk');

  if (P.arrive < 0 && !P.act && P.z >= c.endZ - 0.4) arrive(c);
  if (P.arrive >= 0) {
    P.arrive += dt;
    if (c.glass && P.drank) {
      rig.set(drinking(P.arrive), 8);
      const g = Math.min(1, P.arrive / 0.7);
      c.glass.position.set((P.x - 0.12) * g, 1.0 + 0.5 * g, (c.endZ + 0.6) * (1 - g) + (P.z + 0.3) * g);
    } else rig.set(standing(0), 5);
  }
  corridorCamera(P.arrive >= 0 ? 1.2 : 3.2);
}

// The end of a corridor. A place leads to settling; a fix sends you back to
// the bedroom, helped or not. A wrong door costs only the walk.
function arrive(c) {
  const def = c.def;
  P.arrive = 0; P.vx = P.vz = 0; lock = true; mode = 'arrive';
  setPrompt('');
  const r = N.arrive(night, def);
  anomalies++;
  const unfinished = night.needs.some(n => !n.resolved && (!n.at || n.at === night.spot));
  home.setDream(unfinished ? Math.min(4, anomalies + 1) : 0);
  if (def.leadsTo) {
    if (!unfinished) {
      after(.7,()=>{ showScene('home'); home.nearWall.visible=true; shot(home.shots.wide,Infinity); toast('Back in the room.',1.7); });
    }
    toast(def.arrive, 2.2);
    cause('');
    after(2.4, () => cut(() => startPanels(def.leadsTo), 0.6, 0.6));
    return;
  }
  if (r.helped) {
    toast(def.arrive, 2.2);
    audio.sfx[def.arriveSfx]?.();
    P.drank = !!c.glass;
    cause('');
  } else {
    P.drank = false;
    toast(r.still ? WASTED.still(NEEDS[r.still].chip) : WASTED.notYet, 2.6);
    audio.sfx.wrong();
    cause('');
  }
  const d = home.doors[c.id];
  after(2.8, () => cut(() => enterRoom(d.stand, doorYaw(d)), 0.6, 0.6));
}

// ---------- settling: panels ----------
// Sheets of night light with a body-shaped opening come at you. Take the
// shape in time and you pass through; the last one is the shape this place
// needs. A wrong shape presses you, and the same sheet comes again.
const pick = (not) => { const ids = POSES.map((p) => p.id).filter((id) => !not.includes(id)); return ids[Math.floor(Math.random() * ids.length)]; };
let PS = null;

// Each card shows the opening that pose makes at this place, so the hole
// coming at you can be read straight off the cards.
function renderPoses(flash) {
  const box = $('pose-cards');
  if (!box.children.length) POSES.forEach((p) => {
    const b = document.createElement('button'); b.type = 'button'; b.dataset.id = p.id;
    b.innerHTML = `<span class="shape"><img alt=""></span><b>${p.label}</b><small>${p.key}</small>`;
    b.addEventListener('click', () => { if (mode === 'panels') setPose(p.id); });
    box.appendChild(b);
  });
  const pics = PS && panel.pictures(POSES.map((p) => p.id));
  for (const b of box.children) {
    if (pics) b.querySelector('img').src = pics[b.dataset.id];
    const selected = b.dataset.id === PS?.pose;
    b.className = selected ? 'pose on' : 'pose';
    b.setAttribute('aria-pressed', String(selected));
    if (flash && b.dataset.id === PS.pose) { void b.offsetWidth; b.classList.add(flash); }
  }
  $('poses-title').textContent = PS ? `Match posture · ${Math.min(PS.i + 1, PANELS.count)} / ${PANELS.count}` : '';
}

function canChoosePose() {
  return PS.phase === 'wait' || (PS.phase === 'come' && !PS.checked);
}

function setPose(id) {
  if (!PS || paused || PS.pose === id || !canChoosePose()) return;
  PS.pose = id;
  rig.set(shapeFor(id, PS.seated), 7);
  audio.sfx.select();
  renderPoses();
}

function startPanels(spot) {
  showScene('home'); home.closeDoors(); home.nearWall.visible = true;
  audio.setScene('bedroom'); audio.setTicking(true);
  const target = SPOTS[spot].target, seq = [];
  seq[PANELS.count - 1] = target;
  for (let i = PANELS.count - 2; i >= 0; i--) seq[i] = pick([seq[i + 1]]);
  const seated = !!SPOTS[spot].seated;
  PS = { spot, seq, seated, i: 0, phase: 'wait', t: 0, d: 0, checked: false, pose: pick([seq[0]]) };
  placeAt(spot, PS.pose);
  panel.attach(home.anchors[spot], SPOTS[spot].view, seated);
  PS.d = panel.range.start; panel.at(PS.d); panel.mat.uniforms.opacity.value = 0; panel.mat.uniforms.warm.value = 0;
  panel.shape(seq[0]);
  shot(SHOTS[spot].panel, Infinity);
  renderPoses(); $('poses').hidden = false;
  setPrompt(`${POSES.map((p) => `<kbd>${p.key}</kbd> ${p.label}`).join(' ')}`);
  mode = 'panels'; lock = false;
  PS.t = PANELS.retry - 2.5;
}

function updatePanels(dt) {
  if (!PS) return;
  for (const p of POSES) if (hit(...p.codes)) setPose(p.id);
  const r = panel.range, u = panel.mat.uniforms, last = PS.i === PANELS.count - 1;
  const isMatched = PS.pose === panel.openingPose ? 1 : 0;
  u.matched.value += (isMatched - u.matched.value) * (1 - Math.exp(-8 * dt));
  PS.t += dt;
  if (PS.phase === 'wait') {
    u.opacity.value = Math.max(0, u.opacity.value - dt * 2);
    if (PS.t > PANELS.retry - 1.3) { PS.phase = 'come'; PS.t = 0; PS.d = r.start; PS.checked = false; audio.sfx.panel(); }
  } else if (PS.phase === 'come') {
    PS.d -= ((r.start - r.end) / PANELS.approach[PS.i]) * dt;
    u.opacity.value = clamp((r.start - PS.d) / (0.35 * (r.start - r.meet)), 0, 1);
    if (!PS.checked && PS.d <= r.meet) {
      PS.checked = true;
      if (PS.pose !== panel.openingPose) return press();
      if (last) return settle();
      audio.sfx.through();
    }
    if (PS.d <= r.end) {
      PS.i++; PS.phase = 'wait'; PS.t = PANELS.retry - 1.5; PS.d = r.start;
      panel.shape(PS.seq[PS.i]);
      renderPoses();
    }
  } else if (PS.phase === 'press') {
    PS.d = r.meet + Math.sin(Math.min(1, PS.t / 0.6) * Math.PI) * 0.04;
    if (PS.t > 0.6) { PS.phase = 'back'; PS.t = 0; rig.set(shapeFor(PS.pose, PS.seated), 6); }
  } else if (PS.phase === 'back') {
    PS.d = Math.min(r.start, PS.d + ((r.start - r.meet) / 0.8) * dt);
    u.opacity.value = Math.max(0, u.opacity.value - dt * 1.4);
    if (PS.t > 0.8) { PS.phase = 'wait'; PS.t = 0.8; }
  } else if (PS.phase === 'settle') {
    PS.d += (r.rest - PS.d) * (1 - Math.exp(-4 * dt));
    u.warm.value = Math.min(1, u.warm.value + dt * 1.5);
    if (PS.t > 1.4) u.opacity.value = Math.max(0, u.opacity.value - dt * 0.9);
    if (PS.t > 2.6) return finishPanels();
  }
  panel.at(PS.d);
}

function press() {
  PS.phase = 'press'; PS.t = 0;
  audio.sfx.press();
  bumpFx(null);
  toast('Wrong posture.', 1.4);
  stage.shake(0.25);
  panel.mat.uniforms.flash.value = 1;
  rig.set(flinch(shapeFor(PS.pose, PS.seated)), 14);
  renderPoses('no');
}

function settle() {
  PS.phase = 'settle'; PS.t = 0;
  N.choosePose(night, PS.pose, SPOTS[PS.spot].target);
  audio.sfx.match();
  renderPoses('yes');
  toast('Comfortable.', 1.4);
  cause('');
  setPrompt('');
}

function finishPanels() {
  panel.hide(); $('poses').hidden = true;
  PS = null;
  enterRest(returns++ === 0 ? 5 : 3);
}

// ---------- resting ----------
function enterRest(count) {
  mode = 'rest'; lock = false; lidTarget = null;
  shot(SHOTS[night.spot].rest, 1.4);
  if (count) bubbles.wave(count, BUBBLE_AREAS[night.spot]);
}

function resolveTry() {
  if (opening === 'trying') {
    opening='bottle'; needRelease=true; lidTarget=0; audio.sfx.awake(); mode='leave'; lock=true;
    toast('Still awake. Check the nightstand.',3.2);
    cut(()=>enterRoom(room.wake,Math.PI/2)); return;
  }
  const r = N.trySleep(night);
  needRelease = true;
  if (r.result === 'asleep') return endAsleep();
  lidTarget = 0;
  audio.sfx.awake();
  if (r.result === 'need') { audio.sfx.reveal(); showNeedCard(r.need); }
  else if (r.result === 'posture') startPanels(night.spot);
  else if (r.result === 'thoughts') toast('Still thinking.');
  else if (r.result === 'drowsy') {
    toast('Not sleepy enough.');
    cause('Wait for drowsiness to rise.');
    // Let the player stay still and actually recover after an early attempt.
  }
}

// The body says what is wrong; it does not say which door.
function showNeedCard(id) {
  const n = NEEDS[id];
  mode = 'card';
  $('card-eyebrow').textContent = n.chip;
  $('card-title').textContent = n.reveal;
  $('card-detail').textContent = n.detail;
  const box = $('card-actions'); box.innerHTML = '';
  const b = document.createElement('button'); b.type = 'button';
  b.innerHTML = '<kbd>W</kbd>Get up';
  b.addEventListener('click', getUp);
  box.appendChild(b);
  $('card').hidden = false;
  setPrompt('');
  cause('');
}

function getUp() {
  if (mode !== 'card' && mode !== 'rest') return;
  $('card').hidden = true;
  mode = 'leave'; lock = true; lidTarget = 0; setPrompt('');
  bubbles.clear();
  N.leave(night);
  cause('');
  const from = night.spot === 'bed' ? { pos: room.wake, yaw: Math.PI / 2 } : { pos: home.doors[DOOR_OF[night.spot]].stand, yaw: doorYaw(home.doors[DOOR_OF[night.spot]]) };
  cut(() => enterRoom(from.pos, from.yaw), 0.45, 0.5);
}

// ---------- endings ----------
function overlay({ eyebrow, title, copy, stats: line, button }) {
  $('banner').hidden = true; $('toast').hidden = true;
  $('overlay-eyebrow').textContent = eyebrow;
  $('overlay-title').innerHTML = title;
  $('overlay-copy').textContent = copy;
  $('start-help').hidden = true; $('settings').hidden = true;
  let st = document.querySelector('.stats');
  if (!st) { st = document.createElement('p'); st.className = 'stats'; $('overlay-copy').after(st); }
  st.textContent = line;
  $('primary').textContent = button;
  $('overlay').inert=false; $('overlay').classList.remove('out'); $('primary').focus();
}
const summary = () => `${N.clockLabel(night.clock)} · ${stats.trips} ${stats.trips === 1 ? 'trip' : 'trips'} · ${stats.thoughts} thoughts cleared`;

function endAsleep() {
  mode = 'end'; lock = true; home.setDream(0);
  bubbles.clear(); setPrompt(''); $('card').hidden = true;
  lidTarget = 0.93;
  audio.sfx.asleep(); audio.setScene('asleep'); audio.setTicking(false);
  const s = SHOTS[night.spot].rest;
  stage.frame(s.pos.clone().lerp(s.look, 0.25), s.look, { fov: s.fov - 6, rate: 0.25 });
  after(1.2, () => { $('hud').hidden = true; });
  after(3.2, () => overlay({ eyebrow: N.clockLabel(night.clock), title: 'Asleep', copy: `Fell asleep on the ${SPOTS[night.spot].label.toLowerCase()}.`, stats: summary(), button: 'Play again' }));
}

function endDawn() {
  mode = 'end'; lock = true;
  $('game').style.setProperty('--dream-color','0'); home.setDream(0);
  tasks = [];
  bubbles.clear(); setPrompt(''); $('card').hidden = true; $('poses').hidden = true; panel.hide(); PS = null;
  lidTarget = 0;
  fadeTo(1, 0.6);
  after(0.7, () => {
    const spot = night.spot;
    showScene('home'); home.nearWall.visible = true; placeAt(spot, 'sit');
    shot(SHOTS[spot].wide, Infinity);
    home.setDawn(1); audio.setScene('dawn'); audio.sfx.dawn(); audio.setTicking(false);
    fadeTo(0, 2.5);
    $('hud').hidden = true;
  });
  after(3.6, () => overlay({ eyebrow: '6:00 AM', title: 'Morning', copy: 'Still awake.', stats: summary(), button: 'Try again' }));
}

// ---------- boot ----------
// The night starts on your feet, back from somewhere, the bed waiting.
function begin() {
  audio.start();
  $('overlay').classList.add('out'); $('overlay').inert=true;
  $('hud').hidden = false;
  cause('');
  enterRoom(room.start, Math.PI);
  $('primary').blur();
}
placeAt('bed', 'stretch');
showScene('home');
shot(home.shots.wide, Infinity);
$('primary').addEventListener('click', () => { if (mode === 'title') begin(); else if (mode === 'end') location.reload(); });
$('volume').addEventListener('input', (e) => audio.setVolume(e.target.value / 100));
$('gentle').addEventListener('change', (e) => { stage.shot.gentle = e.target.checked; });
addEventListener('keyup', (e) => { if (e.code === 'Space') needRelease = false; });

$('gentle').checked = stage.shot.gentle = matchMedia('(prefers-reduced-motion: reduce)').matches;
const clock = new THREE.Timer();
const breath = new THREE.Vector3();
let elapsed = 0;
function frame() {
  clock.update();
  const dt = Math.min(0.1, Math.max(0, clock.getDelta()));
  if (paused) { requestAnimationFrame(frame); return; }
  elapsed += dt;
  spaceBuffer = Math.max(0, spaceBuffer - dt);
  const t = elapsed;
  updateMessages(t);
  for (const task of [...tasks]) { task.t -= dt; if (task.t <= 0) { tasks.splice(tasks.indexOf(task), 1); task.fn(); } }

  if (mode === 'title') {
    const w = home.shots.wide;
    stage.frame(breath.set(w.pos.x + Math.sin(t * 0.15) * 0.25, w.pos.y + Math.sin(t * 0.2) * 0.05, w.pos.z), w.look, { fov: w.fov, rate: 1 });
  }

  night.thoughts = bubbles.count;
  if (mode === 'rest') {
    N.tick(night, dt, 'rest');
    if (hit('KeyE')) bubbles.releaseOne();
    const busy = bubbles.count > 0;
    setPrompt((busy ? '<kbd>Click</kbd> / <kbd>E</kbd> Clear thought' : '<kbd>Hold Space</kbd> Close eyes') + (opening==='trying' ? '' : ' · <kbd>W</kbd> Get up'));
    const s = SHOTS[night.spot].rest;
    stage.shot.targetPos.copy(s.pos).add(breath.set(0, Math.sin(t * 0.45) * 0.018, Math.sin(t * 0.3) * 0.01));
    if (opening !== 'trying' && hit('KeyW', 'ArrowUp') && lid < 0.3) getUp();
    else if (lidTarget === null) {
      if (down('Space') && !needRelease) {
        lid = Math.min(1, lid + dt / 1.3);
        if (busy && lid > 0.5) { needRelease = true; lidTarget = 0; toast('Still thinking.'); audio.sfx.awake(); }
        else if (lid >= 1) resolveTry();
      } else lid = Math.max(0, lid - dt / 0.35);
    }
  } else if (mode === 'card') { N.tick(night, dt, 'still'); if (hit('KeyW', 'ArrowUp', 'Enter')) getUp(); }
  else if (mode === 'room') { N.tick(night, dt, 'still'); updateRoom(dt); }
  else if (mode === 'pill') { N.tick(night, dt, 'still'); pillT += dt; rig.set(Rig.pill(pillT), 8); }
  else if (mode === 'door') { N.tick(night, dt, 'still'); updateDoorWalk(dt); }
  else if (mode === 'leave') N.tick(night, dt, 'still');
  else if (mode === 'dream') updateDream(dt,t);
  else if (mode === 'corridor' || mode === 'arrive') { updateCorridor(dt, t); active.update(dt, t, P); }
  else if (mode === 'panels') { N.tick(night, dt, 'still'); updatePanels(dt); }

  if (lidTarget !== null) { lid += (lidTarget - lid) * (1 - Math.exp(-(mode === 'end' ? 0.8 : 5) * dt)); if (mode !== 'end' && Math.abs(lid - lidTarget) < 0.01) lidTarget = null; }
  $('lids').style.setProperty('--lid', lid.toFixed(3));
  if (fadeV !== fadeTarget) { const d = fadeSpeed * dt; fadeV = Math.abs(fadeTarget - fadeV) <= d ? fadeTarget : fadeV + Math.sign(fadeTarget - fadeV) * d; $('fade').style.opacity = fadeV; }

  if (night.ended === 'dawn' && mode !== 'end' && mode !== 'title') endDawn();
  if (mode !== 'end') home.setDawn(Math.max(0, (N.nightProgress(night) - 0.7) / 0.3) ** 1.5 * 0.75);
  if (!$('hud').hidden) hud();

  const inBed = rig.root.parent === home.anchors.bed;
  const covered = inBed && mode !== 'panels' && (mode !== 'end' || night.ended === 'asleep');
  home.coverBed(covered, stage.shot.gentle ? 0 : t);
  home.update(dt, t);
  panel.update(dt, t);
  bubbles.update(dt, t);
  rig.setEyesClosed(Math.max(lid,mode==='rest'?.53:.08));
  rig.update(dt);
  audio.setEyes(lid);
  audio.update({ thoughts: bubbles.count, drowsy: night.drowsy });
  stage.setMood({ distortion: mode === 'dream' ? (passage?.distortion ?? 0) : 0, drowsy: night.drowsy / 100 });
  stage.update(dt);
  stage.render();
  pressed.clear();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

if (import.meta.env.DEV) {
  globalThis.__restless = {
    night, P, me, stats, corridors, dreams, home, stage, begin, enterRoom, enterDream, enterCorridor, startPanels, enterRest, setPose, getUp, endAsleep, endDawn,
    get opening() { return opening; }, get passage() { return passage; }, get mode() { return mode; }, get lid() { return lid; }, get panels() { return PS; }, nearby,
  };
}

}
