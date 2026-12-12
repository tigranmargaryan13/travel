import '../site';
import * as THREE from 'three';
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { CHAPTERS, sampleCamera, altitudeAt } from './path';
import { createSky } from './sky';
import { createOcean } from './ocean';
import { createClouds } from './clouds';
import { createSeaplane } from './plane';
import { createIslands } from './islands';
import { createUnderwater } from './underwater';

gsap.registerPlugin(ScrollTrigger);

const $ = <T extends HTMLElement>(s: string) => document.querySelector<T>(s)!;
const frame = () => new Promise<void>((r) => requestAnimationFrame(() => r()));
const sstep = THREE.MathUtils.smoothstep;
const N = CHAPTERS.length - 1;

const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const mobile = window.matchMedia('(max-width: 820px), (pointer: coarse)').matches || (navigator.hardwareConcurrency ?? 8) <= 4;
const Q = mobile
  ? { clouds: 34, corals: 240, fish: 120, snow: 450, rays: 9, palms: 26, maxPR: 1.5 }
  : { clouds: 64, corals: 420, fish: 300, snow: 1400, rays: 16, palms: 48, maxPR: 2 };

// ---------- DOM ----------
const loader = $('[data-loader]');
const loaderStatus = $('[data-loader-status]');
const loaderBar = $('[data-loader-bar]');
const header = $('[data-header]');
const railMarker = $('[data-rail-marker]');
const railValue = $('[data-rail-value]');
const railLabel = $('[data-rail-label]');
const cue = $('[data-cue]');
const resurface = $<HTMLButtonElement>('[data-resurface]');
const soundBtn = $<HTMLButtonElement>('[data-sound]');
const sections = [...document.querySelectorAll<HTMLElement>('[data-chapter]')];
const chapterTexts = sections.map((s) => s.querySelector<HTMLElement>('[data-chapter-text]'));
const railTicks = [...document.querySelectorAll<HTMLButtonElement>('[data-rail-tick]')];
const markerEls = [...document.querySelectorAll<HTMLElement>('[data-marker]')];

const lenis = (window as any).__lenis as import('lenis').default | undefined;

// ---------- scroll → chapter float ----------
let tops: number[] = [];
const measure = () => { tops = sections.map((s) => s.getBoundingClientRect().top + window.scrollY); };
function chapterFloat(y: number) {
  if (y <= tops[0]) return 0;
  for (let i = 0; i < N; i++) if (y < tops[i + 1]) return i + (y - tops[i]) / (tops[i + 1] - tops[i]);
  return N;
}
const scrollToChapter = (i: number) => {
  const y = tops[i] ?? 0;
  if (lenis) lenis.scrollTo(y, { duration: Math.min(4, 1.2 + Math.abs(i - curC) * 0.5) });
  else window.scrollTo({ top: y, behavior: reduce ? 'auto' : 'smooth' });
};
railTicks.forEach((b) => b.addEventListener('click', () => scrollToChapter(Number(b.dataset.railTick))));
resurface.addEventListener('click', () => scrollToChapter(0));
cue.addEventListener('click', () => scrollToChapter(1));

// ---------- palette by chapter ----------
const C = (h: string) => new THREE.Color(h);
const SKY_KEYS = [
  { c: 0, top: C('#8fc4e4'), hor: C('#edf6f8'), sun: C('#fff1db'), sunI: 1, dir: new THREE.Vector3(-0.42, 0.62, -0.66), fog: 0.000052 },
  { c: 1, top: C('#7ab7df'), hor: C('#e6f2f5'), sun: C('#fff1db'), sunI: 1, dir: new THREE.Vector3(-0.5, 0.55, -0.67), fog: 0.00006 },
  { c: 2, top: C('#77acd6'), hor: C('#f1e9dc'), sun: C('#ffe6c4'), sunI: 1.05, dir: new THREE.Vector3(-0.75, 0.3, -0.5), fog: 0.00008 },
  { c: 3, top: C('#34497f'), hor: C('#f3a57c'), sun: C('#ffb27a'), sunI: 1.7, dir: new THREE.Vector3(-0.985, 0.035, -0.17), fog: 0.00011 },
];
const UW_KEYS = [
  { d: 0, fog: C('#2aa0b4'), top: C('#a6ecee'), den: 0.042 },
  { d: 5, fog: C('#17839e'), top: C('#86dce2'), den: 0.042 },
  { d: 30, fog: C('#0b4c72'), top: C('#45a6c6'), den: 0.036 },
  { d: 42, fog: C('#07385c'), top: C('#3591b8'), den: 0.033 },
];
function lerpKeys<T extends Record<string, any>>(keys: T[], k: keyof T, x: number) {
  let i = 0;
  while (i < keys.length - 2 && x > keys[i + 1][k]) i++;
  const a = keys[i], b = keys[i + 1];
  const f = THREE.MathUtils.clamp((x - a[k]) / (b[k] - a[k]), 0, 1);
  return { a, b, f: f * f * (3 - 2 * f) };
}

