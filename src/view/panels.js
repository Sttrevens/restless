import * as THREE from 'three';
import { createRig, shapeFor } from './rig.js';

// The settling panel: a sheet of soft night light with a body-shaped hole,
// moving onto the body. axis 'top' comes down over a lying place; 'side'
// slides in across a seated one. d is its distance from the body.
//
// The hole is the target pose itself, rendered flat from the panel's
// direction, so a body in that pose fits it exactly.

const SIZE = { top: [2.0, 2.6], side: [1.9, 1.9] };

function createMask(renderer,template) {
  const opening = new THREE.WebGLRenderTarget(256, 256);
  const preview = new THREE.WebGLRenderTarget(256, 256);
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x000000);
  scene.overrideMaterial = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const model = createRig(template, { animate: false });
  scene.add(model.root);
  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.01, 12);
  const buf = new Uint8Array(256 * 256 * 4);
  function draw(target, poseId, seated, axis) {
    model.set(shapeFor(poseId, seated), Infinity); model.update(0);
    const [w, h] = SIZE[axis];
    Object.assign(cam, { left: -w / 2, right: w / 2, top: h / 2, bottom: -h / 2 });
    // Match the panel's uv: top → u along +x, v along -z; side → u along -z, v along +y.
    if (axis === 'top') { cam.position.set(0, 6, -0.05); cam.up.set(0, 0, -1); cam.lookAt(0, 0, -0.05); }
    else { cam.position.set(6, 0.25, 0.1); cam.up.set(0, 1, 0); cam.lookAt(0, 0.25, 0.1); }
    cam.updateProjectionMatrix();
    const previous = renderer.getRenderTarget();
    try {
      renderer.setRenderTarget(target);
      renderer.render(scene, cam);
    } finally {
      renderer.setRenderTarget(previous);
    }
  }
  return {
    texture: opening.texture,
    show(poseId, seated, axis) { draw(opening, poseId, seated, axis); },
    thumbnail(poseId, seated, axis) {
      draw(preview, poseId, seated, axis);
      renderer.readRenderTargetPixels(preview, 0, 0, 256, 256, buf);
      return buf.slice();
    },
  };
}

