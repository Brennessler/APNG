import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { TYPE_ORDER, TYPE_PARTS, TYPE_VALUES, getKind, readValue, isFlat } from './dice.js';
import { DiceAudio } from './audio.js';
import { ProbChart, distribution } from './chart.js';
import { rand, randRange, randSign, randomQuaternion } from './random.js';

// Units: 1 = 1 cm, seconds.
const GRAVITY = -981;
const MAX_DICE = 10; // d100 counts as one die
const STEP = 1 / 120;
const CEILING = 16;

const $ = (id) => document.getElementById(id);
const embedded = new URLSearchParams(location.search).get('embedded') === '1';
document.body.classList.toggle('embedded', embedded);
const stage = $('stage'), canvas = $('scene');

// ---------- Render ----------
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
const DPR = Math.min(window.devicePixelRatio || 1, 2);
renderer.setPixelRatio(DPR);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());

const scene = new THREE.Scene();
scene.background = new THREE.Color('#0d1412');
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.55;

const camera = new THREE.PerspectiveCamera(30, 1, 5, 200);
camera.position.set(0, 32, 6.5);
camera.lookAt(0, 0, 0.3);

const sun = new THREE.DirectionalLight(0xfff3e2, 2.4);
sun.position.set(-9, 32, 12);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.bias = -0.0004;
sun.shadow.normalBias = 0.02;
sun.shadow.radius = 3;
scene.add(sun, sun.target);
scene.add(new THREE.HemisphereLight(0xdfe8ff, 0x1a2a22, 0.35));

// Felt table
function feltTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#808080';
  g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 9000; i++) {
    const x = Math.random() * 256, y = Math.random() * 256, a = Math.random() * Math.PI, l = 2 + Math.random() * 5;
    g.strokeStyle = Math.random() < 0.5 ? 'rgba(255,255,255,0.07)' : 'rgba(0,0,0,0.08)';
    g.lineWidth = 0.7;
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l);
    g.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(40, 40);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = maxAniso;
  return t;
}
const floorMesh = new THREE.Mesh(
  new THREE.PlaneGeometry(200, 200),
  new THREE.MeshStandardMaterial({ color: '#2b6a55', map: feltTexture(), roughness: 1, metalness: 0 }),
);
floorMesh.rotation.x = -Math.PI / 2;
floorMesh.receiveShadow = true;
scene.add(floorMesh);

const rimMat = new THREE.MeshStandardMaterial({ color: '#3a2618', roughness: 0.55, metalness: 0 });
const rims = [0, 1, 2, 3].map(() => {
  const m = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), rimMat);
  m.castShadow = true;
  m.receiveShadow = true;
  scene.add(m);
  return m;
});

// ---------- Physics ----------
const world = new CANNON.World({ gravity: new CANNON.Vec3(0, GRAVITY, 0), allowSleep: true });
world.solver.iterations = 14;
world.solver.tolerance = 0.0001;
const matDice = new CANNON.Material('dice');
const matFloor = new CANNON.Material('floor');
const matWall = new CANNON.Material('wall');
world.addContactMaterial(new CANNON.ContactMaterial(matDice, matFloor, { friction: 0.32, restitution: 0.28 }));
world.addContactMaterial(new CANNON.ContactMaterial(matDice, matDice, { friction: 0.22, restitution: 0.45 }));
world.addContactMaterial(new CANNON.ContactMaterial(matDice, matWall, { friction: 0.15, restitution: 0.5 }));

const plane = (material, rx, ry) => {
  const b = new CANNON.Body({ mass: 0, shape: new CANNON.Plane(), material });
  b.quaternion.setFromEuler(rx, ry, 0, 'YXZ');
  world.addBody(b);
  return b;
};
const floorBody = plane(matFloor, -Math.PI / 2, 0);
floorBody.userData = { kind: 'floor' };
const walls = {
  left: plane(matWall, 0, Math.PI / 2),
  right: plane(matWall, 0, -Math.PI / 2),
  top: plane(matWall, 0, 0),
  bottom: plane(matWall, 0, Math.PI),
};
const ceiling = plane(matWall, Math.PI / 2, 0);
ceiling.position.y = CEILING;
Object.values(walls).forEach((w) => { w.userData = { kind: 'wall' }; });
ceiling.userData = { kind: 'wall' };

