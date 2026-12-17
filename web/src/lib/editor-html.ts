/**
 * Editor con formato (negrita, itálica, títulos, listas, links…) sobre un contenteditable, sin librerías:
 * así las notas viejas (tablas, imágenes, videos, estilos) se pueden editar sin que se pierda nada.
 * `document.execCommand` está marcado como obsoleto pero lo soportan todos los navegadores actuales.
 * El HTML se vuelve a sanear en el backend antes de guardarse.
 */

export interface EditorHtml {
  /** HTML actual (del área visual o del código fuente, según cuál esté a la vista). */
  leer(): string;
  /** Carga un contenido y lo toma como punto de partida para `cambiado()`. */
  cargar(html: string): void;
  cambiado(): boolean;
  enfocar(): void;
}

interface Boton { texto: string; titulo: string; cmd: string; valor?: string; clase?: string }

const BOTONES: (Boton | null)[] = [
  { texto: 'N', titulo: 'Negrita (Ctrl/⌘ + B)', cmd: 'bold', clase: 'neg' },
  { texto: 'I', titulo: 'Itálica (Ctrl/⌘ + I)', cmd: 'italic', clase: 'ita' },
  { texto: 'S', titulo: 'Subrayado (Ctrl/⌘ + U)', cmd: 'underline', clase: 'sub' },
  null,
  { texto: 'Título', titulo: 'Título', cmd: 'formatBlock', valor: 'h2' },
  { texto: 'Subtítulo', titulo: 'Subtítulo', cmd: 'formatBlock', valor: 'h3' },
  { texto: 'Párrafo', titulo: 'Texto normal', cmd: 'formatBlock', valor: 'p' },
  { texto: '❝ Cita', titulo: 'Cita', cmd: 'formatBlock', valor: 'blockquote' },
  null,
  { texto: '• Lista', titulo: 'Lista con viñetas', cmd: 'insertUnorderedList' },
  { texto: '1. Lista', titulo: 'Lista numerada', cmd: 'insertOrderedList' },
  null,
  { texto: 'Link', titulo: 'Agregar link al texto seleccionado', cmd: 'createLink' },
  { texto: 'Quitar link', titulo: 'Quitar link', cmd: 'unlink' },
  { texto: 'Limpiar', titulo: 'Quitar formato del texto seleccionado', cmd: 'removeFormat' },
];

// Lo que sobrevive al pegar (desde Word, otra web, etc.): solo estructura, sin estilos ajenos.
const AL_PEGAR = new Set(['P', 'BR', 'B', 'STRONG', 'I', 'EM', 'U', 'S', 'SUB', 'SUP', 'H2', 'H3', 'H4', 'UL', 'OL', 'LI', 'BLOCKQUOTE', 'A', 'TABLE', 'THEAD', 'TBODY', 'TR', 'TH', 'TD']);
const DESCARTAR = new Set(['SCRIPT', 'STYLE', 'META', 'TITLE', 'LINK', 'TEMPLATE', 'NOSCRIPT']);

const escapar = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] as string));

function limpiarPegado(nodo: Node): string {
  if (nodo.nodeType === Node.TEXT_NODE) return escapar(nodo.textContent ?? '');
  if (!(nodo instanceof Element) || DESCARTAR.has(nodo.tagName)) return '';
  const dentro = Array.from(nodo.childNodes).map(limpiarPegado).join('');
  // Google Docs envuelve todo en un <b> con font-weight normal: no es negrita.
  if (nodo.tagName === 'B' && (nodo as HTMLElement).style.fontWeight === 'normal') return dentro;
  const tag = nodo.tagName === 'H1' ? 'h2' : nodo.tagName === 'DIV' ? 'p' : nodo.tagName.toLowerCase();
  if (!AL_PEGAR.has(tag.toUpperCase())) return dentro;
  if (tag === 'br') return '<br>';
  // Un <div> que envuelve bloques no puede pasar a <p>.
  if (nodo.tagName === 'DIV' && nodo.querySelector('p,div,ul,ol,table,h1,h2,h3,h4,blockquote')) return dentro;
  if (tag === 'a') {
    const href = nodo.getAttribute('href') ?? '';
    return /^(https?:|mailto:)/i.test(href) ? `<a href="${escapar(href)}">${dentro}</a>` : dentro;
  }
  return `<${tag}>${dentro}</${tag}>`;
}

/** true si el texto pegado es código HTML (empieza y termina con una etiqueta conocida). */
const esCodigoHtml = (texto: string) =>
  /^\s*(<!--[\s\S]*?-->\s*)*<(!doctype|html|body|p|div|h[1-6]|ul|ol|table|blockquote|figure|iframe|img|strong|b|em|i|a|span)\b[\s\S]*>\s*$/i.test(texto);

const textoAHtml = (texto: string) =>
  texto.replace(/\r\n/g, '\n').split(/\n\s*\n/).filter((p) => p.trim())
    .map((p) => `<p>${escapar(p.trim()).replace(/\n/g, '<br>')}</p>`).join('');