const material = (hole) => new THREE.ShaderMaterial({
  uniforms: { time: { value: 0 }, opacity: { value: 0 }, warm: { value: 0 }, flash: { value: 0 }, matched: { value: 0 }, hole: { value: hole } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
  fragmentShader: `varying vec2 vUv; uniform float time, opacity, warm, flash, matched; uniform sampler2D hole;
    float h(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }
    void main(){
      // A little room around the body, and a soft glow around the opening.
      float cut = 0., glow = 0.;
      for (int i = 0; i < 12; i++) {
        vec2 dir = vec2(cos(float(i) * .5236), sin(float(i) * .5236));
        cut = max(cut, texture2D(hole, vUv + dir * .012).r);
        glow += texture2D(hole, vUv + dir * .045).r;
      }
      cut = smoothstep(.15, .5, max(cut, texture2D(hole, vUv).r));
      glow = clamp(glow / 12. * 2.2 - cut, 0., 1.);
      float border = min(min(vUv.x, 1. - vUv.x), min(vUv.y, 1. - vUv.y));
      float body = smoothstep(0., .2, border);
      float rim = smoothstep(.0, .012, border) * (1. - smoothstep(.012, .05, border));
      vec2 p = vUv * 3.;
      float n = sin(p.x * 2.1 + time * .35) * sin(p.y * 1.7 - time * .28) + .5 * sin((p.x + p.y) * 3.3 + time * .5);
      vec3 cool = mix(vec3(.32, .26, .72), vec3(.45, .7, 1.), .5 + .5 * n);
      float warmth = clamp(warm + matched * 0.58, 0., 1.);
      vec3 col = mix(cool, vec3(1., .78, .52), warmth);
      vec2 g = floor(vUv * 80.);
      float star = step(.992, h(g)) * (.5 + .5 * sin(time * 2.5 + h(g) * 30.));
      vec3 edge = mix(vec3(.78, .86, 1.), vec3(1., .86, .58), warmth);
      col = col * (.46 + .18 * n) + star * .72 + rim * .78 + edge * glow * (1.1 + matched * 0.45) + vec3(1., .42, .48) * flash;
      float a = (body * .42 + rim * .76 + star * .45 + glow * .85) * (1. - cut);
      gl_FragColor = vec4(col, a * opacity);
    }`,
  transparent: true, depthWrite: false, side: THREE.DoubleSide,
});

// Card pictures: the same silhouettes the panels cut, cropped together so
// their sizes compare, lying ones turned head-left.
function silhouettes(bufs, axis) {
  const N = 256, [w, h] = SIZE[axis];
  let x0 = N, y0 = N, x1 = 0, y1 = 0;
  const canvases = bufs.map((buf) => {
    const c = document.createElement('canvas'); c.width = c.height = N;
    const g = c.getContext('2d'), img = g.createImageData(N, N);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const a = buf[((N - 1 - y) * N + x) * 4], i = (y * N + x) * 4;
      img.data.set([223, 227, 247, a], i);
      if (a > 128) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    }
    g.putImageData(img, 0, 0);
    return c;
  });
  const m = 6; x0 = Math.max(0, x0 - m); y0 = Math.max(0, y0 - m); x1 = Math.min(N, x1 + m); y1 = Math.min(N, y1 + m);
  const cw = x1 - x0, ch = y1 - y0, ww = (cw * w) / N, wh = (ch * h) / N, turn = axis === 'top';
  const ow = turn ? wh : ww, oh = turn ? ww : wh, k = 192 / Math.max(ow, oh);
  return canvases.map((src) => {
    const out = document.createElement('canvas'); out.width = Math.round(ow * k); out.height = Math.round(oh * k);
    const g = out.getContext('2d');
    if (turn) { g.translate(0, out.height); g.rotate(-Math.PI / 2); g.drawImage(src, x0, y0, cw, ch, 0, 0, out.height, out.width); }
    else g.drawImage(src, x0, y0, cw, ch, 0, 0, out.width, out.height);
    return out.toDataURL();
  });
}

export function createPanel(renderer,template) {
  const group = new THREE.Group();
  const mask = createMask(renderer,template);
  const mat = material(mask.texture);
  const plane = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mat);
  plane.renderOrder = 2; group.add(plane);
  let axis = 'top', seated = false, openingPose = null;
  const cache = {};

  return {
    group, mat,
    attach(anchor, a, isSeated) {
      axis = a; seated = isSeated;
      anchor.add(group);
      group.position.set(0, 0, 0); plane.rotation.set(0, 0, 0);
      const [w, h] = SIZE[axis];
      plane.scale.set(w, h, 1);
      if (axis === 'top') { plane.rotation.x = -Math.PI / 2; plane.position.set(0, 0, -0.05); }
      else { plane.rotation.y = Math.PI / 2; plane.position.set(0, 0.25, 0.1); }
      group.visible = true;
    },
    // The opening this sheet carries.
    shape(poseId) {
      mask.show(poseId, seated, axis);
      openingPose = poseId;
    },
    get openingPose() { return openingPose; },
    // Pictures of each pose's opening at this place, for the cards.
    pictures(ids) {
      const key = `${axis}:${seated}`;
      cache[key] ??= Object.fromEntries(silhouettes(ids.map((id) => mask.thumbnail(id, seated, axis)), axis).map((url, i) => [ids[i], url]));
      return cache[key];
    },
    // Distances where the panel starts, meets the body, ends, and rests.
    get range() { return axis === 'top' ? { start: 1.7, meet: 0.5, end: -0.25, rest: 0.28 } : { start: 2.0, meet: 0.3, end: -0.7, rest: 0 }; },
    // Lying: from above. Seated: from the room side of the chair.
    at(d) { if (axis === 'top') group.position.set(0, d, 0); else group.position.set(-d, 0, 0); },
    hide() { group.visible = false; },
    update(dt, t) {
      mat.uniforms.time.value = t;
      mat.uniforms.flash.value = Math.max(0, mat.uniforms.flash.value - dt * 2.2);
    },
  };
}