// ---------- UI state (works with or without WebGL) ----------
let curC = 0;
let lastAltText = '';
let toneLight = false;
function updateUI(c: number, alt: number) {
  railMarker.style.setProperty('--p', String(c / N));
  const a = Math.round(alt);
  const shown = Math.abs(a) >= 100 ? Math.round(a / 10) * 10 : a;
  const txt = shown === 0 ? '0 m' : `${shown < 0 ? '−' : ''}${Math.abs(shown).toLocaleString('en-US')} m`;
  if (txt !== lastAltText) {
    railValue.textContent = txt;
    railLabel.textContent = shown > 0 ? 'Altitude' : shown < 0 ? 'Depth' : 'Sea level';
    lastAltText = txt;
  }
  const active = Math.round(c);
  railTicks.forEach((t, i) => t.classList.toggle('is-active', i === active));
  chapterTexts.forEach((el, i) => {
    if (!el || i === N) return;
    const d = c - i;
    const o = i === 0 && d < 0 ? 1 : 1 - sstep(Math.abs(d), 0.28, 0.52);
    el.style.opacity = o.toFixed(3);
    el.style.transform = `translate3d(0, ${(-d * 46).toFixed(1)}px, 0)`;
    el.style.visibility = o < 0.01 ? 'hidden' : 'visible';
  });
  const light = c > 0.55;
  if (light !== toneLight) { document.body.classList.toggle('tone-light', light); toneLight = light; }
  header.classList.toggle('is-deep', c > 3.4);
  cue.classList.toggle('is-hidden', c > 0.08);
  resurface.classList.toggle('is-visible', c > 0.7);
  soundBtn.classList.toggle('is-away', c > 5.5);
  document.documentElement.style.setProperty('--c', c.toFixed(3));
}

function onScrollUI() {
  curC = chapterFloat(window.scrollY);
  if (!gl) updateUI(curC, altitudeAt(curC));
}

// ---------- WebGL ----------
let gl = false;
function hasWebGL() {
  try { const c = document.createElement('canvas'); return !!c.getContext('webgl2'); } catch { return false; }
}