/** Convierte el <div data-editor-html> en un editor. `aria-labelledby` sale de data-etiqueta. */
export function crearEditorHtml(raiz: HTMLElement): EditorHtml {
  raiz.classList.add('editor-html');
  const barra = document.createElement('div');
  barra.className = 'editor-barra';
  barra.setAttribute('role', 'toolbar');
  const area = document.createElement('div');
  area.className = 'editor-area prose';
  area.contentEditable = 'true';
  area.setAttribute('role', 'textbox');
  area.setAttribute('aria-multiline', 'true');
  area.setAttribute('aria-labelledby', raiz.dataset.etiqueta ?? '');
  const fuente = document.createElement('textarea');
  fuente.className = 'editor-fuente';
  fuente.rows = 14;
  fuente.spellcheck = false;
  fuente.hidden = true;
  fuente.setAttribute('aria-labelledby', raiz.dataset.etiqueta ?? '');

  let inicial = '';
  const leer = () => (fuente.hidden ? area.innerHTML : fuente.value);

  const ejecutar = (b: Boton) => {
    area.focus();
    if (b.cmd === 'createLink') {
      const sel = window.getSelection();
      if (!sel || sel.rangeCount === 0 || !area.contains(sel.anchorNode)) return;
      // El prompt puede perder la selección: se guarda y se restaura.
      const rango = sel.getRangeAt(0).cloneRange();
      let url = window.prompt('Dirección del link (por ejemplo https://www.vetas.com)')?.trim();
      if (!url) return;
      if (!/^(https?:|mailto:|tel:|\/)/i.test(url)) url = url.includes('@') ? `mailto:${url}` : `https://${url}`;
      area.focus();
      sel.removeAllRanges();
      sel.addRange(rango);
      if (rango.collapsed) document.execCommand('insertHTML', false, `<a href="${escapar(url)}">${escapar(url)}</a>`);
      else document.execCommand('createLink', false, url);
      return;
    }
    document.execCommand(b.cmd, false, b.valor);
  };

  for (const b of BOTONES) {
    if (!b) { barra.append(Object.assign(document.createElement('span'), { className: 'editor-sep' })); continue; }
    const btn = Object.assign(document.createElement('button'), { type: 'button', textContent: b.texto, title: b.titulo, className: b.clase ?? '' });
    btn.setAttribute('aria-label', b.titulo);
    btn.addEventListener('mousedown', (e) => e.preventDefault()); // no perder la selección
    btn.addEventListener('click', () => ejecutar(b));
    barra.append(btn);
  }

  const btnFuente = Object.assign(document.createElement('button'), { type: 'button', textContent: '</> HTML', title: 'Ver y editar el código HTML', className: 'editor-ver-fuente' });
  const mostrarFuente = (ver: boolean) => {
    if (ver === !fuente.hidden) return;
    if (ver) fuente.value = area.innerHTML;
    else area.innerHTML = sinCodigo(fuente.value);
    fuente.hidden = !ver;
    area.hidden = ver;
    btnFuente.setAttribute('aria-pressed', String(ver));
    for (const x of Array.from(barra.querySelectorAll('button'))) if (x !== btnFuente) x.disabled = ver;
  };
  btnFuente.setAttribute('aria-pressed', 'false');
  btnFuente.addEventListener('click', () => mostrarFuente(fuente.hidden));
  barra.append(btnFuente);

  area.addEventListener('focus', () => document.execCommand('defaultParagraphSeparator', false, 'p'));
  area.addEventListener('paste', (e) => {
    const datos = e.clipboardData;
    if (!datos) return;
    e.preventDefault();
    const html = datos.getData('text/html');
    const texto = datos.getData('text/plain');
    // Código HTML pegado como texto: se interpreta, para que no queden las etiquetas a la vista en la nota.
    if (esCodigoHtml(texto)) document.execCommand('insertHTML', false, sinCodigo(texto.replace(/>\s*\n\s*</g, '><')));
    else if (html) {
      const doc = new DOMParser().parseFromString(html, 'text/html');
      document.execCommand('insertHTML', false, limpiarPegado(doc.body));
    } else if (/\n/.test(texto)) document.execCommand('insertHTML', false, textoAHtml(texto));
    else document.execCommand('insertText', false, texto);
  });

  raiz.replaceChildren(barra, area, fuente);

  return {
    leer,
    cargar(html) {
      mostrarFuente(false);
      area.innerHTML = html;
      inicial = area.innerHTML;
    },
    cambiado: () => leer() !== inicial,
    enfocar: () => (fuente.hidden ? area : fuente).focus(),
  };
}

/** Lo escrito en la vista de código se muestra en la página: se le quita antes todo lo que ejecute algo. */
function sinCodigo(html: string): string {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  doc.querySelectorAll('script, object, embed').forEach((el) => el.remove());
  doc.querySelectorAll('*').forEach((el) => {
    for (const a of Array.from(el.attributes)) {
      if (/^on/i.test(a.name) || a.name === 'srcdoc' || /^\s*javascript:/i.test(a.value)) el.removeAttribute(a.name);
    }
  });
  return doc.body.innerHTML;
}
