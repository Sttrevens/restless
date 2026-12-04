import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { ceilingAt, swayAt, SWING } from '../play/obstacles.js';
import { createWoodTextures, createPlasterTextures } from './materials.js';

// Fantasy corridors. Local frame: x is sideways, z runs from 0 (start) to
// length (destination). Every corridor exposes the same interface so one
// movement rule can drive them all.

const mat = (color, roughness = 0.8, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness, ...extra });
const rand = (() => { let s = 12345; return () => ((s = (s * 16807) % 2147483647) / 2147483647); })();

function tileTexture(base, line, size = 256, cells = 4) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  const g = c.getContext('2d');
  g.fillStyle = base; g.fillRect(0, 0, size, size);
  g.strokeStyle = line; g.lineWidth = 3;
  for (let i = 0; i <= cells; i++) { const p = (i / cells) * size; g.beginPath(); g.moveTo(p, 0); g.lineTo(p, size); g.moveTo(0, p); g.lineTo(size, p); g.stroke(); }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}

function rugTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#5a2f3a'; g.fillRect(0, 0, 256, 256);
  g.strokeStyle = '#a86a5a'; g.lineWidth = 6;
  for (let i = 0; i < 4; i++) { g.strokeRect(14 + i * 26, 14 + i * 26, 228 - i * 52, 228 - i * 52); }
  g.fillStyle = '#d9a46a';
  for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; g.beginPath(); g.arc(128 + Math.cos(a) * 40, 128 + Math.sin(a) * 40, 8, 0, Math.PI * 2); g.fill(); }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

const flowMaterial = (color) => new THREE.ShaderMaterial({
  uniforms: { time: { value: 0 }, dir: { value: 1 }, strength: { value: 1 }, color: { value: new THREE.Color(color) } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
  fragmentShader: `varying vec2 vUv; uniform float time; uniform float dir; uniform float strength; uniform vec3 color;
    void main(){
      float edge = smoothstep(0., .12, vUv.y) * smoothstep(1., .88, vUv.y);
      float x = vUv.x * 9. - time * 1.6 * dir;
      float chev = fract(x + abs(vUv.y - .5) * 1.6 * dir);
      float band = smoothstep(.0, .12, chev) * smoothstep(.35, .18, chev);
      gl_FragColor = vec4(color * (band * .9 + .12), (band * .55 + .1) * edge * strength);
    }`,
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
});

const causticMaterial = () => new THREE.ShaderMaterial({
  uniforms: { time: { value: 0 } },
  vertexShader: 'varying vec2 vP; void main(){ vP = (modelMatrix * vec4(position,1.)).xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
  fragmentShader: `varying vec2 vP; uniform float time;
    float c(vec2 p){ float v = 0.; for(int i=0;i<3;i++){ p = p * 1.6 + vec2(sin(p.y + time * .7), cos(p.x - time * .6)); v += abs(sin(p.x) * sin(p.y)); } return v / 3.; }
    void main(){ float v = pow(1. - c(vP * .9), 6.); gl_FragColor = vec4(vec3(.55,.9,1.) * v * .8, v * .7); }`,
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
});

function glassOfWater() {
  const g = new THREE.Group();
  const glass = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.065, 0.22, 24, 1, true), new THREE.MeshStandardMaterial({ color: '#d8f0ff', roughness: 0.05, transparent: true, opacity: 0.35, side: THREE.DoubleSide }));
  glass.position.y = 0.11; g.add(glass);
  const water = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.06, 0.16, 24), new THREE.MeshStandardMaterial({ color: '#7fd4ff', emissive: '#3fb6ff', emissiveIntensity: 0.9, transparent: true, opacity: 0.7 }));
  water.position.y = 0.085; g.add(water);
  return g;
}

// One sculpted slatted dining chair as a single geometry so towering stacks instance cleanly.
let chairGeo = null;
function chairGeometry() {
  if (chairGeo) return chairGeo;
  const parts = [];
  const p = (w, h, d, x, y, z) => { const g = new THREE.BoxGeometry(w, h, d); g.translate(x, y, z); parts.push(g); };
  // Seat & under-frame apron
  p(0.50, 0.045, 0.48, 0, 0.46, 0);
  p(0.44, 0.04, 0.03, 0, 0.42, 0.20);
  p(0.44, 0.04, 0.03, 0, 0.42, -0.20);
  // Four legs + side stretchers
  for (const [x, z] of [[-0.21, -0.21], [0.21, -0.21], [-0.21, 0.21], [0.21, 0.21]]) p(0.038, 0.45, 0.038, x, 0.225, z);
  for (const x of [-0.21, 0.21]) p(0.025, 0.025, 0.40, x, 0.16, 0);
  // Backrest stiles, curved top rail & 3 vertical slats
  for (const x of [-0.21, 0.21]) p(0.038, 0.56, 0.038, x, 0.74, -0.21);
  p(0.48, 0.075, 0.042, 0, 0.99, -0.21);
  for (const x of [-0.11, 0, 0.11]) p(0.038, 0.44, 0.022, x, 0.73, -0.21);
  return (chairGeo = mergeGeometries(parts));
}

