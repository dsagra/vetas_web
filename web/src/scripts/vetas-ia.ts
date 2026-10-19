/**
 * VETAS IA (chat de proyectos): el historial vive en el navegador y se manda completo en cada turno a
 * POST /api/vetas-ia/chat. Los proveedores los resuelve el backend desde la guía; acá solo se dibujan.
 */
import { slugify } from '../lib/urls';

interface Proveedor {
  id: number;
  nombre: string;
  pais: string;
  logo: string;
  externo: string | null;
}
interface Propuesto {
  nombre: string;
  busqueda: string;
  nota: string;
}
interface Material extends Propuesto {
  proveedores: Proveedor[];
}
interface Mensaje {
  role: 'user' | 'assistant';
  content: string;
  /** Lista que propuso el asistente en ese turno (se reenvía para que un pedido de cambio conserve el resto) */
  materiales?: Propuesto[];
}
interface Data {
  lang: 'es' | 'en' | 'br';
  api: string;
  companyBase: string;
  avatar: string;
  siteKey: string;
  labels: Record<string, string> & { chips: string[] };
}

interface Recaptcha {
  render(el: HTMLElement, opts: Record<string, unknown>): number;
  execute(id: number): void;
  reset(id: number): void;
}
type WindowConRecaptcha = Window & { grecaptcha?: Recaptcha; __viaRecaptchaListo?: () => void };