const bounds = { xmin: -6, xmax: 6, zmin: -9, zmax: 9 };

function layout() {
  const w = stage.clientWidth, h = stage.clientHeight;
  if (!w || !h) return;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld(true);

  // Table rectangle visible in the frame (plane y = 0).
  const ray = new THREE.Raycaster(), pl = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), p = new THREE.Vector3();
  const hit = (x, y) => { ray.setFromCamera(new THREE.Vector2(x, y), camera); return ray.ray.intersectPlane(pl, p.clone()) || p.clone(); };
  const tl = hit(-1, 1), tr = hit(1, 1), bl = hit(-1, -1), br = hit(1, -1);
  const m = 0.7;
  bounds.xmin = Math.max(tl.x, bl.x) + m;
  bounds.xmax = Math.min(tr.x, br.x) - m;
  bounds.zmin = Math.max(tl.z, tr.z) + m;
  bounds.zmax = Math.min(bl.z, br.z) - m;

  walls.left.position.set(bounds.xmin, 0, 0);
  walls.right.position.set(bounds.xmax, 0, 0);
  walls.top.position.set(0, 0, bounds.zmin);
  walls.bottom.position.set(0, 0, bounds.zmax);

  const T = 4, Hh = 1.4;
  const W = bounds.xmax - bounds.xmin, D = bounds.zmax - bounds.zmin;
  const cx = (bounds.xmin + bounds.xmax) / 2, cz = (bounds.zmin + bounds.zmax) / 2;
  rims[0].scale.set(T, Hh, D + 2 * T); rims[0].position.set(bounds.xmin - T / 2, Hh / 2, cz);
  rims[1].scale.set(T, Hh, D + 2 * T); rims[1].position.set(bounds.xmax + T / 2, Hh / 2, cz);
  rims[2].scale.set(W, Hh, T); rims[2].position.set(cx, Hh / 2, bounds.zmin - T / 2);
  rims[3].scale.set(W, Hh, T); rims[3].position.set(cx, Hh / 2, bounds.zmax + T / 2);

  const ext = Math.max(W, D) / 2 + 4;
  Object.assign(sun.shadow.camera, { left: -ext, right: ext, top: ext, bottom: -ext, near: 1, far: 80 });
  sun.shadow.camera.updateProjectionMatrix();

  // Dice outside the table after a resize are moved back inside.
  for (const d of allDice()) {
    const b = d.body.position;
    if (b.x < bounds.xmin || b.x > bounds.xmax || b.z < bounds.zmin || b.z > bounds.zmax) {
      b.set(THREE.MathUtils.clamp(b.x, bounds.xmin + 1.5, bounds.xmax - 1.5), 4, THREE.MathUtils.clamp(b.z, bounds.zmin + 1.5, bounds.zmax - 1.5));
      d.body.wakeUp();
    }
  }
  dirty = true;
}

// ---------- Dice on the table ----------
const audio = new DiceAudio();
const entries = []; // { type, parts: [Die] }
let dirty = true;
let wasRolling = false;
const removing = [];

const allDice = () => entries.flatMap((e) => e.parts);