function aquarium(def) {
  const group = new THREE.Group();
  const { length: L, width: W } = def;
  const R = W / 2 + 0.35;
  const updates = [];

  const floorTex = tileTexture('#21414f', '#3d6f80'); floorTex.repeat.set(W / 1.2, L / 1.2);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(W + 0.7, L + 6), mat('#ffffff', 0.18, { map: floorTex, metalness: 0.25 }));
  floor.rotation.x = -Math.PI / 2; floor.position.set(0, 0, L / 2); floor.receiveShadow = true; group.add(floor);
  const caustics = causticMaterial();
  const cplane = new THREE.Mesh(new THREE.PlaneGeometry(W + 0.7, L + 6), caustics);
  cplane.rotation.x = -Math.PI / 2; cplane.position.set(0, 0.01, L / 2); group.add(cplane);
  updates.push((dt, t) => { caustics.uniforms.time.value = t; });

  for (const s of [-1, 1]) {
    const strip = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.03, L + 6), new THREE.MeshBasicMaterial({ color: '#8ff4ff' }));
    strip.position.set(s * (W / 2 - 0.05), 0.02, L / 2); group.add(strip);
  }

  const glass = new THREE.Mesh(new THREE.CylinderGeometry(R, R, L + 6, 64, 1, true, Math.PI / 2, Math.PI),
    new THREE.MeshStandardMaterial({ color: '#9fe3ff', roughness: 0.05, transparent: true, opacity: 0.08, side: THREE.DoubleSide, depthWrite: false }));
  glass.rotation.x = Math.PI / 2; glass.position.set(0, 0, L / 2); group.add(glass);
  const ribMat = mat('#9fb8c4', 0.35, { metalness: 0.8, emissive: '#3aa0c0', emissiveIntensity: 0.25 });
  for (let z = -2; z < L + 3; z += 4) {
    const rib = new THREE.Mesh(new THREE.TorusGeometry(R, 0.045, 6, 40, Math.PI), ribMat);
    rib.position.z = z; group.add(rib);
  }

  // Seabed and life outside the glass.
  const bed = new THREE.Mesh(new THREE.PlaneGeometry(60, L + 60, 30, 60), mat('#123444', 1));
  const bp = bed.geometry.attributes.position;
  for (let i = 0; i < bp.count; i++) bp.setZ(i, Math.abs(bp.getX(i)) < R + 0.4 ? -0.6 : -0.6 + Math.sin(bp.getX(i) * 0.4) * 0.6 + Math.cos(bp.getY(i) * 0.3) * 0.5 + rand() * 0.3);
  bed.geometry.computeVertexNormals();
  bed.rotation.x = -Math.PI / 2; bed.position.set(0, -0.1, L / 2); group.add(bed);
  const rockMat = mat('#2b4a55', 0.95, { flatShading: true });
  const coralCols = ['#ff7f7a', '#ffb36b', '#d06ad8', '#5fd9c2'];
  for (let i = 0; i < 70; i++) {
    const s = rand() < 0.5 ? -1 : 1, x = s * (R + 0.8 + rand() * 9), z = -8 + rand() * (L + 16);
    const rock = new THREE.Mesh(new THREE.IcosahedronGeometry(0.4 + rand() * 1.4, 0), rockMat);
    rock.position.set(x, -0.3, z); rock.rotation.set(rand() * 3, rand() * 3, rand() * 3); rock.scale.y = 0.6; group.add(rock);
    if (rand() < 0.6) {
      const coral = new THREE.Mesh(new THREE.ConeGeometry(0.12 + rand() * 0.2, 0.5 + rand() * 1.2, 6), mat(coralCols[i % 4], 0.7, { emissive: coralCols[i % 4], emissiveIntensity: 0.35 }));
      coral.position.set(x + (rand() - 0.5), 0.2, z + (rand() - 0.5)); group.add(coral);
    }
  }
  const weedGeo = new THREE.BoxGeometry(0.06, 1.8, 0.02); weedGeo.translate(0, 0.9, 0);
  const weeds = new THREE.InstancedMesh(weedGeo, mat('#2f8f6a', 0.9, { emissive: '#0d3b2c' }), 90);
  const weedData = [];
  for (let i = 0; i < 90; i++) { const s = rand() < 0.5 ? -1 : 1; weedData.push({ x: s * (R + 0.4 + rand() * 4), z: -6 + rand() * (L + 12), h: 0.6 + rand() * 1.2, p: rand() * 6 }); }
  group.add(weeds);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), sc = new THREE.Vector3(), ps = new THREE.Vector3();
  updates.push((dt, t) => {
    weedData.forEach((w, i) => { e.set(Math.sin(t * 0.8 + w.p) * 0.18, 0, Math.cos(t * 0.6 + w.p) * 0.12); q.setFromEuler(e); m4.compose(ps.set(w.x, -0.3, w.z), q, sc.set(1, w.h, 1)); weeds.setMatrixAt(i, m4); });
    weeds.instanceMatrix.needsUpdate = true;
  });

  // Schools of fish circling the tunnel.
  const fishGeo = new THREE.ConeGeometry(0.06, 0.26, 5); fishGeo.rotateX(Math.PI / 2);
  const FISH = 160;
  const fish = new THREE.InstancedMesh(fishGeo, new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.4, metalness: 0.3 }), FISH);
  const fishData = [];
  const fishCols = ['#ffd27a', '#8fe8ff', '#ff9e7a', '#c9b8ff'];
  for (let i = 0; i < FISH; i++) {
    const school = i % 8;
    fishData.push({ school, r: R + 1.2 + (school % 3) * 1.4 + rand() * 0.6, a: rand() * 6.28, z: (school / 8) * L + rand() * 6, speed: (0.25 + rand() * 0.1) * (school % 2 ? 1 : -1), y: rand() * 0.6 });
    fish.setColorAt(i, new THREE.Color(fishCols[school % 4]));
  }
  group.add(fish);
  updates.push((dt, t) => {
    fishData.forEach((f, i) => {
      f.a += f.speed * dt;
      const x = Math.cos(f.a) * f.r, y = 1 + Math.sin(f.a) * f.r * 0.5 + f.y + Math.sin(t * 2 + i) * 0.05;
      const z = f.z + Math.sin(f.a * 2) * 1.5;
      e.set(0, 0, 0); q.setFromEuler(e.set(0, f.a + (f.speed > 0 ? 0 : Math.PI), 0));
      m4.compose(ps.set(x, Math.max(-0.1, y), z), q, sc.set(1, 1, 1)); fish.setMatrixAt(i, m4);
    });
    fish.instanceMatrix.needsUpdate = true;
  });

  // A sculpted organic whale drifting gracefully overhead with swept flukes & fins.
  const whale = new THREE.Group();
  const wMat = mat('#1a3d58', 0.58, { emissive: '#0a2033', emissiveIntensity: 0.6 });
  const wBelly = mat('#325b78', 0.65);
  const wBody = new THREE.Mesh(new THREE.SphereGeometry(1, 28, 18), wMat); wBody.scale.set(1.25, 1.05, 4.6); whale.add(wBody);
  const belly = new THREE.Mesh(new THREE.SphereGeometry(0.95, 20, 14), wBelly); belly.scale.set(1.02, 0.55, 3.6); belly.position.set(0, -0.45, 0.6); whale.add(belly);
  const peduncle = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.68, 2.8, 16), wMat); peduncle.rotation.x = Math.PI / 2; peduncle.position.z = -4.2; whale.add(peduncle);
  const tail = new THREE.Group(); tail.position.z = -5.5; whale.add(tail);
  for (const s of [-1, 1]) {
    const fluke = new THREE.Mesh(new THREE.SphereGeometry(1, 14, 10), wMat);
    fluke.scale.set(1.45, 0.09, 0.58); fluke.position.set(s * 1.15, 0, -0.22); fluke.rotation.y = s * -0.35; tail.add(fluke);
    const fin = new THREE.Mesh(new THREE.SphereGeometry(1, 14, 10), wMat);
    fin.scale.set(1.35, 0.08, 0.46); fin.position.set(s * 1.55, -0.45, 1.15); fin.rotation.set(0.15, s * 0.45, s * -0.38); whale.add(fin);
  }
  whale.position.set(5, 7.5, L * 0.2); group.add(whale);
  updates.push((dt, t) => { whale.position.z = ((t * 1.1) % (L + 30)) - 10; whale.position.y = 7 + Math.sin(t * 0.3) * 0.6; tail.rotation.x = Math.sin(t * 1.35) * 0.28; whale.rotation.z = Math.sin(t * 0.45) * 0.06; });

  // Light shafts and drifting particles.
  const rayMat = new THREE.ShaderMaterial({
    uniforms: { time: { value: 0 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
    fragmentShader: 'varying vec2 vUv; uniform float time; void main(){ float a = smoothstep(0.,.5,vUv.x)*smoothstep(1.,.5,vUv.x)*vUv.y; gl_FragColor = vec4(vec3(.6,.95,1.), a*(.12+.05*sin(time+vUv.x*6.))); }',
  });
  for (let i = 0; i < 9; i++) {
    const ray = new THREE.Mesh(new THREE.PlaneGeometry(1.6 + rand() * 2, 14), rayMat);
    ray.position.set((rand() - 0.5) * 10, 5, i * (L / 8)); ray.rotation.set(0, rand() * 3, 0.3 * (rand() - 0.5)); group.add(ray);
  }
  updates.push((dt, t) => { rayMat.uniforms.time.value = t; });
  const snowGeo = new THREE.BufferGeometry(); const N = 600; const sp = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) sp.set([(rand() - 0.5) * 16, rand() * 8, rand() * (L + 10) - 5], i * 3);
  snowGeo.setAttribute('position', new THREE.BufferAttribute(sp, 3));
  const snow = new THREE.Points(snowGeo, new THREE.PointsMaterial({ color: '#bff3ff', size: 0.035, transparent: true, opacity: 0.6, depthWrite: false }));
  group.add(snow);
  updates.push((dt, t) => { snow.position.y = Math.sin(t * 0.2) * 0.2; snow.rotation.z = Math.sin(t * 0.05) * 0.02; });

  // Currents: a glowing band and streaks that show which way you'll be pushed.
  const zoneMats = [];
  const streaks = [];
  for (const z of def.current) {
    const m = flowMaterial('#a6f6ff'); m.uniforms.dir.value = z.push; zoneMats.push(m);
    const band = new THREE.Mesh(new THREE.PlaneGeometry(W, z.to - z.from), m);
    band.rotation.x = -Math.PI / 2; band.position.set(0, 0.02, (z.from + z.to) / 2); group.add(band);
    for (let i = 0; i < 26; i++) streaks.push({ zone: z, x: (rand() - 0.5) * W, y: 0.2 + rand() * 1.9, z: z.from + rand() * (z.to - z.from), v: 2.2 + rand() * 1.8 });
  }
  const streakGeo = new THREE.BufferGeometry();
  const streakPos = new Float32Array(streaks.length * 6);
  streakGeo.setAttribute('position', new THREE.BufferAttribute(streakPos, 3));
  const streakLines = new THREE.LineSegments(streakGeo, new THREE.LineBasicMaterial({ color: '#c9fbff', transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false }));
  streakLines.frustumCulled = false; group.add(streakLines);
  updates.push((dt, t) => {
    zoneMats.forEach((m) => { m.uniforms.time.value = t; });
    streaks.forEach((st, i) => {
      st.x += st.zone.push * st.v * dt;
      if (Math.abs(st.x) > W / 2 + 0.3) st.x = -st.zone.push * (W / 2 + 0.3);
      streakPos.set([st.x, st.y, st.z, st.x - st.zone.push * 0.45, st.y, st.z], i * 6);
    });
    streakGeo.attributes.position.needsUpdate = true;
  });

  // Destination: a glass of water on a pedestal under warm light.
  const endZ = L - 3;
  const ped = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.34, 1.0, 24), mat('#dfe8ee', 0.35));
  ped.position.set(0, 0.5, endZ + 0.6); ped.castShadow = true; ped.receiveShadow = true; group.add(ped);
  const gw = glassOfWater(); gw.position.set(0, 1.0, endZ + 0.6); group.add(gw);
  const arch = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 2.6), new THREE.MeshBasicMaterial({ color: '#fff3dc' }));
  arch.position.set(0, 1.3, L + 1.5); group.add(arch);

  const hemi = new THREE.HemisphereLight('#4fd0ff', '#06202c', 1.1); group.add(hemi);
  const sun = new THREE.DirectionalLight('#bff0ff', 1.6); sun.position.set(2, 10, 0); sun.target.position.set(0, 0, 4);
  sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024); Object.assign(sun.shadow.camera, { left: -6, right: 6, top: 8, bottom: -8, near: 1, far: 25 });
  group.add(sun, sun.target);
  const goal = new THREE.SpotLight('#ffd9a8', 40, 9, 0.5, 0.5, 1.4); goal.position.set(0, 4.5, endZ - 0.5); goal.target = ped; group.add(goal);

  return {
    group, glass: gw, endZ, R,
    fog: new THREE.FogExp2('#06344a', 0.05), background: new THREE.Color('#03182a'), exposure: 1.1,
    heightAt: () => 0,
    follow(player) { sun.position.set(player.x + 2, 10, player.z); sun.target.position.set(player.x, 0, player.z + 4); },
    update(dt, t) { for (const u of updates) u(dt, t); },
  };
}

