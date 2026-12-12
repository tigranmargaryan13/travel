import Lenis from 'lenis';

const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const isScene = document.body.classList.contains('is-scene');

// ---------- Smooth scroll ----------
let lenis: Lenis | null = null;
if (!reduce) {
  lenis = new Lenis({ lerp: isScene ? 0.085 : 0.12, smoothWheel: true });
  (window as any).__lenis = lenis;
  if (!isScene) {
    const raf = (t: number) => { lenis!.raf(t); requestAnimationFrame(raf); };
    requestAnimationFrame(raf);
  }
}

// ---------- Header ----------
const header = document.querySelector<HTMLElement>('[data-header]')!;
if (!isScene) {
  const onScroll = () => header.classList.toggle('is-solid', window.scrollY > 24);
  window.addEventListener('scroll', onScroll, { passive: true });
  onScroll();
}

// ---------- Mobile menu ----------
const burger = document.querySelector<HTMLButtonElement>('[data-burger]')!;
const menu = document.querySelector<HTMLElement>('[data-mobile-menu]')!;
const setMenu = (open: boolean) => {
  burger.setAttribute('aria-expanded', String(open));
  menu.classList.toggle('is-open', open);
  menu.setAttribute('aria-hidden', String(!open));
  document.body.classList.toggle('menu-open', open);
  open ? lenis?.stop() : lenis?.start();
};
burger.addEventListener('click', () => setMenu(burger.getAttribute('aria-expanded') !== 'true'));
menu.addEventListener('click', (e) => { if ((e.target as HTMLElement).closest('a')) setMenu(false); });

// ---------- Booking modal ----------
const modal = document.querySelector<HTMLElement>('[data-modal]')!;
const serviceSelect = modal.querySelector<HTMLSelectElement>('[data-service-select]')!;
const waModal = modal.querySelector<HTMLAnchorElement>('[data-wa-modal]')!;
const waBase = waModal.href;
let lastFocus: HTMLElement | null = null;
function openModal(service?: string) {
  setMenu(false);
  lastFocus = document.activeElement as HTMLElement;
  if (service) {
    const opt = [...serviceSelect.options].find((o) => o.value === service || o.text === service);
    if (opt) serviceSelect.value = opt.value;
    const u = new URL(waBase);
    u.searchParams.set('text', `${u.searchParams.get('text')} I'm interested in: ${service}.`);
    waModal.href = u.toString();
  } else waModal.href = waBase;
  modal.classList.add('is-open');
  modal.setAttribute('aria-hidden', 'false');
  document.body.classList.add('modal-open');
  lenis?.stop();
  setTimeout(() => modal.querySelector<HTMLInputElement>('input[name="name"]')?.focus({ preventScroll: true }), 50);
}
function closeModal() {
  modal.classList.remove('is-open');
  modal.setAttribute('aria-hidden', 'true');
  document.body.classList.remove('modal-open');
  lenis?.start();
  lastFocus?.focus({ preventScroll: true });
}
document.addEventListener('click', (e) => {
  const t = (e.target as HTMLElement).closest<HTMLElement>('[data-book]');
  if (t) { e.preventDefault(); openModal(t.dataset.book || undefined); }
});
modal.querySelectorAll('[data-close]').forEach((el) => el.addEventListener('click', closeModal));
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') { if (modal.classList.contains('is-open')) closeModal(); else setMenu(false); }
  if (e.key === 'Tab' && modal.classList.contains('is-open')) {
    const f = [...modal.querySelectorAll<HTMLElement>('a[href],button,input:not([type=hidden]):not([tabindex="-1"]),select,textarea')].filter((x) => x.offsetParent);
    if (!f.length) return;
    if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus(); }
    else if (!e.shiftKey && document.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
  }
});
if (location.hash === '#book') openModal();

// Arrival / departure sanity
const arr = modal.querySelector<HTMLInputElement>('input[name=arrival]')!;
const dep = modal.querySelector<HTMLInputElement>('input[name=departure]')!;
const today = new Date().toISOString().slice(0, 10);
arr.min = today; dep.min = today;
arr.addEventListener('change', () => { dep.min = arr.value || today; if (dep.value && dep.value < arr.value) dep.value = ''; });

// ---------- Forms (Netlify Forms or Formspree, see src/data/site.json) ----------
document.querySelectorAll<HTMLFormElement>('form[data-form]').forEach((form) => {
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!form.reportValidity()) return;
    const btn = form.querySelector<HTMLButtonElement>('button[type=submit]');
    const status = form.querySelector<HTMLElement>('.form-status');
    btn && (btn.disabled = true);
    status?.classList.remove('is-error');
    const data = new FormData(form);
    const endpoint = form.dataset.endpoint;
    try {
      let ok = false;
      if (import.meta.env.DEV) {
        await new Promise((r) => setTimeout(r, 500));
        console.info('[dev] form submission (not sent):', Object.fromEntries(data));
        ok = true;
      } else if (form.dataset.provider === 'formspree' && endpoint) {
        const r = await fetch(endpoint, { method: 'POST', body: data, headers: { Accept: 'application/json' } });
        ok = r.ok;
      } else {
        const r = await fetch('/', {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body: new URLSearchParams(data as any).toString(),
        });
        ok = r.ok;
      }
      if (!ok) throw new Error('Request failed');
      form.classList.add('is-sent');
      status?.focus?.();
    } catch {
      if (status) {
        status.classList.add('is-error');
        status.innerHTML = '<strong>Sorry — that didn\'t go through.</strong> Please try again or message us on WhatsApp.';
      }
    } finally {
      btn && (btn.disabled = false);
    }
  });
});

// ---------- Reveal on scroll ----------
const io = new IntersectionObserver((entries) => {
  entries.forEach((en) => { if (en.isIntersecting) { en.target.classList.add('is-in'); io.unobserve(en.target); } });
}, { rootMargin: '0px 0px -8% 0px' });
document.querySelectorAll('.reveal').forEach((el) => io.observe(el));
