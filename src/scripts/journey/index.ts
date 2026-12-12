import '../site';
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';

gsap.registerPlugin(ScrollTrigger);

const $ = <T extends HTMLElement>(s: string) => document.querySelector<T>(s)!;
const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const sstep = (x: number, a: number, b: number) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };

const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const conn = (navigator as any).connection;
const lite = !!conn && (conn.saveData || /(^|-)2g|3g/.test(conn.effectiveType || ''));
const portraitMQ = window.matchMedia('(max-aspect-ratio: 1/1)');

type Readout = { type: 'alt' | 'time'; value: number | string };
const chapters: { readout: Readout }[] = JSON.parse($('#journey-data').textContent || '[]');
const N = chapters.length - 1;
const XF = 0.12; // cross-fade half-width (in chapters)

// ---------- DOM ----------
const loader = $('[data-loader]');
const loaderStatus = $('[data-loader-status]');
const loaderBar = $('[data-loader-bar]');
const railMarker = $('[data-rail-marker]');
const railValue = $('[data-rail-value]');
const railLabel = $('[data-rail-label]');
const cue = $('[data-cue]');
const resurface = $<HTMLButtonElement>('[data-resurface]');
const soundBtn = $<HTMLButtonElement>('[data-sound]');
const sections = [...document.querySelectorAll<HTMLElement>('[data-chapter]')];
const chapterTexts = sections.map((s) => s.querySelector<HTMLElement>('[data-chapter-text]'));
const railTicks = [...document.querySelectorAll<HTMLButtonElement>('[data-rail-tick]')];
const markers = [...document.querySelectorAll<HTMLElement>('[data-marker]')].map((el) => ({ el, i: Number(el.dataset.marker) }));
const lenis = (window as any).__lenis as import('lenis').default | undefined;

type Layer = {
  el: HTMLElement; id: string; type: 'video' | 'image' | 'loop';
  start: number; end: number; duration: number; zoom?: [number, number];
  img: HTMLImageElement; video?: HTMLVideoElement;
  state: 'idle' | 'loading' | 'ready' | 'error'; url?: string; variant?: string; opacity: number;
};
const layers: Layer[] = [...document.querySelectorAll<HTMLElement>('[data-layer]')].map((el) => ({
  el, id: el.dataset.id!, type: el.dataset.type as Layer['type'],
  start: Number(el.dataset.start), end: Number(el.dataset.end), duration: Number(el.dataset.duration) || 0,
  zoom: el.dataset.zoom ? JSON.parse(el.dataset.zoom) : undefined,
  img: el.querySelector('img')!, video: el.querySelector('video') ?? undefined,
  state: 'idle', opacity: 0,
}));

// ---------- scroll → chapter float ----------
let tops: number[] = [];
const measure = () => { tops = sections.map((s) => s.getBoundingClientRect().top + window.scrollY); };
function chapterFloat(y: number) {
  if (y <= tops[0]) return 0;
  for (let i = 0; i < N; i++) if (y < tops[i + 1]) return i + (y - tops[i]) / (tops[i + 1] - tops[i]);
  return N;
}
let curC = 0;
const scrollToChapter = (i: number) => {
  const y = tops[i] ?? 0;
  if (lenis) lenis.scrollTo(y, { duration: Math.min(4, 1.2 + Math.abs(i - curC) * 0.5) });
  else window.scrollTo({ top: y, behavior: reduce ? 'auto' : 'smooth' });
};
railTicks.forEach((b) => b.addEventListener('click', () => scrollToChapter(Number(b.dataset.railTick))));
resurface.addEventListener('click', () => scrollToChapter(0));
cue.addEventListener('click', () => scrollToChapter(1));