function sinking(def) {
  const group = new THREE.Group();
  const { length: L, width: W } = def;
  const updates = [];
  const wave = (x, z, t) => -0.12 * Math.sin(z * 0.32 + t * 0.55) * Math.cos(x * 0.5) - 0.05 * Math.sin(z * 0.9 - t * 0.8 + x);

  const rug = rugTexture(); rug.repeat.set(2, L / 3);
  const floorGeo = new THREE.PlaneGeometry(W + 4, L + 8, 36, 180);
  floorGeo.rotateX(-Math.PI / 2); floorGeo.translate(0, 0, L / 2);
  const floor = new THREE.Mesh(floorGeo, mat('#ffffff', 0.95, { map: rug })); floor.receiveShadow = true; group.add(floor);
  const fp = floorGeo.attributes.position;
  const base = Float32Array.from(fp.array);
  updates.push((dt, t) => {
    for (let i = 0; i < fp.count; i++) {
      const x = base[i * 3], z = base[i * 3 + 2];
      const edge = Math.max(0, Math.abs(x) - W / 2) ;
      fp.setY(i, wave(x, z, t) + edge * edge * 0.25);
    }
    fp.needsUpdate = true; floorGeo.computeVertexNormals();
  });

  // Tilted walls with wallpaper, frames and sconces.
  const c = document.createElement('canvas'); c.width = 64; c.height = 256; const g = c.getContext('2d');
  g.fillStyle = '#4a3550'; g.fillRect(0, 0, 64, 256); g.fillStyle = '#5c4363'; g.fillRect(0, 0, 22, 256);
  g.fillStyle = '#c99c6b'; for (let y = 16; y < 256; y += 48) { g.beginPath(); g.arc(44, y, 4, 0, 7); g.fill(); }
  const paper = new THREE.CanvasTexture(c); paper.wrapS = paper.wrapT = THREE.RepeatWrapping; paper.repeat.set(L / 1.4, 1.4); paper.colorSpace = THREE.SRGBColorSpace;
  const frameMat = mat('#c49a5a', 0.4, { metalness: 0.6 });
  const pictureCols = ['#2b4c6b', '#6b2b3a', '#2b6b55', '#6b5a2b'];
  for (const s of [-1, 1]) {
    const wall = new THREE.Mesh(new THREE.PlaneGeometry(L + 8, 4.4), mat('#ffffff', 0.95, { map: paper, side: THREE.DoubleSide }));
    wall.position.set(s * (W / 2 + 1.3), 1.8, L / 2); wall.rotation.set(0, -s * Math.PI / 2, s * 0.12); wall.receiveShadow = true; group.add(wall);
    for (let z = 3; z < L; z += 5 + rand() * 3) {
      const f = new THREE.Group();
      const w = 0.6 + rand() * 0.6, h = 0.5 + rand() * 0.6;
      const fr = new THREE.Mesh(new THREE.BoxGeometry(w + 0.1, h + 0.1, 0.05), frameMat); f.add(fr);
      const pic = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat(pictureCols[Math.floor(rand() * 4)], 0.9)); pic.position.z = 0.03; f.add(pic);
      f.position.set(s * (W / 2 + 1.1), 1.6 + rand() * 1.2, z); f.rotation.set(0, -s * Math.PI / 2, (rand() - 0.5) * 0.7);
      group.add(f);
    }
  }

  // Furniture adrift: lamps, chairs, side tables, frames, slowly turning.
  const wood = mat('#6a4636', 0.7);
  const drifting = [];
  const makeChair = () => { const ch = new THREE.Mesh(chairGeometry(), wood); ch.castShadow = true; return ch; };
  const makeLamp = () => { const l = new THREE.Group(); const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 1.4), mat('#2a2230')); pole.position.y = 0.7; l.add(pole);
    const sh = new THREE.Mesh(new THREE.ConeGeometry(0.25, 0.3, 16, 1, true), mat('#f6d6a8', 0.9, { side: THREE.DoubleSide, emissive: '#ffa860', emissiveIntensity: 0.55 })); sh.position.y = 1.45; l.add(sh); return l; };
  // Shades glow softly; the point lights do the lighting.
  const makeTable = () => { const t = new THREE.Group(); const top = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, 0.05, 20), wood); top.position.y = 0.55; t.add(top);
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.06, 0.55), wood); leg.position.y = 0.27; t.add(leg); return t; };
  const makers = [makeChair, makeLamp, makeTable, makeChair];
  for (let i = 0; i < 26; i++) {
    const o = makers[i % 4]();
    const s = i % 2 ? 1 : -1;
    const home = new THREE.Vector3(s * (W / 2 + 0.2 + rand() * 1.0), 1.2 + rand() * 3.2, rand() * L);
    o.position.copy(home); o.rotation.set(rand() * 1.4 - 0.7, rand() * 6, rand() * 1.4 - 0.7);
    group.add(o); drifting.push({ o, home, p: rand() * 6, spin: (rand() - 0.5) * 0.2 });
  }
  updates.push((dt, t) => { drifting.forEach((d) => { d.o.position.y = d.home.y + Math.sin(t * 0.5 + d.p) * 0.25; d.o.rotation.y += d.spin * dt; d.o.rotation.z = Math.sin(t * 0.3 + d.p) * 0.4; }); });

  // Warm lamps standing along the way.
  const lights = [];
  for (let z = 6; z < L; z += 12) {
    const s = (z / 12) % 2 > 1 ? 1 : -1;
    const lamp = makeLamp(); lamp.position.set(s * (W / 2 + 0.45), 0.1, z); group.add(lamp);
    const pl = new THREE.PointLight('#ffa45c', 12, 11, 1.4); pl.position.set(s * (W / 2 - 0.3), 1.6, z); group.add(pl); lights.push(pl);
  }

  // Cushions: the one obstacle. Tufted, soft, tall enough to need a climb.
  const cushionMat = mat('#e0959a', 0.9, { emissive: '#4a1820', emissiveIntensity: 0.35 });
  const buttonMat = mat('#7a3f4a', 0.6);
  const cushions = def.climb.map((cu) => {
    const w = W + 0.6, h = cu.height, d = 1.0;
    const shape = new THREE.Shape(); const r = 0.25;
    shape.moveTo(-w / 2 + r, 0); shape.lineTo(w / 2 - r, 0); shape.quadraticCurveTo(w / 2, 0, w / 2, r); shape.lineTo(w / 2, h - r); shape.quadraticCurveTo(w / 2, h, w / 2 - r, h);
    shape.lineTo(-w / 2 + r, h); shape.quadraticCurveTo(-w / 2, h, -w / 2, h - r); shape.lineTo(-w / 2, r); shape.quadraticCurveTo(-w / 2, 0, -w / 2 + r, 0);
    const geo = new THREE.ExtrudeGeometry(shape, { depth: d - 0.3, bevelEnabled: true, bevelSize: 0.15, bevelThickness: 0.15, bevelSegments: 5, curveSegments: 8 });
    geo.translate(0, 0, -(d - 0.3) / 2);
    const m = new THREE.Mesh(geo, cushionMat); m.position.set(0, -0.1, cu.at); m.castShadow = true; m.receiveShadow = true; group.add(m);
    for (let x = -w / 2 + 0.5; x < w / 2 - 0.3; x += 0.6) for (const y of [h * 0.35, h * 0.75]) {
      const b = new THREE.Mesh(new THREE.SphereGeometry(0.04, 8, 6), buttonMat); b.position.set(x, y - 0.1, cu.at - d / 2 - 0.02); group.add(b);
    }
    return { ...cu, mesh: m };
  });

  // Destination: the sofa, lit like a stage.
  const endZ = L - 2.5;
  const fabric = mat('#5e6a8c', 0.95);
  const sofa = new THREE.Group(); sofa.position.set(0, 0, endZ + 1.4); group.add(sofa);
  const sb = (w, h, d, x, y, z) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), fabric); m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true; sofa.add(m); };
  sb(2.3, 0.45, 0.95, 0, 0.25, 0); sb(2.3, 0.65, 0.25, 0, 0.75, 0.45); sb(0.25, 0.55, 0.95, -1.15, 0.5, 0); sb(0.25, 0.55, 0.95, 1.15, 0.5, 0);
  const goal = new THREE.SpotLight('#ffcf9a', 50, 10, 0.55, 0.5, 1.4); goal.position.set(0, 5, endZ - 1); goal.target = sofa; group.add(goal);

  group.add(new THREE.HemisphereLight('#9a78b0', '#3a2018', 1.5));
  const key = new THREE.DirectionalLight('#ffd2a8', 1.6); key.position.set(-3, 9, 0); key.castShadow = true; key.shadow.mapSize.set(1024, 1024);
  Object.assign(key.shadow.camera, { left: -6, right: 6, top: 8, bottom: -8, near: 1, far: 25 }); group.add(key, key.target);
  group.rotation.z = 0.035;

  return {
    group, endZ, cushions, sofa,
    fog: new THREE.FogExp2('#2a1830', 0.045), background: new THREE.Color('#1a0f20'), exposure: 1.3, roll: 0.05,
    heightAt: (x, z, t) => wave(x, z, t),
    follow(player) { key.position.set(player.x - 3, 9, player.z); key.target.position.set(player.x, 0, player.z + 3); },
    update(dt, t) { for (const u of updates) u(dt, t); lights.forEach((l, i) => { l.intensity = 12 + Math.sin(t * 3 + i * 2) * 0.6; }); },
  };
}

