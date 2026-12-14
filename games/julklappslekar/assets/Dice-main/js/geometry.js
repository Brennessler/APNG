// Die solid generation: vertices, faces (convex hull) and a mesh with rounded edges.
import * as THREE from 'three';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const PHI = (1 + Math.sqrt(5)) / 2;

export function shapeVertices(shape) {
  const out = [];
  switch (shape) {
    case 'tetra':
      return [V(1, 1, 1), V(1, -1, -1), V(-1, 1, -1), V(-1, -1, 1)];
    case 'cube':
      for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) out.push(V(x, y, z));
      return out;
    case 'octa':
      return [V(1, 0, 0), V(-1, 0, 0), V(0, 1, 0), V(0, -1, 0), V(0, 0, 1), V(0, 0, -1)];
    case 'dodeca': {
      const a = 1 / PHI, b = PHI;
      for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) out.push(V(x, y, z));
      for (const s of [-1, 1]) for (const t of [-1, 1]) {
        out.push(V(0, s * a, t * b), V(s * a, t * b, 0), V(s * b, 0, t * a));
      }
      return out;
    }
    case 'icosa':
      for (const s of [-1, 1]) for (const t of [-1, 1]) {
        out.push(V(0, s, t * PHI), V(s, t * PHI, 0), V(s * PHI, 0, t));
      }
      return out;
    case 'trapezo': {
      // Pentagonal trapezohedron (d10). Ring height chosen so the kite faces are planar.
      const H = 1.0, c = Math.cos(Math.PI / 5);
      const e = H * (1 - c) / (1 + c);
      out.push(V(0, H, 0), V(0, -H, 0));
      for (let k = 0; k < 10; k++) {
        const a = (k * Math.PI) / 5;
        out.push(V(Math.cos(a), k % 2 === 0 ? e : -e, Math.sin(a)));
      }
      return out;
    }
  }
  throw new Error('unknown shape ' + shape);
}

// Convex hull faces; each face's vertices are CCW when seen from outside.
export function hullFaces(verts) {
  const faces = [];
  const n = verts.length;
  const e1 = new THREE.Vector3(), e2 = new THREE.Vector3();
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) for (let k = j + 1; k < n; k++) {
    const nrm = new THREE.Vector3().crossVectors(e1.subVectors(verts[j], verts[i]), e2.subVectors(verts[k], verts[i]));
    if (nrm.lengthSq() < 1e-10) continue;
    nrm.normalize();
    let d = nrm.dot(verts[i]);
    let pos = 0, neg = 0;
    for (let m = 0; m < n; m++) {
      const s = nrm.dot(verts[m]) - d;
      if (s > 1e-5) pos++; else if (s < -1e-5) neg++;
    }
    if (pos && neg) continue;
    if (pos) { nrm.negate(); d = -d; }
    if (faces.some((f) => f.normal.dot(nrm) > 1 - 1e-6)) continue;
    const idx = [];
    for (let m = 0; m < n; m++) if (Math.abs(nrm.dot(verts[m]) - d) < 1e-5) idx.push(m);
    const c = new THREE.Vector3();
    idx.forEach((m) => c.add(verts[m]));
    c.divideScalar(idx.length);
    const u = verts[idx[0]].clone().sub(c).normalize();
    const w = new THREE.Vector3().crossVectors(nrm, u);
    const ang = (m) => { const p = verts[m].clone().sub(c); return Math.atan2(p.dot(w), p.dot(u)); };
    idx.sort((a, b) => ang(a) - ang(b));
    faces.push({ verts: idx, normal: nrm });
  }
  return faces;
}

// Face helper data: centroid, radii, local frame (right/up).
export function faceFrame(verts, face, upHint) {
  const pts = face.verts.map((i) => verts[i]);
  const center = new THREE.Vector3();
  let area = 0;
  for (let i = 1; i < pts.length - 1; i++) {
    const a = new THREE.Vector3().subVectors(pts[i], pts[0]).cross(new THREE.Vector3().subVectors(pts[i + 1], pts[0])).length() / 2;
    const c = pts[0].clone().add(pts[i]).add(pts[i + 1]).divideScalar(3);
    center.addScaledVector(c, a);
    area += a;
  }
  center.divideScalar(area);
  const up = upHint.clone().sub(center);
  up.addScaledVector(face.normal, -up.dot(face.normal)).normalize();
  const right = new THREE.Vector3().crossVectors(up, face.normal).normalize();
  let maxR = 0, inR = Infinity;
  for (let i = 0; i < pts.length; i++) {
    maxR = Math.max(maxR, pts[i].distanceTo(center));
    const a = pts[i], b = pts[(i + 1) % pts.length];
    const ab = new THREE.Vector3().subVectors(b, a);
    const t = THREE.MathUtils.clamp(new THREE.Vector3().subVectors(center, a).dot(ab) / ab.lengthSq(), 0, 1);
    inR = Math.min(inR, a.clone().addScaledVector(ab, t).distanceTo(center));
  }
  return { center, up, right, maxR, inR };
}

