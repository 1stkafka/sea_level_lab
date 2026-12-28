import * as T from './vendor/three-0.188.0.js';
import { START, SURGE, FACILITIES } from './model.js';

const K = 0.06;                         // 해수면 1cm를 화면에서 몇 칸으로 보일지(크게 과장함)
export const yOf = cm => (cm - START.S) * K;
const W = 34, D = 20, FLOOR = -5;       // 모형 받침의 절반 너비, 절반 깊이, 바닥
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const ss = (a, b, x) => { x = clamp((x - a) / (b - a)); return x * x * (3 - 2 * x); };
const mix = (a, b, t) => a + (b - a) * t;
let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const facCm = Object.fromEntries(FACILITIES.map(f => [f.id, f.cm]));
const LV = Object.fromEntries(FACILITIES.map(f => [f.id, yOf(f.cm)])); // 시설이 놓인 땅 높이

/* ---------- 땅 모양 ---------- */
const peak = (x, z, px, pz, h, r) => h * Math.exp(-((x - px) ** 2 + (z - pz) ** 2) / (r * r));
function height(x, z) {
  if (x < -6) {
    let h = -3.4 + ss(-13, -24, x) * 7.4;
    const up = ss(-14, -22, x);
    h += up * (peak(x, z, -28, -7, 9, 7) + peak(x, z, -29, 9, 7, 6.5) + peak(x, z, -23, 1, 3, 5));
    h += up * (Math.sin(x * 1.7 + z) * .28 + Math.sin(z * 1.9 - x * .6) * .28);
    return h;
  }
  const c = 5 + 1.1 * Math.sin(z * .28);
  let beach = mix(-3.4, .25, ss(c - 7, c, x)); beach += clamp((x - c) / 4.2) * 1.5;
  const quay = x < 5.6 ? -3.4 : LV.harbor;
  let h = mix(quay, beach, ss(-6.6, -5.4, z));
  h = mix(h, LV.road, ss(9.7, 10.5, x));
  h = mix(h, mix(LV.subway, LV.houses, ss(-1.6, .4, z)), ss(13.6, 14.4, x));
  h = mix(h, LV.school, ss(19.3, 20.2, x));
  return mix(h, LV.hospital, ss(26.3, 27.2, x));
}