class Die {
  constructor(kindName, entry) {
    this.kind = getKind(kindName, maxAniso);
    this.entry = entry;
    this.mesh = new THREE.Mesh(this.kind.geometry, this.kind.material);
    this.mesh.castShadow = true;
    this.mesh.receiveShadow = true;
    this.mesh.userData.die = this;
    this.body = new CANNON.Body({
      mass: 1,
      shape: this.kind.shape,
      material: matDice,
      linearDamping: 0.2,
      angularDamping: 0.3,
      allowSleep: true,
      sleepSpeedLimit: 1.5,
      sleepTimeLimit: 0.3,
    });
    this.body.userData = { kind: 'die', die: this };
    this.pv = new CANNON.Vec3();
    this.pw = new CANNON.Vec3();
    this.lastSound = 0;
    this.awakeAt = performance.now();
    this.nudges = 0;
    this.body.addEventListener('sleep', () => this.onSleep());
    this.body.addEventListener('wakeup', () => { this.awakeAt = performance.now(); });
    scene.add(this.mesh);
    world.addBody(this.body);
  }

  onSleep() {
    if (isFlat(this.kind, this.body.quaternion) || this.nudges > 6) return;
    // Die resting at an angle: a light nudge, like a bump of the table.
    this.nudges++;
    this.body.wakeUp();
    this.body.velocity.set(randRange(-12, 12), randRange(15, 30), randRange(-12, 12));
    this.body.angularVelocity.set(randRange(-6, 6), randRange(-6, 6), randRange(-6, 6));
  }

  value() { return readValue(this.kind, this.body.quaternion); }

  throwAt(pos, vel, spin = 1) {
    const b = this.body;
    b.position.set(pos.x, pos.y, pos.z);
    b.quaternion.set(...randomQuaternion());
    b.velocity.set(vel.x, vel.y, vel.z);
    b.angularVelocity.set(randSign() * randRange(12, 30) * spin, randSign() * randRange(8, 25) * spin, randSign() * randRange(12, 30) * spin);
    this.pv.copy(b.velocity);
    this.pw.copy(b.angularVelocity);
    this.nudges = 0;
    b.wakeUp();
  }

  dispose() {
    world.removeBody(this.body);
    removing.push({ die: this, t0: performance.now() });
  }
}

function entryValue(e) {
  if (e.type === 'd100') {
    const v = e.parts[0].value() + e.parts[1].value();
    return v === 0 ? 100 : v;
  }
  return e.parts[0].value();
}

function handThrowPosition(i) {
  const W = bounds.xmax - bounds.xmin;
  return {
    pos: { x: randRange(bounds.xmin + W * 0.2, bounds.xmax - W * 0.2) + i * 1.8, y: randRange(3, 5.5), z: bounds.zmax - 1.6 },
    vel: { x: randRange(-25, 25), y: randRange(5, 25), z: -randRange(55, 105) },
  };
}

function addDie(type, btn) {
  audio.unlock();
  const parts = TYPE_PARTS[type];
  if (entries.length >= MAX_DICE) {
    btn.classList.remove('denied');
    void btn.offsetWidth;
    btn.classList.add('denied');
    vibrate(40);
    return;
  }
  const entry = { type, parts: [] };
  parts.forEach((k, i) => {
    const d = new Die(k, entry);
    const t = handThrowPosition(i);
    d.throwAt(t.pos, t.vel);
    entry.parts.push(d);
  });
  entries.push(entry);
  diceChanged();
}

function addStartingDie() {
  const entry = { type: 'd6', parts: [] };
  const die = new Die('d6', entry);
  die.body.position.set(0, die.kind.R / Math.sqrt(3) + 0.015, 0);
  die.body.quaternion.set(0, 0, 0, 1);
  die.body.sleep();
  die.mesh.position.copy(die.body.position);
  die.mesh.quaternion.copy(die.body.quaternion);
  entry.parts.push(die);
  entries.push(entry);
  diceChanged();
  dirty = true;
}

function rerollEntry(entry) {
  if (!entries.includes(entry) || entry.parts.some((d) => d.body.sleepState !== CANNON.Body.SLEEPING)) return;
  audio.unlock();
  for (const d of entry.parts) {
    const p = d.body.position;
    d.throwAt({ x: p.x, y: Math.max(p.y, 2.5), z: p.z }, { x: randRange(-25, 25), y: randRange(110, 150), z: randRange(-25, 25) }, 0.9);
  }
  markRolling();
}

