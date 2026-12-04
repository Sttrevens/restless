import * as T from 'three';
import { encounters, tabletX } from '../core/dream.js';
import { createWoodTextures, createPlasterTextures } from './materials.js';

const material = (color, emissive = 0, extra = {}) => new T.MeshStandardMaterial({ color, emissive, roughness: 0.62, ...extra });

function part(parent, geo, mat, x, y, z) {
  const m = new T.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true; parent.add(m); return m;
}
function box(parent, w, h, d, mat, x, y, z) { return part(parent, new T.BoxGeometry(w, h, d), mat, x, y, z); }

function clockFace() {
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const g = c.getContext('2d');
  const bg = g.createRadialGradient(128, 128, 12, 128, 128, 124);
  bg.addColorStop(0, '#f5ebd0');
  bg.addColorStop(1, '#d8c593');
  g.fillStyle = bg; g.fillRect(0, 0, 256, 256);
  g.translate(128, 128);
  g.strokeStyle = '#2d2b40'; g.lineWidth = 6;
  for (let i = 0; i < 12; i++) {
    g.rotate(Math.PI / 6);
    g.beginPath(); g.moveTo(0, -90); g.lineTo(0, i % 3 === 0 ? -108 : -102); g.stroke();
  }
  const map = new T.CanvasTexture(c); map.colorSpace = T.SRGBColorSpace;
  return new T.MeshStandardMaterial({ map, emissive: 0x3b3119, emissiveIntensity: 0.5, roughness: 0.4, side: T.DoubleSide });
}

// Sculpted articulated reaching shadow-hand (replaces stick-box hands!).
function buildShadowHand(side, mat) {
  const hand = new T.Group();
  const dir = -side;
  // Tapered forearm emerging from wall
  const forearm = part(hand, new T.CylinderGeometry(0.068, 0.095, 1.05, 14), mat, dir * 0.45, 0, 0);
  forearm.rotation.z = Math.PI / 2;
  // Sculpted wrist & palm
  const wrist = part(hand, new T.SphereGeometry(0.072, 12, 10), mat, dir * 0.96, 0, 0);
  wrist.scale.set(1.1, 0.78, 1.15);
  const palm = part(hand, new T.SphereGeometry(0.145, 14, 12), mat, dir * 1.1, 0.01, 0);
  palm.scale.set(1.15, 0.45, 0.95);

  const fingers = [];
  // Four curved articulated fingers + opposable thumb
  for (let j = 0; j < 4; j++) {
    const zOff = (j - 1.5) * 0.062;
    const fLen = 0.24 - Math.abs(j - 1.3) * 0.035;
    const pivot = new T.Group();
    pivot.position.set(dir * 1.22, 0.025, zOff);
    const seg1 = part(pivot, new T.CapsuleGeometry(0.022, fLen * 0.55, 6, 8), mat, dir * fLen * 0.3, 0, 0);
    seg1.rotation.z = Math.PI / 2;
    const tipPivot = new T.Group();
    tipPivot.position.set(dir * fLen * 0.62, 0, 0);
    const seg2 = part(tipPivot, new T.CapsuleGeometry(0.017, fLen * 0.42, 6, 8), mat, dir * fLen * 0.22, -0.02, 0);
    seg2.rotation.z = Math.PI / 2 + dir * 0.35;
    pivot.add(tipPivot);
    hand.add(pivot);
    fingers.push({ pivot, tipPivot, j });
  }
  const thumb = part(hand, new T.CapsuleGeometry(0.024, 0.14, 6, 8), mat, dir * 1.14, -0.03, 0.13);
  thumb.rotation.set(0.5, 0.4 * dir, Math.PI / 2);

  hand.userData.fingers = fingers;
  hand.userData.dir = dir;
  return hand;
}

