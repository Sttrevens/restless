import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { createNocturnalEnvironment } from './materials.js';

const NocturnalGradeShader = {
  uniforms: {
    tDiffuse: { value: null },
    uTime: { value: 0 },
    uDistortion: { value: 0 },
    uDrowsy: { value: 0 },
    uGentle: { value: 0 },
  },
  vertexShader: `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: `
    uniform sampler2D tDiffuse;
    uniform float uTime;
    uniform float uDistortion;
    uniform float uDrowsy;
    uniform float uGentle;
    varying vec2 vUv;

    float hash(vec2 p) {
      return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
    }

    void main() {
      vec2 centered = vUv - 0.5;
      float dist = length(centered);

      // Subtle dream edge chromatic drift during surreal passages or tablet cracks
      float ca = (1.0 - uGentle) * (0.0005 + uDistortion * 0.0045) * dist;
      vec3 col;
      col.r = texture2D(tDiffuse, vUv + centered * ca).r;
      col.g = texture2D(tDiffuse, vUv).g;
      col.b = texture2D(tDiffuse, vUv - centered * ca).b;

      // Soft nocturnal vignette that deepens gently as drowsiness builds
      float vig = 1.0 - smoothstep(0.42, 1.05, dist * (1.15 + uDrowsy * 0.14)) * (0.34 + uDrowsy * 0.12);
      col *= vig;

      // Fine organic 35mm night grain to break up dark bedroom gradient banding
      float grain = (hash(vUv * 512.0 + fract(uTime * 9.3)) - 0.5) * 0.015;
      col = max(vec3(0.0), col + grain);
      gl_FragColor = vec4(col, 1.0);
    }
  `,
};

// Renderer, nocturnal IBL, calibrated post-processing and a camera that eases toward
// whatever shot the director asks for. Shake is an additive offset, never part of the target.
export function createStage(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.02;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#05070f');
  const env = createNocturnalEnvironment(renderer);
  scene.environment = env.texture;
  scene.environmentIntensity = 0.62;

  const camera = new THREE.PerspectiveCamera(42, 1, 0.05, 220);

  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  // Higher threshold (0.96) + softer strength (0.32) eliminates the blown-out white nightstand glare
  // while keeping portals, moonlight, thought bubbles, and light panels softly luminous.
  const bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.32, 0.52, 0.96);
  composer.addPass(bloom);
  const grade = new ShaderPass(NocturnalGradeShader);
  composer.addPass(grade);
  composer.addPass(new OutputPass());

  const shot = {
    pos: new THREE.Vector3(0, 1.6, 4), look: new THREE.Vector3(),
    targetPos: new THREE.Vector3(0, 1.6, 4), targetLook: new THREE.Vector3(),
    fov: 42, targetFov: 42, rate: 3, roll: 0, targetRoll: 0,
    trauma: 0, gentle: false, t: 0,
  };

  function resize() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    renderer.setSize(w, h, false);
    composer.setSize(w, h);
    bloom.setSize(w, h);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }
  addEventListener('resize', resize);
  resize();

  function update(dt) {
    shot.t += dt;
    const k = 1 - Math.exp(-shot.rate * dt);
    shot.pos.lerp(shot.targetPos, k);
    shot.look.lerp(shot.targetLook, k);
    shot.fov += (shot.targetFov - shot.fov) * k;
    shot.roll += (shot.targetRoll - shot.roll) * k;
    camera.position.copy(shot.pos);
    if (!shot.gentle && shot.trauma > 0) {
      const s = shot.trauma * shot.trauma, t = shot.t * 28;
      camera.position.x += 0.09 * s * Math.sin(t * 1.7);
      camera.position.y += 0.06 * s * Math.sin(t * 2.3);
    }
    shot.trauma = Math.max(0, shot.trauma - dt * 1.6);
    camera.up.set(0, 1, 0);
    camera.lookAt(shot.look);
    if (!shot.gentle && shot.roll) camera.rotateZ(shot.roll);
    if (Math.abs(camera.fov - shot.fov) > 0.01) { camera.fov = shot.fov; camera.updateProjectionMatrix(); }
    grade.uniforms.uTime.value = shot.t;
    grade.uniforms.uGentle.value = shot.gentle ? 1 : 0;
  }

  return {
    renderer, scene, camera, composer, bloom, grade, shot,
    setMood({ distortion = 0, drowsy = 0 } = {}) {
      grade.uniforms.uDistortion.value = distortion;
      grade.uniforms.uDrowsy.value = drowsy;
    },
    // Ease to a shot (rate) or cut to it (rate = Infinity).
    frame(pos, look, { rate = 2.2, fov = 42, roll = 0 } = {}) {
      shot.targetPos.copy(pos); shot.targetLook.copy(look); shot.targetFov = fov; shot.targetRoll = roll;
      shot.rate = rate;
      if (rate === Infinity) { shot.pos.copy(pos); shot.look.copy(look); shot.fov = fov; shot.roll = roll; }
    },
    shake(amount) { shot.trauma = Math.min(1, shot.trauma + amount); },
    update,
    render() { composer.render(); },
  };
}
