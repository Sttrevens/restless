import { bedroomArt } from './bedroom-art.js';
import * as THREE from 'three';
import { makePillow, makeDuvet } from './bedding.js';
import valorantScreenUrl from '../assets/room/valorant-na-menu.jpg?url&inline';
import {
  createWoodTextures,
  createPlasterTextures,
  createLinenTextures,
  createPhoneScreenTexture,
  createRoomDust,
} from './materials.js';

// The real home: a bedroom and a living room, placed apart in one scene.
// Each resting place exposes an anchor whose local -Z is the head end.

const mat = (color, roughness = 0.85, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness, ...extra });

function box(parent, w, h, d, material, x, y, z, { cast = true, receive = true } = {}) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
  m.position.set(x, y, z); m.castShadow = cast; m.receiveShadow = receive;
  parent.add(m);
  return m;
}

function rounded(parent, w, h, d, r, material, x, y, z) {
  const shape = new THREE.Shape();
  const hw = w / 2 - r, hh = h / 2 - r;
  shape.moveTo(-hw, -h / 2); shape.lineTo(hw, -h / 2); shape.quadraticCurveTo(w / 2, -h / 2, w / 2, -hh);
  shape.lineTo(w / 2, hh); shape.quadraticCurveTo(w / 2, h / 2, hw, h / 2); shape.lineTo(-hw, h / 2);
  shape.quadraticCurveTo(-w / 2, h / 2, -w / 2, hh); shape.lineTo(-w / 2, -hh); shape.quadraticCurveTo(-w / 2, -h / 2, -hw, -h / 2);
  const g = new THREE.ExtrudeGeometry(shape, { depth: d - r * 2, bevelEnabled: true, bevelSize: r, bevelThickness: r, bevelSegments: 4, curveSegments: 6 });
  g.translate(0, 0, -(d - r * 2) / 2);
  const m = new THREE.Mesh(g, material);
  m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true;
  parent.add(m);
  return m;
}

function skylineTexture(seed) {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 512;
  const g = c.getContext('2d');
  let s = seed;
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const lit = document.createElement('canvas'); lit.width = 1024; lit.height = 512;
  const gl = lit.getContext('2d');
  for (let layer = 0; layer < 2; layer++) {
    let x = 0;
    g.fillStyle = layer ? '#0b0f22' : '#141a35';
    while (x < 1024) {
      const w = 40 + rnd() * 90, h = (layer ? 120 : 200) + rnd() * (layer ? 200 : 160);
      g.fillRect(x, 512 - h, w, h);
      if (layer) for (let wy = 512 - h + 12; wy < 500; wy += 18) for (let wx = x + 8; wx < x + w - 8; wx += 14) {
        if (rnd() < 0.18) { gl.fillStyle = rnd() < 0.7 ? '#ffd79a' : '#a8c8ff'; gl.globalAlpha = 0.5 + rnd() * 0.5; gl.fillRect(wx, wy, 6, 9); }
      }
      x += w + rnd() * 6;
    }
  }
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  const litTex = new THREE.CanvasTexture(lit); litTex.colorSpace = THREE.SRGBColorSpace;
  return { tex, litTex };
}

