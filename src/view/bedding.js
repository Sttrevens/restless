import * as THREE from 'three';
import { createLinenTextures } from './materials.js';

function ease(a, b, value) { return THREE.MathUtils.smoothstep(value, a, b); }

let sharedLinen = null;
function linen() {
  return (sharedLinen ??= createLinenTextures('#f2eee8', '#d5d0c8', 3, 3, 2101));
}

export function makePillow(color) {
  const geometry = new THREE.SphereGeometry(1, 44, 26);
  const p = geometry.attributes.position;
  const curve = (x, power) => Math.sign(x) * Math.pow(Math.abs(x), power);
  for (let i = 0; i < p.count; i++) {
    const x = curve(p.getX(i), .67), z = curve(p.getZ(i), .68);
    const y = curve(p.getY(i), .79) * (1 - .30 * Math.exp(-5 * x * x - 4 * z * z));
    p.setXYZ(i, .38 * x, .092 * y, .24 * z);
  }
  geometry.computeVertexNormals();
  const tex = linen();
  const pillow = new THREE.Mesh(
    geometry,
    new THREE.MeshStandardMaterial({ color, map: tex.map, bumpMap: tex.bumpMap, bumpScale: 0.004, roughness: 0.94 })
  );
  pillow.castShadow = pillow.receiveShadow = true;
  return pillow;
}

export function makeDuvet() {
  const cols = 48, rows = 40, positions = [], colors = [], indices = [], uvs = [];
  const cloth = new THREE.Color('#6f81a1'), facing = new THREE.Color('#bcc2d6'), stitch = new THREE.Color('#97a4bf');
  for (let row = 0; row <= rows; row++) {
    const v = row / rows;
    for (let col = 0; col <= cols; col++) {
      const x = (col / cols - .5) * 1.62, side = Math.abs(x);
      const z = THREE.MathUtils.lerp(-.34 + .026 * Math.sin(6 * x + .2), .94, v);
      const feet = Math.exp(-((z - .73) ** 2) / .015);
      const width = .28 + .048 * feet;
      const envelope = (1 - ease(width, .66, side)) * (1 - ease(.82, .94, z));
      const footDip = (.032 + .072 * feet) * ease(.26, .70, z) * Math.exp(-x * x / .011);
      const folds = .012 * Math.sin(21 * x + 2.8 * v) + .007 * Math.cos(13 * x - 7 * v);
      const topFold = .031 * Math.exp(-((v - .055) ** 2) / .0012);
      const h = .028 + (.286 + .041 * feet - footDip) * envelope + topFold + folds
        - .19 * ease(.68, .81, side) - .078 * ease(.875, .94, z);
      positions.push(x, h, z);
      uvs.push(col / cols, v);
      const dye = (row <= 2 ? facing : row === 3 || row === 5 ? stitch : cloth);
      const shade = .95 + .035 * Math.sin(8 * x + v * 4);
      colors.push(dye.r * shade, dye.g * shade, dye.b * shade);
      if (row && col) {
        const d = row * (cols + 1) + col, a = d - cols - 2;
        indices.push(a, d - 1, d, a, d, a + 1);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  g.setIndex(indices);
  g.computeVertexNormals();

  const canvas = document.createElement('canvas'); canvas.width = canvas.height = 128;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#ecebe8'; ctx.fillRect(0, 0, 128, 128);
  ctx.strokeStyle = '#aeb4be'; ctx.lineWidth = 1.6; ctx.setLineDash([3.2, 2.8]);
  for (const x of [-128, 0, 128]) {
    ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x + 128, 128);
    ctx.moveTo(x + 128, 0); ctx.lineTo(x, 128); ctx.stroke();
  }
  const weave = new THREE.CanvasTexture(canvas);
  weave.wrapS = weave.wrapT = THREE.RepeatWrapping;
  weave.repeat.set(5, 4);
  weave.colorSpace = THREE.SRGBColorSpace;
  const tex = linen();

  const duvet = new THREE.Mesh(
    g,
    new THREE.MeshStandardMaterial({
      map: weave,
      bumpMap: tex.bumpMap,
      bumpScale: 0.005,
      vertexColors: true,
      roughness: 0.94,
      side: THREE.DoubleSide,
    })
  );
  duvet.castShadow = duvet.receiveShadow = true;
  return duvet;
}