/* ---------- 같은 모양을 한꺼번에 그리는 묶음 ---------- */
const _m = new T.Matrix4(), _q = new T.Quaternion(), _e = new T.Euler(), _p = new T.Vector3(), _s = new T.Vector3(), _c = new T.Color();
class Pool {
  constructor(scene, geo, mat, max) {
    this.items = []; this.mesh = new T.InstancedMesh(geo, mat, max);
    this.mesh.frustumCulled = false; this.mesh.count = 0; this.mesh.userData.pool = this; scene.add(this.mesh);
  }
  add(o) { this.items.push({ ry: 0, rx: 0, rz: 0, on: true, ...o }); this.mesh.count = this.items.length; return this.items.at(-1); }
  write(i, o) {
    const k = o.on ? 1 : 0;
    _q.setFromEuler(_e.set(o.rx, o.ry, o.rz));
    this.mesh.setMatrixAt(i, _m.compose(_p.set(o.x, o.y, o.z), _q, _s.set(o.sx * k, o.sy * k, o.sz * k)));
  }
  flush(colors = true) {
    this.items.forEach((o, i) => { this.write(i, o); if (colors) this.mesh.setColorAt(i, _c.set(o.wet ? o.wet : o.c)); });
    this.mesh.instanceMatrix.needsUpdate = true; this.mesh.boundingSphere = null;
    if (colors && this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }
}

export function create3D(canvas, labelBox, onPick) {
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  let ratio = Math.min(window.devicePixelRatio || 1, 1.5);
  renderer.setPixelRatio(ratio);
  const scene = new T.Scene();
  const camera = new T.PerspectiveCamera(30, 2, 1, 400);
  const orbit = new T.OrbitControls(camera, canvas);
  orbit.enablePan = false; orbit.minDistance = 40; orbit.maxDistance = 130;
  orbit.minPolarAngle = .35; orbit.maxPolarAngle = 1.42; orbit.enableDamping = true;
  const home = () => { orbit.target.set(1.5, 1.5, 0); const far = camera.aspect < 1.45 ? 1.45 / camera.aspect : 1; camera.position.set(-3 * far, 44 * far, 74 * far); orbit.update(); };
  const hemi = new T.HemisphereLight(0xffffff, 0xa9b9a0, 2.1), sun = new T.DirectionalLight(0xfff3dc, 2);
  sun.position.set(-25, 40, 28); scene.add(hemi, sun);
  const flat = c => new T.MeshLambertMaterial({ color: c, flatShading: true });

  /* 땅 */
  const land = new T.PlaneGeometry(W * 2, D * 2, 124, 72).rotateX(-Math.PI / 2).toNonIndexed();
  { const p = land.attributes.position, col = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) p.setY(i, height(p.getX(i), p.getZ(i)));
    for (let i = 0; i < p.count; i += 3) {
      const x = (p.getX(i) + p.getX(i + 1) + p.getX(i + 2)) / 3, z = (p.getZ(i) + p.getZ(i + 1) + p.getZ(i + 2)) / 3, h = height(x, z);
      let c = h < -.2 ? 0xc9b98c : 0x8fc37b;
      if (x < -6) c = h < -.2 ? 0xb7a98a : h < 2 ? 0x86b873 : h < 4.6 ? 0x7da86f : 0x9a9c98;
      else if (x < 10 && z > -6) c = h < -.2 ? 0xd3c08e : 0xf3dfa6;
      else if (x < 10) c = h < 0 ? 0xa9aeb0 : 0xc9ced0;
      _c.set(c).offsetHSL(0, 0, (rnd() - .5) * .025);
      for (let k = 0; k < 3; k++) _c.toArray(col, (i + k) * 3);
    }
    land.setAttribute('color', new T.BufferAttribute(col, 3)); land.computeVertexNormals(); }
  const landMesh = new T.Mesh(land, new T.MeshLambertMaterial({ vertexColors: true, flatShading: true }));
  landMesh.userData.pick = p => p.x < -10 ? 'mountain' : 'land'; scene.add(landMesh);
  /* 받침 옆면 */
  { const v = [], put = (x1, z1, x2, z2) => { const a = height(x1, z1), b = height(x2, z2); v.push(x1, FLOOR, z1, x2, FLOOR, z2, x2, b, z2, x1, FLOOR, z1, x2, b, z2, x1, a, z1); };
    for (let i = 0; i < 124; i++) { const x = -W + i * W / 62, n = x + W / 62; put(x, D, n, D); put(n, -D, x, -D); }
    for (let i = 0; i < 72; i++) { const z = -D + i * D / 36, n = z + D / 36; put(W, n, W, z); put(-W, z, -W, n); }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(new Float32Array(v), 3)); g.computeVertexNormals();
    scene.add(new T.Mesh(g, flat(0xa98f6d))); }

  /* 바다 */
  const wx = 60, wz = 34, top = new T.PlaneGeometry(W * 2 - .1, D * 2 - .1, wx, wz).rotateX(-Math.PI / 2);
  const seaMat = new T.MeshPhongMaterial({ color: 0x2f9fc4, transparent: true, opacity: .84, flatShading: true, shininess: 60, specular: 0x335566 });
  const sea = new T.Mesh(top, seaMat); sea.userData.pick = () => 'sea'; scene.add(sea);
  const sideGeo = new T.BufferGeometry(); sideGeo.setAttribute('position', new T.BufferAttribute(new Float32Array(4 * 18), 3));
  const side = new T.Mesh(sideGeo, new T.MeshBasicMaterial({ color: 0x3a9cc0, transparent: true, opacity: .8, side: T.DoubleSide }));
  side.userData.pick = () => 'sea'; side.frustumCulled = false; scene.add(side);
  { const a = sideGeo.attributes.position, X = W - .05, Z = D - .05, c = [[-X, Z, X, Z], [X, -Z, -X, -Z], [X, Z, X, -Z], [-X, -Z, -X, Z]];
    c.forEach(([x1, z1, x2, z2], i) => [[x1, 0, z1], [x2, 0, z2], [x2, 1, z2], [x1, 0, z1], [x2, 1, z2], [x1, 1, z1]].forEach((q, j) => a.setXYZ(i * 6 + j, ...q))); }

  /* 육지 빙하와 녹은 물길 */
  const GN = 46, ice = new T.PlaneGeometry(20, 38, GN, GN * 2).rotateX(-Math.PI / 2).translate(-24, 0, 0);
  const iceMesh = new T.Mesh(ice, new T.MeshLambertMaterial({ color: 0xf4fbff, flatShading: true, emissive: 0x6fa3bd, emissiveIntensity: .18 }));
  iceMesh.userData.pick = () => 'glacier'; iceMesh.frustumCulled = false; scene.add(iceMesh);
  let iceAt = -1;
  function setIce(m) {
    if (Math.abs(m - iceAt) < .004) return; iceAt = m;
    const p = ice.attributes.position, line = mix(1.6, 8.4, m), thick = mix(1.7, .8, m);
    for (let i = 0; i < p.count; i++) { const h = height(p.getX(i), p.getZ(i)); p.setY(i, h - .35 + clamp((h - line) * .55, 0, thick)); }
    p.needsUpdate = true;
  }
  const river = [[-22.5, -3], [-20.5, -2], [-19, -3.4], [-17, -2.4], [-15.2, -3.2], [-13.4, -2.6]];
  { const v = []; const w = .55;
    for (let i = 0; i < river.length - 1; i++) for (let k = 0; k < 6; k++) {
      const f = t => [mix(river[i][0], river[i + 1][0], t), mix(river[i][1], river[i + 1][1], t)];
      const [x1, z1] = f(k / 6), [x2, z2] = f((k + 1) / 6), y = (x, z) => Math.max(height(x, z - w), height(x, z), height(x, z + w)) + .14, a = y(x1, z1), b = y(x2, z2);
      v.push(x1, a, z1 - w, x1, a, z1 + w, x2, b, z2 + w, x1, a, z1 - w, x2, b, z2 + w, x2, b, z2 - w); }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(new Float32Array(v), 3)); g.computeVertexNormals();
    const r = new T.Mesh(g, new T.MeshBasicMaterial({ color: 0x63c3e6, side: T.DoubleSide })); r.userData.pick = () => 'river'; scene.add(r); }

  /* 건물과 물체 */
  const lam = () => new T.MeshLambertMaterial({ flatShading: true });
  const unitBox = new T.BoxGeometry(1, 1, 1).translate(0, .5, 0);
  const box = new Pool(scene, unitBox, lam(), 520);
  const cone = new Pool(scene, new T.ConeGeometry(.5, 1, 7).translate(0, .5, 0), lam(), 420);
  const roof = new Pool(scene, new T.ConeGeometry(.7071, 1, 4).rotateY(Math.PI / 4).translate(0, .5, 0), lam(), 40);
  const cyl = new Pool(scene, new T.CylinderGeometry(.5, .5, 1, 10).translate(0, .5, 0), lam(), 260);
  const lamp = new Pool(scene, unitBox, new T.MeshBasicMaterial(), 260);
  const floe = new Pool(scene, new T.CylinderGeometry(.5, .42, 1, 7), lam(), 12);
  const all = [box, cone, roof, cyl, lamp];
  const g = {}; // 이름표별 물체 모음: 켜고 끄기, 잠김 표시에 쓴다
  const tag = (key, o) => { (g[key] ||= []).push(o); return o; };
  const B = (key, info, x, y, z, sx, sy, sz, c, more) => tag(key, box.add({ info, x, y, z, sx, sy, sz, c, ...more }));
  const C = (key, info, x, y, z, d, h, c, more) => tag(key, cyl.add({ info, x, y, z, sx: d, sy: h, sz: d, c, ...more }));
  const N = (key, info, x, y, z, d, h, c, more) => tag(key, cone.add({ info, x, y, z, sx: d, sy: h, sz: d, c, ...more }));

  // 해변
  [[7.4, 2, 0xf26b5b], [8.2, 6, 0x3fa7a0], [7.2, 10, 0xf2b134], [8.1, 14, 0x5f8fd6], [7.6, 17.6, 0xf26b5b]].forEach(([x, z, c]) => {
    const y = height(x, z); C('beach', 'beach', x, y, z, .12, 1.7, 0xffffff); N('beach', 'beach', x, y + 1.4, z, 2.5, .8, c); B('beach', 'beach', x + 1.1, y, z + .5, .6, .25, 1.5, 0xffffff); });
  // 항구
  { const y = LV.harbor;
    B('harbor', 'harbor', 5.9, y, -13, .7, .2, 13, 0x7f8a90);
    [[-17, 0xd9633f], [-15.4, 0x3b7fb5], [-13.8, 0xe0a63a]].forEach(([z, c], i) => { B('harbor', 'harbor', 8.6, y, z, 1.1, .9, 1.4, c); if (i < 2) B('harbor', 'harbor', 8.6, y + .9, z, 1.1, .9, 1.4, [0x4a9d8f, 0xd9633f][i]); });
    C('harbor', 'harbor', 7, y, -10, .4, 5, 0xe0a63a); B('harbor', 'harbor', 5.4, y + 4.7, -10, 6, .35, .45, 0xe0a63a); B('harbor', 'harbor', 3.4, y + 2.4, -10, .12, 2.4, .12, 0x56636a);
    B('harbor', 'harbor', 8.4, y, -8, 1.7, 1.5, 1.7, 0xf4f1ea); }
  const boat = [box.add({ info: 'harbor', x: 2.6, y: 0, z: -14, sx: 2, sy: .9, sz: 5.4, c: 0x3a4f63 }), box.add({ info: 'harbor', x: 2.6, y: .9, z: -12.6, sx: 1.5, sy: 1.3, sz: 1.5, c: 0xffffff }), box.add({ info: 'harbor', x: 2.6, y: .9, z: -15, sx: 1.5, sy: .7, sz: 2.4, c: 0xd9633f })];
  // 도로
  const strip = (key, info, x, y) => { B(key, info, x, y - .02, 0, 2.6, .1, D * 2 - .3, 0x59636b); for (let z = -18; z < 19; z += 3) B(key, info, x, y + .09, z, .14, .03, 1.3, 0xffffff); };
  strip('road', 'road', 12, LV.road); strip('upper', 'land', 21.6, LV.school);
  // 지하철 입구와 둘레 가게
  { const y = LV.subway;
    B('subway', 'subway', 16, y, -5, 2.6, 1.3, 2.2, 0xeef2f4); B('subway', 'subway', 15.9, y + 1.3, -5, 3.1, .3, 2.7, 0x2f74c0); B('subway', 'subway', 14.68, y, -5, .12, 1, 1.4, 0x26333c);
    C('subway', 'subway', 14.8, y, -2.9, .16, 2.7, 0x56636a); B('subway', 'subway', 14.8, y + 2.2, -2.9, .25, .9, 1.1, 0x2f74c0);
    [[-9, 2.3, 0xf0b9a0], [-12.4, 3.2, 0xcfdbe3], [-16, 2.6, 0xf3d9a4]].forEach(([z, h, c]) => { B('subway', 'shop', 16.4, y, z, 2.8, h, 2.6, c); B('subway', 'shop', 14.8, y + .9, z, .6, .18, 2.4, 0xd9633f);
      for (let i = -1; i < 2; i++) tag('subway', tag('win', lamp.add({ info: 'shop', x: 16.4 + i * .8, y: y + h - .85, z: z + 1.31, sx: .42, sy: .45, sz: .05, c: 0xffd76a }))); }); }
  // 낮은 집들
  [2.4, 6.2, 10, 13.8, 17.4].forEach((z, r) => [15.4, 18].forEach((x, k) => { const y = LV.houses, c = [0xfff4e0, 0xf6e3d3, 0xe9f0ea][(r + k) % 3];
    B('houses', 'houses', x, y, z, 1.8, 1.4, 2, c); tag('houses', roof.add({ info: 'houses', x, y: y + 1.4, z, sx: 2.2, sy: 1.1, sz: 2.4, c: [0xc75b45, 0x4f7f9c, 0xb8763d][(r * 2 + k) % 3] }));
    tag('houses', tag('win', lamp.add({ info: 'houses', x: x - .35, y: y + .55, z: z + 1.01, sx: .45, sy: .45, sz: .05, c: 0xffd76a }))); }));
  // 학교
  { const y = LV.school; B('school', 'school', 24.6, y, 9, 2.4, 2.6, 7, 0xfbe3b8); B('school', 'school', 24.6, y + 2.6, 9, 2.7, .25, 7.3, 0xc75b45); B('school', 'school', 23.9, y, 9, 2, 3.7, 1.7, 0xf6cf8f); B('school', 'school', 24, y + 3.7, 9, 1, .8, .9, 0xc75b45);
    [6.4, 7.6, 10.4, 11.6].forEach(z => [.6, 1.6].forEach(h => tag('win', lamp.add({ info: 'school', x: 23.37, y: y + h, z, sx: .05, sy: .5, sz: .6, c: 0xffd76a })))); }
  // 아파트
  [[-17, 6], [-12.5, 7.4], [-8, 5.4], [-3.2, 6.6], [1.4, 5]].forEach(([z, h], i) => { const y = LV.school; B('tower', 'tower', 24.7, y, z, 2.3, h, 2.7, [0xe8eef2, 0xdfe7dd, 0xf0e6da][i % 3]); B('tower', 'tower', 24.7, y + h, z, 1.2, .5, 1.2, 0x9fb0bb);
    for (let f = .7; f < h - .5; f += 1.05) for (const d of [-.75, 0, .75]) { tag('win', lamp.add({ info: 'tower', x: 24.7 + d * .95, y: y + f, z: z + 1.36, sx: .42, sy: .5, sz: .05, c: 0xffd76a })); if (d) tag('win', lamp.add({ info: 'tower', x: 23.54, y: y + f, z: z + d, sx: .05, sy: .5, sz: .5, c: 0xffd76a })); } });
  // 병원
  { const y = LV.hospital; B('hospital', 'hospital', 30.6, y, -.6, 4.4, 3.2, 3, 0xffffff); B('hospital', 'hospital', 30.6, y + 3.2, -.6, 2.4, 1.6, 2.4, 0xf3f7f9); B('hospital', 'hospital', 30.6, y + 3.6, .63, 1, .3, .06, 0xe04848); B('hospital', 'hospital', 30.6, y + 3.25, .63, .3, 1, .06, 0xe04848);
    [-1.6, -.55, .55, 1.6].forEach(d => tag('win', lamp.add({ info: 'hospital', x: 30.6 + d, y: y + 1.6, z: .91, sx: .6, sy: .6, sz: .05, c: 0xffd76a }))); }
  // 화력 발전소, 공장
  const stacks = [];
  [[29.4, -5.6], [32, -9], [29.4, -12.2], [32, -15.2], [29.4, -18.2], [32, -18.6]].forEach(([x, z], i) => { const y = LV.hospital, k = 'plant' + i;
    B(k, 'plant', x, y, z, 2, 1.7, 2, 0x8d979e); B(k, 'plant', x, y + 1.7, z, 2.2, .2, 2.2, 0x5d686f); C(k, 'plant', x + .4, y + 1.7, z, .75, 3.3, 0xe9e4dc); C(k, 'plant', x + .4, y + 4.3, z, .8, .5, 0xd64b3c); stacks.push({ kind: 'plant', i, x: x + .4, y: y + 5.1, z }); });
  [[29.2, 4], [32, 4.6], [29.2, 7.6], [32, 8.2], [29.2, 11.2], [32, 11.8]].forEach(([x, z], i) => { const y = LV.hospital, k = 'fac' + i;
    B(k, 'factory', x, y, z, 2.2, 1.3, 2.4, 0xc98a6a); for (const d of [-.7, .1, .9]) B(k, 'factory', x, y + 1.3, z + d, 2.2, .55, .35, 0x8f5a42); C(k, 'factory', x - .6, y + 1.2, z - .6, .5, 2.2, 0x7b4b38); stacks.push({ kind: 'fac', i, x: x - .6, y: y + 3.5, z: z - .6 }); });
  // 풍력, 태양광
  const blades = [];
  [[-3, -16], [-6.5, -11], [-1.5, -7], [-6, -2], [-1, 3], [-6.5, 7]].forEach(([x, z], i) => { const k = 'wind' + i; C(k, 'wind', x, -3.4, z, .42, 10.4, 0xffffff); B(k, 'wind', x, 6.8, z + .1, .5, .5, 1, 0xe6edf0);
    for (let a = 0; a < 3; a++) { const o = B(k, 'wind', x, 7.05, z + .7, .3, 3, .1, 0xffffff, { a }); blades.push(o); } });
  [[23.6, 14.6], [25.2, 14.6], [23.6, 16.6], [25.2, 16.6], [23.6, 18.6], [25.2, 18.6]].forEach(([x, z], i) => { B('wind' + i, 'solar', x, LV.school + .35, z, 1.4, .12, 1.7, 0x24508f, { rx: .42 }); B('wind' + i, 'solar', x, LV.school, z - .3, .15, .6, .15, 0x8b979e); });
  // 나무
  const spots = [];
  for (let i = 0; i < 42; i++) spots.push([27.8 + rnd() * 5.6, 13.6 + rnd() * 6]);
  for (let i = 0; i < 90; i++) { const x = -21 + rnd() * 5.4, z = -18.5 + rnd() * 37; if (Math.abs(z + 2.8) > 1.6 && height(x, z) > 1.2 && height(x, z) < 5.4) spots.push([x, z]); }
  spots.sort((a, b) => ((a[0] * 7.3 + a[1] * 3.1) % 1) - ((b[0] * 7.3 + b[1] * 3.1) % 1));
  const trees = spots.map(([x, z], i) => { const y = height(x, z) - .1, h = 1.3 + rnd() * .9; return [cyl.add({ info: 'tree', x, y, z, sx: .22, sy: .6, sz: .22, c: 0x8a6240 }), cone.add({ info: 'tree', x, y: y + .45, z, sx: h * .85, sy: h * 1.25, sz: h * .85, c: [0x3f8f5a, 0x4c9f5f, 0x2f7d55][i % 3] })]; });
  // 떠 있는 얼음
  const floes = [[-9, 12, 3.4], [-4.5, 15.5, 2.4], [-10.5, 5.5, 2.6], [-2, 11, 1.9], [-10, -15.5, 3], [-7.5, 17.4, 1.8]].map(([x, z, r], i) => floe.add({ info: 'seaice', x, z, y: 0, r, ry: i, sx: r, sy: .7, sz: r * .85, c: 0xf7fdff }));

  /* 자동차 */
  const cars = new Pool(scene, unitBox, lam(), 220), CARN = 52, BUSN = 8, car = [];
  for (let i = 0; i < CARN + BUSN; i++) { const bus = i >= CARN; car.push({ bus, up: i % 2, dir: (i >> 1) % 2 ? 1 : -1, z0: ((i * 7.31) % 38), v: 2.4 + (i % 5) * .35, a: cars.add({ sx: bus ? .95 : .78, sy: bus ? 1.1 : .42, sz: bus ? 2.6 : 1.4, x: 0, y: 0, z: 0, c: 0xffffff, info: 'car' }), b: cars.add({ sx: bus ? .97 : .66, sy: bus ? .4 : .34, sz: bus ? 2.3 : .75, x: 0, y: 0, z: 0, c: 0xdff1f7, info: 'car' }) }); }

  /* 매연, 온실가스, 열 */
  const PUFF = 7, smoke = new T.InstancedMesh(new T.IcosahedronGeometry(.5, 0), new T.MeshLambertMaterial({ color: 0x7c8388, transparent: true, opacity: .62, flatShading: true }), stacks.length * PUFF);
  smoke.frustumCulled = false; scene.add(smoke);
  const GN2 = 170, ghg = new T.InstancedMesh(new T.OctahedronGeometry(.3, 0), new T.MeshBasicMaterial({ color: 0x8a5fd0 }), GN2);
  ghg.userData.pick = () => 'ghg'; ghg.frustumCulled = false; scene.add(ghg);
  for (let i = 0; i < GN2; i++) ghg.setMatrixAt(i, _m.makeTranslation((rnd() * 2 - 1) * (W - 2), 15.5 + rnd() * 2.4, (rnd() * 2 - 1) * (D - 2)));
  const HN = 26, heat = new T.InstancedMesh(new T.ConeGeometry(.42, 1.5, 5), new T.MeshBasicMaterial({ color: 0xf0603a }), HN);
  heat.userData.pick = () => 'heat'; heat.frustumCulled = false; scene.add(heat);
  const heatP = Array.from({ length: HN }, (_, i) => ({ x: (rnd() * 2 - 1) * 29, z: (rnd() * 2 - 1) * 16, t: rnd(), k: ((i * 7) % HN) / HN }));
  let showGas = true;

  /* 비 */
  const RN = 500, rain = new T.LineSegments(new T.BufferGeometry(), new T.LineBasicMaterial({ color: 0xd4e6ef, transparent: true, opacity: .55 }));
  { const v = new Float32Array(RN * 6); for (let i = 0; i < RN; i++) { const x = (rnd() * 2 - 1) * W, y = rnd() * 26, z = (rnd() * 2 - 1) * D; v.set([x, y, z, x - .7, y + 1.6, z], i * 6); } rain.geometry.setAttribute('position', new T.BufferAttribute(v, 3)); rain.visible = false; rain.frustumCulled = false; scene.add(rain); }

  /* 눈금자 */
  { const c = document.createElement('canvas'); c.width = 330; c.height = 1024; const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, 330, 1024); x.strokeStyle = '#12324a'; x.lineWidth = 8; x.strokeRect(4, 4, 322, 1016);
    x.fillStyle = '#12324a'; x.textAlign = 'right'; x.textBaseline = 'middle';
    const pos = v => 984 - v / 100 * 944;
    for (let v = 0; v <= 100; v += 5) { x.fillRect(8, pos(v) - (v % 20 ? 2 : 4), v % 20 ? 40 : 76, v % 20 ? 5 : 11); if (v % 20 === 0) { x.font = 'bold 118px sans-serif'; x.fillText(v, 312, Math.min(966, Math.max(62, pos(v)))); } }
    const tex = new T.CanvasTexture(c); tex.colorSpace = T.SRGBColorSpace; tex.anisotropy = 4;
    const h = 100 * K / 944 * 1024, r = new T.Mesh(new T.PlaneGeometry(h * 330 / 1024, h), new T.MeshBasicMaterial({ map: tex, side: T.DoubleSide }));
    r.position.set(-1, yOf(0) - 40 / 1024 * h + h / 2, D + .25); r.userData.pick = () => 'ruler'; scene.add(r); }

  /* 이름표 */
  const spot = { beach: [8, LV.beach + 2.6, 12], harbor: [7, LV.harbor + 5.8, -12], road: [12, LV.road + 1.4, 18], subway: [16, LV.subway + 3.2, -5], houses: [16.8, LV.houses + 3.2, 7], school: [24.4, LV.school + 5, 9], hospital: [30.6, LV.hospital + 5.6, -.6] };
  const labels = FACILITIES.map(f => { const el = document.createElement('div'); el.className = 'tag3d'; el.textContent = f.name; labelBox.append(el); return { f, el, p: new T.Vector3(...spot[f.id]) }; });

  /* ---------- 상태 반영 ---------- */
  const ref = s => ({ ...s, actions: s.actions });
  let goal = ref({ ...START, actions: {} }), cur = { S: START.S, T: START.T }, storm = 0, stormT = 0, stormEnd = null, dirty = true, busy = 0;
  let nGas = 10, nEv = 0, nBus = 1, coastWet = false;
  const skyA = new T.Color(0xcfeaf5), skyB = new T.Color(0xf6cfa6), dark = new T.Color(0x71828e), bg = new T.Color();
  function apply() {
    const a = goal.actions, n = k => a[k] || 0;
    const on = (k, v) => (g[k] || []).forEach(o => { o.on = v; });
    const plants = 1 + n('plant'), renew = n('renew'), facs = 1 + n('factory');
    for (let i = 0; i < 6; i++) { on('plant' + i, i < plants); on('fac' + i, i < facs); on('wind' + i, i < renew); }
    stacks.forEach(s => { s.on = s.kind === 'plant' ? s.i < Math.min(6, plants) - renew : s.i < facs; });
    const gas = 10 + n('car') * 3 - n('transit') * 2, ev = Math.min(n('ev') * 3, CARN - 4);
    nEv = ev; nGas = clamp(gas - ev, 0, CARN - ev); nBus = Math.min(BUSN, 1 + n('transit'));
    const lit = clamp(.5 + (n('waste') - n('save')) * .12, .08, 1);
    (g.win || []).forEach((o, i) => { const l = ((i * 37) % 100) / 100 < lit; o.c = l ? 0xffd24d : 0x55707f; });
    trees.forEach((t, i) => t.forEach(o => { o.on = i < 34 + n('forest') * 9; }));
    dirty = true;
  }
  function wetCheck(level) {
    FACILITIES.forEach(({ id, cm }) => { const w = level >= cm; const st = labels.find(l => l.f.id === id);
      if (st.w !== w) { st.w = w; st.el.classList.toggle('wet', w); st.el.textContent = w ? `${st.f.name} 잠김` : st.f.name;
        (g[id] || []).forEach((o, i) => { if (o.hy === undefined) { o.hy = o.y; o.hz = o.rz; } o.wet = w ? _c.set(o.c).lerp(dark, .55).getHex() : 0; if (id !== 'road') { o.rz = o.hz + (w ? (i % 2 ? .07 : -.05) : 0); o.y = o.hy - (w ? .25 : 0); } }); dirty = true; if (id === 'road') coastWet = w; } });
  }
  function drawCars(t) {
    car.forEach((k, i) => {
      const on = k.bus ? i - CARN < nBus : i < nGas + nEv, ev = !k.bus && i >= nGas, up = k.up || coastWet;
      const span = 38, z = (((k.z0 + t * k.v) % span) - 19) * k.dir, x = (up ? 21.6 : 12) + k.dir * .65, y = (up ? LV.school : LV.road) + .16;
      Object.assign(k.a, { on, x, y, z, c: k.bus ? 0x2f74c0 : ev ? 0x35c2a1 : [0xe2563f, 0xe98a3c, 0xb9473a][i % 3], info: k.bus ? 'bus' : ev ? 'ev' : 'car' });
      Object.assign(k.b, { on, x, y: y + (k.bus ? .55 : .42), z, info: k.a.info });
    });
    cars.flush();
  }

  /* ---------- 그리기 ---------- */
  let last = 0, time = 0, live = false, slow = 0, frames = 0, fpsT = 0, fps = 60;
  const v3 = new T.Vector3(), still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  function frame(now) {
    if (!live) return; requestAnimationFrame(frame);
    const dt = Math.min(.1, (now - last) / 1000 || 0); last = now; draw(dt);
    frames++; fpsT += dt; if (fpsT > 2) { fps = frames / fpsT; frames = fpsT = 0; if (fps < 26 && ratio > .7) { if (++slow > 1) { ratio = Math.max(.7, ratio * .8); renderer.setPixelRatio(ratio); slow = 0; } } else slow = 0; }
  }
  function draw(dt) {
    time += still ? 0 : dt;
    const e = 1 - Math.exp(-dt * 2.2); cur.S += (goal.S - cur.S) * e; cur.T += (goal.T - cur.T) * e;
    if (stormT > 0) { stormT -= dt; storm += ((stormT > 1.2 ? 1 : 0) - storm) * (1 - Math.exp(-dt * 2.4)); if (stormT <= 0) { storm = 0; const f = stormEnd; stormEnd = null; f?.(); } }
    const level = cur.S + SURGE * storm, y = yOf(level) + .02, heatK = clamp((cur.T - 1.3) / 3.1);
    wetCheck(goal.S - cur.S < .4 && storm < .02 ? goal.S : level + (storm > .9 ? .5 : 0));
    // 바다
    sea.position.y = y; const p = top.attributes.position, amp = .06 + storm * .3;
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i); p.setY(i, Math.sin(x * .55 + time * 1.3) * amp + Math.sin(z * .7 - time * 1.05 + x * .2) * amp * .7); }
    p.needsUpdate = true; side.position.y = FLOOR; side.scale.y = y - FLOOR;
    seaMat.color.setHSL(mix(.545, .5, heatK), mix(.6, .5, storm * .7), mix(.47, .36, storm));
    setIce(clamp((cur.S - START.S) / 70));
    floes.forEach((o, i) => { const k = 1 - heatK * .8; o.sx = o.r * k; o.sz = o.r * .85 * k; o.sy = .7 * k; o.y = y + .1 * k + Math.sin(time * .9 + i) * .05; o.rz = Math.sin(time * .7 + i * 2) * (.02 + storm * .1); }); floe.flush(floe.first !== true); floe.first = true;
    boat.forEach((o, i) => { o.y = y - .3 + (i ? .9 : 0) + Math.sin(time) * .05 * (1 + storm * 4); }); 
    blades.forEach(o => { o.rz = time * (1.2 + storm * 3) + o.a * 2.0944; });
    if (dirty) { all.forEach(q => q.flush()); dirty = false; }
    else { box.items.forEach((o, i) => { if (o.a !== undefined || boat.includes(o)) box.write(i, o); }); box.mesh.instanceMatrix.needsUpdate = true; }
    drawCars(time);
    // 매연
    stacks.forEach((s, i) => { for (let j = 0; j < PUFF; j++) { const t = (time * .22 + j / PUFF + i * .13) % 1, k = s.on ? Math.sin(t * Math.PI) * (1 + t * 1.6) : 0; smoke.setMatrixAt(i * PUFF + j, _m.makeScale(k, k, k).setPosition(s.x - t * t * 3, s.y + t * 3.6, s.z + Math.sin(j * 2.1) * .4 * t)); } }); smoke.instanceMatrix.needsUpdate = true;
    // 온실가스와 열
    ghg.visible = heat.visible = showGas; ghg.count = Math.round(mix(46, GN2, heatK)); ghg.position.y = Math.sin(time * .5) * .3;
    const catchP = mix(.45, .85, heatK);
    heatP.forEach((h, i) => { const t = (h.t + time * .09) % 1, back = h.k < catchP; let yy, k = 1, f = 0;
      if (t < .5) yy = mix(6, 15, t * 2); else if (back) { yy = mix(15, 7, (t - .5) * 2); f = Math.PI; } else { yy = mix(15, 23, (t - .5) * 2); k = 1 - (t - .5) * 2; }
      k *= clamp(Math.min(t, 1 - t) * 10); _q.setFromEuler(_e.set(f, 0, 0)); heat.setMatrixAt(i, _m.compose(_p.set(h.x + (back && t > .5 ? 1 : 0), yy, h.z), _q, _s.set(k, k, k))); }); heat.instanceMatrix.needsUpdate = true;
    // 하늘
    bg.copy(skyA).lerp(skyB, heatK * .9).lerp(dark, storm * .8); scene.background = bg; hemi.intensity = 2.1 - storm * .8; sun.intensity = 2 - storm * 1.2; sun.color.setRGB(1, mix(.95, .84, heatK), mix(.88, .66, heatK));
    rain.visible = storm > .15; if (rain.visible) { const r = rain.geometry.attributes.position; for (let i = 0; i < RN; i++) { let yy = r.getY(i * 2) - dt * 30; if (yy < -1) yy += 27; r.setY(i * 2, yy); r.setY(i * 2 + 1, yy + 1.6); } r.needsUpdate = true; }
    orbit.update(); renderer.render(scene, camera);
    const w = canvas.clientWidth, h = canvas.clientHeight;
    labels.forEach(l => { v3.copy(l.p).project(camera); l.el.style.transform = `translate(${((v3.x + 1) / 2 * w).toFixed(1)}px,${((1 - v3.y) / 2 * h).toFixed(1)}px) translate(-50%,-100%)`; });
  }
  let fitted = false;
  function resize() { const w = canvas.parentElement.clientWidth, h = canvas.parentElement.clientHeight; if (!w || !h) return; renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); if (!fitted) { fitted = true; home(); } }
  new ResizeObserver(resize).observe(canvas.parentElement); resize();

  /* 누르기 */
  const ray = new T.Raycaster(), m2 = new T.Vector2(); let down = null;
  canvas.addEventListener('pointerdown', e => { down = [e.clientX, e.clientY]; });
  canvas.addEventListener('pointerup', e => {
    if (!down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 7) return;
    const r = canvas.getBoundingClientRect(); m2.set((e.clientX - r.left) / r.width * 2 - 1, 1 - (e.clientY - r.top) / r.height * 2); ray.setFromCamera(m2, camera);
    [box, cone, roof, cyl, lamp, floe, cars].forEach(q => { q.mesh.boundingSphere = null; });
    const hit = ray.intersectObjects(scene.children, false).find(h => h.object.visible && (h.object.userData.pool || h.object.userData.pick)); if (!hit) return onPick(null);
    const q = hit.object.userData.pool; onPick(q ? q.items[hit.instanceId].info : hit.object.userData.pick(hit.point), e.clientX - r.left, e.clientY - r.top);
  });
  canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); live = false; canvas.dispatchEvent(new CustomEvent('lost3d')); });

  apply();
  return {
    kind: '3d',
    update(s, jump) { goal = ref(s); if (jump) { cur = { S: s.S, T: s.T }; } apply(); },
    storm(done) { stormT = 7; stormEnd = done; },
    cancelStorm() { stormT = 0; storm = 0; stormEnd = null; },
    gas(v) { showGas = v; }, home,
    start() { if (!live) { live = true; last = performance.now(); requestAnimationFrame(frame); } }, stop() { live = false; },
    get fps() { return fps; }, draw, info: renderer.info,
    async photo() { cur = { S: goal.S, T: goal.T }; draw(0); const c = document.createElement('canvas'); c.width = 640; c.height = 360; const s = canvas, k = Math.max(640 / s.width, 360 / s.height), w = s.width * k, h = s.height * k; c.getContext('2d').drawImage(s, (640 - w) / 2, (360 - h) / 2, w, h); return c.toDataURL('image/jpeg', .72); },
  };
}