// ---------- media loading (nearest scenes first, as blobs for reliable seeking) ----------
const variant = () => (portraitMQ.matches ? '-m' : '');
async function loadLayer(l: Layer) {
  if (!l.video || lite || l.state === 'loading') return;
  if (l.state === 'ready' && l.variant === variant()) return;
  l.state = 'loading';
  const v = variant();
  try {
    const res = await fetch(`/journey/${l.id}${v}.mp4`);
    if (!res.ok) throw new Error(String(res.status));
    const blob = await res.blob();
    if (l.url) URL.revokeObjectURL(l.url);
    l.url = URL.createObjectURL(blob);
    l.variant = v;
    const video = l.video;
    video.src = l.url;
    video.load();
    await new Promise<void>((ok, bad) => {
      video.addEventListener('loadeddata', () => ok(), { once: true });
      video.addEventListener('error', () => bad(new Error('decode')), { once: true });
    });
    l.state = 'ready';
    l.el.classList.add('is-ready');
  } catch (e) {
    console.warn('[journey] could not load', l.id, e);
    l.state = 'error';
  }
}
let queueRunning = false;
async function runQueue() {
  if (queueRunning) return;
  queueRunning = true;
  for (;;) {
    const next = layers
      .filter((l) => l.video && (l.state === 'idle' || (l.state === 'ready' && l.variant !== variant())))
      .sort((a, b) => Math.abs((a.start + a.end) / 2 - curC) - Math.abs((b.start + b.end) / 2 - curC))[0];
    if (!next) break;
    await loadLayer(next);
  }
  queueRunning = false;
}
portraitMQ.addEventListener('change', () => { layers.forEach((l) => l.state === 'ready' && l.el.classList.remove('is-ready')); runQueue(); });

