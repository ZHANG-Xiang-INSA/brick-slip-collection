// T2 · Monolith — hero 3D stage + scrollable index / overview / about sections.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

const MM = 0.001;
const L = 215 * MM, H = 65 * MM, T = 20 * MM;
const MODELS_DIR = './assets/models/';
const PIGMENTS = [
  { key: 'B', name: 'Black' },
  { key: 'R_130', name: 'Red 130' },
  { key: 'R_Y101', name: 'Red Y101' },
];
const DOSAGES = ['0.75', '1.5', '3'];
const STATES = ['Wet', 'Dry'];
const ORDER = [];
for (const p of PIGMENTS) for (const d of DOSAGES) for (const s of STATES) ORDER.push(`${p.key}-${d}-${s}`);

const hero = document.getElementById('top');
const canvas = document.getElementById('scene');
const loaderEl = document.getElementById('loader');
const errorEl = document.getElementById('error');

/* ---------- renderer / scene ---------- */
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.toneMapping = THREE.NeutralToneMapping;
renderer.toneMappingExposure = 1.0;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0xfafaf7);

const camera = new THREE.PerspectiveCamera(34, 1, 0.001, 10);
const ISO = new THREE.Vector3(0.16, 0.085, 0.30);
camera.position.copy(ISO);

const controls = new OrbitControls(camera, canvas);
controls.enableDamping = true; controls.dampingFactor = 0.07;
controls.enableZoom = false;            // wheel scrolls the page; zoom = double-click
controls.enablePan = false;
controls.target.set(0, 0, 0);

scene.add(new THREE.AmbientLight(0xffffff, 1.05));
const key = new THREE.DirectionalLight(0xffffff, 1.15); key.position.set(0.25, 0.4, 0.3); scene.add(key);
const fill = new THREE.DirectionalLight(0xffffff, 0.5); fill.position.set(-0.3, 0.15, -0.2); scene.add(fill);
const rim = new THREE.DirectionalLight(0xffffff, 0.4); rim.position.set(-0.05, 0.3, -0.35); scene.add(rim);

const brick = new THREE.Mesh(new THREE.BoxGeometry(L, H, T), []);
scene.add(brick);

function blobTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(128, 128, 10, 128, 128, 126);
  grad.addColorStop(0, 'rgba(20,19,18,0.42)');
  grad.addColorStop(0.55, 'rgba(20,19,18,0.16)');
  grad.addColorStop(1, 'rgba(20,19,18,0)');
  g.fillStyle = grad; g.fillRect(0, 0, 256, 256);
  return new THREE.CanvasTexture(c);
}
const blob = new THREE.Mesh(
  new THREE.PlaneGeometry(L * 1.45, L * 1.45 * 0.42),
  new THREE.MeshBasicMaterial({ map: blobTexture(), transparent: true, depthWrite: false })
);
blob.rotation.x = -Math.PI / 2;
blob.position.y = -H * 1.15;
scene.add(blob);

/* ---------- materials / model loading ---------- */
const maxAniso = renderer.capabilities.getMaxAnisotropy();
function disposeMaterials(mats) {
  for (const m of mats || []) { m.map?.dispose(); m.normalMap?.dispose(); m.dispose(); }
}
function makeMaterial(loader, dir, tex) {
  const map = loader.load(dir + tex.color);
  map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = maxAniso;
  const normalMap = loader.load(dir + tex.normal); normalMap.anisotropy = maxAniso;
  return new THREE.MeshStandardMaterial({
    map, normalMap, normalScale: new THREE.Vector2(0.6, 0.6), roughness: 0.94, metalness: 0 });
}
let settle = 0;
function loadModel(model) {
  loaderEl.hidden = false;
  const dir = MODELS_DIR + model.id + '/', t = model.textures;
  const mgr = new THREE.LoadingManager(), loader = new THREE.TextureLoader(mgr);
  const mats = [
    makeMaterial(loader, dir, t.edge_short), makeMaterial(loader, dir, t.edge_short),
    makeMaterial(loader, dir, t.edge_long),  makeMaterial(loader, dir, t.edge_long),
    makeMaterial(loader, dir, t.front),      makeMaterial(loader, dir, t.back),
  ];
  mgr.onLoad = () => {
    const old = brick.material;
    brick.material = mats; disposeMaterials(old);
    settle = 1; loaderEl.hidden = true;
  };
  mgr.onError = (url) => { errorEl.hidden = false;
    errorEl.innerHTML = `Failed to load <code>${url}</code>.<br>Serve via a local web server (not file://).`; };
}

/* ---------- sample state ---------- */
let byId = new Map(), idx = 0, switchLock = 0;
const capName = document.getElementById('cap-name');
const cNow = document.getElementById('c-now');

const pad2 = (n) => String(n).padStart(2, '0');
const labelOf = (id) => { const m = byId.get(id); return `${m.pigment_name} · ${m.dosage}% · ${m.state}`; };

