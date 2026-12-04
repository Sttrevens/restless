import * as THREE from 'three';

// Thought bubbles: a soap-film sphere in the scene plus a clickable label in
// the DOM. While any bubble is alive, drowsiness cannot build.

const vert = `varying vec3 vN; varying vec3 vV; varying vec3 vP;
void main(){ vec4 mv = modelViewMatrix * vec4(position,1.); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); vP = position; gl_Position = projectionMatrix * mv; }`;
const frag = `varying vec3 vN; varying vec3 vV; varying vec3 vP; uniform float time; uniform float fade; uniform float seed;
void main(){
  float f = 1. - max(dot(normalize(vN), normalize(vV)), 0.);
  float rim = pow(f, 2.2);
  float swirl = sin(vP.y * 18. + time * 1.3 + seed) * .5 + sin(vP.x * 14. - time + seed * 2.) * .5;
  vec3 film = .55 + .45 * cos(6.2831 * (rim * 1.3 + swirl * .12 + time * .05 + vec3(0., .33, .67)));
  vec3 L = normalize(vec3(-.4, .6, .7));
  float spec = pow(max(dot(reflect(-L, normalize(vN)), normalize(vV)), 0.), 40.);
  float a = (rim * .95 + .05 + spec * .9) * fade;
  gl_FragColor = vec4(film * (rim * 1.25 + .08) + spec * 1.4, a);
}`;

const shuffle = (list) => list.map((v) => [Math.random(), v]).sort((a, b) => a[0] - b[0]).map((p) => p[1]);
const easeOutBack = (x) => 1 + 2.4 * (x - 1) ** 3 + 1.4 * (x - 1) ** 2;

