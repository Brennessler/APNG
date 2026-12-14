// Die kind definitions: solid, face numbering, appearance, physics shape.
import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import { shapeVertices, hullFaces, faceFrame, buildBeveledGeometry } from './geometry.js';
import { buildDieTextures, tileCenterPx, TILE } from './textures.js';

export const TYPE_ORDER = ['d6'];

// Possible results of each type (for the probability chart).
export const TYPE_VALUES = Object.fromEntries(TYPE_ORDER.map((t) => {
  const n = parseInt(t.slice(1), 10);
  return [t, Array.from({ length: n }, (_, i) => i + 1)];
}));

// Die type on the table -> list of "parts" (solid kinds). d100 is two d10s.
export const TYPE_PARTS = {
  d2: ['d2'], d3: ['d3'], d4: ['d4'], d5: ['d5'], d6: ['d6'], d8: ['d8'],
  d10: ['d10'], d12: ['d12'], d20: ['d20'], d100: ['d100t', 'd100u'],
};

const IVORY = '#f3ecdc', CREAM = '#f6efdc', DARK = '#1c1b1a', GOLD = '#e0b85a';

const KINDS = {
  d2:  { shape: 'cube',    R: 1.30, bevel: 0.12, color: '#d9dde3', ink: '#24303d', fontK: 1.05 },
  d3:  { shape: 'cube',    R: 1.30, bevel: 0.12, color: '#1f8a86', ink: CREAM, fontK: 1.05 },
  d4:  { shape: 'tetra',   R: 1.55, bevel: 0.07, color: '#b8262d', ink: CREAM, fontK: 0.5 },
  d5:  { shape: 'trapezo', R: 1.20, bevel: 0.07, color: '#e27a1c', ink: DARK, fontK: 1.05 },
  d6:  { shape: 'cube',    R: 1.39, bevel: 0.13, color: IVORY, ink: DARK, fontK: 1.05 },
  d8:  { shape: 'octa',    R: 1.30, bevel: 0.08, color: '#2c7a4b', ink: CREAM, fontK: 1.0 },
  d10: { shape: 'trapezo', R: 1.20, bevel: 0.07, color: '#2a55b0', ink: CREAM, fontK: 1.05 },
  d12: { shape: 'dodeca',  R: 1.36, bevel: 0.08, color: '#6b3aa3', ink: '#f3dfa4', fontK: 0.95 },
  d20: { shape: 'icosa',   R: 1.42, bevel: 0.07, color: '#25262c', ink: GOLD, fontK: 1.0, roughness: 0.25 },
  d100t: { shape: 'trapezo', R: 1.20, bevel: 0.07, color: '#86202f', ink: CREAM, fontK: 0.9 },
  d100u: { shape: 'trapezo', R: 1.20, bevel: 0.07, color: '#86202f', ink: CREAM, fontK: 1.05 },
};

// For each face, the index of the opposite face.
function oppositeOf(faces) {
  return faces.map((f) => faces.findIndex((g) => g.normal.dot(f.normal) < -0.999));
}

// Deterministic face order: top first, then by angle.
function orderFaces(faces) {
  const key = (f) => [Math.round(-f.normal.y * 1000), Math.atan2(f.normal.z, f.normal.x)];
  return faces.map((_, i) => i).sort((a, b) => {
    const ka = key(faces[a]), kb = key(faces[b]);
    return ka[0] - kb[0] || ka[1] - kb[1];
  });
}

// Assign labels and values to faces.
function numberFaces(name, faces, verts) {
  const labels = new Array(faces.length), values = new Array(faces.length);
  const set = (i, label, value) => { labels[i] = String(label); values[i] = value; };

  if (KINDS[name].shape === 'trapezo') {
    // Upper kites (contain pole 0) and lower kites (pole 1), sorted by angle.
    const ang = (i) => {
      const c = new THREE.Vector3();
      faces[i].verts.forEach((v) => c.add(verts[v]));
      return Math.atan2(c.z, c.x);
    };
    const norm = (a) => (a + Math.PI * 2) % (Math.PI * 2);
    const top = faces.map((_, i) => i).filter((i) => faces[i].verts.includes(0)).sort((a, b) => norm(ang(a)) - norm(ang(b)));
    const bot = faces.map((_, i) => i).filter((i) => faces[i].verts.includes(1));
    const opp = oppositeOf(faces);
    // Digits 0–9, opposite faces sum to 9.
    const digit = new Array(faces.length);
    [1, 7, 3, 9, 5].forEach((d, j) => { digit[top[j]] = d; digit[opp[top[j]]] = 9 - d; });
    bot.forEach((i) => { if (digit[i] === undefined) digit[i] = 0; });
    faces.forEach((_, i) => {
      const d = digit[i];
      if (name === 'd10') set(i, d, d === 0 ? 10 : d);
      else if (name === 'd5') set(i, (d % 5) + 1, (d % 5) + 1);
      else if (name === 'd100t') set(i, d === 0 ? '00' : d * 10, d * 10);
      else set(i, d, d); // d100u
    });
    return { labels, values };
  }

  const order = orderFaces(faces);
  const opp = oppositeOf(faces);
  const n = faces.length;
  const used = new Set();
  let k = 0;
  for (const i of order) {
    if (used.has(i)) continue;
    const j = opp[i];
    used.add(i); used.add(j);
    k++;
    if (name === 'd2') { set(i, 1, 1); set(j, 2, 2); }
    else if (name === 'd3') { set(i, k, k); set(j, k, k); }
    else { set(i, k, k); set(j, n + 1 - k, n + 1 - k); }
  }
  // For d2, mix them so the ones do not all meet at one corner.
  if (name === 'd2') {
    const pairs = [];
    used.clear();
    for (const i of order) if (!used.has(i)) { used.add(i); used.add(opp[i]); pairs.push([i, opp[i]]); }
    set(pairs[1][0], 2, 2); set(pairs[1][1], 1, 1);
  }
  return { labels, values };
}