function stripeTexture(a, b, w = 64) {
  const c = document.createElement('canvas'); c.width = w; c.height = 8; const g = c.getContext('2d');
  g.fillStyle = a; g.fillRect(0, 0, w, 8); g.fillStyle = b; g.fillRect(0, 0, w * 0.4, 8);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// A night hallway that backs away while you hurry. Doors swing out.
function hallway(def) {
  const group = new THREE.Group();
  const { length: L, width: W } = def, H = 2.6, far = L + 140, half = W / 2;
  const baseEnd = L - 3;
  const paper = stripeTexture('#5a4a3e', '#64533f'); paper.repeat.set(far / 0.5, 1);
  for (const s of [-1, 1]) {
    const wall = new THREE.Mesh(new THREE.PlaneGeometry(far, H), mat('#ffffff', 0.95, { map: paper }));
    wall.position.set(s * half, H / 2, far / 2 - 4); wall.rotation.y = -s * Math.PI / 2; wall.receiveShadow = true; group.add(wall);
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.12, far), mat('#3a2a22', 0.6));
    rail.position.set(s * (half - 0.03), 0.06, far / 2 - 4); group.add(rail);
  }
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(W, far), mat('#3a2c26', 0.7));
  floor.rotation.x = -Math.PI / 2; floor.position.set(0, 0, far / 2 - 4); floor.receiveShadow = true; group.add(floor);
  const runner = new THREE.Mesh(new THREE.PlaneGeometry(W * 0.55, far), mat('#7a3436', 0.95, { map: (() => { const t = stripeTexture('#7a3436', '#8a4a3c', 32); t.rotation = Math.PI / 2; t.repeat.set(far / 0.6, 1); return t; })() }));
  runner.rotation.x = -Math.PI / 2; runner.position.set(0, 0.005, far / 2 - 4); runner.receiveShadow = true; group.add(runner);
  const ceil = new THREE.Mesh(new THREE.PlaneGeometry(W, far), mat('#2a221e', 1));
  ceil.rotation.x = Math.PI / 2; ceil.position.set(0, H, far / 2 - 4); group.add(ceil);

  // Lamps every few metres: glowing shades, a handful of real lights that follow you.
  const shadeMat = mat('#ffe2b8', 0.6, { emissive: '#ffcf8a', emissiveIntensity: 1.08 });
  for (let z = 2; z < far - 6; z += 4) {
    const shade = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.26, 0.08, 20), shadeMat);
    shade.position.set(0, H - 0.05, z); group.add(shade);
  }
  const lamps = [0, 1, 2, 3].map(() => { const l = new THREE.PointLight('#ffcf8a', 9, 7, 1.5); group.add(l); return l; });

  // Closed doors all along the way; the ones that swing are listed in content.
  const hallWood = createWoodTextures('#6a4838', '#3c251c', 1, 2, 2, 610);
  const leafMat = mat('#ffffff', 0.68, { map: hallWood.map, bumpMap: hallWood.bumpMap, bumpScale: 0.004 });
  const frameMat = mat('#2a1f1c', 0.62), knobMat = mat('#c7b27a', 0.3, { metalness: 0.8 });
  const doorAt = (s, z, parent = group) => {
    const frame = new THREE.Mesh(new THREE.BoxGeometry(0.04, 2.2, 1.24), frameMat);
    frame.position.set(s * (half - 0.015), 1.1, z + SWING.leaf / 2); parent.add(frame);
  };
  for (let z = 4, i = 0; z < far - 8; z += 4.5, i++) {
    const s = i % 2 ? 1 : -1;
    if (def.swing.some((o) => o.side === s && Math.abs(o.at - z) < 2)) continue;
    doorAt(s, z);
    const leaf = new THREE.Mesh(new THREE.BoxGeometry(0.05, 2.05, SWING.leaf), leafMat);
    leaf.position.set(s * (half - 0.04), 1.025, z + SWING.leaf / 2); group.add(leaf);
  }
  const swings = def.swing.map((o) => {
    doorAt(o.side, o.at);
    const glow = new THREE.Mesh(new THREE.PlaneGeometry(SWING.leaf, 2.05), new THREE.MeshBasicMaterial({ color: '#ffd9a0', transparent: true, opacity: 0 }));
    glow.position.set(o.side * (half - 0.02), 1.025, o.at + SWING.leaf / 2); glow.rotation.y = -o.side * Math.PI / 2; group.add(glow);
    const pivot = new THREE.Group(); pivot.position.set(o.side * (half - 0.04), 0, o.at); group.add(pivot);
    const leaf = new THREE.Mesh(new THREE.BoxGeometry(0.05, 2.05, SWING.leaf), leafMat); leaf.position.set(0, 1.025, SWING.leaf / 2); leaf.castShadow = true; pivot.add(leaf);
    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.035, 10, 8), knobMat); knob.position.set(-o.side * 0.05, 1.0, SWING.leaf - 0.1); pivot.add(knob);
    const spill = new THREE.PointLight('#ffd9a0', 0, 4, 1.6); spill.position.set(o.side * (half - 0.4), 1.4, o.at + 0.6); group.add(spill);
    return { o, pivot, glow, spill };
  });
  // The bathroom door: white, frosted glass, light leaking underneath.
  const end = new THREE.Group(); group.add(end);
  const endWall = new THREE.Mesh(new THREE.PlaneGeometry(W, H), mat('#ffffff', 0.95, { map: paper }));
  endWall.position.set(0, H / 2, 0.02); endWall.rotation.y = Math.PI; end.add(endWall);
  const white = new THREE.Mesh(new THREE.BoxGeometry(0.9, 2.05, 0.06), mat('#e9e4dc', 0.5));
  white.position.set(0, 1.025, 0); end.add(white);
  const frost = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.8), new THREE.MeshBasicMaterial({ color: '#e8f6ff' }));
  frost.position.set(0, 1.45, -0.035); frost.rotation.y = Math.PI; end.add(frost);
  const under = new THREE.Mesh(new THREE.PlaneGeometry(0.86, 0.5), new THREE.MeshBasicMaterial({ color: '#e8f6ff', transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false }));
  under.rotation.x = -Math.PI / 2; under.position.set(0, 0.01, -0.28); end.add(under);
  const endLight = new THREE.PointLight('#e8f6ff', 6, 5, 1.6); endLight.position.set(0, 1.2, -0.6); end.add(endLight);

  group.add(new THREE.HemisphereLight('#6a5040', '#120c0a', 0.9));
  const out = {
    group, endZ: baseEnd,
    fog: new THREE.FogExp2('#140d0a', 0.045), background: new THREE.Color('#0a0605'), exposure: 1.25,
    heightAt: () => 0,
    // A dolly zoom while the hall stretches: the end slides away from you.
    camera: (P) => ({ x: P.x * 0.3, y: 1.95, back: 3.6, lookY: 1.1, fov: 50 + (P.run.stretching ?? 0) * 16 }),
    follow(P) { lamps.forEach((l, i) => { const z = Math.round(P.z / 4) * 4 + 2 + (i - 1) * 4; l.position.set(0, H - 0.3, z); }); },
    update(dt, t, P) {
      out.endZ = baseEnd + (P.run.stretch ?? 0);
      end.position.z = out.endZ + 0.9;
      swings.forEach((s, i) => {
        const open = P.run.swing?.[i] ?? 0;
        s.pivot.rotation.y = -s.o.side * open * Math.PI / 2;
        s.glow.material.opacity = open * 0.9; s.spill.intensity = open * 5;
      });
      endLight.intensity = 6 + Math.sin(t * 2) * 0.4;
    },
  };
  return out;
}