const root = document.getElementById('vetas-ia');
const dataEl = document.getElementById('via-data');
if (root && dataEl) {
  const data: Data = JSON.parse(dataEl.textContent || '{}');
  const L = data.labels;
  const log = root.querySelector<HTMLElement>('.via-log')!;
  const chips = root.querySelector<HTMLElement>('.via-chips')!;
  const form = root.querySelector<HTMLFormElement>('.via-form')!;
  const input = form.querySelector<HTMLInputElement>('input')!;
  const boton = form.querySelector<HTMLButtonElement>('button')!;
  const reiniciar = root.querySelector<HTMLButtonElement>('.via-restart')!;

  let historial: Mensaje[] = [];
  let ocupado = false;
  // Lista propuesta que el visitante todavía puede corregir; y lo que ya quitó a mano, para avisárselo al modelo
  let propuesta: { caja: HTMLElement; items: Propuesto[] } | null = null;
  let quitados: string[] = [];

  // reCAPTCHA invisible: se resuelve una vez y el backend lo cambia por una sesión de 2 horas (mismo patrón que
  // scripts/contacto.ts). Si la sesión vence, el chat pide otra solo, sin que la persona haga nada.
  const w = window as WindowConRecaptcha;
  let sesion = '';
  // Mismo id de sesión que usa VetasAnalytics (sessionStorage), para poder cruzar con el resto de la analítica
  const sid = (() => {
    try {
      const guardado = sessionStorage.getItem('vetas_session_id');
      if (guardado) return guardado;
    } catch { /* sessionStorage bloqueado */ }
    return `ia_${Math.random().toString(36).slice(2)}${Date.now().toString(36)}`;
  })();
  let widget: number | null = null;
  let entregarToken: ((t: string) => void) | null = null;
  let fallarToken: ((e: Error) => void) | null = null;

  const cargarRecaptcha = (): Promise<void> => {
    if (w.grecaptcha?.render) return Promise.resolve();
    return new Promise((resolve, reject) => {
      w.__viaRecaptchaListo = resolve;
      if (document.querySelector('script[data-recaptcha]')) return;
      const s = document.createElement('script');
      s.src = 'https://www.google.com/recaptcha/api.js?onload=__viaRecaptchaListo&render=explicit';
      s.async = true;
      s.dataset.recaptcha = '1';
      s.onerror = () => reject(new Error('recaptcha'));
      document.head.appendChild(s);
    });
  };

  const pedirToken = async (): Promise<string> => {
    await cargarRecaptcha();
    const g = w.grecaptcha as Recaptcha;
    return new Promise<string>((resolve, reject) => {
      entregarToken = resolve;
      fallarToken = reject;
      if (widget === null) {
        widget = g.render(root.querySelector<HTMLElement>('.via-recaptcha')!, {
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
  };

  /** Devuelve null si se abrió la sesión, o el texto de error a mostrar. */
  const abrirSesion = async (): Promise<string | null> => {
    try {
      const token = await pedirToken();
      const res = await fetch(`${data.api}/api/vetas-ia/sesion`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token }),
      });
      const json = await res.json().catch(() => ({}));
      if (res.ok && json.success) {
        sesion = json.data.sesion;
        return null;
      }
      if (res.status === 401) {
        // La sesión de la cuenta de VETAS venció: al recargar vuelve a pedirse el ingreso con Google
        window.location.reload();
        return L.errorGeneric;
      }
      return res.status === 422 ? L.errorCaptcha : res.status === 429 ? L.errorTooMany : res.status === 503 ? L.errorUnavailable : L.errorGeneric;
    } catch {
      return L.errorCaptcha;
    }
  };

  const pedir = (ruta: string, cuerpo: Record<string, unknown>): Promise<Response> =>
    fetch(`${data.api}/api/vetas-ia/${ruta}`, {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...cuerpo, lang: data.lang, sesion, sid }),
    });

  /** Hace la llamada abriendo la sesión del chat si hace falta y reintentando una vez si venció. Devuelve la respuesta
   *  o el texto de error a mostrar (null si la página se está recargando por haber vencido la cuenta). */
  const conSesion = async (llamada: () => Promise<Response>): Promise<{ res: Response } | { error: string | null }> => {
    if (!sesion) {
      const falla = await abrirSesion();
      if (falla) return { error: falla };
    }
    let res = await llamada();
    if (res.status === 401) {
      const motivo = await res.clone().json().catch(() => ({}));
      if (motivo?.codigo !== 'sesion') {
        // No es el reCAPTCHA sino la cuenta: la sesión de VETAS venció. Al recargar se vuelve a pedir el ingreso.
        window.location.reload();
        return { error: null };
      }
      // Sesión del chat vencida: se abre otra y se reintenta una vez
      sesion = '';
      const falla = await abrirSesion();
      if (falla) return { error: falla };
      res = await llamada();
    }
    return { res };
  };

  const textoDeError = (status: number) => (status === 429 ? L.errorTooMany : status === 503 ? L.errorUnavailable : L.errorGeneric);

  const el = <K extends keyof HTMLElementTagNameMap>(tag: K, clase?: string, texto?: string) => {
    const e = document.createElement(tag);
    if (clase) e.className = clase;
    if (texto !== undefined) e.textContent = texto;
    return e;
  };

  const bajar = () => {
    log.scrollTop = log.scrollHeight;
  };

  const burbuja = (rol: 'user' | 'assistant', texto: string, extra = '') => {
    const fila = el('div', `via-msg ${rol === 'user' ? 'is-user' : 'is-bot'}`);
    if (rol === 'assistant') {
      const av = el('img', 'via-avatar');
      av.src = data.avatar;
      av.alt = '';
      fila.append(av);
    }
    const b = el('div', `via-bubble ${extra}`.trim());
    if (rol === 'assistant') b.append(el('span', 'via-name', L.name));
    b.append(document.createTextNode(texto));
    fila.append(b);
    log.append(fila);
    bajar();
    return fila;
  };

  // Igual que la guía y el buscador: el parámetro "c" hace que la visita figure como llegada desde VETAS IA en las
  // estadísticas del anunciante (ficha propia). Si la empresa no tiene ficha (SINDINAMICA), va directo a su sitio.
  const urlProveedor = (p: Proveedor) =>
    p.externo ??
    `${data.companyBase}/${p.id}${slugify(p.nombre) ? `-${slugify(p.nombre)}` : ''}` +
      `?c=VETASIA_CLICKS&utm_source=web&utm_medium=vetas_ia&utm_campaign=${encodeURIComponent(p.nombre)}`;

  const avisarClic = (proveedor: number, material: string) => {
    const cuerpo = JSON.stringify({ proveedor, material, sesion, sid });
    const url = `${data.api}/api/vetas-ia/clic`;
    // sendBeacon sobrevive a la navegación; si no está disponible, fetch con keepalive
    if (!(navigator.sendBeacon && navigator.sendBeacon(url, new Blob([cuerpo], { type: 'application/json' })))) {
      fetch(url, { method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: cuerpo, keepalive: true }).catch(() => undefined);
    }
  };

  const dibujarMateriales = (materiales: Material[]) => {
    const caja = el('div', 'via-materials');
    caja.append(el('h2', undefined, L.materialsTitle));
    for (const m of materiales) {
      const tarjeta = el('div', 'via-material');
      tarjeta.append(el('h3', undefined, m.nombre));
      if (m.nota) tarjeta.append(el('p', 'via-material-note', m.nota));
      if (m.proveedores.length === 0) {
        tarjeta.append(el('p', 'via-none', L.noProviders));
      } else {
        const lista = el('ul', 'via-providers');
        for (const p of m.proveedores) {
          const li = el('li', 'via-provider');
          const img = el('img');
          img.src = p.logo;
          img.alt = '';
          img.loading = 'lazy';
          img.onerror = () => img.remove();
          const nombre = el('a', 'via-provider-name', p.nombre);
          nombre.href = urlProveedor(p);
          if (p.externo) {
            nombre.target = '_blank';
            nombre.rel = 'noopener';
          }
          if (p.pais) nombre.append(el('span', 'via-provider-country', p.pais));
          nombre.addEventListener('click', () => avisarClic(p.id, m.busqueda));
          const ir = el('a', 'via-provider-go', `${L.seeProvider} →`);
          ir.addEventListener('click', () => avisarClic(p.id, m.busqueda));
          ir.href = nombre.href;
          ir.target = nombre.target;
          ir.rel = nombre.rel;
          li.append(img, nombre, ir);
          lista.append(li);
        }
        tarjeta.append(lista);
      }
      caja.append(tarjeta);
    }
    caja.append(el('p', 'via-disclaimer', L.disclaimer));
    log.append(caja);
    bajar();
  };

  const bloquear = (si: boolean) => {
    ocupado = si;
    input.disabled = si;
    boton.disabled = si;
    boton.textContent = si ? L.sending : L.send;
    const confirmarBtn = propuesta?.caja.querySelector<HTMLButtonElement>('.via-proposal-confirm');
    if (confirmarBtn) confirmarBtn.disabled = si || (propuesta?.items.length ?? 0) === 0;
  };

  /** La lista anterior deja de ser editable (se confirmó, o llegó una nueva). */
  const cerrarPropuesta = () => {
    propuesta?.caja.classList.add('is-closed');
    propuesta = null;
  };

  const dibujarPropuesta = (materiales: Propuesto[]) => {
    cerrarPropuesta();
    quitados = [];
    const caja = el('div', 'via-proposal');
    caja.append(el('h2', undefined, L.proposalTitle));
    const lista = el('ul', 'via-proposal-list');
    const items = [...materiales];
    const confirmarBtn = el('button', 'via-proposal-confirm', L.confirm);
    confirmarBtn.type = 'button';

    for (const m of materiales) {
      const li = el('li', 'via-proposal-item');
      const texto = el('div', 'via-proposal-text');
      texto.append(el('strong', undefined, m.nombre));
      if (m.nota) texto.append(el('span', undefined, m.nota));
      const quitar = el('button', 'via-proposal-remove', '✕');
      quitar.type = 'button';
      quitar.title = L.removeItem;
      quitar.setAttribute('aria-label', `${L.removeItem}: ${m.nombre}`);
      quitar.addEventListener('click', () => {
        const i = items.indexOf(m);
        if (i >= 0) items.splice(i, 1);
        quitados.push(m.nombre);
        li.remove();
        confirmarBtn.disabled = ocupado || items.length === 0;
      });
      li.append(texto, quitar);
      lista.append(li);
    }
    caja.append(lista, el('p', 'via-proposal-hint', L.proposalHint), confirmarBtn);
    confirmarBtn.addEventListener('click', () => void confirmar());
    log.append(caja);
    propuesta = { caja, items };
    bajar();
  };

  /** Segundo paso: con la lista ya revisada, busca los proveedores. No pasa por el modelo. */
  const confirmar = async () => {
    if (!propuesta || ocupado || propuesta.items.length === 0) return;
    const items = [...propuesta.items];
    cerrarPropuesta();
    quitados = [];
    burbuja('user', L.confirmUser);
    historial.push({ role: 'user', content: `${L.confirmUser} (${items.map((m) => m.nombre).join('; ')})` });
    bloquear(true);
    const escribiendo = burbuja('assistant', L.sending, 'is-typing');
    try {
      const r = await conSesion(() => pedir('proveedores', { materiales: items.map(({ nombre, nota, busqueda }) => ({ nombre, nota, busqueda })) }));
      escribiendo.remove();
      if (!('res' in r)) {
        historial.pop();
        if (r.error) burbuja('assistant', r.error, 'is-error');
        return;
      }
      const json = await r.res.json().catch(() => ({}));
      if (!r.res.ok || !json.success) {
        historial.pop();
        burbuja('assistant', textoDeError(r.res.status), 'is-error');
        return;
      }
      historial.push({ role: 'assistant', content: L.providersIntro });
      burbuja('assistant', L.providersIntro);
      dibujarMateriales((json.data as { materiales: Material[] }).materiales);
    } catch {
      escribiendo.remove();
      historial.pop();
      burbuja('assistant', L.errorGeneric, 'is-error');
    } finally {
      bloquear(false);
      input.focus();
    }
  };

  const enviar = async (texto: string) => {
    const t = texto.trim();
    if (!t || ocupado) return;
    chips.hidden = true;
    reiniciar.hidden = false;
    burbuja('user', t);
    // Si quitó ítems a mano, el modelo no lo sabe: se le avisa junto con el mensaje (sin mostrarlo en pantalla)
    const aviso = quitados.length > 0 ? ` (Quité de la lista: ${quitados.join(', ')})` : '';
    historial.push({ role: 'user', content: t + aviso });
    input.value = '';
    bloquear(true);
    const escribiendo = burbuja('assistant', L.sending, 'is-typing');
    try {
      const r = await conSesion(() => pedir('chat', { messages: historial }));
      if (!('res' in r)) {
        escribiendo.remove();
        historial.pop();
        if (r.error) burbuja('assistant', r.error, 'is-error');
        return;
      }
      const json = await r.res.json().catch(() => ({}));
      escribiendo.remove();
      if (!r.res.ok || !json.success) {
        historial.pop();
        burbuja('assistant', textoDeError(r.res.status), 'is-error');
      } else {
        const { respuesta, materiales } = json.data as { respuesta: string; materiales: Propuesto[] };
        historial.push({ role: 'assistant', content: respuesta, ...(materiales.length > 0 && { materiales }) });
        burbuja('assistant', respuesta);
        if (materiales.length > 0) dibujarPropuesta(materiales);
        else quitados = []; // ya se le avisó al modelo
      }
    } catch {
      escribiendo.remove();
      historial.pop();
      burbuja('assistant', L.errorGeneric, 'is-error');
    } finally {
      bloquear(false);
      input.focus();
    }
  };

  const empezar = () => {
    historial = [];
    propuesta = null;
    quitados = [];
    log.replaceChildren();
    burbuja('assistant', L.hello);
    chips.hidden = false;
    reiniciar.hidden = true;
  };

  for (const texto of L.chips) {
    const b = el('button', undefined, texto);
    b.type = 'button';
    b.addEventListener('click', () => enviar(texto));
    chips.append(b);
  }
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    enviar(input.value);
  });
  // Se carga apenas la persona interactúa, para que el primer mensaje no espere la descarga del script
  input.addEventListener('focus', () => void cargarRecaptcha().catch(() => undefined), { once: true });
  reiniciar.addEventListener('click', empezar);

  // VETAS IA es solo para usuarios registrados: el chat está oculto hasta confirmar la sesión (GET /api/auth/me).
  // A quien no la tiene le aparece, en su lugar, el pedido de registro con Google (RegistroCta.astro).
  fetch(`${data.api}/api/auth/me`, { credentials: 'include', cache: 'no-store' })
    .then((r) => r.json())
    .then((json) => {
      if (!json?.data) return;
      root.hidden = false;
      empezar();
    })
    .catch(() => {
      /* sin poder verificar la sesión no se muestra el chat; el backend igual exige la cuenta */
    });
}
