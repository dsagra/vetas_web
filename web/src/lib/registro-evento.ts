/**
 * Medición de registros (login con Google). El botón de Google vive en un iframe y su callback es global
 * (el último `initialize` gana: header, popup y pedidos de registro de las páginas comparten uno), así que
 * "desde dónde" se registró no se puede saber desde el callback. Cada lugar marca su origen cuando el
 * puntero entra a su contenedor (`marcarOrigen`) y `emitirRegistro` lo lee.
 */
type W = Window & { dataLayer?: unknown[]; __vetasRegOrigen?: string };

export const marcarOrigen = (el: Element | null, origen: string): void => {
  el?.addEventListener('mouseenter', () => {
    (window as W).__vetasRegOrigen = origen;
  });
  el?.addEventListener('touchstart', () => {
    (window as W).__vetasRegOrigen = origen;
  }, { passive: true });
};

/** `nuevo` viene del backend (POST /api/auth/google): true = alta, false = alguien que ya tenía cuenta
 *  y volvió a entrar (no es un registro, no se cuenta como tal). */
export const emitirRegistro = (nuevo: boolean | undefined, origenFijo?: string): void => {
  const w = window as W;
  w.dataLayer = w.dataLayer || [];
  w.dataLayer.push({
    event: nuevo === false ? 'login' : 'sign_up',
    method: 'google',
    origen: origenFijo ?? w.__vetasRegOrigen ?? 'header',
  });
};