const skyMaterial = () => new THREE.ShaderMaterial({
  uniforms: { dawn: { value: 0 }, time: { value: 0 } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
  fragmentShader: `varying vec2 vUv; uniform float dawn; uniform float time;
    float h(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }
    void main(){
      vec3 nightTop = vec3(.02,.03,.09), nightLow = vec3(.08,.11,.26);
      vec3 dawnTop = vec3(.36,.47,.66), dawnLow = vec3(1.,.72,.52);
      vec3 col = mix(mix(nightLow, nightTop, vUv.y), mix(dawnLow, dawnTop, vUv.y), dawn);
      vec2 g = floor(vUv * vec2(160., 90.));
      float star = step(.993, h(g)) * (1. - dawn) * (.6 + .4 * sin(time * 2. + h(g) * 40.));
      col += star * .9;
      vec2 m = (vUv - vec2(.72, .78)) * vec2(1.8, 1.);
      float d = length(m);
      col += vec3(.85,.9,1.) * (smoothstep(.065, .055, d) * 1.5 + exp(-d * 9.) * .32) * (1. - dawn * .85);
      gl_FragColor = vec4(col, 1.);
    }`,
  depthWrite: false,
});

function windowView(parent, wallMat, { w, h, sill, wallLen, thickness, seed }) {
  const group = new THREE.Group(); parent.add(group);
  const side = (wallLen - w) / 2, top = 2.8 - sill - h;
  box(group, side, 2.8, thickness, wallMat, -w / 2 - side / 2, 1.4, 0);
  box(group, side, 2.8, thickness, wallMat, w / 2 + side / 2, 1.4, 0);
  box(group, w, sill, thickness, wallMat, 0, sill / 2, 0);
  box(group, w, top, thickness, wallMat, 0, 2.8 - top / 2, 0);

  const frameMat = mat('#c0c4d4', 0.45, { metalness: 0.08 });
  box(group, w + 0.12, 0.055, thickness + 0.08, frameMat, 0, sill, 0.025);
  box(group, w + 0.1, 0.055, thickness + 0.05, frameMat, 0, sill + h, 0);
  box(group, 0.045, h, 0.05, frameMat, 0, sill + h / 2, 0);
  box(group, w, 0.035, 0.05, frameMat, 0, sill + h * 0.62, 0);
  // Curtain rod & finials
  const rodMat = mat('#2a2c38', 0.35, { metalness: 0.72 });
  const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, w + 0.68, 12), rodMat);
  rod.rotation.z = Math.PI / 2;
  rod.position.set(0, sill + h + 0.14, 0.16);
  group.add(rod);

  const sky = skyMaterial();
  const skyPlane = new THREE.Mesh(new THREE.PlaneGeometry(w * 6, h * 4), sky);
  skyPlane.position.set(0, sill + h / 2, -6); group.add(skyPlane);
  const { tex, litTex } = skylineTexture(seed);
  const city = new THREE.Mesh(new THREE.PlaneGeometry(w * 5, w * 2.5), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, fog: false }));
  city.position.set(0, sill + h * 0.1, -5.5); group.add(city);
  const litMat = new THREE.MeshBasicMaterial({ map: litTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false });
  const cityLit = new THREE.Mesh(city.geometry, litMat); cityLit.position.copy(city.position); cityLit.position.z += 0.01; group.add(cityLit);
  const glass = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: '#8fb4ff', transparent: true, opacity: 0.05, depthWrite: false }));
  glass.position.set(0, sill + h / 2, 0); group.add(glass);

  const curtainTex = createLinenTextures('#c8cfe6', '#a8b2d2', 2, 4, 8821);
  const curtains = [];
  const cMat = new THREE.MeshStandardMaterial({
    color: '#d4daf0', map: curtainTex.map, bumpMap: curtainTex.bumpMap, bumpScale: 0.004,
    roughness: 0.95, transparent: true, opacity: 0.85, side: THREE.DoubleSide,
  });
  for (const dir of [-1, 1]) {
    const geo = new THREE.PlaneGeometry(0.76, 2.55, 16, 2);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) pos.setZ(i, Math.sin(pos.getX(i) * 15) * 0.055);
    geo.computeVertexNormals();
    const c = new THREE.Mesh(geo, cMat);
    c.position.set(dir * (w / 2 + 0.14), 1.38, 0.18); c.castShadow = true;
    group.add(c); curtains.push(c);
  }
  return { group, sky, litMat, curtains };
}

const DOORS = [
  { corridor: 'water', wall: '-z', at: 1.75 },
  { corridor: 'floor', wall: '-z', at: -2.15, low: true },
  { corridor: 'toilet', wall: '+x', at: -0.55 },
  { corridor: 'sofa', wall: '+x', at: 0.6 },
  { corridor: 'chair', wall: '-x', at: 1.5 },
];

function label(text) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 96;
  const g = c.getContext('2d');
  g.font = '600 44px "Avenir Next", system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillStyle = '#f2ead8'; g.shadowColor = '#000'; g.shadowBlur = 12;
  g.fillText(text.toUpperCase().split('').join(String.fromCharCode(8202)), 256, 50);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthWrite: false, opacity: 0.9 }));
  sp.scale.set(0.72, 0.135, 1);
  return sp;
}

// Sculpted leafy potted plant for the living room (replaces flat single icosahedron!).
function makePottedPlant(parent, x, z) {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  const pot = new THREE.Mesh(
    new THREE.CylinderGeometry(0.18, 0.13, 0.36, 20),
    mat('#9b654f', 0.78)
  );
  pot.position.y = 0.18; pot.castShadow = true; pot.receiveShadow = true; g.add(pot);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.018, 8, 20), mat('#a9725a', 0.72));
  rim.rotation.x = Math.PI / 2; rim.position.y = 0.36; g.add(rim);
  const soil = new THREE.Mesh(new THREE.CircleGeometry(0.165, 16), mat('#241a15', 0.96));
  soil.rotation.x = -Math.PI / 2; soil.position.y = 0.35; g.add(soil);

  const leafMat = mat('#2c4b3c', 0.72, { side: THREE.DoubleSide });
  const stemMat = mat('#223a2d', 0.82);
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2 + (i % 2) * 0.25;
    const h = 0.32 + (i % 3) * 0.14;
    const reach = 0.16 + (i % 3) * 0.08;
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.34, 0),
      new THREE.Vector3(Math.cos(a) * reach * 0.45, 0.34 + h * 0.7, Math.sin(a) * reach * 0.45),
      new THREE.Vector3(Math.cos(a) * reach, 0.34 + h, Math.sin(a) * reach),
    ]);
    const stem = new THREE.Mesh(new THREE.TubeGeometry(curve, 8, 0.009, 6, false), stemMat);
    g.add(stem);
    const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.13, 10, 8), leafMat);
    leaf.scale.set(1.25, 0.14, 0.85);
    leaf.position.set(Math.cos(a) * (reach + 0.05), 0.34 + h, Math.sin(a) * (reach + 0.05));
    leaf.rotation.set(0.35, -a, 0.18);
    leaf.castShadow = true;
    g.add(leaf);
  }
  parent.add(g);
}

