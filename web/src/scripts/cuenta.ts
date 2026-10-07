/**
 * Widget de cuenta del header: "Ingresar con Google" / estado logueado. Todo corre del lado del
 * navegador — el único rol del servidor (Astro) es pintar el botón vacío; quién está logueado se resuelve
 * acá con un fetch a /api/auth/me (ver CuentaWidget.astro).
 */
interface Data {
  api: string;
  googleClientId: string;
  lang: 'es' | 'en' | 'br';
  labels: { ingresar: string; conGoogle: string; cerrarSesion: string; cargando: string; noDisponible: string };
}

interface GoogleCredentialResponse {
  credential: string;
}
interface GoogleAccountsId {
  initialize(opts: { client_id: string; callback: (r: GoogleCredentialResponse) => void }): void;
  renderButton(el: HTMLElement, opts: Record<string, unknown>): void;
}
type WindowConGoogle = Window & { google?: { accounts: { id: GoogleAccountsId } } };

import { marcarOrigen, emitirRegistro } from '../lib/registro-evento';

const dataEl = document.getElementById('cuenta-data');
const toggle = document.getElementById('cuenta-toggle');
const toggleTexto = toggle?.querySelector<HTMLElement>('.cuenta-toggle-texto');
const estadoAfuera = document.querySelector<HTMLElement>('.cuenta-estado-afuera');
const estadoAdentro = document.querySelector<HTMLElement>('.cuenta-estado-adentro');
const googleBtnHolder = document.getElementById('google-btn');
const avatarImg = document.getElementById('cuenta-avatar') as HTMLImageElement | null;
const nombreEl = document.getElementById('cuenta-nombre');
const emailEl = document.getElementById('cuenta-email');
const salirBtn = document.getElementById('cuenta-salir');

if (dataEl && toggle && toggleTexto && estadoAfuera && estadoAdentro && googleBtnHolder) {
  const data: Data = JSON.parse(dataEl.textContent || '{}');
  const L = data.labels;
  const w = window as WindowConGoogle;

  interface Sesion {
    id: number;
    email: string;
    nombre: string | null;
    foto: string | null;
  }

  marcarOrigen(googleBtnHolder, 'header');

  const mostrarLogueado = (s: Sesion) => {
    estadoAfuera.hidden = true;
    estadoAdentro.hidden = false;
    toggleTexto.textContent = s.nombre ? s.nombre.split(' ')[0] : L.ingresar;
    if (avatarImg) {
      if (s.foto) {
        avatarImg.src = s.foto;
        avatarImg.style.display = '';
      } else {
        avatarImg.style.display = 'none';
      }
    }
    if (nombreEl) nombreEl.textContent = s.nombre || s.email;
    if (emailEl) emailEl.textContent = s.email;
  };

  const mostrarAnonimo = () => {
    estadoAfuera.hidden = false;
    estadoAdentro.hidden = true;
    toggleTexto.textContent = L.ingresar;
  };

  let googleListo: Promise<void> | null = null;
  const cargarGoogle = (): Promise<void> => {
    if (googleListo) return googleListo;
    googleListo = new Promise((resolve, reject) => {
      if (w.google?.accounts?.id) return resolve();
      // RegistroPopup puede estar cargando el mismo script en paralelo: si ya hay un <script> etiquetado,
      // no se agrega otro, solo se espera a que termine (sondeo simple, evita coordinar dos onload).
      if (document.querySelector('script[data-google-gsi]')) {
        const espera = setInterval(() => {
          if (w.google?.accounts?.id) {
            clearInterval(espera);
            resolve();
          }
        }, 150);
        return;
      }
      const s = document.createElement('script');
      s.src = 'https://accounts.google.com/gsi/client';
      s.async = true;
      s.defer = true;
      s.dataset.googleGsi = '1';
      s.onload = () => resolve();
      s.onerror = () => reject(new Error('google-gsi'));
      document.head.appendChild(s);
    });
    return googleListo;
  };

  const onCredential = async (r: GoogleCredentialResponse) => {
    try {
      const res = await fetch(`${data.api}/api/auth/google`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ idToken: r.credential, idioma: data.lang }),
      });
      const json = await res.json().catch(() => null);
      if (res.ok && json?.data) {
        emitirRegistro(json.data.nuevo);
        mostrarLogueado(json.data as Sesion);
      }
    } catch (err) {
      console.error('Error iniciando sesión con Google:', err);
    }
  };

  const iniciar = async () => {
    if (!data.googleClientId) {
      estadoAfuera.querySelector('.cuenta-texto')!.textContent = L.noDisponible;
      return;
    }
    try {
      await cargarGoogle();
      w.google!.accounts.id.initialize({ client_id: data.googleClientId, callback: onCredential });
      w.google!.accounts.id.renderButton(googleBtnHolder, { theme: 'outline', size: 'medium', width: 220 });
    } catch (err) {
      console.error('No se pudo cargar el botón de Google:', err);
    }
  };

  salirBtn?.addEventListener('click', async () => {
    try {
      await fetch(`${data.api}/api/auth/logout`, { method: 'POST', credentials: 'include' });
    } finally {
      window.location.reload();
    }
  });

  // Estado inicial: ¿ya hay sesión? (cookie httpOnly — solo el backend la puede leer)
  fetch(`${data.api}/api/auth/me`, { credentials: 'include', cache: 'no-store' })
    .then((r) => r.json())
    .then((json) => {
      if (json?.data) mostrarLogueado(json.data as Sesion);
      else {
        mostrarAnonimo();
        iniciar();
      }
    })
    .catch(() => {
      mostrarAnonimo();
      iniciar();
    });
}
