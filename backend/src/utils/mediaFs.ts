/**
 * Guarda en disco las fotos y catálogos que suben los anunciantes desde "Mis productos" del panel.
 * Requiere CLIENTES_DIR (ver .env.example): sin esa variable, el panel puede seguir mostrando fotos ya
 * existentes (se sirven por HTTP desde MEDIA_BASE_URL) pero no puede guardar nada nuevo.
 *
 * Las imágenes se procesan con sharp (mismo patrón de carga perezosa que revistas.service.ts): si sharp
 * no está disponible en el hosting, se guarda el archivo original tal cual, sin redimensionar. El límite
 * de tamaño de multer ya evita que eso sea un problema serio de disco.
 */
import fs from 'fs';
import path from 'path';
import config from '../config/config';

export class ClientesDirNoConfigurado extends Error {
  constructor() {
    super('CLIENTES_DIR no está configurado: no se pueden guardar fotos ni catálogos todavía.');
  }
}

export class NotasDirNoConfigurado extends Error {
  constructor() {
    super('NOTAS_DIR no está configurado: no se puede guardar la foto de la noticia todavía.');
  }
}

export class BannersDirNoConfigurado extends Error {
  constructor() {
    super('BANNERS_DIR no está configurado: no se pueden subir banners todavía.');
  }
}

const dirOMuere = (): string => {
  if (!config.media.clientesDir) throw new ClientesDirNoConfigurado();
  return config.media.clientesDir;
};

const notasDirOMuere = (): string => {
  if (!config.media.notasDir) throw new NotasDirNoConfigurado();
  return config.media.notasDir;
};

type SharpFn = typeof import('sharp');
let sharpModulo: SharpFn | null | undefined;
const cargarSharp = async (): Promise<SharpFn | null> => {
  if (sharpModulo !== undefined) return sharpModulo;
  try {
    sharpModulo = (await import('sharp')).default;
  } catch (error) {
    sharpModulo = null;
    console.error('sharp no está disponible: las fotos de productos se guardan sin optimizar:', (error as Error).message);
  }
  return sharpModulo;
};

const ANCHO_MAX = 1600;