function removeEntry(entry) {
  const i = entries.indexOf(entry);
  if (i < 0) return;
  entries.splice(i, 1);
  entry.parts.forEach((d) => d.dispose());
  diceChanged();
}

function clearTable() {
  [...entries].forEach((e) => { entries.splice(entries.indexOf(e), 1); e.parts.forEach((d) => d.dispose()); });
  diceChanged();
}

// Gathers all dice into a handful at the gesture start and throws them in the swipe direction.
function rethrowAll(start, vel) {
  audio.unlock();
  const dice = allDice();
  if (!dice.length) return;
  const per = 9, cols = 3, sp = 2.3;
  const cx = THREE.MathUtils.clamp(start.x, bounds.xmin + 3.5, bounds.xmax - 3.5);
  const cz = THREE.MathUtils.clamp(start.z, bounds.zmin + 3.5, bounds.zmax - 3.5);
  dice.forEach((d, i) => {
    const layer = Math.floor(i / per), j = i % per;
    const pos = {
      x: cx + ((j % cols) - 1) * sp + randRange(-0.3, 0.3),
      y: 2.5 + layer * 2.4,
      z: cz + (Math.floor(j / cols) - 1) * sp + randRange(-0.3, 0.3),
    };
    const k = randRange(0.85, 1.15);
    d.throwAt(pos, { x: vel.x * k + randRange(-15, 15), y: randRange(10, 40), z: vel.z * k + randRange(-15, 15) });
  });
  markRolling();
}

// ---------- Result and chart ----------
const chart = new ProbChart($('chart'), $('chart-info'));
const exprEl = $('expr'), totalEl = $('total'), hintEl = $('hint'), clearBtn = $('clear'), rerollBtn = $('reroll');
const countEls = {};

function groups() {
  return TYPE_ORDER.map((t) => ({ type: t, items: entries.filter((e) => e.type === t) })).filter((g) => g.items.length);
}

function diceChanged() {
  const gs = groups();
  hintEl.classList.toggle('hidden', entries.length > 0);
  clearBtn.disabled = entries.length === 0;
  rerollBtn.disabled = entries.length === 0;
  for (const t of TYPE_ORDER) {
    const n = entries.filter((e) => e.type === t).length;
    countEls[t].textContent = n ? '×' + n : '';
  }
  chart.setDistribution(entries.length ? distribution(entries.map((e) => TYPE_VALUES[e.type])) : null);
  markRolling();
  if (!gs.length) {
    exprEl.textContent = 'Table is empty';
    totalEl.textContent = '—';
    totalEl.classList.remove('rolling');
  }
}

function markRolling() {
  wasRolling = true;
  dirty = true;
  if (embedded) canvas.setAttribute('aria-disabled', 'true');
  if (entries.length) {
    totalEl.textContent = '…';
    totalEl.classList.add('rolling');
    exprEl.innerHTML = groups().map((g) => `<b>${g.items.length > 1 ? g.items.length : ''}${g.type}</b>`).join(' + ');
  }
  chart.setResult(null);
}

function showResult() {
  const gs = groups();
  if (!gs.length) return;
  let total = 0;
  exprEl.innerHTML = gs.map((g) => {
    const vals = g.items.map(entryValue);
    total += vals.reduce((a, b) => a + b, 0);
    return `<b>${g.items.length > 1 ? g.items.length : ''}${g.type}</b> ${vals.join(' + ')}`;
  }).join(' · ');
  totalEl.textContent = String(total);
  totalEl.classList.remove('rolling');
  chart.setResult(total);
  if (embedded) {
    canvas.setAttribute('aria-disabled', 'false');
    canvas.setAttribute('aria-label', `Tärningen visar ${entryValue(entries[0])}. Tryck Enter eller mellanslag för att kasta igen.`);
  }
}

