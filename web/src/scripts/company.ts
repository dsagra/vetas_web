/**
 * Comportamiento de la ficha de empresa: conteo de la visita, filtro y visor de productos, videos que cargan
 * al hacer clic, portada con fotos y formulario de contacto con reCAPTCHA.
 */
import { COUNTRY_CODES } from '../lib/countries';

interface Producto { imagen: string; rubro: string; descripcion: string; video: string | null; catalogo: string | null }
interface Data {
  id: number;
  lang: 'es' | 'en' | 'br';
  api: string;
  count: boolean;
  siteKey: string;
  labels: Record<string, string>;
  productos: Producto[];
}

interface Recaptcha {
  render(el: HTMLElement, opts: Record<string, unknown>): number;
  execute(id: number): void;
  reset(id: number): void;
}
interface VetasAnalyticsApi {
  trackCompanyView(clientId: number, source: string): void;
  trackClientAction(clientId: number, actionType: string, destinationUrl?: string): void;
}
declare global {
  interface Window {
    grecaptcha?: Recaptcha;
    __coRecaptchaListo?: () => void;
    VetasAnalytics?: VetasAnalyticsApi;
  }
}

// El parámetro "c" (mismo que usaba empresa.cgi) dice desde qué módulo viene el enlace. Se traduce a un
// origen legible para el panel de anunciantes — así "cómo lo vieron" queda igual de claro que "que lo vieron".
const ORIGEN_POR_ACCION: Record<string, string> = {
  REVISTA_CLICKS: 'revista',
  GUIA_CLICKS: 'guia',
  BUSCADOR_CLICKS: 'busqueda',
  BANNERS_CLICKS: 'banner',
  VIDEO_CLICKS: 'home',
  AVISO_CLICKS: 'home',
  PRODUCTOS_CLICKS: 'home',
  LOGO_CLICKS: 'noticias',
  DIRDECO_CLICKS: 'guia',
  VETASIA_CLICKS: 'vetas_ia',
};

const dataEl = document.getElementById('co-data');
if (dataEl) start(JSON.parse(dataEl.textContent || '{}') as Data);

