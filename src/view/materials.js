import * as THREE from 'three';

function seeded(seed) {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(1664525, s) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')];
}

// Nocturnal PMREM IBL: cool indigo moonlight from window side + warm amber bedside glow + deep floor bounce.
export function createNocturnalEnvironment(renderer) {
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();
  const env = new THREE.Scene();
  env.background = new THREE.Color(0x060813);

  const panel = (color, intensity, w, h, pos) => {
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(w, h),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(intensity), side: THREE.DoubleSide })
    );
    m.position.set(...pos);
    m.lookAt(0, 0, 0);
    env.add(m);
  };

  panel('#9ebbff', 2.4, 9, 6, [-10, 5, -2]);   // cool moonlight window bounce
  panel('#ffba78', 2.0, 5, 4, [-5, 2.5, -9]);  // warm bedside tungsten bounce
  panel('#38467a', 1.1, 14, 14, [0, 10, 0]);   // dim nocturnal ceiling bounce
  panel('#181426', 0.7, 16, 16, [0, -8, 0]);   // dark floor fill
  panel('#7c8cc4', 0.9, 8, 5, [10, 4, 4]);     // soft cool shadow fill

  const rt = pmrem.fromScene(env, 0.05);
  pmrem.dispose();
  env.traverse(o => {
    if (o.geometry) o.geometry.dispose();
    if (o.material) o.material.dispose();
  });
  return rt;
}

// Organic wood grain (albedo + bump + roughness) for floors, bedframe, doors, desk, chairs.
export function createWoodTextures(baseHex = '#4b3831', grainHex = '#2c1f1b', rx = 2, ry = 2, planks = 6, seed = 7711) {
  const [c, g] = makeCanvas(512, 512);
  const [bc, bg] = makeCanvas(512, 512);
  const rnd = seeded(seed);

  g.fillStyle = baseHex;
  g.fillRect(0, 0, 512, 512);
  bg.fillStyle = '#808080';
  bg.fillRect(0, 0, 512, 512);

  // Subtle plank bands
  const pw = 512 / planks;
  for (let i = 0; i < planks; i++) {
    const tint = (rnd() - 0.5) * 18;
    g.fillStyle = tint > 0 ? `rgba(255,235,210,${tint / 260})` : `rgba(8,6,10,${-tint / 220})`;
    g.fillRect(i * pw, 0, pw, 512);
  }

  // Flowing wood grain streaks
  for (let i = 0; i < 420; i++) {
    const x = rnd() * 512;
    const w = 0.8 + rnd() * 2.4;
    const alpha = 0.07 + rnd() * 0.14;
    g.strokeStyle = grainHex;
    g.globalAlpha = alpha;
    g.lineWidth = w;
    g.beginPath();
    g.moveTo(x, 0);
    const bend = (rnd() - 0.5) * 14;
    g.bezierCurveTo(x + bend, 170, x - bend, 340, x + bend * 0.4, 512);
    g.stroke();

    bg.strokeStyle = rnd() > 0.5 ? '#9c9c9c' : '#5e5e5e';
    bg.globalAlpha = alpha * 1.4;
    bg.lineWidth = w;
    bg.beginPath();
    bg.moveTo(x, 0);
    bg.bezierCurveTo(x + bend, 170, x - bend, 340, x + bend * 0.4, 512);
    bg.stroke();
  }
  g.globalAlpha = 1;
  bg.globalAlpha = 1;

  // Crisp plank seams
  if (planks > 1) {
    g.strokeStyle = 'rgba(10,7,10,0.52)';
    g.lineWidth = 2;
    bg.strokeStyle = '#242424';
    bg.lineWidth = 3;
    for (let i = 0; i <= planks; i++) {
      const px = i * pw;
      g.beginPath(); g.moveTo(px, 0); g.lineTo(px, 512); g.stroke();
      bg.beginPath(); bg.moveTo(px, 0); bg.lineTo(px, 512); bg.stroke();
    }
  }

  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(rx, ry);
  map.anisotropy = 8;

  const bumpMap = new THREE.CanvasTexture(bc);
  bumpMap.wrapS = bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(rx, ry);
  bumpMap.anisotropy = 8;

  return { map, bumpMap };
}

