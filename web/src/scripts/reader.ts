/**
 * Lector de revistas de VETAS.
 * - Pantallas anchas: doble página (portada sola, luego pares) con una hoja que se pasa en 3D.
 * - Pantallas angostas: una página, con deslizamiento.
 * - Zoom (botones, rueda + ctrl, doble clic, pellizco), panel con miniaturas e índice, teclado, pantalla completa.
 * - Las zonas clicables de los anunciantes se dibujan sobre cada página.
 */

interface Zona { x: number; y: number; w: number; h: number; href: string; nombre: string }
interface Pagina { n: number; thumb: string; medium: string; large: string; zonas: Zona[] }
interface Data {
  id: number;
  total: number;
  ratio: number;
  indice: number | null;
  lang: string;
  initial: number;
  api: string;
  count: boolean;
  title: string;
  contenido: { pagina: number; titulo: string }[];
  labels: Record<string, string>;
  paginas: Pagina[];
}

const root = document.getElementById('reader');
const dataEl = document.getElementById('reader-data');
if (root && dataEl) start(root, JSON.parse(dataEl.textContent || '{}') as Data);

function start(root: HTMLElement, data: Data) {
  const $ = <T extends HTMLElement>(sel: string) => root.querySelector(sel) as T;
  const stage = $<HTMLElement>('#reader-stage');
  const zoomLayer = $<HTMLElement>('#reader-zoom');
  const book = $<HTMLElement>('#reader-book');
  const slider = $<HTMLInputElement>('#reader-slider');
  const countEl = $<HTMLElement>('#reader-count');
  const drawer = $<HTMLElement>('#reader-drawer');
  const drawerBody = $<HTMLElement>('#reader-drawer-body');
  const live = $<HTMLElement>('#reader-live');
  const btnPrev = $<HTMLButtonElement>('[data-action="prev"]');
  const btnNext = $<HTMLButtonElement>('[data-action="next"]');
  const btnToc = $<HTMLButtonElement>('[data-action="toc"]');
  const btnLinks = $<HTMLButtonElement>('[data-action="links"]');
  const btnFull = $<HTMLButtonElement>('[data-action="fullscreen"]');

  const N = data.total;
  const L = data.labels;
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const EASE = 'cubic-bezier(0.45, 0.05, 0.25, 1)';

  let mode: 'spread' | 'single' = 'single';
  let page = Math.min(Math.max(data.initial || 1, 1), N); // página "ancla" de lo que se ve
  let pw = 0;
  let ph = 0;
  let zoom = 1;
  let panX = 0;
  let panY = 0;
  let busy = false;

  const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

  // ------------------------------------------------------------ modelo de páginas
  // Doble página: [—,1], [2,3], [4,5] ... y, si el total es par, [N,—]
  const spreadOf = (p: number) => (p <= 1 ? 0 : Math.floor(p / 2));
  const pagesOf = (s: number): [number | null, number | null] => (s === 0 ? [null, 1] : [2 * s, 2 * s + 1 <= N ? 2 * s + 1 : null]);
  const lastSpread = Math.floor(N / 2);
  const visible = (): number[] =>
    mode === 'single' ? [page] : (pagesOf(spreadOf(page)).filter((n) => n !== null) as number[]);
  const anchor = (p: number) => (mode === 'single' ? p : (pagesOf(spreadOf(p))[0] ?? pagesOf(spreadOf(p))[1]) as number);

  // ------------------------------------------------------------ tamaño
  function computeLayout(): boolean {
    const r = stage.getBoundingClientRect();
    const availW = Math.max(120, r.width - 28);
    const availH = Math.max(120, r.height - 28);
    const hSpread = Math.min(availH, availW / (2 * data.ratio));
    const hSingle = Math.min(availH, availW / data.ratio);
    const next: 'spread' | 'single' = hSpread >= hSingle * 0.8 ? 'spread' : 'single';
    const changed = next !== mode;
    mode = next;
    ph = Math.floor(next === 'spread' ? hSpread : hSingle);
    pw = Math.floor(ph * data.ratio);
    root.style.setProperty('--pw', `${pw}px`);
    root.style.setProperty('--ph', `${ph}px`);
    book.style.setProperty('--book-w', `${mode === 'spread' ? pw * 2 : pw}px`);
    return changed;
  }

  const shiftFor = (s: number) => {
    if (mode !== 'spread') return 0;
    const [l, r] = pagesOf(s);
    return l === null ? -pw / 2 : r === null ? pw / 2 : 0;
  };

  const withoutTransition = (fn: () => void) => {
    book.style.transition = 'none';
    fn();
    void book.offsetWidth;
    book.style.transition = '';
  };

  // ------------------------------------------------------------ páginas
  function makePage(n: number, interactive: boolean): HTMLElement {
    const p = data.paginas[n - 1];
    const el = document.createElement('div');
    el.className = 'page';
    el.dataset.n = String(n);
    const img = new Image();
    img.alt = `${L.page} ${n} ${L.of} ${N}`;
    img.decoding = 'async';
    img.draggable = false;
    img.srcset = `${p.medium} 1000w, ${p.large} 2000w`;
    img.sizes = `${Math.round(pw * zoom)}px`;
    img.src = p.medium;
    el.appendChild(img);

    if (interactive && p.zonas.length > 0) {
      const layer = document.createElement('div');
      layer.className = 'hotspots';
      for (const z of p.zonas) {
        const a = document.createElement('a');
        a.className = 'hotspot' + (z.w * z.h > 0.85 ? ' is-full' : '');
        a.href = z.href;
        a.target = '_blank';
        a.rel = 'noopener';
        const label = z.nombre ? L.visit.replace('{name}', z.nombre) : L.visitGeneric;
        a.dataset.label = label;
        a.setAttribute('aria-label', label);
        a.style.cssText = `left:${z.x * 100}%;top:${z.y * 100}%;width:${z.w * 100}%;height:${z.h * 100}%`;
        layer.appendChild(a);
      }
      el.appendChild(layer);
    }
    return el;
  }

  function makeSlot(side: 'left' | 'right', n: number): HTMLElement {
    const slot = document.createElement('div');
    slot.className = `slot is-${side}`;
    slot.appendChild(makePage(n, true));
    return slot;
  }

  function setSlot(side: 'left' | 'right', n: number | null) {
    book.querySelector(`.slot.is-${side}`)?.remove();
    if (n !== null) book.appendChild(makeSlot(side, n));
  }

  function render() {
    busy = false;
    book.classList.remove('is-busy');
    book.classList.toggle('is-single', mode === 'single');
    book.replaceChildren();
    if (mode === 'single') {
      setSlot('right', page);
    } else {
      const [l, r] = pagesOf(spreadOf(page));
      setSlot('left', l);
      setSlot('right', r);
    }
    withoutTransition(() => book.style.setProperty('--shift', `${shiftFor(spreadOf(page))}px`));
    afterChange();
  }

  const preloaded = new Set<string>();
  function preload(n: number | null) {
    if (n === null || n < 1 || n > N) return;
    const src = data.paginas[n - 1].medium;
    if (preloaded.has(src)) return;
    preloaded.add(src);
    new Image().src = src;
  }

  function preloadNeighbors() {
    if (mode === 'single') {
      preload(page + 1);
      preload(page - 1);
    } else {
      const s = spreadOf(page);
      if (s < lastSpread) pagesOf(s + 1).forEach(preload);
      if (s > 0) pagesOf(s - 1).forEach(preload);
    }
  }

  // ------------------------------------------------------------ interfaz
  function afterChange() {
    const vis = visible();
    const label = vis.length > 1 ? `${vis[0]}–${vis[vis.length - 1]}` : `${vis[0]}`;
    countEl.textContent = `${label} / ${N}`;
    slider.value = String(vis[0]);
    btnPrev.disabled = vis[0] <= 1;
    btnNext.disabled = vis[vis.length - 1] >= N;
    live.textContent = `${L.page} ${label} ${L.of} ${N}`;
    drawerBody.querySelectorAll<HTMLElement>('.thumb').forEach((t) => t.classList.toggle('is-current', vis.includes(Number(t.dataset.page))));

    const url = new URL(location.href);
    if (vis[0] > 1) url.searchParams.set('p', String(vis[0]));
    else url.searchParams.delete('p');
    history.replaceState(null, '', url);

    preloadNeighbors();
    countViews(vis);
  }

  // Cada página se cuenta una vez por visita, y el aviso de un anunciante ("orden") se marca como visto una sola vez
  const counted = new Set<number>();
  const qs = new URLSearchParams(location.search);
  const fromParam = qs.get('f');
  const fuente = fromParam === 'facebook' || fromParam === 'newsletter' || fromParam === 'cliente' ? fromParam : 'web';
  let orden: number | null = /^\d{1,10}$/.test(qs.get('orden') ?? '') ? Number(qs.get('orden')) : null;

  function countViews(vis: number[]) {
    if (!data.count) return;
    for (const n of vis) {
      if (counted.has(n)) continue;
      counted.add(n);
      const body: Record<string, unknown> = { fuente };
      if (orden !== null) {
        body.orden = orden;
        orden = null;
      }
      fetch(`${data.api}/api/revistas/${data.id}/paginas/${n}/vista`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body),
        keepalive: true,
      }).catch(() => undefined);
    }
  }

  // ------------------------------------------------------------ navegación
  const decoded = (el: HTMLElement) =>
    Promise.race([
      Promise.all(Array.from(el.querySelectorAll('img')).map((i) => i.decode().catch(() => undefined))),
      new Promise((r) => setTimeout(r, 600)),
    ]);

  function resetZoom() {
    zoom = 1;
    panX = 0;
    panY = 0;
    applyZoom();
  }

  function goToPage(p: number) {
    if (busy) return;
    p = anchor(clamp(p, 1, N));
    if (p === page) return;
    resetZoom();
    const animate = !reduceMotion.matches;
    if (mode === 'spread') {
      const from = spreadOf(page);
      const to = spreadOf(p);
      if (Math.abs(to - from) === 1 && animate) void flip(to);
      else jump(p);
    } else if (Math.abs(p - page) === 1 && animate) {
      void slide(p);
    } else {
      jump(p);
    }
  }

  const next = () => (mode === 'single' ? goToPage(page + 1) : goToPage((pagesOf(Math.min(spreadOf(page) + 1, lastSpread))[0] ?? page)));
  const prev = () => (mode === 'single' ? goToPage(page - 1) : goToPage(spreadOf(page) > 0 ? ((pagesOf(spreadOf(page) - 1)[0] ?? pagesOf(spreadOf(page) - 1)[1]) as number) : 1));

  function jump(p: number) {
    if (reduceMotion.matches) {
      page = p;
      render();
      return;
    }
    busy = true;
    const out = book.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 110, fill: 'forwards' });
    out.finished.then(() => {
      page = p;
      render();
      out.cancel(); // si no, su fill dejaría el libro invisible
      book.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 180 });
    });
  }

  async function slide(p: number) {
    busy = true;
    book.classList.add('is-busy');
    const dir = p > page ? 1 : -1;
    const old = book.querySelector<HTMLElement>('.slot');
    const incoming = makeSlot('right', p);
    incoming.style.opacity = '0';
    book.appendChild(incoming);
    await decoded(incoming);
    const opts = { duration: 320, easing: EASE, fill: 'forwards' as const };
    old?.animate([{ transform: 'translateX(0)', opacity: 1 }, { transform: `translateX(${-dir * 7}%)`, opacity: 0 }], opts);
    await incoming.animate([{ transform: `translateX(${dir * 7}%)`, opacity: 0 }, { transform: 'translateX(0)', opacity: 1 }], opts).finished.catch(() => undefined);
    old?.remove();
    incoming.style.opacity = '';
    incoming.getAnimations().forEach((a) => a.cancel());
    page = p;
    busy = false;
    book.classList.remove('is-busy');
    afterChange();
  }

  function buildLeaf(dir: 'next' | 'prev', front: number | null, back: number | null): HTMLElement {
    const leaf = document.createElement('div');
    leaf.className = `leaf is-${dir}`;
    const face = (cls: string, n: number | null) => {
      const f = document.createElement('div');
      f.className = `face ${cls}`;
      f.appendChild(n === null ? Object.assign(document.createElement('div'), { className: 'page' }) : makePage(n, false));
      return f;
    };
    leaf.append(face('is-front', front), face('is-back', back));
    return leaf;
  }

  async function flip(target: number) {
    const cur = spreadOf(page);
    const dir = target > cur ? 'next' : 'prev';
    const from = pagesOf(cur);
    const to = pagesOf(target);
    busy = true;
    book.classList.add('is-busy');

    // El lado por donde se abre la hoja ya recibe la página nueva; el otro se actualiza al terminar
    if (dir === 'next') setSlot('right', to[1]);
    else setSlot('left', to[0]);

    const leaf = buildLeaf(dir, dir === 'next' ? from[1] : from[0], dir === 'next' ? to[0] : to[1]);
    book.appendChild(leaf);
    await decoded(leaf);
    book.style.setProperty('--shift', `${shiftFor(target)}px`);
    await leaf
      .animate([{ transform: 'rotateY(0deg)' }, { transform: `rotateY(${dir === 'next' ? -180 : 180}deg)` }], { duration: 720, easing: EASE, fill: 'forwards' })
      .finished.catch(() => undefined);

    if (dir === 'next') setSlot('left', to[0]);
    else setSlot('right', to[1]);
    leaf.remove();
    page = (to[0] ?? to[1]) as number;
    busy = false;
    book.classList.remove('is-busy');
    afterChange();
  }

  // ------------------------------------------------------------ zoom
  const ZOOMS = [1, 1.7, 2.6, 3.6];

  function clampPan() {
    const bw = (mode === 'spread' ? pw * 2 : pw) * zoom;
    const bh = ph * zoom;
    const r = stage.getBoundingClientRect();
    const mx = Math.max(0, (bw - r.width) / 2 + 40);
    const my = Math.max(0, (bh - r.height) / 2 + 40);
    panX = clamp(panX, -mx, mx);
    panY = clamp(panY, -my, my);
  }

  function applyZoom() {
    clampPan();
    zoomLayer.style.transform = `translate(${panX}px, ${panY}px) scale(${zoom})`;
    stage.classList.toggle('is-zoomed', zoom > 1);
    // Con zoom se pide la imagen grande (el navegador elige según `sizes`)
    book.querySelectorAll('img').forEach((img) => (img.sizes = `${Math.round(pw * zoom)}px`));
    $<HTMLButtonElement>('[data-action="zoom-out"]').disabled = zoom <= 1;
    $<HTMLButtonElement>('[data-action="zoom-in"]').disabled = zoom >= ZOOMS[ZOOMS.length - 1];
  }

  function setZoom(z: number, cx?: number, cy?: number) {
    z = clamp(z, 1, ZOOMS[ZOOMS.length - 1]);
    if (z === zoom) return;
    const r = stage.getBoundingClientRect();
    // Mantiene fijo el punto bajo el cursor
    const ox = (cx ?? r.left + r.width / 2) - (r.left + r.width / 2);
    const oy = (cy ?? r.top + r.height / 2) - (r.top + r.height / 2);
    panX = ox - (ox - panX) * (z / zoom);
    panY = oy - (oy - panY) * (z / zoom);
    zoom = z;
    if (zoom === 1) {
      panX = 0;
      panY = 0;
    }
    applyZoom();
  }

  const stepZoom = (dir: 1 | -1) => {
    const i = ZOOMS.findIndex((z) => z >= zoom - 0.01);
    setZoom(ZOOMS[clamp((i < 0 ? 0 : i) + dir, 0, ZOOMS.length - 1)]);
  };

  // ------------------------------------------------------------ gestos
  const pointers = new Map<number, { x: number; y: number }>();
  let start: { x: number; y: number; panX: number; panY: number } | null = null;
  let moved = false;
  let suppressClick = false;
  let pinch: { dist: number; zoom: number } | null = null;

  stage.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.size === 1) {
      start = { x: e.clientX, y: e.clientY, panX, panY };
      moved = false;
    } else if (pointers.size === 2) {
      const [a, b] = [...pointers.values()];
      pinch = { dist: Math.hypot(a.x - b.x, a.y - b.y), zoom };
    }
  });

  stage.addEventListener('pointermove', (e) => {
    if (!pointers.has(e.pointerId)) return;
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.size === 2 && pinch) {
      const [a, b] = [...pointers.values()];
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      setZoom(pinch.zoom * (d / pinch.dist), (a.x + b.x) / 2, (a.y + b.y) / 2);
      moved = true;
      return;
    }
    if (!start) return;
    const dx = e.clientX - start.x;
    const dy = e.clientY - start.y;
    if (!moved && Math.hypot(dx, dy) > 8) {
      moved = true;
      try { stage.setPointerCapture(e.pointerId); } catch { /* no crítico */ }
      stage.classList.add('is-dragging');
    }
    if (moved && zoom > 1) {
      panX = start.panX + dx;
      panY = start.panY + dy;
      applyZoom();
    }
  });

  const endPointer = (e: PointerEvent) => {
    if (!pointers.has(e.pointerId)) return;
    const dx = start ? e.clientX - start.x : 0;
    const dy = start ? e.clientY - start.y : 0;
    pointers.delete(e.pointerId);
    stage.classList.remove('is-dragging');
    if (pointers.size < 2) pinch = null;
    if (pointers.size === 0) {
      if (moved) {
        suppressClick = true; // el gesto no debe abrir el enlace que quedó debajo
        setTimeout(() => (suppressClick = false), 0);
        if (zoom === 1 && Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5) (dx < 0 ? next : prev)();
      }
      start = null;
    }
  };
  stage.addEventListener('pointerup', endPointer);
  stage.addEventListener('pointercancel', endPointer);
  stage.addEventListener('click', (e) => { if (suppressClick) { e.preventDefault(); e.stopPropagation(); } }, true);

  stage.addEventListener('dblclick', (e) => {
    if ((e.target as HTMLElement).closest('.hotspot')) return;
    setZoom(zoom > 1 ? 1 : 2.6, e.clientX, e.clientY);
  });

  stage.addEventListener('wheel', (e) => {
    if (e.ctrlKey || e.metaKey) {
      e.preventDefault();
      setZoom(zoom * (e.deltaY < 0 ? 1.18 : 1 / 1.18), e.clientX, e.clientY);
    } else if (zoom > 1) {
      e.preventDefault();
      panX -= e.deltaX;
      panY -= e.deltaY;
      applyZoom();
    }
  }, { passive: false });

  // ------------------------------------------------------------ panel de páginas
  function buildDrawer() {
    const frag = document.createDocumentFragment();
    if (data.contenido.length > 0) {
      const h = document.createElement('h3');
      h.textContent = L.contents;
      const ol = document.createElement('ol');
      ol.className = 'toc';
      for (const c of data.contenido) {
        const li = document.createElement('li');
        const b = document.createElement('button');
        b.type = 'button';
        b.dataset.page = String(c.pagina);
        const num = document.createElement('span');
        num.className = 'toc-page';
        num.textContent = String(c.pagina);
        const txt = document.createElement('span');
        txt.textContent = c.titulo;
        b.append(num, txt);
        li.appendChild(b);
        ol.appendChild(li);
      }
      frag.append(h, ol);
    }
    const h2 = document.createElement('h3');
    h2.textContent = L.pages;
    const ul = document.createElement('ul');
    ul.className = 'thumbs';
    for (const p of data.paginas) {
      const li = document.createElement('li');
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'thumb';
      b.dataset.page = String(p.n);
      b.setAttribute('aria-label', `${L.page} ${p.n}`);
      const img = new Image();
      img.loading = 'lazy';
      img.decoding = 'async';
      img.alt = '';
      img.src = p.thumb;
      const s = document.createElement('span');
      s.textContent = String(p.n);
      b.append(img, s);
      li.appendChild(b);
      ul.appendChild(li);
    }
    frag.append(h2, ul);
    drawerBody.appendChild(frag);
  }

  function toggleDrawer(open: boolean) {
    drawer.hidden = !open;
    btnToc.setAttribute('aria-expanded', String(open));
    if (open) {
      drawerBody.querySelector('.thumb.is-current')?.scrollIntoView({ block: 'center' });
      drawer.querySelector<HTMLElement>('[data-action="close-toc"]')?.focus();
    } else {
      btnToc.focus();
    }
  }

  drawerBody.addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest<HTMLElement>('[data-page]');
    if (!b) return;
    toggleDrawer(false);
    goToPage(Number(b.dataset.page));
  });

  // ------------------------------------------------------------ acciones
  let toastTimer: number | undefined;
  function toast(text: string) {
    let el = root.querySelector<HTMLElement>('.reader-toast');
    if (!el) {
      el = document.createElement('div');
      el.className = 'reader-toast';
      el.setAttribute('role', 'status');
      root.appendChild(el);
    }
    el.textContent = text;
    el.classList.add('is-visible');
    clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => el?.classList.remove('is-visible'), 2200);
  }

  async function share() {
    const url = new URL(location.origin + location.pathname);
    const p = visible()[0];
    if (p > 1) url.searchParams.set('p', String(p));
    try {
      await navigator.clipboard.writeText(url.toString());
      toast(L.copied);
    } catch {
      window.prompt('', url.toString());
    }
  }

  function toggleFullscreen() {
    if (document.fullscreenElement) void document.exitFullscreen();
    else void root.requestFullscreen?.();
  }

  root.addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest<HTMLElement>('[data-action]');
    if (!b) return;
    switch (b.dataset.action) {
      case 'prev': prev(); break;
      case 'next': next(); break;
      case 'zoom-in': stepZoom(1); break;
      case 'zoom-out': stepZoom(-1); break;
      case 'links': { const on = !root.classList.contains('show-links'); root.classList.toggle('show-links', on); btnLinks.setAttribute('aria-pressed', String(on)); break; }
      case 'toc': toggleDrawer(drawer.hidden); break;
      case 'close-toc': toggleDrawer(false); break;
      case 'share': void share(); break;
      case 'fullscreen': toggleFullscreen(); break;
    }
  });

  slider.addEventListener('input', () => {
    const v = Number(slider.value);
    countEl.textContent = `${v} / ${N}`;
  });
  slider.addEventListener('change', () => goToPage(Number(slider.value)));

  document.addEventListener('keydown', (e) => {
    const t = e.target as HTMLElement;
    if (t === slider || t.matches?.('input, textarea, select') || e.altKey || e.ctrlKey || e.metaKey) return;
    switch (e.key) {
      case 'ArrowRight': case 'PageDown': next(); break;
      case 'ArrowLeft': case 'PageUp': prev(); break;
      case 'Home': goToPage(1); break;
      case 'End': goToPage(N); break;
      case '+': case '=': stepZoom(1); break;
      case '-': stepZoom(-1); break;
      case '0': setZoom(1); break;
      case 'f': case 'F': toggleFullscreen(); break;
      case 'Escape': if (!drawer.hidden) toggleDrawer(false); else if (zoom > 1) setZoom(1); return;
      default: return;
    }
    e.preventDefault();
  });

  document.addEventListener('fullscreenchange', () => {
    const on = !!document.fullscreenElement;
    btnFull.title = btnFull.ariaLabel = on ? L.exitFullscreen : L.fullscreen;
  });
  if (!document.fullscreenEnabled) btnFull.hidden = true;

  // ------------------------------------------------------------ arranque y cambios de tamaño
  computeLayout();
  page = anchor(page);
  buildDrawer();
  render();
  applyZoom();

  let resizeTimer: number | undefined;
  new ResizeObserver(() => {
    clearTimeout(resizeTimer);
    resizeTimer = window.setTimeout(() => {
      if (busy) return;
      const changed = computeLayout();
      if (changed) page = anchor(page);
      resetZoom();
      render();
    }, 120);
  }).observe(stage);
}