function start(data: Data) {
  const L = data.labels;
  const root = document.querySelector<HTMLElement>('.co') as HTMLElement;
  const q = new URLSearchParams(location.search);

  // ------------------------------------------------------------ visita
  // Se cuenta desde el navegador: las visitas de robots (que no ejecutan JavaScript) quedan afuera, y el
  // origen del enlace (c, p, inf...) viaja igual que en empresa.cgi. La vista previa del administrador no cuenta.
  const cuenta = data.count && q.get('v') !== '1' && q.get('preview') !== '1';
  if (cuenta) {
    const body: Record<string, string> = { idioma: data.lang, referrer: document.referrer };
    for (const k of ['c', 'p', 'inf', 'email', 'emailemp']) if (q.get(k)) body[k] = q.get(k) as string;
    fetch(`${data.api}/api/empresas/${data.id}/visita`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
      keepalive: true,
    }).catch(() => undefined);
  }

  // ------------------------------------------------------------ vista de ficha (para el panel de anunciantes)
  // Se manda aparte de la "visita" de arriba: esa escribe en las tablas viejas (CONTA_CLIENTES), esta en
  // ANALYTICS_COMPANY_VIEWS, que es lo que lee el panel nuevo. Se espera a "load" porque VetasAnalytics
  // se inicializa en DOMContentLoaded, en un <script> que carga después (deferred, al final del body).
  if (cuenta) {
    window.addEventListener('load', () => {
      if (!window.VetasAnalytics) return;
      const origen = ORIGEN_POR_ACCION[q.get('c') ?? ''] ?? (document.referrer ? 'otro' : 'directo');
      window.VetasAnalytics.trackCompanyView(data.id, origen);
    });
  }

  // ------------------------------------------------------------ clics a web / redes / whatsapp / teléfono
  root.addEventListener('click', (e) => {
    const a = (e.target as HTMLElement).closest<HTMLAnchorElement>('[data-track]');
    if (!a || !window.VetasAnalytics) return;
    window.VetasAnalytics.trackClientAction(data.id, a.dataset.track as string, a.dataset.trackUrl || a.href);
  });

  // ------------------------------------------------------------ filtro de productos
  const filtros = root.querySelectorAll<HTMLButtonElement>('.co-filters [data-filter]');
  const items = root.querySelectorAll<HTMLLIElement>('.co-products li');
  const filtrar = (rubro: string) => {
    filtros.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.filter === rubro)));
    items.forEach((li) => { li.hidden = rubro !== '' && li.dataset.rubro !== rubro; });
  };
  filtros.forEach((b) => b.addEventListener('click', () => filtrar(b.dataset.filter ?? '')));
  // Los rubros de la cabecera llevan a la sección de productos ya filtrada
  root.querySelectorAll<HTMLAnchorElement>('.co-head [data-rubro]').forEach((a) =>
    a.addEventListener('click', () => filtrar(a.dataset.rubro ?? ''))
  );

  // ------------------------------------------------------------ visor de productos
  const dlg = document.getElementById('co-viewer') as HTMLDialogElement | null;
  if (dlg) {
    const img = dlg.querySelector<HTMLImageElement>('.co-viewer-media img') as HTMLImageElement;
    const media = dlg.querySelector<HTMLElement>('.co-viewer-media') as HTMLElement;
    const info = dlg.querySelector<HTMLElement>('.co-viewer-info') as HTMLElement;
    let actual = 0;

    const visibles = () => Array.from(items).map((li, i) => (li.hidden ? -1 : i)).filter((i) => i >= 0);

    const mostrar = (i: number) => {
      actual = i;
      const p = data.productos[i];
      media.replaceChildren(img);
      img.src = p.imagen;
      img.alt = p.descripcion || p.rubro;
      const partes: HTMLElement[] = [];
      if (p.rubro) partes.push(Object.assign(document.createElement('p'), { className: 'rubro', textContent: p.rubro }));
      if (p.descripcion) partes.push(Object.assign(document.createElement('p'), { className: 'desc', textContent: p.descripcion }));
      const acts = document.createElement('div');
      acts.className = 'acts';
      if (p.video) {
        const b = Object.assign(document.createElement('button'), { type: 'button', className: 'co-btn is-dark', textContent: L.viewVideo });
        b.addEventListener('click', () => {
          const f = document.createElement('iframe');
          f.src = `https://www.youtube-nocookie.com/embed/${p.video}?autoplay=1&rel=0`;
          f.allow = 'autoplay; encrypted-media; picture-in-picture';
          f.allowFullscreen = true;
          f.title = p.descripcion || p.rubro || 'Video';
          f.style.cssText = 'width:100%;aspect-ratio:16/9;border:0;border-radius:8px';
          media.replaceChildren(f);
        });
        acts.appendChild(b);
      }
      if (p.catalogo) {
        const a = Object.assign(document.createElement('a'), { className: 'co-btn is-primary', textContent: L.viewCatalog, href: p.catalogo, target: '_blank', rel: 'noopener' });
        acts.appendChild(a);
      }
      if (acts.childElementCount) partes.push(acts);
      const lista = visibles();
      if (lista.length > 1) partes.push(Object.assign(document.createElement('p'), { className: 'count', textContent: `${lista.indexOf(i) + 1} / ${lista.length}` }));
      info.replaceChildren(...partes);
    };

    const mover = (delta: number) => {
      const lista = visibles();
      if (lista.length < 2) return;
      const pos = lista.indexOf(actual);
      mostrar(lista[(pos + delta + lista.length) % lista.length]);
    };

    root.querySelectorAll<HTMLButtonElement>('.co-product').forEach((b) =>
      b.addEventListener('click', () => {
        mostrar(Number(b.dataset.index));
        dlg.showModal();
      })
    );
    dlg.addEventListener('click', (e) => {
      const t = e.target as HTMLElement;
      if (t === dlg) dlg.close();
      const acc = t.closest<HTMLElement>('[data-viewer]')?.dataset.viewer;
      if (acc === 'close') dlg.close();
      else if (acc === 'prev') mover(-1);
      else if (acc === 'next') mover(1);
    });
    dlg.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowLeft') mover(-1);
      else if (e.key === 'ArrowRight') mover(1);
    });
  }

  // ------------------------------------------------------------ videos que cargan al hacer clic
  root.addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest<HTMLButtonElement>('.co-lite[data-video]');
    if (!b) return;
    const f = document.createElement('iframe');
    f.src = `https://www.youtube-nocookie.com/embed/${b.dataset.video}?autoplay=1&rel=0`;
    f.allow = 'autoplay; encrypted-media; picture-in-picture';
    f.allowFullscreen = true;
    f.title = b.getAttribute('aria-label') ?? 'Video';
    b.replaceChildren(f);
    b.removeAttribute('data-video');
  });

  // ------------------------------------------------------------ portada con fotos
  root.querySelectorAll<HTMLElement>('[data-slider]').forEach((box) => {
    const track = box.querySelector<HTMLElement>('.co-slider') as HTMLElement;
    box.querySelectorAll<HTMLButtonElement>('[data-slide]').forEach((b) =>
      b.addEventListener('click', () => {
        const dir = Number(b.dataset.slide);
        const fin = track.scrollLeft + track.clientWidth >= track.scrollWidth - 4;
        const inicio = track.scrollLeft <= 4;
        if (dir > 0 && fin) track.scrollTo({ left: 0 });
        else if (dir < 0 && inicio) track.scrollTo({ left: track.scrollWidth });
        else track.scrollBy({ left: dir * track.clientWidth });
      })
    );
  });

  // ------------------------------------------------------------ descripción larga
  const about = root.querySelector<HTMLElement>('[data-clamp]');
  if (about && about.scrollHeight > 260) {
    about.classList.add('is-clamped');
    const b = Object.assign(document.createElement('button'), { type: 'button', className: 'co-more', textContent: L.more });
    b.addEventListener('click', () => {
      const cerrado = about.classList.toggle('is-clamped');
      b.textContent = cerrado ? L.more : L.less;
    });
    about.after(b);
  }

  // ------------------------------------------------------------ formulario
  const details = document.getElementById('mensaje') as HTMLDetailsElement | null;
  const form = details?.querySelector('form') as HTMLFormElement | null;
  if (!details || !form) return;
  const estado = form.querySelector<HTMLElement>('.co-form-status') as HTMLElement;
  const boton = form.querySelector<HTMLButtonElement>('button[type="submit"]') as HTMLButtonElement;
  const paises = form.querySelector<HTMLSelectElement>('select[name="pais"]');

  if (paises) {
    const locale = data.lang === 'br' ? 'pt-BR' : data.lang;
    const local = new Intl.DisplayNames([locale], { type: 'region' });
    const ingles = new Intl.DisplayNames(['en'], { type: 'region' });
    const lista = COUNTRY_CODES.map((c) => ({ nombre: local.of(c) ?? c, valor: ingles.of(c) ?? c })).sort((a, b) => a.nombre.localeCompare(b.nombre, locale));
    for (const p of lista) paises.append(new Option(p.nombre, p.valor)); // el valor va en inglés, como hasta ahora
  }

  const abrirFormulario = () => {
    details.open = true;
    cargarRecaptcha().catch(() => undefined);
    details.scrollIntoView({ behavior: 'smooth', block: 'start' });
    setTimeout(() => form.querySelector<HTMLInputElement>('input[name="email"]')?.focus({ preventScroll: true }), 350);
  };
  document.querySelectorAll<HTMLAnchorElement>('[data-open-form]').forEach((a) =>
    a.addEventListener('click', (e) => {
      e.preventDefault();
      abrirFormulario();
    })
  );
  if (details.open || location.hash === '#mensaje') {
    if (location.hash === '#mensaje') abrirFormulario();
    else cargarRecaptcha().catch(() => undefined);
  }
  details.addEventListener('toggle', () => { if (details.open) cargarRecaptcha().catch(() => undefined); });

  // reCAPTCHA invisible: se carga cuando la persona abre el formulario (no antes)
  let widget: number | null = null;
  let entregarToken: ((t: string) => void) | null = null;
  let fallarToken: ((e: Error) => void) | null = null;

  function cargarRecaptcha(): Promise<void> {
    if (window.grecaptcha?.render) return Promise.resolve();
    return new Promise((resolve, reject) => {
      if (document.querySelector('script[data-recaptcha]')) {
        window.__coRecaptchaListo = resolve;
        return;
      }
      window.__coRecaptchaListo = resolve;
      const s = document.createElement('script');
      s.src = 'https://www.google.com/recaptcha/api.js?onload=__coRecaptchaListo&render=explicit';
      s.async = true;
      s.dataset.recaptcha = '1';
      s.onerror = () => reject(new Error('recaptcha'));
      document.head.appendChild(s);
    });
  }

  async function pedirToken(): Promise<string> {
    await cargarRecaptcha();
    const g = window.grecaptcha as Recaptcha;
    return new Promise<string>((resolve, reject) => {
      entregarToken = resolve;
      fallarToken = reject;
      const holder = document.querySelector<HTMLElement>('#mensaje .co-recaptcha') as HTMLElement;
      if (widget === null) {
        widget = g.render(holder, {
          sitekey: data.siteKey,
          size: 'invisible',
          callback: (t: string) => entregarToken?.(t),
          'error-callback': () => fallarToken?.(new Error('recaptcha')),
        });
      } else {
        g.reset(widget);
      }
      g.execute(widget);
    });
  }

  const decir = (texto: string, tipo: '' | 'error' | 'ok') => {
    estado.textContent = texto;
    estado.className = `co-form-status${tipo ? ` is-${tipo}` : ''}`;
  };

  const CAMPOS = new Set(['email', 'empresa', 'nombre', 'telefono', 'pais', 'consulta', 'web']);

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    decir('', '');
    if (!form.checkValidity()) {
      form.reportValidity();
      return;
    }
    boton.disabled = true;
    boton.textContent = L.sending;
    try {
      const fd = new FormData(form);
      const extras: Record<string, string> = {};
      for (const [k, v] of fd.entries()) {
        if (CAMPOS.has(k) || typeof v !== 'string') continue;
        extras[k] = extras[k] ? `${extras[k]}, ${v}` : v;
      }
      const token = await pedirToken();
      const res = await fetch(`${data.api}/api/empresas/${data.id}/consulta`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          email: fd.get('email'), empresa: fd.get('empresa'), nombre: fd.get('nombre'), telefono: fd.get('telefono'),
          pais: fd.get('pais'), consulta: fd.get('consulta'), web: fd.get('web'), extras, token, idioma: data.lang,
        }),
      });
      if (res.status === 201) {
        form.reset();
        decir(L.success, 'ok');
        // @ts-expect-error dataLayer viene de GTM, cargado en Base.astro
        window.dataLayer && window.dataLayer.push({ event: 'generate_lead', client_id: data.id });
      } else if (res.status === 422) decir(L.errorCaptcha, 'error');
      else if (res.status === 429) decir(L.errorTooMany, 'error');
      else if (res.status === 503) decir(L.errorUnavailable, 'error');
      else decir(L.errorGeneric, 'error');
    } catch {
      decir(L.errorCaptcha, 'error');
    } finally {
      boton.disabled = false;
      boton.textContent = L.send;
    }
  });
}