export function createBubbles(scene, camera, layer, thoughts, { onPop, onSpawn } = {}) {
  const geo = new THREE.SphereGeometry(1, 40, 28);
  const alive = [];
  const queue = [];
  let deck = shuffle(thoughts);
  let area = null;

  const sparkCanvas = document.createElement('canvas'); sparkCanvas.width = sparkCanvas.height = 64;
  const sg = sparkCanvas.getContext('2d');
  const sGrad = sg.createRadialGradient(32, 32, 2, 32, 32, 30);
  sGrad.addColorStop(0, 'rgba(255,255,255,1)');
  sGrad.addColorStop(0.5, 'rgba(215,235,255,0.45)');
  sGrad.addColorStop(1, 'rgba(215,235,255,0)');
  sg.fillStyle = sGrad; sg.fillRect(0, 0, 64, 64);
  const sparkTex = new THREE.CanvasTexture(sparkCanvas);

  const sparkGeo = new THREE.BufferGeometry();
  const SPARKS = 160;
  const sparkPos = new Float32Array(SPARKS * 3), sparkVel = new Float32Array(SPARKS * 3), sparkLife = new Float32Array(SPARKS);
  sparkGeo.setAttribute('position', new THREE.BufferAttribute(sparkPos, 3));
  const sparks = new THREE.Points(sparkGeo, new THREE.PointsMaterial({ color: '#dff1ff', map: sparkTex, size: 0.032, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false }));
  sparks.frustumCulled = false;
  sparks.renderOrder=22;scene.add(sparks);
  let sparkCursor = 0;
  sparkLife.fill(0);
  for (let i = 0; i < SPARKS; i++) sparkPos[i * 3 + 1] = -999;

  function burst(at, r) {
    for (let i = 0; i < 16; i++) {
      const k = sparkCursor++ % SPARKS;
      const dir = new THREE.Vector3().randomDirection();
      sparkPos.set([at.x + dir.x * r, at.y + dir.y * r, at.z + dir.z * r], k * 3);
      sparkVel.set([dir.x * 0.9, dir.y * 0.9 + 0.2, dir.z * 0.9], k * 3);
      sparkLife[k] = 0.5 + Math.random() * 0.3;
    }
  }

  function make() {
    if (!deck.length) deck = shuffle(thoughts);
    const text = deck.pop();
    const r = 0.14 + Math.random() * 0.035;
    const mat = new THREE.ShaderMaterial({
      vertexShader: vert, fragmentShader: frag, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      uniforms: { time: { value: 0 }, fade: { value: 1 }, seed: { value: Math.random() * 10 } },
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.copy(area.origin);
    mesh.scale.setScalar(0.001);
    mesh.renderOrder=21;scene.add(mesh);
    // Pick the free spot farthest from the thoughts already floating.
    let home = null, best = -1;
    for (let i = 0; i < 16; i++) {
      const c = area.origin.clone().add(new THREE.Vector3(
        (Math.random() - 0.5) * area.size.x, area.rise + Math.random() * area.size.y, (Math.random() - 0.5) * area.size.z));
      const d = Math.min(9, ...alive.filter((x) => x.popping < 0).map((x) => x.home.distanceTo(c)));
      if (d > best) { best = d; home = c; }
    }
    const el = document.createElement('button');
    el.type = 'button'; el.className = 'thought';
    el.append(Object.assign(document.createElement('span'), { textContent: text }));
    el.setAttribute('aria-label', `Pop the thought: ${text}`);
    const b = { mesh, mat, el, r, home, age: 0, popping: -1, seed: Math.random() * 6 };
    el.addEventListener('pointerdown', (ev) => { ev.preventDefault(); pop(b); });
    el.addEventListener('click',()=>pop(b));
    layer.appendChild(el);
    alive.push(b);
    onSpawn?.(b);
  }

  function pop(b) {
    if (b.popping >= 0) return;
    b.popping = 0;
    b.el.classList.add('popped');
    burst(b.mesh.position, b.mesh.scale.x);
    onPop?.(b, alive.filter((x) => x.popping < 0).length);
  }

  const v = new THREE.Vector3();
  return {
    // area: { origin, size: Vector3, rise }
    wave(count, where, interval = 1.1) {
      area = where;
      let delay = 0.2;
      for (let i = 0; i < count; i++) { queue.push(delay); delay += interval * (0.7 + Math.random() * 0.6); }
    },
    releaseOne() { const next=alive.find(b=>b.popping<0); if(next) pop(next); },
    get count() { return alive.filter((b) => b.popping < 0).length + queue.length; },
    clear() {
      queue.length = 0;
      for (const b of alive) { scene.remove(b.mesh); b.mat.dispose(); b.el.remove(); }
      alive.length = 0;
    },
    update(dt, t) {
      for (let i = queue.length - 1; i >= 0; i--) { queue[i] -= dt; if (queue[i] <= 0) { queue.splice(i, 1); make(); } }
      const w = layer.clientWidth, h = layer.clientHeight;
      const tanHalf = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
      const firstActive = alive.find(x => x.popping < 0);
      for (let i = alive.length - 1; i >= 0; i--) {
        const b = alive[i];
        b.el.classList.toggle('targeted', b === firstActive);
        b.age += dt;
        b.mat.uniforms.time.value = t;
        if (b.popping >= 0) {
          b.popping += dt;
          const p = b.popping / 0.2;
          b.mesh.scale.setScalar(b.r * (1 + p * 0.5));
          b.mat.uniforms.fade.value = Math.max(0, 1 - p);
          if (p >= 1) { scene.remove(b.mesh); b.mat.dispose(); b.el.remove(); alive.splice(i, 1); }
          continue;
        }
        const grow = Math.min(1, b.age / 0.7);
        const k = 1 - Math.exp(-0.9 * dt);
        b.mesh.position.lerp(b.home, k);
        b.mesh.position.y += Math.sin(t * 1.1 + b.seed) * 0.0009;
        b.mesh.position.x += Math.cos(t * 0.8 + b.seed) * 0.0006;
        const breathe = 1 + Math.sin(t * 2 + b.seed) * 0.03;
        b.mesh.scale.set(b.r * easeOutBack(grow) * breathe, b.r * easeOutBack(grow) / breathe, b.r * easeOutBack(grow) * breathe);
        v.copy(b.mesh.position).project(camera);
        const dist = camera.position.distanceTo(b.mesh.position);
        const px = (b.r / (dist * tanHalf)) * (h / 2) * Math.max(0.01, grow);
        b.el.style.transform = `translate(${(v.x * 0.5 + 0.5) * w - px}px, ${(-v.y * 0.5 + 0.5) * h - px}px)`;
        b.el.style.width = b.el.style.height = `${px * 2}px`;
        b.el.style.opacity = grow;
      }
      for (let k = 0; k < SPARKS; k++) {
        if (sparkLife[k] <= 0) continue;
        sparkLife[k] -= dt;
        for (let a = 0; a < 3; a++) { sparkPos[k * 3 + a] += sparkVel[k * 3 + a] * dt; sparkVel[k * 3 + a] *= 0.93; }
        sparkVel[k * 3 + 1] -= dt * 0.6;
        if (sparkLife[k] <= 0) sparkPos[k * 3 + 1] = -999;
      }
      sparkGeo.attributes.position.needsUpdate = true;
    },
  };
}
