/**
 * Formulario de contacto general del sitio (contacto.cgi, migrado): reCAPTCHA invisible + POST a
 * /api/contacto. Mismo mecanismo que el formulario de la ficha de empresa (scripts/company.ts), pero sin
 * el toggle de "abrir formulario": acá el formulario está siempre visible, así que el reCAPTCHA se carga
 * apenas entra la página.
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
type WindowConRecaptcha = Window & { grecaptcha?: Recaptcha; __ctRecaptchaListo?: () => void };

const root = document.getElementById('contacto-form');
const dataEl = document.getElementById('ct-data');
if (root && dataEl) {
  const data: Data = JSON.parse(dataEl.textContent || '{}');
  const L = data.labels;
  const w = window as WindowConRecaptcha;

  const form = root.querySelector('form') as HTMLFormElement | null;
  const estado = root.querySelector<HTMLElement>('.ct-form-status');
  const boton = root.querySelector<HTMLButtonElement>('button[type="submit"]');
  if (form && estado && boton) {
    let widget: number | null = null;
    let entregarToken: ((t: string) => void) | null = null;
    let fallarToken: ((e: Error) => void) | null = null;

    function cargarRecaptcha(): Promise<void> {
      if (w.grecaptcha?.render) return Promise.resolve();
      return new Promise((resolve, reject) => {
        if (document.querySelector('script[data-recaptcha]')) {
          w.__ctRecaptchaListo = resolve;
          return;
        }
        w.__ctRecaptchaListo = resolve;
        const s = document.createElement('script');
        s.src = 'https://www.google.com/recaptcha/api.js?onload=__ctRecaptchaListo&render=explicit';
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
        const holder = root!.querySelector<HTMLElement>('.ct-recaptcha') as HTMLElement;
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
      estado.className = `ct-form-status${tipo ? ` is-${tipo}` : ''}`;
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
        const res = await fetch(`${data.api}/api/contacto`, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            nombre: fd.get('nombre'),
            email: fd.get('email'),
            telefono: fd.get('telefono'),
            empresa: fd.get('empresa'),
            pais: fd.get('pais'),
            mensaje: fd.get('mensaje'),
            web: fd.get('web'),
            token,
            idioma: data.lang,
          }),
        });
        if (res.status === 201) {
          form.reset();
          decir(L.success, 'ok');
          // @ts-expect-error dataLayer viene de GTM, cargado en Base.astro
          window.dataLayer && window.dataLayer.push({ event: 'contact_submit' });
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