// Fine nocturnal plaster wall texture with subtle vertical ambient occlusion.
export function createPlasterTextures(baseHex = '#2a314e', rx = 2, ry = 1, seed = 4321) {
  const [c, g] = makeCanvas(512, 512);
  const [bc, bg] = makeCanvas(512, 512);
  const rnd = seeded(seed);

  g.fillStyle = baseHex;
  g.fillRect(0, 0, 512, 512);
  bg.fillStyle = '#808080';
  bg.fillRect(0, 0, 512, 512);

  // Subtle floor & ceiling vignette gradient for grounded interior realism
  const ao = g.createLinearGradient(0, 0, 0, 512);
  ao.addColorStop(0, 'rgba(5,7,18,0.34)');
  ao.addColorStop(0.18, 'rgba(5,7,18,0)');
  ao.addColorStop(0.82, 'rgba(5,7,18,0)');
  ao.addColorStop(1, 'rgba(5,7,18,0.42)');
  g.fillStyle = ao;
  g.fillRect(0, 0, 512, 512);

  // Mineral plaster mottling
  for (let i = 0; i < 650; i++) {
    const x = rnd() * 512, y = rnd() * 512, r = 6 + rnd() * 34;
    g.fillStyle = rnd() > 0.5 ? 'rgba(205,215,255,0.018)' : 'rgba(4,6,14,0.032)';
    g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
    bg.fillStyle = rnd() > 0.5 ? 'rgba(155,155,155,0.12)' : 'rgba(100,100,100,0.12)';
    bg.beginPath(); bg.arc(x, y, r * 0.5, 0, Math.PI * 2); bg.fill();
  }

  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(rx, ry);
  map.anisotropy = 4;

  const bumpMap = new THREE.CanvasTexture(bc);
  bumpMap.wrapS = bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(rx, ry);

  return { map, bumpMap };
}

// Woven cotton / linen texture for bedding, pillows, sofa, and rugs.
export function createLinenTextures(baseHex = '#dfe3f2', threadHex = '#c5cce0', rx = 4, ry = 4, seed = 9913) {
  const [c, g] = makeCanvas(256, 256);
  const [bc, bg] = makeCanvas(256, 256);
  const rnd = seeded(seed);

  g.fillStyle = baseHex;
  g.fillRect(0, 0, 256, 256);
  bg.fillStyle = '#808080';
  bg.fillRect(0, 0, 256, 256);

  g.strokeStyle = threadHex;
  g.lineWidth = 1;
  for (let i = 0; i < 256; i += 4) {
    g.globalAlpha = 0.22 + rnd() * 0.14;
    g.beginPath(); g.moveTo(i, 0); g.lineTo(i, 256); g.stroke();
    g.beginPath(); g.moveTo(0, i); g.lineTo(256, i); g.stroke();

    bg.strokeStyle = i % 8 === 0 ? '#989898' : '#6c6c6c';
    bg.globalAlpha = 0.45;
    bg.beginPath(); bg.moveTo(i, 0); bg.lineTo(i, 256); bg.stroke();
    bg.beginPath(); bg.moveTo(0, i); bg.lineTo(256, i); bg.stroke();
  }
  g.globalAlpha = 1;
  bg.globalAlpha = 1;

  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(rx, ry);

  const bumpMap = new THREE.CanvasTexture(bc);
  bumpMap.wrapS = bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(rx, ry);

  return { map, bumpMap };
}

// Subtle 3:00 AM bedside smartphone lockscreen (replaces blown-out pure white rectangle!).
export function createPhoneScreenTexture() {
  const [c, g] = makeCanvas(128, 256);
  const grad = g.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, '#101b36');
  grad.addColorStop(1, '#1c2a4d');
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 256);

  g.fillStyle = '#cfe0ff';
  g.textAlign = 'center';
  g.font = '600 34px "Avenir Next", system-ui, sans-serif';
  g.fillText('3:12', 64, 72);
  g.fillStyle = 'rgba(186,208,248,0.65)';
  g.font = '500 11px "Avenir Next", system-ui, sans-serif';
  g.fillText('TUE · LATE', 64, 94);

  // Subtle muted notification pills
  g.fillStyle = 'rgba(200,220,255,0.16)';
  g.fillRect(16, 128, 96, 26);
  g.fillRect(16, 162, 96, 20);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// Soft moonlight dust motes for the bedroom & living room.
export function createRoomDust(count = 110, bounds = { x: [-2.4, 2.4], y: [0.3, 2.5], z: [-2.2, 2.0] }) {
  const rnd = seeded(3030);
  const pos = new Float32Array(count * 3);
  const phase = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    pos[i * 3] = bounds.x[0] + rnd() * (bounds.x[1] - bounds.x[0]);
    pos[i * 3 + 1] = bounds.y[0] + rnd() * (bounds.y[1] - bounds.y[0]);
    pos[i * 3 + 2] = bounds.z[0] + rnd() * (bounds.z[1] - bounds.z[0]);
    phase[i] = rnd() * Math.PI * 2;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('aPhase', new THREE.BufferAttribute(phase, 1));
  const mat = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uColor: { value: new THREE.Color('#c8dcff') } },
    vertexShader: `
      attribute float aPhase;
      uniform float uTime;
      varying float vAlpha;
      void main() {
        vec3 p = position;
        p.x += sin(uTime * 0.25 + aPhase) * 0.14;
        p.y += cos(uTime * 0.19 + aPhase * 1.4) * 0.12;
        vAlpha = 0.28 + 0.55 * (0.5 + 0.5 * sin(uTime * 0.9 + aPhase * 2.0));
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_PointSize = 11.0 / max(1.0, -mv.z);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: `
      uniform vec3 uColor;
      varying float vAlpha;
      void main() {
        float d = length(gl_PointCoord - 0.5);
        float a = smoothstep(0.5, 0.05, d);
        gl_FragColor = vec4(uColor, a * a * vAlpha * 0.42);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false;
  return { points, update(t) { mat.uniforms.uTime.value = t; } };
}