export function createHome(scene, corridors) {
  const root = new THREE.Group(); scene.add(root);

  // Shared procedural PBR material palette (0 KB external textures!)
  const wallTex = createPlasterTextures('#293150', 2, 1, 101);
  const lWallTex = createPlasterTextures('#302d48', 2, 1, 202);
  const floorTex = createWoodTextures('#3d2e2a', '#211715', 3.2, 3.2, 10, 303);
  const furnWoodTex = createWoodTextures('#4f3a31', '#2c1e19', 1.4, 1.4, 3, 404);
  const sheetTex = createLinenTextures('#dde1f0', '#c4cae0', 4, 5, 505);
  const rugTex = createLinenTextures('#444970', '#313659', 5, 4, 606);
  const sofaTex = createLinenTextures('#556184', '#404b6b', 4, 3, 707);

  const wall = mat('#ffffff', 0.94, { map: wallTex.map, bumpMap: wallTex.bumpMap, bumpScale: 0.004 });
  const floor = mat('#ffffff', 0.64, { map: floorTex.map, bumpMap: floorTex.bumpMap, bumpScale: 0.005 });
  const wood = mat('#ffffff', 0.66, { map: furnWoodTex.map, bumpMap: furnWoodTex.bumpMap, bumpScale: 0.004 });
  const trim = mat('#1d2136', 0.72);
  const brass = mat('#c8ae74', 0.32, { metalness: 0.78 });
  const sheets = mat('#ffffff', 0.93, { map: sheetTex.map, bumpMap: sheetTex.bumpMap, bumpScale: 0.003 });
  const windows = [];

  // ---------- Bedroom ----------
  const bedroom = new THREE.Group(); root.add(bedroom);
  box(bedroom, 5.4, 0.1, 4.8, floor, 0, -0.05, 0, { cast: false });
  box(bedroom, 5.4, 2.8, 0.12, wall, 0, 1.4, -2.4);
  const nearWall = box(bedroom, 5.4, 2.8, 0.12, wall, 0, 1.4, 2.4);
  box(bedroom, 0.12, 2.8, 4.8, wall, 2.7, 1.4, 0);
  // Crisp architectural baseboards along walls
  box(bedroom, 5.36, 0.1, 0.03, trim, 0, 0.05, -2.33, { cast: false });
  box(bedroom, 0.03, 0.1, 4.76, trim, 2.63, 0.05, 0, { cast: false });
  box(bedroom, 0.03, 0.1, 4.76, trim, -2.63, 0.05, 0, { cast: false });

  const win = windowView(bedroom, wall, { w: 1.7, h: 1.45, sill: 0.95, wallLen: 4.8, thickness: 0.12, seed: 7 });
  win.group.position.set(-2.7, 0, -0.3); win.group.rotation.y = Math.PI / 2;
  windows.push(win);
  const art = bedroomArt(bedroom, win.group); let dreamLevel = 0;

  // Woven bedroom rug + soft nocturnal floating dust motes
  box(bedroom, 2.6, 0.018, 1.85, mat('#ffffff', 0.96, { map: rugTex.map, bumpMap: rugTex.bumpMap, bumpScale: 0.005 }), 0.3, 0.009, 0.72, { cast: false });
  const bedroomDust = createRoomDust(90);
  bedroom.add(bedroomDust.points);

  // Bed frame with slatted wooden headboard + mattress + pillows
  box(bedroom, 1.66, 0.3, 2.16, wood, 0, 0.19, -1.05);
  // Slatted headboard posts & rails
  box(bedroom, 1.66, 0.11, 0.08, wood, 0, 1.09, -2.13);
  for (const sx of [-0.79, 0.79]) box(bedroom, 0.08, 1.12, 0.08, wood, sx, 0.56, -2.13);
  for (let i = 0; i < 7; i++) {
    box(bedroom, 0.14, 0.72, 0.035, wood, -0.6 + i * 0.2, 0.7, -2.13);
  }
  rounded(bedroom, 1.56, 0.24, 2.02, 0.07, sheets, 0, 0.48, -1.04);
  const duvet = rounded(bedroom, 1.6, 0.14, 0.62, 0.06, mat('#7d8db5', 0.95, { bumpMap: sheetTex.bumpMap, bumpScale: 0.004 }), 0, 0.61, -0.36);
  duvet.rotation.z = 0.03;
  const sparePillow = makePillow('#c4c7da');
  sparePillow.position.set(-.41, .674, -1.83); sparePillow.rotation.y = .11; bedroom.add(sparePillow);
  const pillow = makePillow('#ebe3da');
  pillow.position.set(.035, .689, -1.74); pillow.rotation.y = -.045; bedroom.add(pillow);

  // Small floating shelf with quiet books/vinyl to the right of the headboard
  box(bedroom, 0.68, 0.035, 0.16, wood, 0.96, 1.54, -2.26);
  const bookCols = ['#7b4852', '#425d73', '#8c7250', '#3d4f48'];
  for (let i = 0; i < 4; i++) {
    box(bedroom, 0.045, 0.18 + (i % 2) * 0.04, 0.13, mat(bookCols[i], 0.85), 0.72 + i * 0.055, 1.65 + (i % 2) * 0.02, -2.26);
  }

  // Nightstand with drawer line, brass pull, warm fabric lamp, realistic 3AM phone, glass, and non-blown-out amber bottle
  box(bedroom, 0.52, 0.52, 0.44, wood, -1.18, 0.26, -1.86);
  box(bedroom, 0.44, 0.17, 0.02, wood, -1.18, 0.36, -1.635);
  box(bedroom, 0.09, 0.016, 0.02, brass, -1.18, 0.36, -1.615);

  const lampShade = new THREE.Mesh(
    new THREE.CylinderGeometry(0.10, 0.155, 0.21, 24, 1, true),
    mat('#f2d6ab', 0.92, { side: THREE.DoubleSide, emissive: '#e89950', emissiveIntensity: 0.34 })
  );
  lampShade.position.set(-1.3, 0.85, -1.96); bedroom.add(lampShade);
  const lampBase = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.07, 0.04, 18), brass);
  lampBase.position.set(-1.3, 0.54, -1.96); bedroom.add(lampBase);
  const lampStem = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.28, 12), trim);
  lampStem.position.set(-1.3, 0.68, -1.96); bedroom.add(lampStem);

  // Subtle glowing smartphone lockscreen (no more blown-out white rectangle!)
  const phoneTex = createPhoneScreenTexture();
  const phoneBody = box(bedroom, 0.082, 0.01, 0.162, mat('#151722', 0.35, { metalness: 0.65 }), -1.04, 0.528, -1.73);
  phoneBody.rotation.y = 0.42;
  const phoneScreen = new THREE.Mesh(
    new THREE.PlaneGeometry(0.072, 0.148),
    new THREE.MeshStandardMaterial({
      color: 0xffffff, map: phoneTex, emissive: 0x9ec0ff, emissiveMap: phoneTex, emissiveIntensity: 0.62, roughness: 0.2,
    })
  );
  phoneScreen.rotation.x = -Math.PI / 2;
  phoneScreen.position.y = 0.006;
  phoneBody.add(phoneScreen);

  const glassMat = new THREE.MeshPhysicalMaterial({ color: '#c8e2ff', roughness: 0.08, metalness: 0.05, transparent: true, opacity: 0.32, clearcoat: 0.8 });
  const emptyGlass = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.028, 0.11, 20, 1, true), glassMat);
  emptyGlass.position.set(-0.99, 0.58, -1.95); bedroom.add(emptyGlass);

  // Rich amber glass prescription bottle (zero bloom blow-out!)
  const bottle = new THREE.Group(); bottle.position.set(-1.17, 0.52, -1.70); bedroom.add(bottle);
  const amber = new THREE.MeshPhysicalMaterial({
    color: '#c46a10', roughness: 0.24, metalness: 0.05, clearcoat: 0.7,
    transparent: true, opacity: 0.9, emissive: '#3d1600', emissiveIntensity: 0.22,
  });
  const bottleBody = new THREE.Mesh(new THREE.CylinderGeometry(0.031, 0.031, 0.088, 20), amber);
  bottleBody.position.y = 0.044; bottleBody.castShadow = true; bottle.add(bottleBody);
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.026, 20), mat('#cdc8be', 0.68));
  cap.position.y = 0.10; cap.castShadow = true; bottle.add(cap);
  const sticker = new THREE.Mesh(new THREE.CylinderGeometry(0.0316, 0.0316, 0.046, 20, 1, true, -0.9, 1.8), mat('#d7d0c0', 0.9));
  sticker.position.y = 0.044; bottle.add(sticker);

  // Desk with open VALORANT gaming laptop, energy drink cans & resting headphones
  box(bedroom, 0.62, 0.05, 1.14, wood, 2.3, 0.74, 1.75);
  for (const z of [1.24, 2.26]) box(bedroom, 0.56, 0.72, 0.05, wood, 2.3, 0.36, z);

  const laptopGroup = new THREE.Group();
  laptopGroup.position.set(2.26, 0.765, 1.62);
  laptopGroup.rotation.y = -0.96; // Angled toward bedroom floor & main camera
  bedroom.add(laptopGroup);

  const laptopChassis = mat('#222631', 0.34, { metalness: 0.68 });
  const keyBedMat = mat('#11141c', 0.7, { metalness: 0.25 });
  box(laptopGroup, 0.405, 0.016, 0.265, laptopChassis, 0, 0.008, 0);
  // Subtle backlit keyboard deck + trackpad
  box(laptopGroup, 0.35, 0.003, 0.12, keyBedMat, 0, 0.017, -0.025, { cast: false });
  box(laptopGroup, 0.105, 0.002, 0.062, mat('#2c3240', 0.45, { metalness: 0.5 }), 0, 0.017, 0.075, { cast: false });

  // Authentic NA VALORANT client Home / Main Menu screenshot (uncropped 16:9)
  const valTex = new THREE.TextureLoader().load(valorantScreenUrl);
  valTex.colorSpace = THREE.SRGBColorSpace;
  valTex.anisotropy = 4;

  // Hinged open laptop lid (106 deg open, 16:9 gaming laptop display)
  const lidPivot = new THREE.Group();
  lidPivot.position.set(0, 0.016, -0.128);
  lidPivot.rotation.x = -0.26;
  laptopGroup.add(lidPivot);
  box(lidPivot, 0.405, 0.242, 0.012, laptopChassis, 0, 0.121, 0);
  const valScreen = new THREE.Mesh(
    new THREE.PlaneGeometry(0.384, 0.216),
    new THREE.MeshStandardMaterial({
      color: '#0d1118',
      emissive: '#ffffff', emissiveMap: valTex, emissiveIntensity: 0.78,
      roughness: 0.48, metalness: 0.04,
    })
  );
  valScreen.position.set(0, 0.121, 0.007);
  lidPivot.add(valScreen);

  const deskGlow = new THREE.PointLight('#ff5668', 0.38, 1.85, 1.9);
  deskGlow.position.set(2.14, 0.94, 1.70);
  bedroom.add(deskGlow);

  // Energy drink cans clustered beside the laptop
  function makeEnergyCan(x, z, style, { tipped = false, rotY = 0 } = {}) {
    const c = document.createElement('canvas'); c.width = 256; c.height = 256;
    const g = c.getContext('2d');
    if (style === 'lime') {
      g.fillStyle = '#14171c'; g.fillRect(0, 0, 256, 256);
      g.fillStyle = '#7cf038';
      g.fillRect(0, 14, 256, 16); g.fillRect(0, 224, 256, 14);
      // Iconic three-slash neon green energy graphic
      for (const sx of [92, 122, 152]) {
        g.beginPath(); g.moveTo(sx, 54); g.lineTo(sx + 16, 54); g.lineTo(sx + 4, 186); g.lineTo(sx - 8, 186); g.closePath(); g.fill();
      }
    } else if (style === 'cyan') {
      g.fillStyle = '#121a24'; g.fillRect(0, 0, 256, 256);
      g.fillStyle = '#38d8ff';
      g.fillRect(0, 16, 256, 16);
      g.beginPath(); g.moveTo(138, 52); g.lineTo(100, 134); g.lineTo(130, 134); g.lineTo(114, 204); g.lineTo(164, 114); g.lineTo(132, 114); g.closePath(); g.fill();
    } else {
      // Classic silver & navy/red slim energy can
      g.fillStyle = '#d0d7e2'; g.fillRect(0, 0, 128, 128); g.fillRect(128, 128, 128, 128);
      g.fillStyle = '#1c3a78'; g.fillRect(128, 0, 128, 128); g.fillRect(0, 128, 128, 128);
      g.fillStyle = '#e53946'; g.beginPath(); g.arc(128, 128, 34, 0, Math.PI * 2); g.fill();
    }
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
    const can = new THREE.Group();
    const h = 0.145, r = 0.030;
    const body = new THREE.Mesh(
      new THREE.CylinderGeometry(r, r, h, 20, 1, true),
      mat('#ffffff', 0.28, { map: tex, metalness: 0.42 })
    );
    body.position.y = h / 2; body.castShadow = true; body.receiveShadow = true; can.add(body);
    const alu = mat('#c8cfd8', 0.22, { metalness: 0.82 });
    const topRim = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.9, r, 0.012, 20), alu);
    topRim.position.y = h + 0.005; can.add(topRim);
    const tab = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.003, 0.024), alu);
    tab.position.set(0.004, h + 0.012, 0); can.add(tab);
    if (tipped) {
      can.position.set(x, 0.765 + r, z);
      can.rotation.set(0, rotY, Math.PI / 2);
    } else {
      can.position.set(x, 0.765, z);
      can.rotation.y = rotY;
    }
    bedroom.add(can);
  }
  makeEnergyCan(2.13, 1.94, 'lime', { rotY: 0.4 });
  makeEnergyCan(2.24, 2.02, 'silver', { rotY: -0.6 });
  makeEnergyCan(2.14, 1.32, 'cyan', { rotY: 1.1 });
  makeEnergyCan(2.07, 1.84, 'lime', { tipped: true, rotY: 0.75 });

  const phones = new THREE.Mesh(new THREE.TorusGeometry(0.09, 0.016, 8, 24, Math.PI), mat('#1a1c26', 0.48));
  phones.position.set(2.42, 0.85, 2.12); phones.rotation.set(0, 0.7, 0); bedroom.add(phones);

  // Doors with recessed panels & brass hardware
  const doors = {};
  for (const d of DOORS) {
    const def = corridors[d.corridor];
    const g = new THREE.Group(); bedroom.add(g);
    const [x, z, yaw] = d.wall === '-z' ? [d.at, -2.34, 0] : d.wall === '+x' ? [2.64, d.at, -Math.PI / 2] : [-2.64, d.at, Math.PI / 2];
    g.position.set(x, 0, z); g.rotation.y = yaw;
    const w = d.low ? 0.72 : 0.86, h = d.low ? 1.0 : 2.05;
    const glow = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: def.light, transparent: true, opacity: 0, depthWrite: false }));
    glow.position.set(0, h / 2, 0.005); g.add(glow);
    box(g, w + 0.14, 0.075, 0.075, trim, 0, h + 0.035, 0.02);
    for (const sx of [-1, 1]) box(g, 0.075, h, 0.075, trim, sx * (w / 2 + 0.035), h / 2, 0.02);
    const pivot = new THREE.Group(); pivot.position.set(-w / 2, 0, 0.03); g.add(pivot);
    const doorMat = mat('#363e60', 0.76, { bumpMap: furnWoodTex.bumpMap, bumpScale: 0.002 });
    box(pivot, w, h, 0.045, doorMat, w / 2, h / 2, 0);
    // Subtle recessed door molding panels
    if (!d.low) {
      box(pivot, w * 0.64, h * 0.32, 0.052, mat('#2c3352', 0.8), w / 2, h * 0.7, 0);
      box(pivot, w * 0.64, h * 0.30, 0.052, mat('#2c3352', 0.8), w / 2, h * 0.28, 0);
    }
    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.03, 14, 10), brass);
    knob.position.set(w - 0.09, h * 0.48, 0.042); pivot.add(knob);
    const leak = new THREE.Mesh(new THREE.PlaneGeometry(w, 0.42), new THREE.MeshBasicMaterial({ color: def.light, transparent: true, opacity: 0.3, blending: THREE.AdditiveBlending, depthWrite: false }));
    leak.rotation.x = -Math.PI / 2; leak.position.set(0, 0.012, 0.22); g.add(leak);
    const sign = label(def.room); sign.position.set(0, h + 0.22, 0.45); g.add(sign);
    const spill = new THREE.PointLight(def.light, 0, 5, 1.5); spill.position.set(0, h * 0.6, 0.7); g.add(spill);
    g.updateMatrixWorld(true);
    doors[d.corridor] = {
      id: d.corridor, room: def.room,
      stand: g.localToWorld(new THREE.Vector3(0, 0, 0.7)), face: yaw + Math.PI,
      look: g.localToWorld(new THREE.Vector3(0, h * 0.5, 0)),
      cam: g.localToWorld(new THREE.Vector3(0.35, Math.min(1.75, h + 0.6), 2.3)),
      pivot, glow, spill, sign, leak, open: 0, target: 0,
    };
  }

  // Calibrated moonlight vs warm tungsten bedside contrast (no blown-out highlights!)
  const moon = new THREE.DirectionalLight('#9eb6ff', 2.05);
  moon.position.set(-7, 4.2, -0.6); moon.target.position.set(0, 0.4, -0.8);
  moon.castShadow = true; moon.shadow.mapSize.set(2048, 2048);
  Object.assign(moon.shadow.camera, { left: -4, right: 4, top: 4, bottom: -4, near: 1, far: 16 });
  moon.shadow.bias = -0.0004; moon.shadow.normalBias = 0.02;
  bedroom.add(moon, moon.target);

  const lamp = new THREE.PointLight('#ffaa5e', 1.15, 3.8, 1.75);
  lamp.position.set(-1.3, 0.88, -1.94);
  bedroom.add(lamp);
  const phoneLight = new THREE.PointLight('#8db4ff', 0.22, 1.1, 2.2);
  phoneLight.position.set(-1.02, 0.62, -1.72);
  bedroom.add(phoneLight);
  const fill = new THREE.HemisphereLight('#3b4988', '#14101c', 0.5);
  bedroom.add(fill);

  const bedsideBounce = new THREE.PointLight('#ffd8b5', 0.85, 3.4, 1.75);
  bedsideBounce.position.set(0.62, 1.85, -1.72);
  bedroom.add(bedsideBounce);

  const bedAnchor = new THREE.Group(); bedAnchor.position.set(0, 0.6, -0.95); bedroom.add(bedAnchor);
  const covers = makeDuvet(); bedAnchor.add(covers); covers.visible = false;

  // ---------- Living Room ----------
  const living = new THREE.Group(); living.position.set(40, 0, 0); root.add(living);
  const lWall = mat('#ffffff', 0.94, { map: lWallTex.map, bumpMap: lWallTex.bumpMap, bumpScale: 0.004 });
  box(living, 6, 0.1, 5, floor, 0, -0.05, 0, { cast: false });
  const lwin = windowView(living, lWall, { w: 2.2, h: 1.5, sill: 0.95, wallLen: 6, thickness: 0.12, seed: 31 });
  lwin.group.position.set(0, 0, -2.5); windows.push(lwin);
  box(living, 0.12, 2.8, 5, lWall, -3, 1.4, 0); box(living, 0.12, 2.8, 5, lWall, 3, 1.4, 0);
  box(living, 3.2, 0.02, 2.2, mat('#ffffff', 0.96, { map: rugTex.map, bumpMap: rugTex.bumpMap, bumpScale: 0.005 }), 0, 0.01, 0.2, { cast: false });

  const fabric = mat('#ffffff', 0.93, { map: sofaTex.map, bumpMap: sofaTex.bumpMap, bumpScale: 0.004 });
  const fabricLight = mat('#7280a6', 0.92, { bumpMap: sofaTex.bumpMap, bumpScale: 0.004 });
  rounded(living, 2.3, 0.36, 0.95, 0.08, fabric, 0, 0.24, -1.75);
  rounded(living, 2.3, 0.62, 0.24, 0.1, fabric, 0, 0.72, -2.15);
  rounded(living, 0.24, 0.5, 0.95, 0.1, fabric, -1.2, 0.5, -1.75);
  rounded(living, 0.24, 0.5, 0.95, 0.1, fabric, 1.2, 0.5, -1.75);
  rounded(living, 0.95, 0.12, 0.8, 0.06, fabricLight, -0.5, 0.47, -1.7);
  rounded(living, 0.95, 0.12, 0.8, 0.06, fabricLight, 0.5, 0.47, -1.7);
  const throwPillow = rounded(living, 0.4, 0.36, 0.14, 0.06, mat('#c98b7a', 0.94, { bumpMap: sheetTex.bumpMap, bumpScale: 0.004 }), -0.85, 0.7, -1.95);
  throwPillow.rotation.z = 0.3;
  box(living, 1.1, 0.06, 0.6, wood, 0.1, 0.42, -0.2);
  box(living, 0.9, 0.36, 0.4, mat('#2a2230', 0.8), 0.1, 0.2, -0.2);

  const chair = new THREE.Group(); chair.position.set(2.1, 0, 0.6); chair.rotation.y = -0.8; living.add(chair);
  box(chair, 0.55, 0.06, 0.55, wood, 0, 0.46, 0);
  box(chair, 0.55, 0.6, 0.06, wood, 0, 0.78, -0.25);
  for (const [x, z] of [[-0.24, -0.24], [0.24, -0.24], [-0.24, 0.24], [0.24, 0.24]]) box(chair, 0.05, 0.46, 0.05, wood, x, 0.23, z);

  const floorLamp = new THREE.PointLight('#ffa860', 1.35, 5, 1.6); floorLamp.position.set(-2.3, 1.6, -1.6); living.add(floorLamp);
  box(living, 0.03, 1.6, 0.03, trim, -2.3, 0.8, -1.6);
  const shade = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.28, 22, 1, true), mat('#f4d2a4', 0.9, { side: THREE.DoubleSide, emissive: '#e6964c', emissiveIntensity: 0.38 }));
  shade.position.set(-2.3, 1.68, -1.6); living.add(shade);
  makePottedPlant(living, 2.4, -2.0);

  const lMoon = new THREE.DirectionalLight('#a9bcff', 1.7);
  lMoon.position.set(1.5, 4, -8); lMoon.target.position.set(0, 0.3, -1); lMoon.castShadow = true; lMoon.shadow.mapSize.set(1024, 1024);
  Object.assign(lMoon.shadow.camera, { left: -4, right: 4, top: 4, bottom: -4, near: 1, far: 16 });
  living.add(lMoon, lMoon.target);
  const lFill = new THREE.HemisphereLight('#3d3d70', '#150f16', 0.48); living.add(lFill);

  const sofaAnchor = new THREE.Group(); sofaAnchor.position.set(0, 0.53, -1.7); sofaAnchor.rotation.y = Math.PI / 2; living.add(sofaAnchor);
  const chairAnchor = new THREE.Group(); chairAnchor.position.set(0, 0.49, 0); chair.add(chairAnchor);
  const floorAnchor = new THREE.Group(); floorAnchor.position.set(-0.3, 0.03, 0.85); floorAnchor.rotation.y = Math.PI / 2; living.add(floorAnchor);
  const floorMoon = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 1.1), new THREE.MeshBasicMaterial({ color: '#cfe4ff', transparent: true, opacity: 0.11, blending: THREE.AdditiveBlending, depthWrite: false }));
  floorMoon.rotation.x = -Math.PI / 2; floorMoon.position.set(-0.3, 0.025, 0.85); living.add(floorMoon);

  const moonCol = new THREE.Color('#9eb6ff'), dawnCol = new THREE.Color('#ffc9a0');
  const fillNight = new THREE.Color('#3b4988'), fillDawn = new THREE.Color('#e8c4b0');

  return {
    root,
    anchors: { bed: bedAnchor, sofa: sofaAnchor, chair: chairAnchor, floor: floorAnchor },
    doors, nearWall, pillMat: amber,
    room: {
      bounds: { x: [-2.35, 2.35], z: [-2.0, 2.1] },
      solid: [{ x: [-0.85, 0.85], z: [-2.3, 0.05] }, { x: [-1.47, -0.89], z: [-2.3, -1.6] }, { x: [1.98, 2.7], z: [1.15, 2.4] }],
      bed: { x: [-0.85, 0.85], z: [-2.3, 0.05] },
      pill: new THREE.Vector3(-1.2, 0, -1.25),
      start: new THREE.Vector3(1.2, 0, 1.1),
      wake: new THREE.Vector3(1.15, 0, -0.7),
    },
    shots: {
      wide: { pos: new THREE.Vector3(2.2, 1.95, 1.9), look: new THREE.Vector3(-0.4, 0.7, -1.1), fov: 46 },
      bed: { pos: new THREE.Vector3(1.43, 1.83, -1.72), look: new THREE.Vector3(-.05, .79, -1.36), fov: 49 },
      bedPanel: { pos: new THREE.Vector3(2.2, 4.0, 1.6), look: new THREE.Vector3(0, 0.55, -0.95), fov: 50 },
      sofa: { pos: new THREE.Vector3(40.9, 1.0, -0.15), look: new THREE.Vector3(39.6, 0.95, -1.75), fov: 46 },
      sofaWide: { pos: new THREE.Vector3(42.2, 1.9, 1.9), look: new THREE.Vector3(39.8, 0.6, -1.4), fov: 46 },
      sofaPanel: { pos: new THREE.Vector3(41.9, 3.7, 1.1), look: new THREE.Vector3(40, 0.5, -1.65), fov: 50 },
      chair: { pos: new THREE.Vector3(40.3, 1.65, 2.45), look: new THREE.Vector3(42.05, 0.95, 0.65), fov: 46 },
      chairPanel: { pos: new THREE.Vector3(38.95, 1.7, -1.9), look: new THREE.Vector3(42.1, 0.2, 0.6), fov: 50 },
      floor: { pos: new THREE.Vector3(41.4, 1.15, 2.1), look: new THREE.Vector3(39.9, 0.2, 0.85), fov: 46 },
      floorPanel: { pos: new THREE.Vector3(41.6, 3.4, 2.4), look: new THREE.Vector3(39.75, 0.1, 0.85), fov: 50 },
    },
    coverBed(active, t) {
      covers.visible = active; duvet.visible = !active;
      if (active) covers.position.y = .0025 * Math.sin(t * 1.38);
    },
    setDream(level) { dreamLevel = level; },
    openDoor(id) { doors[id].target = 1; },
    closeDoors() { for (const d of Object.values(doors)) { d.target = 0; d.open = 0; } },
    setDawn(p) {
      for (const w of windows) { w.sky.uniforms.dawn.value = p; w.litMat.opacity = 1 - p; }
      moon.color.copy(moonCol).lerp(dawnCol, p); moon.intensity = 2.05 + p * 3.0;
      lMoon.color.copy(moonCol).lerp(dawnCol, p); lMoon.intensity = 1.7 + p * 3.0;
      fill.color.copy(fillNight).lerp(fillDawn, p); fill.intensity = 0.5 + p * 1.7;
      lFill.color.copy(fillNight).lerp(fillDawn, p); lFill.intensity = 0.48 + p * 1.7;
      phoneScreen.material.emissiveIntensity = 0.62 * (1 - p * 0.5);
      valScreen.material.emissiveIntensity = 0.76 * (1 - p * 0.35);
      deskGlow.intensity = 0.42 * (1 - p * 0.6);
    },
    update(dt, t) {
      art.update(dreamLevel, t);
      bedroomDust.update(t);
      emptyGlass.position.y = .58 + (dreamLevel >= 2 ? .19 + .065 * Math.sin(t * 1.3) : 0);
      lampShade.rotation.z = dreamLevel >= 3 ? .31 : 0;
      duvet.position.y = .61 + (dreamLevel >= 4 ? .32 + .10 * Math.sin(t * .65) : 0);
      for (const w of windows) { w.sky.uniforms.time.value = t; w.curtains.forEach((c, i) => { c.rotation.y = Math.sin(t * 0.6 + i) * 0.04; }); }
      for (const d of Object.values(doors)) {
        d.open += (d.target - d.open) * (1 - Math.exp(-2.6 * dt));
        d.pivot.rotation.y = -d.open * 1.5;
        d.leak.material.opacity = dreamLevel ? .32 + .09 * Math.sin(t * 1.5) : .015;
        d.glow.material.opacity = d.open * 0.9; d.spill.intensity = d.open * 14;
      }
      lamp.intensity = 1.15 + Math.sin(t * 0.7) * 0.04;
      phoneLight.intensity = 0.22 * (0.88 + 0.12 * Math.sin(t * 0.4));
    },
  };
}
