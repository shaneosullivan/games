import * as THREE from "three";

const SIZE = 128;

/** Smooth random hills that carry on where they left off when it repeats. */
function hills(across: number, down: number, seed: number) {
  const at = (x: number, y: number): number => {
    const v = Math.sin((x % across) * 127.1 + (y % down) * 311.7 + seed * 74.7);
    return Math.abs(v * 43758.5453) % 1;
  };
  return (u: number, v: number): number => {
    const x = u * across;
    const y = v * down;
    const [i, j] = [Math.floor(x), Math.floor(y)];
    const ease = (t: number) => t * t * (3 - 2 * t);
    const [f, g] = [ease(x - i), ease(y - j)];
    const low = at(i, j) * (1 - f) + at(i + 1, j) * f;
    const high = at(i, j + 1) * (1 - f) + at(i + 1, j + 1) * f;
    return low * (1 - g) + high * g;
  };
}

function paint(): THREE.DataTexture {
  const data = new Uint8Array(SIZE * SIZE * 4);
  const [bend, streak, thread, soft, blot, tuft, hair] = [
    hills(3, 6, 1),
    hills(4, 40, 2),
    hills(48, 48, 3),
    hills(5, 5, 4),
    hills(12, 12, 5),
    hills(16, 16, 6),
    hills(44, 44, 7),
  ];
  for (let j = 0; j < SIZE; j++) {
    for (let i = 0; i < SIZE; i++) {
      const u = i / SIZE;
      const v = j / SIZE;
      const ring =
        0.5 + 0.5 * Math.sin((v * 9 + bend(u, v) * 1.6) * Math.PI * 2);
      const weave =
        0.5 +
        0.5 *
          Math.sin(u * Math.PI * 2 * 32) *
          Math.sin(v * Math.PI * 2 * 32) *
          (0.6 + 0.4 * thread(u, v));
      const at = (j * SIZE + i) * 4;
      data[at] = 255 * (ring * 0.45 + streak(u, v) * 0.55);
      data[at + 1] = 255 * weave;
      data[at + 2] = 255 * (soft(u, v) * 0.55 + blot(u, v) * 0.45);
      data[at + 3] = 255 * (tuft(u, v) * 0.35 + hair(u, v) * 0.65);
    }
  }
  const tex = new THREE.DataTexture(data, SIZE, SIZE);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  return tex;
}

/** One small picture with four in it, a colour each: wood, cloth, plaster and
 *  fluff. */
export const grain = {value: paint()};
