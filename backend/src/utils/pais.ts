import { lookup } from 'geoip-country';

/** Código ISO de 2 letras del país de una IP, o null si es privada, inválida o no figura. Base incluida en el
 *  paquete (sin llamadas externas ni envío de IPs a terceros); se actualiza con `npm update geoip-country`. */
export const paisDeIp = (ip: string | null | undefined): string | null => {
  const limpia = String(ip ?? '').trim().replace(/^::ffff:/, '');
  if (!limpia) return null;
  try {
    return lookup(limpia)?.country ?? null;
  } catch {
    return null;
  }
};

const nombres = new Intl.DisplayNames(['es'], { type: 'region' });

/** "Argentina (AR)"; si el código no es válido, se devuelve tal cual. */
export const etiquetaPais = (codigo: string): string => {
  try {
    const nombre = nombres.of(codigo);
    return nombre && nombre !== codigo ? `${nombre} (${codigo})` : codigo;
  } catch {
    return codigo;
  }
};
