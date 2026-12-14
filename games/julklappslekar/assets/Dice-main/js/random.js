// Cryptographic randomness source for the initial throw conditions.
const buf = new Uint32Array(256);
let idx = buf.length;

export function rand() {
  if (idx >= buf.length) {
    crypto.getRandomValues(buf);
    idx = 0;
  }
  return buf[idx++] / 4294967296;
}

export const randRange = (a, b) => a + (b - a) * rand();
export const randSign = () => (rand() < 0.5 ? -1 : 1);

// Uniformly random rotation (Shoemake's method) as [x, y, z, w].
export function randomQuaternion() {
  const u1 = rand(), u2 = rand() * Math.PI * 2, u3 = rand() * Math.PI * 2;
  const a = Math.sqrt(1 - u1), b = Math.sqrt(u1);
  return [a * Math.sin(u2), a * Math.cos(u2), b * Math.sin(u3), b * Math.cos(u3)];
}