export function createDreams(scene) {
  const out = {}, face = clockFace();
  const wallTex = createPlasterTextures('#1f2336', 4, 1, 901);
  const woodTex = createWoodTextures('#6d4b3e', '#3a251d', 2, 2, 4, 902);
  const ink = material(0xffffff, 0, { map: wallTex.map, bumpMap: wallTex.bumpMap, bumpScale: 0.005, roughness: 0.9 });
  const wood = material(0xffffff, 0, { map: woodTex.map, bumpMap: woodTex.bumpMap, bumpScale: 0.004, roughness: 0.68 });
  const brass = material(0xd5a872, 0, { roughness: 0.34, metalness: 0.78 });
  const pearl = material(0xeae0da, 0, { roughness: 0.78 });
  const red = material(0xb54b5a, 0, { roughness: 0.55 });
  const shadowSkin = material(0x6e5c88, 0x160f24, { roughness: 0.72 });

  const colors = { furniture: 0xdc9a73, gravity: 0x98a5ee, tablets: 0xf0a8a5, thoughts: 0xffcd86 };
  for (const [kind, def] of Object.entries(encounters)) {
    const group = new T.Group();
    group.position.x = 180 + Object.keys(out).length * 45;
    group.visible = false;
    scene.add(group);

    const color = colors[kind];
    const glow = new T.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 1.25, roughness: 0.25 });
    const floor = material(kind === 'gravity' ? 0x262c4d : 0x2e2b3a, 0, { roughness: kind === 'gravity' ? 0.16 : 0.72, metalness: kind === 'gravity' ? 0.45 : 0.08 });
    box(group, 4.6, .12, 28, floor, 0, -.06, 10);
    for (const side of [-1, 1]) {
      box(group, .16, 3.8, 28, ink, side * 2.28, 1.85, 10);
      box(group, .025, .034, 28, glow, side * 2.18, .11, 10);
    }

    // Recognizable doorway at the far end of every dream passage
    for (const side of [-1, 1]) {
      box(group, .12, 2.78, .24, wood, side * .86, 1.39, 20.65);
      box(group, .035, 2.60, .32, glow, side * .8, 1.30, 20.57);
    }
    box(group, 1.84, .13, .24, wood, 0, 2.73, 20.65);
    const exit = new T.MeshStandardMaterial({ color: 0xedf6ff, emissive: 0xd8ecff, emissiveIntensity: 1.15 });
    box(group, 1.55, 2.6, .08, exit, 0, 1.3, 20.8);

    if (kind === 'furniture') {
      for (let i = 0; i < 8; i++) {
        const side = i % 2 ? 1 : -1, z = 3 + i * 2.08;
        const frame = new T.Group(); group.add(frame);
        frame.position.set(side * 2.15, 1.65 + (i % 3) * .15, z);
        frame.rotation.set(0, side * Math.PI / 2, (i % 3 - 1) * .14);
        box(frame, .65, .83, .08, brass, 0, 0, 0);
        box(frame, .55, .73, .09, pearl, 0, 0, 0);
        box(frame, .38, .5, .10, i % 2 ? wood : ink, .015, 0, 0);
      }
    }

    const gravityRings = [];
    for (let z = 1; z <= 21; z += 4) {
      box(group, 4.5, .12, .12, ink, 0, 3.35, z);
      box(group, 1.2, .03, .08, glow, 0, 3.27, z);
      if (kind === 'gravity') for (const side of [-1, 1]) {
        const r = part(group, new T.TorusGeometry(.52, .014, 8, 44), glow, side * .72, .018, z);
        r.rotation.x = Math.PI / 2;
        gravityRings.push({ r, phase: z * 0.4 + side });
      }
    }

    const moving = [];
    const clockHands = [];

    if (kind === 'furniture') def.gates.forEach((z, i) => {
      const item = new T.Group(); group.add(item); item.position.set(i ? -.6 : .6, 0, z);
      box(item, 1.65, .66, .7, wood, 0, .35, 0);
      box(item, 1.72, .05, .76, wood, 0, .69, 0);
      for (const y of [.2, .48]) {
        box(item, 1.52, .22, .06, wood, 0, y, -.35);
        box(item, .24, .032, .05, brass, 0, y, -.39);
      }
      item.rotation.z = i ? .065 : -.06;
    });

    if (kind === 'tablets') def.gates.forEach((z, i) => {
      const tile = new T.Group(); group.add(tile); tile.position.set(tabletX[i], 0, z);
      const pillMat = i % 2 ? red : pearl;
      // Beveled chalky scored tablet
      part(tile, new T.CylinderGeometry(.60, .64, .11, 40), pillMat, 0, .055, 0);
      part(tile, new T.CylinderGeometry(.54, .60, .04, 40), pillMat, 0, .13, 0);
      const seam = box(tile, .026, .014, 1.02, ink, 0, .152, 0); seam.rotation.y = .36;
      const crack = box(tile, .018, .016, .88, material(0x140d18), 0, .155, 0);
      crack.rotation.y = -0.82; crack.visible = false;
      tile.userData.crack = crack;
      moving.push(tile);
    });

    if (kind === 'thoughts') {
      for (let i = 0; i < 18; i++) {
        const side = i % 2 ? 1 : -1, z = 2 + i * .98, clock = new T.Group(); group.add(clock);
        clock.position.set(side * (1.84 + (i % 3) * .085), 1.35 + (i % 4) * .27, z);
        clock.rotation.y = side < 0 ? .95 : -.95;
        part(clock, new T.SphereGeometry(.28, 18, 12), red, 0, 0, 0).scale.z = .58;
        const bezel = part(clock, new T.TorusGeometry(.24, .022, 8, 28), brass, 0, 0, -.12);
        bezel.rotation.y = Math.PI;
        part(clock, new T.CircleGeometry(.232, 32), face, 0, 0, -.115).rotation.y = Math.PI;
        // Live ticking hand on each wall clock
        const handPivot = new T.Group();
        handPivot.position.set(0, 0, -.125);
        const minute = new T.Mesh(new T.BoxGeometry(.016, .16, .01), material(0x232030));
        minute.position.y = .07; handPivot.add(minute);
        clock.add(handPivot);
        clockHands.push({ handPivot, speed: 0.7 + (i % 5) * 0.45, offset: i });
        for (const s of [-1, 1]) part(clock, new T.SphereGeometry(.09, 12, 8), brass, s * .17, .23, 0);
      }
      def.gates.forEach((z, i) => {
        const side = i ? 1 : -1;
        const hand = buildShadowHand(side, shadowSkin);
        hand.position.set(side * 2.12, 0.58, z);
        group.add(hand);
        moving.push(hand);
      });
    }

    group.add(new T.HemisphereLight(0xd8dcff, 0x4f3d62, 1.35));
    for (const z of [3, 11, 19]) {
      const l = new T.PointLight(color, 15, 11, 1.8);
      l.position.set(.5, 2.8, z);
      group.add(l);
    }

    out[kind] = {
      group,
      fog: new T.FogExp2(0x131428, .052),
      background: new T.Color(0x131428),
      exposure: 1.12,
      render(p, t, gentle) {
        if (kind === 'thoughts') {
          moving.forEach((m, i) => {
            const caught = p.caught === i;
            m.scale.x = caught ? 1.55 : 1;
            m.position.y = 0.58 + (gentle ? 0 : 0.045 * Math.sin(t * 2 + i));
            for (const f of m.userData.fingers ?? []) {
              const curl = (caught ? 0.55 : 0.16) + (gentle ? 0 : 0.12 * Math.sin(t * 2.6 + f.j * 0.7 + i));
              f.pivot.rotation.z = m.userData.dir * curl;
              f.tipPivot.rotation.z = m.userData.dir * curl * 0.9;
            }
          });
          if (!gentle) clockHands.forEach(c => { c.handPivot.rotation.z = -(t * c.speed + c.offset); });
        }
        if (kind === 'tablets') {
          moving.forEach((m, i) => {
            const cracked = p.completed.has(i);
            m.position.y = cracked ? -.14 : 0;
            m.rotation.z = cracked ? .24 : 0;
            if (m.userData.crack) m.userData.crack.visible = cracked;
          });
        }
        if (kind === 'gravity' && !gentle) {
          gravityRings.forEach(({ r, phase }) => {
            const s = 0.85 + 0.35 * ((Math.sin(t * 1.4 + phase) + 1) * 0.5);
            r.scale.set(s, s, 1);
          });
        }
      },
    };
  }
  return out;
}