// ---------- Sound and vibration from physics ----------
let lastVibe = 0;
function vibrate(ms) {
  const now = performance.now();
  if (navigator.vibrate && now - lastVibe > 60) { lastVibe = now; navigator.vibrate(ms); }
}

let rollingLevel = 0;
const pairTimes = new Map();
world.addEventListener('postStep', () => {
  const contactKind = new Map();
  const rank = { floor: 1, wall: 2, die: 3 };
  const partner = new Map();
  for (const c of world.contacts) {
    for (const [a, b] of [[c.bi, c.bj], [c.bj, c.bi]]) {
      if (a.userData?.kind !== 'die') continue;
      const k = b.userData?.kind || 'floor';
      if (!contactKind.has(a) || rank[k] > rank[contactKind.get(a)]) {
        contactKind.set(a, k);
        if (k === 'die') partner.set(a, b);
      }
    }
  }
  const now = performance.now();
  let roll = 0;
  for (const d of allDice()) {
    const b = d.body;
    if (b.sleepState === CANNON.Body.SLEEPING) { d.pv.set(0, 0, 0); d.pw.set(0, 0, 0); continue; }
    const v = b.velocity, w = b.angularVelocity;
    const dvx = v.x - d.pv.x, dvy = v.y - d.pv.y - GRAVITY * STEP, dvz = v.z - d.pv.z;
    const dw = Math.hypot(w.x - d.pw.x, w.y - d.pw.y, w.z - d.pw.z);
    const impact = Math.hypot(dvx, dvy, dvz) + dw * d.kind.R * 0.35;
    d.pv.copy(v);
    d.pw.copy(w);
    const kind = contactKind.get(b);
    if (kind === 'floor') roll += Math.hypot(v.x, v.z) + Math.hypot(w.x, w.z) * 0.3;
    if (!kind || impact < 22 || now - d.lastSound < 45) continue;
    if (kind === 'die') {
      const o = partner.get(b);
      const key = Math.min(b.id, o.id) + ':' + Math.max(b.id, o.id);
      if (now - (pairTimes.get(key) || 0) < 60) continue;
      pairTimes.set(key, now);
    }
    d.lastSound = now;
    const I = Math.min(1, Math.pow((impact - 15) / 200, 0.85));
    audio.hit(kind, I, d.kind.R / 1.39);
    if (I > 0.3) vibrate(Math.round(6 + I * 18));
  }
  rollingLevel = roll / 400;
});

// ---------- Table gestures ----------
const raycaster = new THREE.Raycaster();
const groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
function ndc(e) {
  const r = canvas.getBoundingClientRect();
  return new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
}
function pickDie(e) {
  raycaster.setFromCamera(ndc(e), camera);
  const hit = raycaster.intersectObjects(allDice().map((d) => d.mesh), false)[0];
  return hit ? hit.object.userData.die : null;
}
function toGround(x, y) {
  raycaster.setFromCamera(ndc({ clientX: x, clientY: y }), camera);
  return raycaster.ray.intersectPlane(groundPlane, new THREE.Vector3());
}