// Towers of stacked chairs; across the gaps, a plank that sways.
function stacks(def) {
  const group = new THREE.Group();
  const { length: L, width: W } = def, half = W / 2;
  const boards = tileTexture('#5a3f2c', '#3e2a1e', 256, 6); boards.repeat.set(W / 1.5, 1);
  const segments = [];
  let z0 = -6;
  for (const b of def.beam) { segments.push([z0, b.from]); z0 = b.to; }
  segments.push([z0, L + 6]);
  for (const [a, b] of segments) {
    const t = boards.clone(); t.repeat.set(W / 1.5, (b - a) / 1.5); t.needsUpdate = true;
    const slab = new THREE.Mesh(new THREE.BoxGeometry(W + 3, 0.4, b - a), mat('#ffffff', 0.75, { map: t }));
    slab.position.set(0, -0.2, (a + b) / 2); slab.receiveShadow = true; group.add(slab);
  }
  const stackWood = createWoodTextures('#8c5d3c', '#52321d', 1.5, 1.5, 3, 720);
  const wood = mat('#ffffff', 0.66, { map: stackWood.map, bumpMap: stackWood.bumpMap, bumpScale: 0.004 });
  const chairs = [];
  const tower = (x, z, base, count, swayOf = null) => {
    for (let i = 0; i < count; i++) chairs.push({ x, z, y: base + i * 0.5, r: (rand() - 0.5) * 0.6 + (i % 2) * Math.PI, tilt: (rand() - 0.5) * 0.12, i, swayOf });
  };
  // Walls of stacked chairs on both sides, fading into the dark.
  for (let z = -4; z < L + 6; z += 1.1) for (const s of [-1, 1]) for (let d = 0; d < 3; d++) {
    tower(s * (half + 1.0 + d * 1.2 + rand() * 0.4), z + rand() * 0.4, 0, 3 + Math.floor(rand() * (5 + d * 4)));
  }
  // Under each plank: towers rising from the deep, swaying with it.
  const planks = def.beam.map((b) => {
    for (let z = b.from + 0.6; z < b.to; z += 2.2) tower(0, z, -7.5, 15, b);
    const plank = new THREE.Mesh(new THREE.BoxGeometry(b.width, 0.1, b.to - b.from + 0.6), mat('#b98a5e', 0.6));
    plank.position.set(0, -0.05, (b.from + b.to) / 2); plank.castShadow = plank.receiveShadow = true; group.add(plank);
    const pit = new THREE.Mesh(new THREE.PlaneGeometry(W + 3, b.to - b.from), new THREE.MeshBasicMaterial({ color: '#000000' }));
    pit.rotation.x = -Math.PI / 2; pit.position.set(0, -8, (b.from + b.to) / 2); group.add(pit);
    return { b, plank };
  });
  const inst = new THREE.InstancedMesh(chairGeometry(), wood, chairs.length);
  inst.castShadow = true; inst.receiveShadow = true; group.add(inst);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), one = new THREE.Vector3(1, 1, 1), ps = new THREE.Vector3();
  const place = (t) => chairs.forEach((c, i) => {
    const lean = c.swayOf ? swayAt(c.swayOf, t) * 0.035 * (c.i / 15) : 0;
    e.set(c.tilt, c.r, c.tilt * 0.5 - lean * 3); q.setFromEuler(e);
    m4.compose(ps.set(c.x + lean * (c.y + 7.5), c.y, c.z), q, one); inst.setMatrixAt(i, m4);
  });
  place(0);

  // Destination: one ordinary chair under a warm light.
  const endZ = L - 2.5;
  const goalChair = new THREE.Mesh(chairGeometry(), mat('#c08a5a', 0.6)); goalChair.position.set(0, 0, endZ + 1.0); goalChair.rotation.y = Math.PI; goalChair.castShadow = true; group.add(goalChair);
  const goal = new THREE.SpotLight('#ffd08a', 45, 9, 0.45, 0.5, 1.4); goal.position.set(0, 5, endZ); goal.target = goalChair; group.add(goal);
  group.add(new THREE.HemisphereLight('#8a6a50', '#100806', 1.2));
  const key = new THREE.DirectionalLight('#ffd8a8', 1.8); key.position.set(2, 9, 0); key.castShadow = true; key.shadow.mapSize.set(1024, 1024);
  Object.assign(key.shadow.camera, { left: -6, right: 6, top: 8, bottom: -8, near: 1, far: 25 }); group.add(key, key.target);
  const glow = new THREE.PointLight('#ffb870', 8, 10, 1.4); group.add(glow);

  return {
    group, endZ, chair: goalChair,
    fog: new THREE.FogExp2('#1c120c', 0.05), background: new THREE.Color('#0c0705'), exposure: 1.3,
    heightAt: () => 0,
    camera: (P) => ({ x: P.x * 0.4, y: 2.7, back: 3.9, lookY: 0.6, fov: 50 }),
    follow(P) { key.position.set(P.x + 2, 9, P.z); key.target.position.set(P.x, 0, P.z + 3); glow.position.set(P.x, 2.2, P.z + 1); },
    update(dt, t) {
      place(t); inst.instanceMatrix.needsUpdate = true;
      for (const p of planks) { const s = swayAt(p.b, t); p.plank.rotation.z = -s * 0.06; p.plank.position.x = s * 0.04; }
    },
  };
}
// A room whose ceiling keeps coming down, until you crawl to the floor.
function lowroom(def) {
  const group = new THREE.Group();
  const { length: L, width: W } = def, half = W / 2;
  const boards = tileTexture('#2c3442', '#1f2632', 256, 5); boards.repeat.set(W / 1.2, (L + 8) / 1.2);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(W, L + 8), mat('#ffffff', 0.55, { map: boards, metalness: 0.1 }));
  floor.rotation.x = -Math.PI / 2; floor.position.set(0, 0, L / 2); floor.receiveShadow = true; group.add(floor);
  // Walls and ceiling follow ceilingAt(), so the picture matches the rule.
  const N = 60;
  const wallGeo = (s) => {
    const g = new THREE.PlaneGeometry(L + 8, 1, N, 1), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const z = p.getX(i) + L / 2, top = p.getY(i) > 0;
      p.setXYZ(i, s * half, top ? ceilingAt(def, z) : 0, z);
    }
    g.computeVertexNormals(); return g;
  };
  const lowPlaster = createPlasterTextures('#394561', 8, 1, 830);
  const wallMat = mat('#ffffff', 0.94, { map: lowPlaster.map, bumpMap: lowPlaster.bumpMap, bumpScale: 0.004, side: THREE.DoubleSide });
  for (const s of [-1, 1]) { const w = new THREE.Mesh(wallGeo(s), wallMat); w.receiveShadow = true; group.add(w); }
  const ceilGeo = new THREE.PlaneGeometry(W, L + 8, 1, N), cp = ceilGeo.attributes.position;
  for (let i = 0; i < cp.count; i++) { const z = -cp.getY(i) + L / 2; cp.setXYZ(i, cp.getX(i), ceilingAt(def, z), z); }
  ceilGeo.computeVertexNormals();
  const ceil = new THREE.Mesh(ceilGeo, mat('#4a5674', 1, { side: THREE.DoubleSide })); group.add(ceil);
  // Strips of moonlight through slits in the wall, dust drifting in them.
  const slitMat = new THREE.MeshBasicMaterial({ color: '#cfe4ff' });
  const pool = new THREE.MeshBasicMaterial({ color: '#cfe4ff', transparent: true, opacity: 0.22, blending: THREE.AdditiveBlending, depthWrite: false });
  for (let z = 4; z < L; z += 5) {
    const s = (z / 5) % 2 ? 1 : -1, h = Math.min(0.9, ceilingAt(def, z) * 0.35);
    const slit = new THREE.Mesh(new THREE.PlaneGeometry(0.6, h), slitMat);
    slit.position.set(s * (half - 0.01), ceilingAt(def, z) * 0.55, z); slit.rotation.y = -s * Math.PI / 2; group.add(slit);
    const patch = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 0.7), pool);
    patch.rotation.x = -Math.PI / 2; patch.position.set(s * (half - 1.0), 0.01, z); group.add(patch);
  }
  const dustGeo = new THREE.BufferGeometry(), dp = new Float32Array(400 * 3);
  for (let i = 0; i < 400; i++) { const z = rand() * L; dp.set([(rand() - 0.5) * W, rand() * ceilingAt(def, z), z], i * 3); }
  dustGeo.setAttribute('position', new THREE.BufferAttribute(dp, 3));
  const dust = new THREE.Points(dustGeo, new THREE.PointsMaterial({ color: '#e6f0ff', size: 0.025, transparent: true, opacity: 0.55, depthWrite: false }));
  group.add(dust);
  // The low beams you duck under.
  const beamMat = mat('#232a38', 0.8);
  for (const o of def.duck) {
    const top = ceilingAt(def, o.at);
    const beam = new THREE.Mesh(new THREE.BoxGeometry(W, top - o.clear, 0.35), beamMat);
    beam.position.set(0, (top + o.clear) / 2, o.at); beam.castShadow = true; group.add(beam);
    const edge = new THREE.Mesh(new THREE.BoxGeometry(W, 0.02, 0.37), new THREE.MeshBasicMaterial({ color: '#8fb4ff' }));
    edge.position.set(0, o.clear + 0.01, o.at); group.add(edge);
  }
  // Destination: a square of moonlight on bare floor, and a folded blanket.
  const endZ = L - 2.5;
  const moonPatch = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 1.6), new THREE.MeshBasicMaterial({ color: '#dce9ff', transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false }));
  moonPatch.rotation.x = -Math.PI / 2; moonPatch.position.set(0, 0.012, endZ + 0.8); group.add(moonPatch);
  const blanket = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.12, 0.45), mat('#9aa6d4', 1)); blanket.position.set(0.6, 0.06, endZ + 1.2); group.add(blanket);

  group.add(new THREE.HemisphereLight('#5a6a90', '#0a0c14', 1.1));
  const moon = new THREE.PointLight('#cfe4ff', 10, 8, 1.4); group.add(moon);
  const goal = new THREE.PointLight('#dce9ff', 8, 5, 1.5); goal.position.set(0, 0.6, endZ + 0.8); group.add(goal);
  return {
    group, endZ,
    fog: new THREE.FogExp2('#0c111c', 0.05), background: new THREE.Color('#070a12'), exposure: 1.3,
    heightAt: () => 0,
    // The camera stays under the ceiling and comes down with it.
    camera: (P) => {
      const low = Math.min(1, Math.max(0, (1.95 - ceilingAt(def, P.z)) / 0.95));
      const back = 4.2 - 1.8 * low;
      return { x: P.x * 0.5, y: Math.min(2.3, ceilingAt(def, P.z - back) - 0.25), back, lookY: 1.0 - 0.65 * low, fov: 52 };
    },
    follow(P) { moon.position.set(P.x, Math.max(0.5, ceilingAt(def, P.z) - 0.3), P.z + 1.5); },
    update(dt, t) { dust.rotation.y = Math.sin(t * 0.05) * 0.01; dust.position.y = Math.sin(t * 0.3) * 0.05; },
  };
}

const BUILDERS = { aquarium, sinking, hallway, stacks, lowroom };

export function createCorridors(scene, defs) {
  const out = {};
  let x = -200;
  for (const [id, def] of Object.entries(defs)) {
    const c = BUILDERS[def.theme](def);
    c.def = def; c.id = id;
    c.group.position.x = x; x -= 200;
    c.group.visible = false;
    scene.add(c.group);
    out[id] = c;
  }
  return out;
}