// Die mesh with rounded edges and corners.
// uvOf(faceIndex, point) -> [u, v]; blankUV -> [u, v] for the edges.
export function buildBeveledGeometry(verts, faces, bevel, uvOf, blankUV, segs = 4) {
  const pos = [], nor = [], uv = [];
  const ab = new THREE.Vector3(), ac = new THREE.Vector3(), g = new THREE.Vector3(), avg = new THREE.Vector3();
  const push = (q) => { pos.push(q.p.x, q.p.y, q.p.z); nor.push(q.n.x, q.n.y, q.n.z); uv.push(q.t[0], q.t[1]); };
  const tri = (a, b, c) => {
    g.crossVectors(ab.subVectors(b.p, a.p), ac.subVectors(c.p, a.p));
    if (g.lengthSq() < 1e-14) return;
    avg.copy(a.n).add(b.n).add(c.n);
    if (g.dot(avg) < 0) { const t = b; b = c; c = t; }
    push(a); push(b); push(c);
  };

  const inset = faces.map((f) => f.verts.map((vi, i) => {
    const m = f.verts.length;
    const v = verts[vi];
    const d1 = verts[f.verts[(i - 1 + m) % m]].clone().sub(v).normalize();
    const d2 = verts[f.verts[(i + 1) % m]].clone().sub(v).normalize();
    const half = Math.acos(THREE.MathUtils.clamp(d1.dot(d2), -1, 1)) / 2;
    const bis = d1.clone().add(d2).normalize();
    return v.clone().addScaledVector(bis, bevel / Math.sin(half));
  }));
  const insetOf = (fi, vi) => inset[fi][faces[fi].verts.indexOf(vi)];

  // Flat faces
  faces.forEach((f, fi) => {
    const q = inset[fi].map((p) => ({ p, n: f.normal, t: uvOf(fi, p) }));
    for (let i = 1; i < q.length - 1; i++) tri(q[0], q[i], q[i + 1]);
  });

  // Edges
  const edges = new Map();
  faces.forEach((f, fi) => f.verts.forEach((a, i) => {
    const b = f.verts[(i + 1) % f.verts.length];
    const key = a < b ? a + '_' + b : b + '_' + a;
    if (!edges.has(key)) edges.set(key, { a: Math.min(a, b), b: Math.max(a, b), faces: [] });
    edges.get(key).faces.push(fi);
  }));

  const curveCache = new Map();
  const curve = (e, vi) => {
    const key = e.a + '_' + e.b + '@' + vi;
    if (curveCache.has(key)) return curveCache.get(key);
    const [F, G] = e.faces;
    const A = insetOf(F, vi), B = insetOf(G, vi);
    const ea = verts[e.a], dir = verts[e.b].clone().sub(ea).normalize();
    const proj = (P) => ea.clone().addScaledVector(dir, P.clone().sub(ea).dot(dir));
    const C = proj(A).add(proj(B)).multiplyScalar(0.5);
    const nA = faces[F].normal, nB = faces[G].normal;
    const arr = [];
    for (let s = 0; s <= segs; s++) {
      const t = s / segs, u = 1 - t;
      const p = A.clone().multiplyScalar(u * u).addScaledVector(C, 2 * u * t).addScaledVector(B, t * t);
      const n = nA.clone().multiplyScalar(u).addScaledVector(nB, t).normalize();
      arr.push({ p, n, t: blankUV });
    }
    curveCache.set(key, arr);
    return arr;
  };

  const vertEdges = verts.map(() => []);
  for (const e of edges.values()) {
    vertEdges[e.a].push(e);
    vertEdges[e.b].push(e);
    const ca = curve(e, e.a), cb = curve(e, e.b);
    for (let s = 0; s < segs; s++) {
      tri(ca[s], ca[s + 1], cb[s + 1]);
      tri(ca[s], cb[s + 1], cb[s]);
    }
  }

  // Corners
  verts.forEach((v, vi) => {
    const fs = faces.map((f, fi) => (f.verts.includes(vi) ? fi : -1)).filter((x) => x >= 0);
    if (!fs.length) return;
    const c = new THREE.Vector3(), n = new THREE.Vector3();
    fs.forEach((fi) => { c.add(insetOf(fi, vi)); n.add(faces[fi].normal); });
    c.divideScalar(fs.length);
    const Q = { p: c.lerp(v, 0.5), n: n.normalize(), t: blankUV };
    for (const e of vertEdges[vi]) {
      const cv = curve(e, vi);
      for (let s = 0; s < segs; s++) tri(Q, cv[s], cv[s + 1]);
    }
  });

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.computeBoundingSphere();
  return geo;
}
