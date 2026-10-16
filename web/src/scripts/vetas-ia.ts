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
interface Material {
  nombre: string;
  nota: string;
  proveedores: Proveedor[];
}
interface Mensaje {
  role: 'user' | 'assistant';
  content: string;
}
interface Data {
  lang: 'es' | 'en' | 'br';
  api: string;
  companyBase: string;
  avatar: string;
  labels: Record<string, string> & { chips: string[] };
}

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

  const urlProveedor = (p: Proveedor) => p.externo ?? `${data.companyBase}/${p.id}${slugify(p.nombre) ? `-${slugify(p.nombre)}` : ''}`;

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
          const ir = el('a', 'via-provider-go', `${L.seeProvider} →`);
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
  };

  const enviar = async (texto: string) => {
    const t = texto.trim();
    if (!t || ocupado) return;
    chips.hidden = true;
    reiniciar.hidden = false;
    burbuja('user', t);
    historial.push({ role: 'user', content: t });
    input.value = '';
    bloquear(true);
    const escribiendo = burbuja('assistant', L.sending, 'is-typing');
    try {
      const res = await fetch(`${data.api}/api/vetas-ia/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ messages: historial, lang: data.lang }),
      });
      const json = await res.json().catch(() => ({}));
      escribiendo.remove();
      if (!res.ok || !json.success) {
        historial.pop();
        const msg = res.status === 429 ? L.errorTooMany : res.status === 503 ? L.errorUnavailable : L.errorGeneric;
        burbuja('assistant', msg, 'is-error');
      } else {
        const { respuesta, materiales } = json.data as { respuesta: string; materiales: Material[] };
        historial.push({ role: 'assistant', content: respuesta });
        burbuja('assistant', respuesta);
        if (materiales.length > 0) dibujarMateriales(materiales);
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
  reiniciar.addEventListener('click', empezar);
  empezar();
}