const kindCache = new Map();

export function getKind(name, maxAniso) {
  if (kindCache.has(name)) return kindCache.get(name);
  const spec = KINDS[name];
  const raw = shapeVertices(spec.shape);
  const rmax = Math.max(...raw.map((v) => v.length()));
  const verts = raw.map((v) => v.multiplyScalar(spec.R / rmax));
  const faces = hullFaces(verts);

  const isD4 = spec.shape === 'tetra';
  const vertexValues = isD4 ? [1, 2, 3, 4] : null;
  const { labels, values } = isD4 ? { labels: [], values: [] } : numberFaces(name, faces, verts);

  // Orientation of the numbers on the faces.
  const frames = faces.map((f) => {
    let hint;
    if (spec.shape === 'cube') hint = verts[f.verts[0]].clone().add(verts[f.verts[1]]).multiplyScalar(0.5);
    else if (spec.shape === 'trapezo') hint = verts[f.verts.find((v) => v <= 1)];
    else hint = verts[f.verts[0]];
    return faceFrame(verts, f, hint);
  });

  const maxR = Math.max(...frames.map((fr) => fr.maxR));
  const k = (TILE * 0.5 * 0.96) / maxR; // pixels per world unit
  const allLabels = labels.join(',');
  const has69 = allLabels.includes('6') && allLabels.includes('9');

  const pipLayouts = {
    1: [[0, 0]],
    2: [[-1, -1], [1, 1]],
    3: [[-1, -1], [0, 0], [1, 1]],
    4: [[-1, -1], [1, -1], [-1, 1], [1, 1]],
    5: [[-1, -1], [1, -1], [0, 0], [-1, 1], [1, 1]],
    6: [[-1, -1], [-1, 0], [-1, 1], [1, -1], [1, 0], [1, 1]],
  };
  const tiles = faces.map((f, fi) => {
    const fr = frames[fi];
    if (isD4) {
      return f.verts.map((vi) => {
        const p = verts[vi].clone().sub(fr.center);
        const lx = p.dot(fr.right), ly = p.dot(fr.up);
        const dx = lx * k * 0.52, dy = -ly * k * 0.52;
        return { text: String(vertexValues[vi]), x: dx, y: dy, rot: Math.atan2(dx, -dy), size: fr.inR * k * 0.95 * spec.fontK * 2 };
      });
    }
    if (name === 'd6') {
      const offset = fr.inR * k * 0.5;
      const radius = fr.inR * k * 0.14;
      return [{
        pips: pipLayouts[values[fi]].map(([x, y]) => ({
          x: x * offset,
          y: y * offset,
          radius,
        })),
      }];
    }
    const text = labels[fi];
    return [{
      text, x: 0, y: 0, rot: 0,
      size: fr.inR * k * spec.fontK,
      maxWidth: fr.inR * k * (text.length > 1 ? 1.55 : 1.2),
      underline: has69 && (text === '6' || text === '9'),
    }];
  });

  const tex = buildDieTextures(tiles, spec, maxAniso);
  const { W, H } = tex.layout;
  const blank = tileCenterPx(tex.layout, tex.blankTile);
  const blankUV = [blank[0] / W, 1 - blank[1] / H];
  const uvOf = (fi, p) => {
    const fr = frames[fi];
    const [cx, cy] = tileCenterPx(tex.layout, fi);
    const d = p.clone().sub(fr.center);
    return [(cx + d.dot(fr.right) * k) / W, 1 - (cy - d.dot(fr.up) * k) / H];
  };

  const geometry = buildBeveledGeometry(verts, faces, spec.bevel, uvOf, blankUV);
  const material = new THREE.MeshPhysicalMaterial({
    map: tex.map,
    normalMap: tex.normalMap,
    roughnessMap: tex.roughnessMap,
    roughness: 1,
    metalness: 0,
    clearcoat: 0.35,
    clearcoatRoughness: 0.12,
    clearcoatRoughnessMap: tex.roughnessMap,
    clearcoatNormalMap: tex.normalMap,
  });

  const shape = new CANNON.ConvexPolyhedron({
    vertices: verts.map((v) => new CANNON.Vec3(v.x, v.y, v.z)),
    faces: faces.map((f) => f.verts.slice()),
  });

  const kind = {
    name, spec, verts, faces, geometry, material, shape,
    faceValues: values, faceLabels: labels, vertexValues,
    R: spec.R,
  };
  kindCache.set(name, kind);
  return kind;
}

const _q = new THREE.Quaternion(), _n = new THREE.Vector3();

// Die value from the body orientation.
export function readValue(kind, quat) {
  _q.set(quat.x, quat.y, quat.z, quat.w);
  if (kind.vertexValues) {
    let best = -Infinity, bi = 0;
    kind.verts.forEach((v, i) => {
      const y = _n.copy(v).applyQuaternion(_q).y;
      if (y > best) { best = y; bi = i; }
    });
    return kind.vertexValues[bi];
  }
  let best = -Infinity, bi = 0;
  kind.faces.forEach((f, i) => {
    const y = _n.copy(f.normal).applyQuaternion(_q).y;
    if (y > best) { best = y; bi = i; }
  });
  return kind.faceValues[bi];
}

// Whether the die lies flat on a face (is not "leaning" on something).
export function isFlat(kind, quat) {
  _q.set(quat.x, quat.y, quat.z, quat.w);
  let low = 1;
  for (const f of kind.faces) low = Math.min(low, _n.copy(f.normal).applyQuaternion(_q).y);
  return low < -0.985;
}
