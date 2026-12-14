// Procedural die textures: albedo (resin + paint in the groove), normal map and roughness,
// all generated from a single engraving height map.
import * as THREE from 'three';

export const TILE = 160;
const FONT = '"Helvetica Neue", Helvetica, Arial, "Segoe UI", sans-serif';

function hexToRgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => v / 255);
}

// Separable box blur; several passes ≈ Gaussian.
function blur(src, w, h, r, passes = 2) {
  let a = Float32Array.from(src), b = new Float32Array(src.length);
  const d = 2 * r + 1;
  for (let p = 0; p < passes; p++) {
    for (let y = 0; y < h; y++) {
      const row = y * w;
      let acc = 0;
      for (let x = -r; x <= r; x++) acc += a[row + Math.min(w - 1, Math.max(0, x))];
      for (let x = 0; x < w; x++) {
        b[row + x] = acc / d;
        acc += a[row + Math.min(w - 1, x + r + 1)] - a[row + Math.max(0, x - r)];
      }
    }
    for (let x = 0; x < w; x++) {
      let acc = 0;
      for (let y = -r; y <= r; y++) acc += b[Math.min(h - 1, Math.max(0, y)) * w + x];
      for (let y = 0; y < h; y++) {
        a[y * w + x] = acc / d;
        acc += b[Math.min(h - 1, y + r + 1) * w + x] - b[Math.max(0, y - r) * w + x];
      }
    }
  }
  return a;
}

export function atlasLayout(tileCount) {
  const cols = Math.ceil(Math.sqrt(tileCount));
  const rows = Math.ceil(tileCount / cols);
  return { cols, rows, W: cols * TILE, H: rows * TILE };
}

export function tileCenterPx(layout, i) {
  return [((i % layout.cols) + 0.5) * TILE, (Math.floor(i / layout.cols) + 0.5) * TILE];
}

// tiles: array of label lists { text, x, y, rot, size, underline } (pixels relative to the tile center).
export function buildDieTextures(tiles, style, maxAniso = 4) {
  const layout = atlasLayout(tiles.length + 1);
  const { W, H } = layout;
  const cv = document.createElement('canvas');
  cv.width = W; cv.height = H;
  const ctx = cv.getContext('2d', { willReadFrequently: true });
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = '#fff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';

  tiles.forEach((labels, i) => {
    const [cx, cy] = tileCenterPx(layout, i);
    for (const L of labels) {
      if (L.pips) {
        ctx.fillStyle = '#fff';
        for (const pip of L.pips) {
          ctx.beginPath();
          ctx.arc(cx + pip.x, cy + pip.y, pip.radius, 0, Math.PI * 2);
          ctx.fill();
        }
        continue;
      }
      ctx.save();
      ctx.translate(cx + L.x, cy + L.y);
      ctx.rotate(L.rot || 0);
      let size = L.size;
      ctx.font = `700 ${size}px ${FONT}`;
      const wmax = L.maxWidth || Infinity;
      const w0 = ctx.measureText(L.text).width;
      if (w0 > wmax) { size *= wmax / w0; ctx.font = `700 ${size}px ${FONT}`; }
      const m = ctx.measureText(L.text);
      const asc = m.actualBoundingBoxAscent || size * 0.72;
      const desc = m.actualBoundingBoxDescent || 0;
      const by = (asc - desc) / 2;
      ctx.fillText(L.text, 0, by);
      if (L.underline) {
        const uw = size * 0.5, uh = Math.max(2, size * 0.09);
        ctx.fillRect(-uw / 2, by + size * 0.1, uw, uh);
      }
      ctx.restore();
    }
  });

  const src = ctx.getImageData(0, 0, W, H).data;
  const N = W * H;
  const mask = new Float32Array(N);
  for (let i = 0; i < N; i++) mask[i] = src[i * 4] / 255;
  const groove = blur(mask, W, H, 1, 2);   // groove profile
  const halo = blur(mask, W, H, 3, 2);     // occlusion around the groove

  const base = hexToRgb(style.color), ink = hexToRgb(style.ink);
  const albedo = ctx.createImageData(W, H);
  const normal = ctx.createImageData(W, H);
  const rough = ctx.createImageData(W, H);
  const A = albedo.data, Nn = normal.data, R = rough.data;
  const S = 4.0; // normal strength
  const baseRough = style.roughness ?? 0.3;

  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const i = y * W + x, o = i * 4;
      const m = mask[i];
      const ao = Math.max(0, halo[i] - m) * 0.9;
      const shade = (1 - ao * 0.45) * (1 + (Math.random() - 0.5) * 0.03);
      const inkShade = 0.78 + 0.22 * groove[i];
      for (let c = 0; c < 3; c++) {
        const v = base[c] * shade * (1 - m) + ink[c] * inkShade * m;
        A[o + c] = Math.min(255, v * 255);
      }
      A[o + 3] = 255;

      // Height: the groove is a depression.
      const hx0 = groove[y * W + Math.max(0, x - 1)], hx1 = groove[y * W + Math.min(W - 1, x + 1)];
      const hy0 = groove[Math.max(0, y - 1) * W + x], hy1 = groove[Math.min(H - 1, y + 1) * W + x];
      const gx = -(hx1 - hx0) / 2, gyc = -(hy1 - hy0) / 2; // gradient h = -groove
      let nx = -gx * S, ny = gyc * S, nz = 1;
      const l = Math.hypot(nx, ny, nz);
      nx /= l; ny /= l; nz /= l;
      Nn[o] = (nx * 0.5 + 0.5) * 255;
      Nn[o + 1] = (ny * 0.5 + 0.5) * 255;
      Nn[o + 2] = (nz * 0.5 + 0.5) * 255;
      Nn[o + 3] = 255;

      const r = Math.min(1, baseRough + m * 0.5 + ao * 0.15);
      R[o] = R[o + 1] = R[o + 2] = r * 255;
      R[o + 3] = 255;
    }
  }

  const toTex = (img, srgb) => {
    const c = document.createElement('canvas');
    c.width = W; c.height = H;
    c.getContext('2d').putImageData(img, 0, 0);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    t.anisotropy = maxAniso;
    return t;
  };

  return {
    layout,
    blankTile: tiles.length,
    map: toTex(albedo, true),
    normalMap: toTex(normal, false),
    roughnessMap: toTex(rough, false),
  };
}
