// Portraits of the 3D creatures for the panels (activity screens, results,
// the collection): the same model the player just met in the world, rendered
// once with the world's renderer and cached as an image. Returns null if
// anything goes wrong, and callers fall back to the flat drawing.
import * as THREE from 'three';
import { buildCreature } from './creature3d.js';

const SIZE = 384;
const OUT = 192;

export function createPortraits(renderer) {
  const cache = new Map();
  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight(0xffffff, 0x9fd3b0, 2.0));
  const key = new THREE.DirectionalLight(0xfff4e0, 2.2);
  key.position.set(-3, 5, 6);
  scene.add(key);
  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 50);
  let target = null;
  const lut = new Uint8ClampedArray(256);
  for (let i = 0; i < 256; i++) {
    const c = i / 255;
    lut[i] = Math.round(255 * (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055));
  }

  function render(def, mood) {
    target ??= new THREE.WebGLRenderTarget(SIZE, SIZE, { depthBuffer: true });
    const creature = buildCreature(def);
    creature.update(1.3, mood === 'awake');
    creature.group.rotation.y = 0.32;
    scene.add(creature.group);
    const box = new THREE.Box3().setFromObject(creature.group);
    const size = box.getSize(new THREE.Vector3());
    const center = box.getCenter(new THREE.Vector3());
    const span = Math.max(size.x, size.y) * 1.16;
    const d = span / 2 / Math.tan((camera.fov * Math.PI) / 360);
    camera.position.set(center.x, center.y + span * 0.12, center.z + d + size.z / 2);
    camera.lookAt(center);
    const prevTarget = renderer.getRenderTarget();
    const prevColor = renderer.getClearColor(new THREE.Color());
    const prevAlpha = renderer.getClearAlpha();
    const pixels = new Uint8Array(SIZE * SIZE * 4);
    try {
      renderer.setRenderTarget(target);
      renderer.setClearColor(0x000000, 0);
      renderer.clear();
      renderer.render(scene, camera);
      renderer.readRenderTargetPixels(target, 0, 0, SIZE, SIZE, pixels);
    } finally {
      renderer.setRenderTarget(prevTarget);
      renderer.setClearColor(prevColor, prevAlpha);
      scene.remove(creature.group);
    }
    // The target holds linear colour, bottom row first: convert and flip.
    const big = document.createElement('canvas');
    big.width = big.height = SIZE;
    const g = big.getContext('2d');
    const img = g.createImageData(SIZE, SIZE);
    for (let y = 0; y < SIZE; y++) {
      const src = (SIZE - 1 - y) * SIZE * 4;
      const dst = y * SIZE * 4;
      for (let x = 0; x < SIZE * 4; x += 4) {
        img.data[dst + x] = lut[pixels[src + x]];
        img.data[dst + x + 1] = lut[pixels[src + x + 1]];
        img.data[dst + x + 2] = lut[pixels[src + x + 2]];
        img.data[dst + x + 3] = pixels[src + x + 3];
      }
    }
    g.putImageData(img, 0, 0);
    const out = document.createElement('canvas');
    out.width = out.height = OUT;
    const og = out.getContext('2d');
    og.imageSmoothingQuality = 'high';
    og.drawImage(big, 0, 0, OUT, OUT);
    return out.toDataURL('image/png');
  }

  return {
    // mood: 'awake' | 'asleep'. Returns a data URL or null.
    get(def, mood = 'awake') {
      const k = `${def.id}|${mood}`;
      if (!cache.has(k)) {
        let url = null;
        // While the device has taken the 3D away the picture would be blank: draw it flat now, and try again later.
        const lost = () => renderer.getContext?.()?.isContextLost?.() === true;
        if (lost()) return null;
        try { url = render(def, mood); } catch (err) { console.warn('portrait failed', def.id, err); }
        if (lost()) return null;
        cache.set(k, url);
      }
      return cache.get(k);
    },
  };
}