function select(i, { push = true } = {}) {
  idx = ((i % ORDER.length) + ORDER.length) % ORDER.length;
  const id = ORDER[idx];
  const m = byId.get(id); if (!m) return;
  capName.style.opacity = 0;
  setTimeout(() => { capName.textContent = labelOf(id); capName.style.opacity = 1; }, 180);
  cNow.textContent = pad2(idx + 1);
  document.querySelectorAll('#dots button').forEach((d) => d.classList.toggle('on', d.dataset.id === id));
  document.querySelectorAll('#index-grid figure').forEach((f) => f.classList.toggle('on', f.dataset.id === id));
  loadModel(m);
  if (push) history.replaceState(null, '', `?m=${id}`);
}
const next = () => select(idx + 1);
const prev = () => select(idx - 1);
function trySwitch(dir) {
  const now = performance.now();
  if (now - switchLock < 400) return;
  switchLock = now;
  dir > 0 ? next() : prev();
}

/* ---------- camera presets / zoom ---------- */
let camAnim = null;
const goTo = (v) => { camAnim = { to: v.clone(), t: 0 }; };
const VIEWS = { front: new THREE.Vector3(0, 0.02, 0.31), back: new THREE.Vector3(0, 0.02, -0.31), iso: ISO };
document.querySelectorAll('#cap [data-view]').forEach((b) =>
  b.addEventListener('click', () => goTo(VIEWS[b.dataset.view])));
let zoomed = false;
canvas.addEventListener('dblclick', () => {
  zoomed = !zoomed;
  const dirv = camera.position.clone().sub(controls.target).normalize();
  goTo(controls.target.clone().add(dirv.multiplyScalar(zoomed ? 0.16 : 0.30)));
});

/* ---------- input ---------- */
window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') { lightbox.hidden = true; return; }
  if (!lightbox.hidden) return;
  if (e.key === 'ArrowRight') trySwitch(1);
  if (e.key === 'ArrowLeft') trySwitch(-1);
});
document.getElementById('btn-next').addEventListener('click', next);
document.getElementById('btn-prev').addEventListener('click', prev);
document.getElementById('btn-state').addEventListener('click', () => {
  const m = byId.get(ORDER[idx]);
  const other = `${m.pigment}-${m.dosage}-${m.state === 'Wet' ? 'Dry' : 'Wet'}`;
  select(ORDER.indexOf(other));
});

/* ---------- dots + inline index ---------- */
function buildDots() {
  const box = document.getElementById('dots');
  box.innerHTML = '';
  ORDER.forEach((id, i) => {
    if (i > 0 && i % 6 === 0) { const g = document.createElement('span'); g.className = 'gap'; box.appendChild(g); }
    const b = document.createElement('button');
    b.dataset.id = id; b.title = labelOf(id); b.innerHTML = '<i></i>';
    b.addEventListener('click', () => select(i));
    box.appendChild(b);
  });
}
function buildIndex() {
  const grid = document.getElementById('index-grid');
  grid.innerHTML = '';
  for (const p of PIGMENTS) {
    const h = document.createElement('div'); h.className = 'group-h';
    h.textContent = `${p.name} — ${p.key}`; grid.appendChild(h);
    for (const s of STATES) for (const d of DOSAGES) {
      const id = `${p.key}-${d}-${s}`;
      const f = document.createElement('figure'); f.dataset.id = id;
      f.innerHTML = `<img src="${MODELS_DIR}${id}/thumb.jpg" alt="${id}" loading="lazy" />` +
        `<figcaption><b>${d}%</b> · ${s}</figcaption>`;
      f.addEventListener('click', () => {
        select(ORDER.indexOf(id));
        hero.scrollIntoView({ behavior: 'smooth' });
      });
      grid.appendChild(f);
    }
  }
}

/* ---------- overview labels (measured on the 1800x1350 photos) ---------- */
const OV_W = 1800, OV_H = 1350;
const OV_PIGS = ['R_Y101', 'R_130', 'B'];
const OV_LAYOUT = {
  front: [
    { state: 'Dry', top: 158, groups: [[123, 575], [660, 1100], [1130, 1610]] },
    { state: 'Wet', top: 663, groups: [[119, 583], [655, 1104], [1140, 1630]] },
  ],
  back: [
    { state: 'Dry', top: 158, groups: [[159, 586], [676, 1089], [1140, 1620]] },
    { state: 'Wet', top: 648, groups: [[154, 593], [670, 1094], [1140, 1630]] },
  ],
};
function overlayHTML(keyName) {
  let html = '';
  for (const row of OV_LAYOUT[keyName]) {
    for (let g = 0; g < 3; g++) {
      const [l, r] = row.groups[g], w = (r - l) / 3;
      for (let p = 0; p < 3; p++) {
        const cx = l + (p + 0.5) * w;
        html += `<div class="lbl" style="left:${(cx / OV_W * 100).toFixed(2)}%;top:${(row.top / OV_H * 100).toFixed(2)}%">` +
          `<span class="pig">${OV_PIGS[g]}</span><span class="sub">${DOSAGES[p]}% · ${row.state}</span></div>`;
      }
    }
  }
  return html;
}
function sizeOverlay(el, refImg) {
  const w = refImg.clientWidth || 800;
  el.style.fontSize = Math.max(5.5, Math.min(20, w * 0.0165)).toFixed(1) + 'px';
}
function initInlineOverviews() {
  document.querySelectorAll('.ovwrap .ovlabels[data-key]').forEach((el) => {
    el.innerHTML = overlayHTML(el.dataset.key);
    const img = el.parentElement.querySelector('img');
    const fit = () => sizeOverlay(el, img);
    fit();
    if (!img.complete) img.addEventListener('load', fit);
  });
}

