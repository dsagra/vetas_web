/**
 * Pedidos de registro dentro de las páginas (ver RegistroCta.astro). A diferencia del popup no interrumpen:
 * están en el contenido y se muestran solo a quien no tiene sesión (se resuelve acá con GET /api/auth/me, igual
 * que CuentaWidget). Si el chequeo falla no se muestran: mejor nada que insistirle a alguien ya logueado.
 */
import { marcarOrigen, emitirRegistro } from '../lib/registro-evento';

interface GoogleCredentialResponse {
  credential: string;
}
interface GoogleAccountsId {
  initialize(opts: { client_id: string; callback: (r: GoogleCredentialResponse) => void }): void;
  renderButton(el: HTMLElement, opts: Record<string, unknown>): void;
}
type WindowConGoogle = Window & { google?: { accounts: { id: GoogleAccountsId } } };

const bloques = document.querySelectorAll<HTMLElement>('.reg-cta');

if (bloques.length) {
  const w = window as WindowConGoogle;
  const dataEl = document.getElementById('reg-cta-data');
  const data: { api: string; googleClientId: string; lang: string } = JSON.parse(dataEl?.textContent || '{}');

  const cargarGoogle = (): Promise<void> =>
    new Promise((resolve, reject) => {
      if (w.google?.accounts?.id) return resolve();
      // El header y el popup pueden estar cargando el mismo script: si ya hay uno etiquetado, solo se espera.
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
        emitirRegistro(json?.data?.nuevo);
        setTimeout(() => window.location.reload(), 300); // refresca todo (header incluido) con la sesión puesta
      }
    } catch (err) {
      console.error('Error registrando con Google desde el pedido de registro:', err);
    }
  };

  fetch(`${data.api}/api/auth/me`, { credentials: 'include', cache: 'no-store' })
    .then((r) => r.json())
    .then(async (json) => {
      if (json?.data || !data.googleClientId) return;
      await cargarGoogle();
      bloques.forEach((b) => {
        const holder = b.querySelector<HTMLElement>('.reg-cta-google');
        if (!holder) return;
        marcarOrigen(holder, b.dataset.origen || 'cta');
        b.hidden = false; // antes de renderizar: Google mide el contenedor, y con display:none queda vacío
        w.google!.accounts.id.initialize({ client_id: data.googleClientId, callback: onCredential });
        w.google!.accounts.id.renderButton(holder, { theme: 'filled_blue', size: 'large', width: 260 });
      });
    })
    .catch(() => {
      /* sin chequeo de sesión o sin Google: el bloque queda oculto */
    });
}
