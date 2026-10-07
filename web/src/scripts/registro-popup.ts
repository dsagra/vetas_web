/**
 * Popup de invitación a registrarse (ver RegistroPopup.astro). Reglas para no ser invasivo:
 *  - Nunca se muestra si ya hay sesión (GET /api/auth/me).
 *  - Como mucho una vez por pestaña/sesión de navegación (sessionStorage), aunque la persona navegue por
 *    varias páginas sin interactuar con el popup.
 *  - Si lo cierra explícitamente (la X o "Ahora no"), no vuelve a aparecer en este navegador por 48hs
 *    (localStorage) — ahí sí se respeta que dijo que no, no solo que no tuvo tiempo de verlo.
 *  - Aparece con una demora chica (no de entrada, para no interrumpir el primer vistazo a la página).
 */
import { emitirRegistro } from '../lib/registro-evento';

interface Data {
  api: string;
  googleClientId: string;
  lang: 'es' | 'en' | 'br';
  labels: Record<string, string>;
}

interface GoogleCredentialResponse {
  credential: string;
}
interface GoogleAccountsId {
  initialize(opts: { client_id: string; callback: (r: GoogleCredentialResponse) => void }): void;
  renderButton(el: HTMLElement, opts: Record<string, unknown>): void;
}
type WindowConGoogle = Window & { google?: { accounts: { id: GoogleAccountsId } } };

const LS_DESCARTADO = 'vetas_popup_registro_descartado';
const SS_VISTO = 'vetas_popup_registro_visto';
const DIAS_COOLDOWN = 2; // 48hs
const DEMORA_MS = 2500;

const popup = document.getElementById('reg-popup');
const dataEl = document.getElementById('reg-popup-data');

if (popup && dataEl) {
  const data: Data = JSON.parse(dataEl.textContent || '{}');
  const w = window as WindowConGoogle;

  const yaDescartado = (): boolean => {
    try {
      if (sessionStorage.getItem(SS_VISTO)) return true;
      const ts = localStorage.getItem(LS_DESCARTADO);
      if (!ts) return false;
      const dias = (Date.now() - Number(ts)) / 86_400_000;
      return dias < DIAS_COOLDOWN;
    } catch {
      return false; // sin storage disponible (privado/bloqueado): se muestra, no hay forma de recordar nada
    }
  };

  const marcarVisto = () => {
    try {
      sessionStorage.setItem(SS_VISTO, '1');
    } catch {
      /* noop */
    }
  };

  const cerrar = () => {
    popup.hidden = true;
    try {
      localStorage.setItem(LS_DESCARTADO, String(Date.now()));
    } catch {
      /* noop */
    }
  };

  document.getElementById('reg-popup-cerrar')?.addEventListener('click', cerrar);
  document.getElementById('reg-popup-ahora-no')?.addEventListener('click', cerrar);
  document.getElementById('reg-popup-backdrop')?.addEventListener('click', cerrar);
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !popup.hidden) cerrar();
  });

  const onCredential = async (r: GoogleCredentialResponse) => {
    try {
      const res = await fetch(`${data.api}/api/auth/google`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ idToken: r.credential, idioma: data.lang }),
      });
      if (res.ok) {
        const json = await res.json().catch(() => null);
        // El callback de Google es global (ver lib/registro-evento.ts): si el popup ya se cerró, el clic vino de otro botón.
        emitirRegistro(json?.data?.nuevo, popup.hidden ? undefined : 'popup');
        // Margen para que el hit de GA salga antes de que la recarga corte la página.
        setTimeout(() => window.location.reload(), 300); // refresca todo (header incluido) con la sesión ya puesta
      }
    } catch (err) {
      console.error('Error registrando con Google desde el popup:', err);
    }
  };

  // CuentaWidget (header) puede estar cargando el mismo script en paralelo: si ya hay un <script>
  // etiquetado, no se agrega otro, solo se espera a que termine.
  const cargarGoogle = (): Promise<void> =>
    new Promise((resolve, reject) => {
      if (w.google?.accounts?.id) return resolve();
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

  const sigueSinSesion = (): Promise<boolean> =>
    fetch(`${data.api}/api/auth/me`, { credentials: 'include', cache: 'no-store' })
      .then((r) => r.json())
      .then((json) => !json?.data)
      .catch(() => false); // si falla el chequeo, mejor no mostrar nada a arriesgar insistirle a alguien ya logueado

  const mostrar = async () => {
    if (yaDescartado() || !data.googleClientId) return;
    // Se pasaron DEMORA_MS desde que cargó la página: puede haberse logueado desde el header mientras
    // tanto (eso no recarga la página), así que se vuelve a chequear acá, no alcanza con el chequeo inicial.
    if (!(await sigueSinSesion())) return;
    const holder = document.getElementById('reg-popup-google');
    if (!holder) return;
    try {
      await cargarGoogle();
    } catch {
      return; // sin el script de Google no hay nada que mostrar — no se insiste con un popup vacío
    }
    marcarVisto();
    // Mostrar el popup ANTES de renderizar: Google mide el contenedor para dibujar el botón, y con
    // [hidden] (display:none) en un ancestro no tiene ancho/alto y el botón queda vacío.
    popup.hidden = false;
    w.google!.accounts.id.initialize({ client_id: data.googleClientId, callback: onCredential });
    w.google!.accounts.id.renderButton(holder, { theme: 'filled_blue', size: 'large', width: 280 });
  };

  // Chequea sesión primero: a quien ya tiene cuenta no se le ofrece de nuevo (y mostrar() repite este
  // mismo chequeo justo antes de aparecer, por si se logueó mientras tanto desde el header).
  sigueSinSesion().then((sinSesion) => {
    if (sinSesion) setTimeout(mostrar, DEMORA_MS);
  });
}