let gesture = null;
if (embedded) {
  canvas.setAttribute('role', 'button');
  canvas.setAttribute('tabindex', '0');
  canvas.setAttribute('aria-disabled', 'false');
  canvas.setAttribute('aria-label', 'Kasta tärningen. Tryck Enter eller mellanslag.');
  canvas.addEventListener('keydown', (event) => {
    if (event.repeat || (event.key !== 'Enter' && event.key !== ' ')) return;
    event.preventDefault();
    audio.unlock();
    if (entries[0]) rerollEntry(entries[0]);
  });
}
canvas.addEventListener('pointerdown', (e) => {
  audio.unlock();
  canvas.setPointerCapture(e.pointerId);
  const die = pickDie(e);
  gesture = { id: e.pointerId, x0: e.clientX, y0: e.clientY, t0: performance.now(), pts: [{ x: e.clientX, y: e.clientY, t: performance.now() }], die, moved: false, done: false };
  if (die && !embedded) {
    gesture.timer = setTimeout(() => {
      if (gesture && !gesture.moved) {
        gesture.done = true;
        vibrate(25);
        removeEntry(die.entry);
      }
    }, 480);
  }
});
canvas.addEventListener('pointermove', (e) => {
  if (!gesture || e.pointerId !== gesture.id) return;
  const now = performance.now();
  gesture.pts.push({ x: e.clientX, y: e.clientY, t: now });
  while (gesture.pts.length > 2 && now - gesture.pts[0].t > 120) gesture.pts.shift();
  if (Math.hypot(e.clientX - gesture.x0, e.clientY - gesture.y0) > 12) {
    gesture.moved = true;
    clearTimeout(gesture.timer);
  }
});
const endGesture = (e) => {
  if (!gesture || e.pointerId !== gesture.id) return;
  const g = gesture;
  gesture = null;
  clearTimeout(g.timer);
  if (g.done || e.type === 'pointercancel') return;
  if (!g.moved) {
    if (g.die && entries.includes(g.die.entry)) rerollEntry(g.die.entry);
    return;
  }
  if (embedded) return;
  const a = g.pts[0], b = { x: e.clientX, y: e.clientY, t: performance.now() };
  const dt = Math.max(0.016, (b.t - a.t) / 1000);
  const wa = toGround(a.x, a.y), wb = toGround(b.x, b.y), w0 = toGround(g.x0, g.y0);
  if (!wa || !wb || !w0) return;
  const v = wb.sub(wa).divideScalar(dt);
  const speed = v.length();
  const target = THREE.MathUtils.clamp(speed * 0.9, 70, 260);
  if (speed < 1) v.set(0, 0, -1);
  v.setLength(target);
  rethrowAll(w0, v);
};
canvas.addEventListener('pointerup', endGesture);
canvas.addEventListener('pointercancel', endGesture);

// ---------- Interface ----------
const soundBtn = $('sound');
const syncSound = () => soundBtn.classList.toggle('muted', audio.muted);
soundBtn.addEventListener('click', () => { audio.unlock(); audio.setMuted(!audio.muted); syncSound(); });
syncSound();
let parentSoundEnabled = false;
let parentViewActive = false;
window.addEventListener('message', (event) => {
  if (event.source !== window.parent || event.origin !== window.location.origin) return;
  const message = event.data;
  if (!message || message.type !== 'julklappslekar-dice-state') return;
  parentSoundEnabled = message.soundEnabled === true;
  parentViewActive = message.active === true;
  audio.setMuted(!parentSoundEnabled || !parentViewActive);
  syncSound();
});
clearBtn.addEventListener('click', clearTable);
clearBtn.disabled = true;
// Reroll all dice from the "hand" at the bottom edge of the table.
rerollBtn.addEventListener('click', () => {
  const cx = randRange(bounds.xmin, bounds.xmax) * 0.3;
  rethrowAll({ x: cx, z: bounds.zmax }, { x: randRange(-25, 25), y: 0, z: -randRange(70, 115) });
});
rerollBtn.disabled = true;