/* ---------- lightbox ---------- */
const lightbox = document.getElementById('lightbox');
const ovImg = document.getElementById('ov-img');
const ovLabels = document.getElementById('ov-labels');
const ovtFront = document.getElementById('ovt-front');
const ovtBack = document.getElementById('ovt-back');
function setOverview(which) {
  ovtFront.classList.toggle('on', which === 'front');
  ovtBack.classList.toggle('on', which === 'back');
  ovImg.src = which === 'front' ? './assets/overview/front_sleek_overview.jpg'
                                : './assets/overview/back_rustic_overview.jpg';
  ovLabels.innerHTML = overlayHTML(which);
  const fit = () => sizeOverlay(ovLabels, ovImg);
  if (ovImg.complete) fit(); else ovImg.onload = fit;
}
ovtFront.addEventListener('click', () => setOverview('front'));
ovtBack.addEventListener('click', () => setOverview('back'));
document.querySelectorAll('.ovbtn').forEach((b) => b.addEventListener('click', () => {
  setOverview(b.dataset.key); lightbox.hidden = false;
}));
lightbox.querySelector('[data-close]').addEventListener('click', () => { lightbox.hidden = true; });
lightbox.addEventListener('click', (e) => { if (e.target === lightbox) lightbox.hidden = true; });
window.addEventListener('resize', () => {
  document.querySelectorAll('.ovwrap .ovlabels[data-key]').forEach((el) =>
    sizeOverlay(el, el.parentElement.querySelector('img')));
  if (!lightbox.hidden) sizeOverlay(ovLabels, ovImg);
});

/* ---------- loop (paused while hero is off-screen) ---------- */
const clock = new THREE.Clock();
let lastInteract = performance.now();
controls.addEventListener('start', () => { lastInteract = performance.now(); });
canvas.addEventListener('pointerdown', () => { lastInteract = performance.now(); });

function resize() {
  const w = hero.clientWidth, h = hero.clientHeight;
  if (w && h && (canvas.width !== w || canvas.height !== h)) {
    renderer.setSize(w, h, false);
    camera.aspect = w / h; camera.updateProjectionMatrix();
  }
}
let heroVisible = true, running = false;
function tick() {
  if (!heroVisible || document.hidden) { running = false; return; }
  requestAnimationFrame(tick);
  const dt = clock.getDelta();
  if (settle > 0) {
    settle = Math.max(0, settle - dt * 2.2);
    brick.rotation.y = settle * 0.28;
  } else if (performance.now() - lastInteract > 3000) {
    brick.rotation.y += dt * 0.06;
  } else if (Math.abs(brick.rotation.y) > 0.0001 && performance.now() - lastInteract < 300) {
    brick.rotation.y *= 0.94;
  }
  if (camAnim) {
    camAnim.t = Math.min(1, camAnim.t + dt * 2.0);
    camera.position.lerp(camAnim.to, 0.14);
    if (camAnim.t >= 1 && camera.position.distanceTo(camAnim.to) < 0.003) camAnim = null;
  }
  resize(); controls.update(); renderer.render(scene, camera);
}
function ensureRunning() { if (!running) { running = true; clock.getDelta(); requestAnimationFrame(tick); } }
new IntersectionObserver((es) => {
  heroVisible = es[0].isIntersecting;
  if (heroVisible) ensureRunning();
}, { threshold: 0.02 }).observe(hero);
document.addEventListener('visibilitychange', () => { if (!document.hidden && heroVisible) ensureRunning(); });

/* ---------- boot ---------- */
fetch(MODELS_DIR + 'models.json').then((r) => r.json()).then((data) => {
  byId = new Map(data.map((m) => [m.id, m]));
  document.getElementById('c-total').textContent = ORDER.length;
  buildDots(); buildIndex(); initInlineOverviews();
  const want = new URLSearchParams(location.search).get('m');
  select(ORDER.includes(want) ? ORDER.indexOf(want) : 0, { push: !!want });
  resize(); ensureRunning();
}).catch((err) => {
  errorEl.hidden = false;
  errorEl.innerHTML = `Could not load models.json (${err}).<br>Serve via a local web server (not file://).`;
});
