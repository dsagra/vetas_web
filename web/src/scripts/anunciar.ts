/**
 * "Anunciá con nosotros" (home): reCAPTCHA invisible + POST a /api/anunciar. Mismo mecanismo que
 * scripts/suscripcion.ts, duplicado a propósito en vez de compartido: son formularios chicos e
 * independientes, y cada uno ya vive en su propia sección.
 */
interface Data {
  lang: 'es' | 'en' | 'br';
  api: string;
  siteKey: string;
  labels: {
    sending: string;
    send: string;
    success: string;
    errorGeneric: string;
    errorCaptcha: string;
    errorTooMany: string;
    errorUnavailable: string;
  };
}

interface Recaptcha {
  render(el: HTMLElement, opts: Record<string, unknown>): number;
  execute(id: number): void;
  reset(id: number): void;
}
type WindowConRecaptcha = Window & { grecaptcha?: Recaptcha; __anuRecaptchaListo?: () => void };

const root = document.getElementById('anuncia-form');
const dataEl = document.getElementById('anu-data');
if (root && dataEl) {
  const data: Data = JSON.parse(dataEl.textContent || '{}');
  const L = data.labels;
  const w = window as WindowConRecaptcha;

  const form = root.querySelector('form') as HTMLFormElement | null;
  const estado = root.querySelector<HTMLElement>('.anu-status');
  const boton = root.querySelector<HTMLButtonElement>('button[type="submit"]');
  if (form && estado && boton) {
    let widget: number | null = null;
    let entregarToken: ((t: string) => void) | null = null;
    let fallarToken: ((e: Error) => void) | null = null;

    function cargarRecaptcha(): Promise<void> {
      if (w.grecaptcha?.render) return Promise.resolve();
      return new Promise((resolve, reject) => {
        if (document.querySelector('script[data-recaptcha]')) {
          w.__anuRecaptchaListo = resolve;
          return;
        }
        w.__anuRecaptchaListo = resolve;
        const s = document.createElement('script');
        s.src = 'https://www.google.com/recaptcha/api.js?onload=__anuRecaptchaListo&render=explicit';
        s.async = true;
        s.dataset.recaptcha = '1';
        s.onerror = () => reject(new Error('recaptcha'));
        document.head.appendChild(s);
      });
    }
    cargarRecaptcha().catch(() => undefined);

    async function pedirToken(): Promise<string> {
      await cargarRecaptcha();
      const g = w.grecaptcha as Recaptcha;
      return new Promise<string>((resolve, reject) => {
        entregarToken = resolve;
        fallarToken = reject;
        const holder = root!.querySelector<HTMLElement>('.anu-recaptcha') as HTMLElement;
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
      estado.className = `anu-status${tipo ? ` is-${tipo}` : ''}`;
    };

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
        const token = await pedirToken();
        const res = await fetch(`${data.api}/api/anunciar`, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            nombre: fd.get('nombre'),
            apellido: fd.get('apellido'),
            empresa: fd.get('empresa'),
            cargo: fd.get('cargo'),
            email: fd.get('email'),
            telefono: fd.get('telefono'),
            mensaje: fd.get('mensaje'),
            interes: fd.get('interes'),
            nota: fd.get('nota'),
            token,
            idioma: data.lang,
          }),
        });
        if (res.status === 201) {
          form.reset();
          decir(L.success, 'ok');
          // @ts-expect-error dataLayer viene de GTM, cargado en Base.astro
          window.dataLayer && window.dataLayer.push({ event: 'advertiser_signup' });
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
}