// Button thumbnails rendered with the same models.
function renderIcon(type) {
  const s = new THREE.Scene();
  s.environment = scene.environment;
  s.environmentIntensity = 0.7;
  const l = new THREE.DirectionalLight(0xffffff, 2.2);
  l.position.set(-3, 5, 6);
  s.add(l, new THREE.HemisphereLight(0xffffff, 0x333333, 0.4));
  const cam = new THREE.PerspectiveCamera(28, 1, 1, 50);
  cam.position.set(0, 0, 8);
  const parts = TYPE_PARTS[type];
  parts.forEach((k, i) => {
    const kind = getKind(k, maxAniso);
    const m = new THREE.Mesh(kind.geometry, kind.material);
    // Highest value facing the camera, slightly rotated.
    let fi = 0;
    if (kind.vertexValues) {
      const f = kind.faces.findIndex((f) => !f.verts.includes(0));
      fi = f;
    } else {
      fi = kind.faceValues.indexOf(Math.max(...kind.faceValues));
    }
    const n = kind.faces[fi].normal;
    m.quaternion.setFromUnitVectors(n, new THREE.Vector3(0, 0, 1));
    m.quaternion.premultiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.35, 0.45, 0)));
    if (parts.length > 1) { m.scale.setScalar(0.72); m.position.set(i ? 0.75 : -0.75, i ? -0.45 : 0.45, 0); }
    s.add(m);
  });
  const S = 128;
  renderer.setPixelRatio(1);
  renderer.setSize(S, S, false);
  renderer.setClearColor(0x000000, 0);
  renderer.render(s, cam);
  return canvas.toDataURL('image/png');
}

function buildButtons() {
  const wrap = $('dice-buttons');
  const icons = TYPE_ORDER.map((t) => [t, renderIcon(t)]);
  renderer.setPixelRatio(DPR);
  for (const [t, url] of icons) {
    const b = document.createElement('button');
    b.className = 'die-btn';
    b.setAttribute('aria-label', 'Throw ' + t);
    b.innerHTML = `<span class="count"></span><img alt="" src="${url}"><span>${t}</span>`;
    countEls[t] = b.querySelector('.count');
    b.addEventListener('click', () => addDie(t, b));
    wrap.appendChild(b);
  }
}

// ---------- Loop ----------
let last = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;

  const dice = allDice();
  let awake = false;
  for (const d of dice) {
    if (d.body.sleepState !== CANNON.Body.SLEEPING) {
      awake = true;
      const slow = d.body.velocity.length() < 6 && d.body.angularVelocity.length() < 1.5;
      if (slow && now - d.awakeAt > 2500 && !isFlat(d.kind, d.body.quaternion) && d.nudges <= 6) {
        // Die "jitters" leaning on another die or the rim: nudge it so it lies down.
        d.onSleep();
        d.awakeAt = now;
      } else if (now - d.awakeAt > 12000 && d.body.velocity.length() < 8) {
        // Last-resort safeguard against a die that will not settle.
        d.body.sleep();
      }
    }
  }
  if (awake) world.step(STEP, dt, 6);
  audio.setRolling(awake ? rollingLevel : 0);

  for (const d of dice) {
    d.mesh.position.copy(d.body.position);
    d.mesh.quaternion.copy(d.body.quaternion);
    const p = d.body.position;
    if (p.y < -5 || Math.abs(p.x) > 100 || Math.abs(p.z) > 100) {
      d.throwAt({ x: 0, y: 5, z: 0 }, { x: 0, y: 0, z: 0 }, 0.3);
    }
  }

  for (let i = removing.length - 1; i >= 0; i--) {
    const r = removing[i];
    const k = Math.min(1, (now - r.t0) / 200);
    r.die.mesh.scale.setScalar(1 - k * k);
    if (k >= 1) { scene.remove(r.die.mesh); removing.splice(i, 1); }
  }

  const rolling = awake;
  if (wasRolling && !rolling && !removing.length) {
    wasRolling = false;
    showResult();
  } else if (rolling && !wasRolling) {
    markRolling();
  }

  if (awake || removing.length || dirty) {
    renderer.render(scene, camera);
    dirty = false;
  }
}

document.addEventListener('visibilitychange', () => { last = performance.now(); });
new ResizeObserver(layout).observe(stage);

// Startup: prepare the available die model and interface.
requestAnimationFrame(() => {
  setTimeout(() => {
    buildButtons();
    if (embedded) addStartingDie();
    layout();
    $('loading').classList.add('hidden');
    setTimeout(() => $('loading').remove(), 400);
    requestAnimationFrame(frame);
  }, 30);
});