// ---------- readout ----------
const toMin = (s: string) => { const [h, m] = s.split(':').map(Number); return h * 60 + m; };
const fmtTime = (m: number) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(Math.round(m % 60) - (Math.round(m % 60) % 5)).padStart(2, '0')}`;
function readout(c: number) {
  const i = Math.min(Math.floor(c), N - 1);
  const f = sstep(c - i, 0.15, 0.85);
  const a = chapters[i].readout, b = chapters[i + 1].readout;
  if (a.type === b.type) {
    if (a.type === 'alt') {
      const v = Number(a.value) + (Number(b.value) - Number(a.value)) * f;
      const r = v >= 1000 ? Math.round(v / 100) * 100 : Math.round(v / 5) * 5;
      return { label: r > 0 ? 'Altitude' : 'Sea level', text: `${r.toLocaleString('en-US')} m` };
    }
    return { label: 'Local time', text: fmtTime(toMin(String(a.value)) + (toMin(String(b.value)) - toMin(String(a.value))) * f) };
  }
  const r = f < 0.5 ? a : b;
  return r.type === 'alt'
    ? { label: Number(r.value) > 0 ? 'Altitude' : 'Sea level', text: `${Number(r.value).toLocaleString('en-US')} m` }
    : { label: 'Local time', text: String(r.value) };
}

// ---------- frame ----------
let lastText = '';
let audio: ReturnType<typeof import('./audio').createAmbience> | null = null;
soundBtn.addEventListener('click', async () => {
  if (!audio) audio = (await import('./audio')).createAmbience();
  const on = await audio.toggle();
  soundBtn.setAttribute('aria-pressed', String(on));
  soundBtn.classList.toggle('is-on', on);
});

function frame() {
  const c = curC;

  // scenes: opacity (cross-fade), video scrub, photo zoom
  for (const l of layers) {
    const o = l.start === 0 ? 1 - sstep(c, l.end - XF, l.end + XF)
      : l.type === 'loop' ? sstep(c, l.start - 0.45, l.start)
      : Math.min(sstep(c, l.start - XF, l.start + XF), 1 - sstep(c, l.end - XF, l.end + XF));
    if (Math.abs(o - l.opacity) > 0.002) { l.el.style.opacity = o.toFixed(3); l.opacity = o; }
    const visible = o > 0.001;
    l.el.style.visibility = visible ? 'visible' : 'hidden';
    const p = clamp((c - (l.start - XF)) / (l.end - l.start + 2 * XF));
    if (l.type === 'image' && visible && l.zoom) {
      const s = l.zoom[0] + (l.zoom[1] - l.zoom[0]) * (reduce ? 0.5 : p);
      l.img.style.transform = `scale(${s.toFixed(4)})`;
    }
    if (l.video && l.state === 'ready') {
      const v = l.video;
      if (l.type === 'video' && visible) {
        const target = Math.min(p * l.duration, l.duration - 0.05);
        if (!v.seeking && Math.abs(v.currentTime - target) > 0.034) v.currentTime = target;
      } else if (l.type === 'loop') {
        if (visible && !reduce && v.paused) v.play().catch(() => {});
        if (!visible && !v.paused) v.pause();
      }
    }
  }

  // UI
  railMarker.style.setProperty('--p', String(c / N));
  const r = readout(c);
  if (r.text !== lastText) { railValue.textContent = r.text; railLabel.textContent = r.label; lastText = r.text; }
  const active = Math.round(c);
  railTicks.forEach((t, i) => t.classList.toggle('is-active', i === active));
  chapterTexts.forEach((el, i) => {
    if (!el || i === N) return;
    const d = c - i;
    const o = i === 0 && d < 0 ? 1 : 1 - sstep(Math.abs(d), 0.26, 0.5);
    el.style.opacity = o.toFixed(3);
    el.style.transform = `translate3d(0, ${(-d * 46).toFixed(1)}px, 0)`;
    el.style.visibility = o < 0.01 ? 'hidden' : 'visible';
  });
  markers.forEach((m) => m.el.style.opacity = (c > m.i - 0.12 && c < m.i + 0.42) ? '1' : '0');
  cue.classList.toggle('is-hidden', c > 0.08);
  resurface.classList.toggle('is-visible', c > 0.7);
  soundBtn.classList.toggle('is-away', c > 5.5);
  audio?.on && audio.update(c);
}

function onScroll() {
  const prev = curC;
  curC = chapterFloat(window.scrollY);
  if (Math.abs(Math.round(prev) - Math.round(curC)) > 0) runQueue();
}

// ---------- init ----------
async function init() {
  measure();
  window.addEventListener('resize', measure);
  ScrollTrigger.addEventListener('refresh', measure);
  window.addEventListener('load', measure);
  if (lenis) {
    lenis.on('scroll', ScrollTrigger.update);
    gsap.ticker.add((t) => lenis.raf(t * 1000));
    gsap.ticker.lagSmoothing(0);
  }
  window.addEventListener('scroll', onScroll, { passive: true });
  onScroll();
  gsap.ticker.add(frame);

  if (!reduce) {
    sections.forEach((s) => {
      const items = s.querySelectorAll('[data-reveal]');
      if (items.length) gsap.from(items, { y: 28, opacity: 0, duration: 1.1, ease: 'power3.out', stagger: 0.08, scrollTrigger: { trigger: s, start: 'top 70%', toggleActions: 'play none none reverse' } });
    });
  }

  // loader: wait for the first poster + first clip (with a time cap)
  const first = layers.find((l) => l.start <= curC && l.end > curC) ?? layers[0];
  const steps = ['Boarding…', 'Above the clouds…', 'Spotting the atolls…'];
  let si = 0;
  const tick = setInterval(() => { loaderStatus.textContent = steps[++si % steps.length]; }, 900);
  loaderBar.style.transform = 'scaleX(0.3)';
  await Promise.race([
    Promise.all([
      first.img.complete ? Promise.resolve() : new Promise((r) => first.img.addEventListener('load', r, { once: true })),
      lite ? Promise.resolve() : loadLayer(first),
    ]),
    new Promise((r) => setTimeout(r, 6000)),
  ]);
  clearInterval(tick);
  loaderStatus.textContent = 'Ready';
  loaderBar.style.transform = 'scaleX(1)';
  await new Promise((r) => setTimeout(r, reduce ? 0 : 300));
  loader.classList.add('is-done');
  document.body.classList.add('scene-ready');
  runQueue();
  (window as any).__journey = { layers, setC: (x: number) => { curC = x; } };
}

init().catch((e) => { console.error(e); loader.classList.add('is-done'); });