async function init() {
  measure();
  window.addEventListener('resize', measure);
  ScrollTrigger.addEventListener('refresh', measure);
  if (lenis) {
    lenis.on('scroll', ScrollTrigger.update);
    gsap.ticker.add((t) => lenis.raf(t * 1000));
    gsap.ticker.lagSmoothing(0);
  }
  window.addEventListener('scroll', onScrollUI, { passive: true });
  onScrollUI();

  // chapter reveal animations
  if (!reduce) {
    sections.forEach((s) => {
      const items = s.querySelectorAll('[data-reveal]');
      if (!items.length) return;
      gsap.from(items, {
        y: 28, opacity: 0, duration: 1.1, ease: 'power3.out', stagger: 0.08,
        scrollTrigger: { trigger: s, start: 'top 70%', toggleActions: 'play none none reverse' },
      });
    });
  }

  if (!hasWebGL()) {
    document.body.classList.add('no-webgl');
    loader.classList.add('is-done');
    updateUI(curC, altitudeAt(curC));
    return;
  }
  gl = true;

  const status = async (msg: string, p: number) => {
    loaderStatus.textContent = msg;
    loaderBar.style.transform = `scaleX(${p})`;
    await frame();
  };

  await status('Charting the atolls…', 0.1);
  const canvas = $<HTMLCanvasElement>('[data-scene]');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: !mobile, powerPreference: 'high-performance', alpha: false });
  let pr = Math.min(window.devicePixelRatio || 1, Q.maxPR);
  renderer.setPixelRatio(pr);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 1.0;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(mobile ? 62 : 52, 1, 0.5, 150000);
  const fog = new THREE.FogExp2(0xffffff, 0.0001);
  scene.fog = fog;

  const U: Record<string, THREE.IUniform> = {
    uTime: { value: 0 },
    uSunDir: { value: new THREE.Vector3(0, 1, 0) },
    uSunColor: { value: new THREE.Color() },
    uSkyTop: { value: new THREE.Color() },
    uSkyHorizon: { value: new THREE.Color() },
    uFogColor: { value: new THREE.Color() },
    uFogDensity: { value: 0.0001 },
    uUnder: { value: 0 },
    uDeepTop: { value: new THREE.Color() },
  };

  const sky = createSky(U);
  scene.add(sky);
  const ocean = createOcean(U);
  scene.add(ocean.mesh);

  await status('Raising the islands…', 0.3);
  const islands = createIslands(Q);
  scene.add(islands.group);

  await status('Drawing the clouds…', 0.45);
  const clouds = createClouds(U, Q.clouds);
  scene.add(clouds.mesh);

  await status('Fuelling the seaplane…', 0.55);
  const plane = createSeaplane();
  scene.add(plane.group);

  await status('Growing the reef…', 0.7);
  const uw = createUnderwater(U, Q);
  scene.add(uw.group);

  const hemi = new THREE.HemisphereLight(0xcfe9f1, 0x2a6f7a, 1.2);
  const sun = new THREE.DirectionalLight(0xffffff, 2);
  scene.add(hemi, sun, sun.target);

  await status('Warming the lagoon…', 0.85);

  // markers anchored in the scene
  const markerPos: Record<string, () => THREE.Vector3> = {
    plane: () => plane.group.position.clone().add(new THREE.Vector3(0, 4, 0)),
    atoll: () => new THREE.Vector3(-560, 0, -620),
    atoll2: () => new THREE.Vector3(-3100, 0, -1600),
    resort: () => new THREE.Vector3(0, 10, 0),
    lagoon: () => new THREE.Vector3(-150, 0, -150),
    sun: () => camera.position.clone().add(U.uSunDir.value.clone().multiplyScalar(500)),
    reef: () => new THREE.Vector3(-8, -7.5, 150),
    manta: () => uw.mantaPos().clone().add(new THREE.Vector3(0, 2.5, 0)),
  };
  const markers = markerEls.map((el) => ({
    el, get: markerPos[el.dataset.marker!], from: Number(el.dataset.from), to: Number(el.dataset.to),
  }));

  // ---------- resize ----------
  let W = 0, H = 0;
  const resize = () => {
    const w = window.innerWidth, h = window.innerHeight;
    if (w === W && Math.abs(h - H) < 120 && W) return; // ignore mobile URL-bar jitter
    W = w; H = h;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.fov = w / h < 0.8 ? 64 : 52;
    camera.updateProjectionMatrix();
  };
  resize();
  window.addEventListener('resize', resize);

  // pointer parallax
  const mouse = new THREE.Vector2();
  const mouseS = new THREE.Vector2();
  if (!reduce) window.addEventListener('pointermove', (e) => mouse.set(e.clientX / window.innerWidth - 0.5, e.clientY / window.innerHeight - 0.5), { passive: true });

  // ---------- frame ----------
  const pos = new THREE.Vector3(), look = new THREE.Vector3(), side = new THREE.Vector3(), v = new THREE.Vector3();
  const tmpC = new THREE.Color();
  let lastT = performance.now();
  let time = 0, frames = 0, acc = 0;
  let audio: ReturnType<typeof import('./audio').createAmbience> | null = null;

  soundBtn.addEventListener('click', async () => {
    if (!audio) audio = (await import('./audio')).createAmbience();
    const on = await audio.toggle();
    soundBtn.setAttribute('aria-pressed', String(on));
    soundBtn.classList.toggle('is-on', on);
  });

  const descentEl = $('[data-descent]');

  function render() {
    const now = performance.now();
    const dt = Math.min((now - lastT) / 1000, 0.1);
    lastT = now;
    time += dt * (reduce ? 0.3 : 1);
    const c = curC;
    let alt = altitudeAt(c);

    // past the descent: the canvas is covered, skip the GPU work
    const rect = descentEl.getBoundingClientRect();
    const covered = rect.bottom < -10;

    sampleCamera(c, pos, look);
    mouseS.lerp(mouse, 0.04);
    if (!reduce) {
      const amp = 0.4 + Math.min(Math.abs(pos.y), 600) * 0.03;
      side.subVectors(look, pos).normalize().cross(THREE.Object3D.DEFAULT_UP).normalize();
      pos.addScaledVector(side, mouseS.x * amp);
      pos.y += -mouseS.y * amp * 0.5 + Math.sin(time * 0.5) * (pos.y < 0 ? 0.25 : pos.y < 10 ? 0.06 : 1.2);
    }
    camera.position.copy(pos);
    camera.lookAt(look);
    if (c > 3 && c < 4 && pos.y >= 0) alt = 0;
    const under = pos.y < 0;
    const depth = Math.max(0, -pos.y);
    camera.near = under ? 0.1 : THREE.MathUtils.clamp(pos.y * 0.004, 0.1, 5);
    camera.far = under ? 1500 : 150000;
    camera.updateProjectionMatrix();

    // palette
    U.uUnder.value = under ? 1 : 0;
    const s = lerpKeys(SKY_KEYS, 'c', Math.min(c, 3));
    U.uSkyTop.value.copy(s.a.top).lerp(s.b.top, s.f);
    U.uSkyHorizon.value.copy(s.a.hor).lerp(s.b.hor, s.f);
    U.uSunColor.value.copy(s.a.sun).lerp(s.b.sun, s.f).multiplyScalar(THREE.MathUtils.lerp(s.a.sunI, s.b.sunI, s.f));
    U.uSunDir.value.copy(s.a.dir).lerp(s.b.dir, s.f).normalize();
    if (under) {
      const u = lerpKeys(UW_KEYS, 'd', depth);
      U.uFogColor.value.copy(u.a.fog).lerp(u.b.fog, u.f);
      U.uDeepTop.value.copy(u.a.top).lerp(u.b.top, u.f);
      U.uFogDensity.value = THREE.MathUtils.lerp(u.a.den, u.b.den, u.f);
      hemi.color.copy(U.uDeepTop.value);
      hemi.groundColor.copy(U.uFogColor.value).multiplyScalar(0.9);
      hemi.intensity = 1.6 * Math.exp(-depth * 0.025);
      sun.intensity = 1.1 * Math.exp(-depth * 0.04);
      sun.color.set(0xbff4ff);
    } else {
      U.uFogColor.value.copy(U.uSkyHorizon.value);
      U.uFogDensity.value = THREE.MathUtils.lerp(s.a.fog, s.b.fog, s.f);
      hemi.color.copy(tmpC.copy(U.uSkyTop.value).lerp(new THREE.Color(1, 1, 1), 0.5));
      hemi.groundColor.set(0x2a6f7a);
      const dusk = sstep(c, 2, 3);
      hemi.intensity = 1.25 - dusk * 0.2;
      sun.intensity = 2.1 - dusk * 0.6;
      sun.color.copy(U.uSunColor.value);
    }
    fog.color.copy(U.uFogColor.value);
    fog.density = U.uFogDensity.value;
    sun.position.copy(U.uSunDir.value).multiplyScalar(100).add(pos);
    sun.target.position.copy(pos);
    U.uTime.value = time;

    // visibility
    sky.position.copy(pos);
    scene.background = U.uFogColor.value;
    ocean.mesh.position.set(pos.x, 0, pos.z);
    clouds.mesh.visible = !under && c < 1.7;
    uw.group.visible = under || pos.y < 1.5;
    if (uw.group.visible) uw.update(time, pos, -depth);
    plane.update(c, time, reduce);
    ocean.mat.uniforms.uPixAng.value = (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2))) / (H * pr) * 1.0;
    uw.snowMat.uniforms.uPR.value = pr;

    if (!covered) renderer.render(scene, camera);

    // markers
    for (const m of markers) {
      const vis = c > m.from - 0.25 && c < m.to + 0.25 && !covered;
      let o = 0;
      if (vis) {
        v.copy(m.get()).project(camera);
        if (v.z < 1 && Math.abs(v.x) < 0.95 && Math.abs(v.y) < 0.92) {
          o = Math.min(sstep(c, m.from - 0.25, m.from), 1 - sstep(c, m.to, m.to + 0.25));
          m.el.classList.toggle('is-flip', v.x > 0.3);
          m.el.style.transform = `translate3d(${((v.x * 0.5 + 0.5) * W).toFixed(1)}px, ${((-v.y * 0.5 + 0.5) * H).toFixed(1)}px, 0)`;
        }
      }
      m.el.style.opacity = o.toFixed(3);
    }
    updateUI(c, alt);
    audio?.on && audio.update(alt);

    // adaptive resolution
    if (!covered) {
      acc += dt; frames++;
      if (frames >= 50) {
        const avg = acc / frames;
        if (avg > 1 / 42 && pr > 0.75) { pr = Math.max(0.75, pr * 0.85); renderer.setPixelRatio(pr); W = 0; resize(); }
        else if (avg < 1 / 58 && pr < Math.min(window.devicePixelRatio, Q.maxPR)) { pr = Math.min(Q.maxPR, pr * 1.08); renderer.setPixelRatio(pr); W = 0; resize(); }
        acc = 0; frames = 0;
      }
    }
  }

  // warm up: compile shaders from both above- and below-water states
  renderer.compile(scene, camera);
  render();
  await status('Ready to descend', 1);
  gsap.ticker.add(render);
  await new Promise((r) => setTimeout(r, reduce ? 0 : 350));
  loader.classList.add('is-done');
  document.body.classList.add('scene-ready');
  (window as any).__scene = { renderer, scene, camera, setC: (x: number) => { curC = x; } };
}

init().catch((err) => {
  console.error(err);
  document.body.classList.add('no-webgl');
  loader.classList.add('is-done');
});