/** Escritura atómica (tmp + rename): evita servir un archivo a medio escribir si el proceso se corta. */
const escribirAtomico = (destino: string, datos: Buffer): void => {
  fs.mkdirSync(path.dirname(destino), { recursive: true });
  const tmp = `${destino}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmp, datos);
  fs.renameSync(tmp, destino);
};

const JPEG = Buffer.from([0xff, 0xd8, 0xff]);
const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47]);
const RIFF = Buffer.from('RIFF', 'ascii');
const WEBP = Buffer.from('WEBP', 'ascii');

/** Chequeo de bytes mágicos: el mimetype que manda el navegador se puede falsear, esto no. */
export const pareceImagen = (buf: Buffer): boolean =>
  buf.subarray(0, 3).equals(JPEG) || buf.subarray(0, 4).equals(PNG) || (buf.subarray(0, 4).equals(RIFF) && buf.subarray(8, 12).equals(WEBP));

/** GIF (GIF87a / GIF89a). Solo lo aceptan los banners: el resto de las subidas siguen siendo JPG, PNG o WEBP. */
export const pareceGif = (buf: Buffer): boolean => buf.subarray(0, 4).toString('ascii') === 'GIF8';

export const parecePdf = (buf: Buffer): boolean => buf.subarray(0, 4).toString('ascii') === '%PDF';

/** Guarda la foto de un producto como {id}.jpg (mismo nombre que ya usa el sitio como fallback cuando
 *  FOTOS.ARCHIVO es NULL, así no hace falta tocar esa columna). Redimensiona a un ancho máximo razonable. */
export const guardarFotoProducto = async (id: number, buf: Buffer): Promise<void> => {
  const destino = path.join(dirOMuere(), 'fotos', `${id}.jpg`);
  const sharp = await cargarSharp();
  if (!sharp) return escribirAtomico(destino, buf);
  const jpg = await sharp(buf, { failOn: 'none', limitInputPixels: 60_000_000 })
    .rotate()
    .resize({ width: ANCHO_MAX, withoutEnlargement: true })
    .jpeg({ quality: 85 })
    .toBuffer();
  escribirAtomico(destino, jpg);
};

export const borrarFotoProducto = (id: number): void => {
  try {
    fs.unlinkSync(path.join(dirOMuere(), 'fotos', `${id}.jpg`));
  } catch {
    // ya no estaba o CLIENTES_DIR no está configurado: no es un error que deba frenar el borrado del registro
  }
};

/** Catálogo en PDF: se guarda tal cual, sin procesar. Devuelve la URL pública para guardar en FOTOS.CATALOGO. */
export const guardarCatalogoProducto = (id: number, buf: Buffer): string => {
  escribirAtomico(path.join(dirOMuere(), 'catalogos', `${id}.pdf`), buf);
  return `${config.media.baseUrl}/clientes/catalogos/${id}.pdf`;
};

export const borrarCatalogoProducto = (id: number): void => {
  try {
    fs.unlinkSync(path.join(dirOMuere(), 'catalogos', `${id}.pdf`));
  } catch {
    // idem
  }
};

/** Medida fija con la que VETAS recorta los logos a mano hoy; el recorte cuadrado/apaisado ya lo elige
 *  el anunciante en el navegador (Cropper.js), esto solo garantiza el tamaño final exacto igual. */
export const ANCHO_LOGO = 174;
export const ALTO_LOGO = 50;

/** Guarda el logo como {id}.jpg (USUARIOS.ID, no hay columna de nombre de archivo para el logo: siempre
 *  es esa ruta fija, a diferencia de las fotos de producto). Fuerza el tamaño exacto 174x50 con `fit:
 *  'cover'`, así da igual el recorte que haya hecho el navegador: nunca sale un logo con otra medida. */
export const guardarLogo = async (id: number, buf: Buffer): Promise<void> => {
  const destino = path.join(dirOMuere(), 'logos', `${id}.jpg`);
  const sharp = await cargarSharp();
  if (!sharp) return escribirAtomico(destino, buf);
  const jpg = await sharp(buf, { failOn: 'none', limitInputPixels: 60_000_000 })
    .rotate()
    .resize(ANCHO_LOGO, ALTO_LOGO, { fit: 'cover' })
    .jpeg({ quality: 90 })
    .toBuffer();
  escribirAtomico(destino, jpg);
};

/** Guarda la foto de portada de una noticia como {notaId}_1.jpg — mismo nombre que ya usa el sitio como
 *  respaldo cuando la noticia no tiene fila en NOTAS_FOTOS (ver fotoDefault en noticias.service.ts), así
 *  no hace falta tocar esa tabla para las noticias nuevas del panel. */
export const guardarFotoNoticia = async (notaId: number, buf: Buffer): Promise<void> => {
  const destino = path.join(notasDirOMuere(), 'fotos', `${notaId}_1.jpg`);
  const sharp = await cargarSharp();
  if (!sharp) return escribirAtomico(destino, buf);
  const jpg = await sharp(buf, { failOn: 'none', limitInputPixels: 60_000_000 })
    .rotate()
    .resize({ width: ANCHO_MAX, withoutEnlargement: true })
    .jpeg({ quality: 85 })
    .toBuffer();
  escribirAtomico(destino, jpg);
};

export const borrarFotoNoticia = (notaId: number): void => {
  try {
    fs.unlinkSync(path.join(notasDirOMuere(), 'fotos', `${notaId}_1.jpg`));
  } catch {
    // ya no estaba o NOTAS_DIR no está configurado: no es un error que deba frenar el borrado del registro
  }
};

export class BannerMedidaIncorrecta extends Error {}

/** Tope del GIF ya ajustado a la medida del banner: la home carga varios banners juntos y un GIF pesado la vuelve lenta. */
export const GIF_BANNER_MAX_BYTES = 1024 * 1024;

/** Guarda un banner nuevo de un anunciante en la medida exacta que usa el sitio (ancho x alto). La imagen tiene
 *  que tener esa proporción (tolerancia del 3 %): se rechaza en vez de recortarla o deformarla, así el cliente no
 *  se encuentra con un banner cortado. Devuelve el nombre del archivo, único (cliente + hora): no pisa anteriores. */
export const guardarBanner = async (clienteId: number, buf: Buffer, ancho: number, alto: number): Promise<{ archivo: string }> => {
  if (!config.media.bannersDir) throw new BannersDirNoConfigurado();
  const sharp = await cargarSharp();
  if (!sharp) throw new Error('sharp no está disponible: no se puede procesar el banner');
  const esGif = pareceGif(buf);
  // animated: un GIF animado se lee entero (todos los cuadros apilados); height de metadata es el de un cuadro: pageHeight
  const abrir = () => sharp(buf, { failOn: 'none', limitInputPixels: 60_000_000, animated: esGif });
  const meta = await abrir().metadata();
  const girada = (meta.orientation ?? 1) >= 5; // fotos de celular guardadas de costado: el ancho y el alto se intercambian
  const wBase = meta.width ?? 0;
  const hBase = (esGif ? meta.pageHeight : meta.height) ?? 0;
  const w = girada ? hBase : wBase;
  const h = girada ? wBase : hBase;
  if (!w || !h || Math.abs(w / h - ancho / alto) / (ancho / alto) > 0.03) {
    throw new BannerMedidaIncorrecta(`La imagen mide ${w} × ${h} px y no tiene la proporción del banner (${ancho} × ${alto} px). Preparala en esa medida o en una proporcional (por ejemplo ${ancho * 2} × ${alto * 2} px).`);
  }
  // El GIF se guarda como GIF (conserva la animación); el resto, como JPG
  const base = abrir().rotate().resize(ancho, alto, { fit: 'fill' });
  const data = esGif ? await base.gif().toBuffer() : await base.flatten({ background: '#ffffff' }).jpeg({ quality: 88 }).toBuffer();
  if (esGif && data.length > GIF_BANNER_MAX_BYTES) {
    throw new BannerMedidaIncorrecta(`El GIF pesa ${(data.length / 1024 / 1024).toFixed(1).replace('.', ',')} MB una vez ajustado a la medida del banner y el máximo es 1 MB. Reducí la cantidad de cuadros, los colores o la duración de la animación.`);
  }
  const archivo = `c${clienteId}_${Date.now()}.${esGif ? 'gif' : 'jpg'}`;
  escribirAtomico(path.join(config.media.bannersDir, archivo), data);
  return { archivo };
};
