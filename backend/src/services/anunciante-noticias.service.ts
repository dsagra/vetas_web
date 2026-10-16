/**
 * "Mis noticias" del panel de anunciantes: gacetillas de prensa que carga la propia empresa (tabla
 * NOTAS). Se publican al instante (sin revisión de un admin) pero SIEMPRE con HOMEPAGE=1: en esta base
 * HOMEPAGE sigue la misma convención invertida que PUBLICADA (0 = sí se muestra, no 0 = no se muestra),
 * así que HOMEPAGE=1 las deja fuera de "últimas noticias" de la home y las limita a la ficha de la
 * empresa y al archivo general de noticias — confirmado con el dueño del producto, no es una suposición.
 *
 * El cuerpo (NOTA/NOTA_EN/NOTA_BR) se renderiza en el sitio como HTML de verdad (`set:html` en
 * NewsArticleView.astro, sin sanitizar en la lectura) porque hoy sale de un editor de texto enriquecido
 * en el CGI viejo. Acá el anunciante escribe texto plano en un <textarea>: se arma el HTML a mano
 * (aHtmlSeguro) escapando todo primero y agregando <p>/<br> nosotros mismos, así nunca hay HTML del
 * usuario en el HTML final — no hace falta sanitizar porque no se guarda nada que el usuario haya escrito
 * como etiqueta.
 */
import { QueryTypes } from 'sequelize';
import sequelize from '../config/database';
import config from '../config/config';
import { invalidarPerfilCache } from './empresas.service';
import { guardarFotoNoticia, borrarFotoNoticia, pareceImagen } from '../utils/mediaFs';

/** Tope por cliente: cuida el disco y la calidad del archivo de noticias del sitio. */
export const LIMITE_NOTICIAS = 20;

const limpio = (v: unknown): string => String(v ?? '').trim();

const escaparHtml = (s: string): string => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** Texto plano -> HTML seguro: separa párrafos por línea en blanco, cada uno como <p>, con <br> para los
 *  saltos de línea simples dentro de un párrafo. Todo el texto se escapa antes: el usuario nunca puede
 *  meter una etiqueta propia en el HTML final. */
export const aHtmlSeguro = (texto: string): string =>
  limpio(texto)
    .replace(/\r\n/g, '\n') // un <textarea> real manda \r\n; sin esto queda un \r suelto antes de cada <br>
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean)
    .map((p) => `<p>${escaparHtml(p).replace(/\n/g, '<br>')}</p>`)
    .join('');

/** El inverso de aHtmlSeguro, para poder editar: separa por <p>, cada <br> vuelve a ser un salto de línea,
 *  y se desescapan las entidades. También tolera HTML "de verdad" si la noticia es vieja (de antes de
 *  este panel, cargada con el editor enriquecido del CGI): cualquier otra etiqueta simplemente se
 *  descarta y se conserva el texto — se pierde el formato original si se vuelve a guardar, pero nunca
 *  rompe ni deja HTML crudo en el <textarea>. */
export const htmlAPlano = (html: string | null): string => {
  const v = limpio(html);
  if (!v) return '';
  return v
    .replace(/<\/p>\s*<p>/gi, '\n\n')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/?p>/gi, '')
    .replace(/<[^>]+>/g, '')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, '&')
    .trim();
};

const fotoUrl = (id: number) => `${config.media.baseUrl}/notas/fotos/${id}_1.jpg`;

export interface NoticiaAnunciante {
  id: number;
  titulo: string;
  copete: string;
  cuerpo: string;
  tituloEn: string;
  copeteEn: string;
  cuerpoEn: string;
  tituloBr: string;
  copeteBr: string;
  cuerpoBr: string;
  imagen: string;
  fecha: string | null;
}

interface FilaNota {
  ID: number;
  TITULO: string | null;
  COPETE: string | null;
  NOTA: string | null;
  TITULO_EN: string | null;
  COPETE_EN: string | null;
  NOTA_EN: string | null;
  TITULO_BR: string | null;
  COPETE_BR: string | null;
  NOTA_BR: string | null;
  FECHA_NOTA: string | null;
}

const aNoticia = (f: FilaNota): NoticiaAnunciante => ({
  id: f.ID,
  titulo: limpio(f.TITULO),
  copete: limpio(f.COPETE),
  cuerpo: htmlAPlano(f.NOTA),
  tituloEn: limpio(f.TITULO_EN),
  copeteEn: limpio(f.COPETE_EN),
  cuerpoEn: htmlAPlano(f.NOTA_EN),
  tituloBr: limpio(f.TITULO_BR),
  copeteBr: limpio(f.COPETE_BR),
  cuerpoBr: htmlAPlano(f.NOTA_BR),
  imagen: fotoUrl(f.ID),
  fecha: f.FECHA_NOTA && f.FECHA_NOTA !== '0000-00-00' ? f.FECHA_NOTA : null,
});

/** Las noticias del cliente autenticado, más nuevas primero. No filtra por PUBLICADA/ESPECIAL/NOESP: son
 *  todas suyas, tiene que poder ver lo que cargó exista o no algún motivo por el que hoy no se muestre. */
export const listarNoticiasAnunciante = async (clienteId: number): Promise<NoticiaAnunciante[]> => {
  const filas = await sequelize.query<FilaNota>(
    `SELECT ID, TITULO, COPETE, NOTA, TITULO_EN, COPETE_EN, NOTA_EN, TITULO_BR, COPETE_BR, NOTA_BR,
            DATE_FORMAT(FECHANOT, '%Y-%m-%d') AS FECHA_NOTA
     FROM NOTAS WHERE ID_CLIENTE = :clienteId ORDER BY FECHANOT DESC, ID DESC`,
    { replacements: { clienteId }, type: QueryTypes.SELECT }
  );
  return filas.map(aNoticia);
};

/** true si esa noticia es del cliente autenticado. Se chequea antes de editar/borrar/tocar el archivo,
 *  igual que el resto del panel: nunca se confía en que el id de la URL sea del propio cliente. */
const esDelCliente = async (notaId: number, clienteId: number): Promise<boolean> => {
  const [fila] = await sequelize.query<{ ID: number }>('SELECT ID FROM NOTAS WHERE ID = :notaId AND ID_CLIENTE = :clienteId', {
    replacements: { notaId, clienteId },
    type: QueryTypes.SELECT,
  });
  return !!fila;
};

export class NoticiaNoEncontrada extends Error {}

export class ValidacionNoticia extends Error {}
export class LimiteNoticiasAlcanzado extends Error {}

interface DatosNoticia {
  titulo?: string;
  copete?: string;
  cuerpo?: string;
  tituloEn?: string;
  copeteEn?: string;
  cuerpoEn?: string;
  tituloBr?: string;
  copeteBr?: string;
  cuerpoBr?: string;
}

/** Crea una noticia nueva. imagenBuf es obligatoria (ya viene de multer, no se valida el tamaño acá). */
export const crearNoticia = async (clienteId: number, datos: DatosNoticia, imagenBuf: Buffer): Promise<NoticiaAnunciante> => {
  if (!pareceImagen(imagenBuf)) throw new ValidacionNoticia('El archivo de la foto no parece una imagen válida (JPG, PNG o WEBP)');

  const titulo = limpio(datos.titulo).slice(0, 200);
  if (!titulo) throw new ValidacionNoticia('El título es obligatorio');
  const cuerpoPlano = limpio(datos.cuerpo);
  if (!cuerpoPlano) throw new ValidacionNoticia('El texto de la noticia es obligatorio');

  const copete = limpio(datos.copete).slice(0, 500);
  const nota = aHtmlSeguro(cuerpoPlano.slice(0, 10_000));
  const tituloEn = limpio(datos.tituloEn).slice(0, 200);
  const copeteEn = limpio(datos.copeteEn).slice(0, 500);
  const notaEn = aHtmlSeguro(limpio(datos.cuerpoEn).slice(0, 10_000));
  const tituloBr = limpio(datos.tituloBr).slice(0, 200);
  const copeteBr = limpio(datos.copeteBr).slice(0, 500);
  const notaBr = aHtmlSeguro(limpio(datos.cuerpoBr).slice(0, 10_000));

  const [{ total }] = await sequelize.query<{ total: number }>('SELECT COUNT(*) as total FROM NOTAS WHERE ID_CLIENTE = :clienteId', {
    replacements: { clienteId },
    type: QueryTypes.SELECT,
  });
  if (Number(total) >= LIMITE_NOTICIAS) throw new LimiteNoticiasAlcanzado(`Llegaste al máximo de ${LIMITE_NOTICIAS} noticias`);

  // HOMEPAGE=1 (no 0): la deja fuera de "últimas noticias" de la home. PUBLICADA/ESPECIAL/NOESP se dejan
  // en su valor por defecto (0), que es justo el que la hace visible en la ficha y el archivo general.
  const [id] = (await sequelize.query(
    `INSERT INTO NOTAS
       (TITULO, COPETE, NOTA, TITULO_EN, COPETE_EN, NOTA_EN, TITULO_BR, COPETE_BR, NOTA_BR,
        FECHA, FECHANOT, ID_CLIENTE, HOMEPAGE, FOTO, IDIOMA)
     VALUES
       (:titulo, :copete, :nota, :tituloEn, :copeteEn, :notaEn, :tituloBr, :copeteBr, :notaBr,
        CURDATE(), CURDATE(), :clienteId, 1, 1, 'ES')`,
    { replacements: { titulo, copete, nota, tituloEn, copeteEn, notaEn, tituloBr, copeteBr, notaBr, clienteId }, type: QueryTypes.INSERT }
  )) as [number, number];

  // Si guardar la foto falla después de insertar la fila, no puede quedar una noticia publicada sin foto
  // (la ficha y el archivo general la mostrarían rota): se borra la fila y se avisa como si nunca se
  // hubiera creado, mismo criterio que ya usa crearProducto en anunciante-productos.service.ts.
  try {
    await guardarFotoNoticia(id, imagenBuf);
  } catch (error) {
    await sequelize.query('DELETE FROM NOTAS WHERE ID = :id', { replacements: { id }, type: QueryTypes.DELETE }).catch(() => {});
    throw error;
  }

  invalidarPerfilCache(clienteId);
  return {
    id,
    titulo,
    copete,
    cuerpo: cuerpoPlano.slice(0, 10_000),
    tituloEn,
    copeteEn,
    cuerpoEn: limpio(datos.cuerpoEn).slice(0, 10_000),
    tituloBr,
    copeteBr,
    cuerpoBr: limpio(datos.cuerpoBr).slice(0, 10_000),
    imagen: fotoUrl(id),
    fecha: new Date().toISOString().slice(0, 10),
  };
};

/** Edita una noticia existente. Todo es opcional: solo se cambia lo que venga. imagenBuf reemplaza la
 *  foto de portada existente si se manda. */
export const actualizarNoticia = async (
  clienteId: number,
  notaId: number,
  datos: DatosNoticia,
  imagenBuf: Buffer | null
): Promise<void> => {
  if (!(await esDelCliente(notaId, clienteId))) throw new NoticiaNoEncontrada();
  if (imagenBuf && !pareceImagen(imagenBuf)) throw new ValidacionNoticia('El archivo de la foto no parece una imagen válida (JPG, PNG o WEBP)');

  const campos: Record<string, unknown> = {};
  const set: string[] = [];

  if (datos.titulo !== undefined) {
    const titulo = limpio(datos.titulo).slice(0, 200);
    if (!titulo) throw new ValidacionNoticia('El título es obligatorio');
    set.push('TITULO = :titulo');
    campos.titulo = titulo;
  }
  if (datos.copete !== undefined) {
    set.push('COPETE = :copete');
    campos.copete = limpio(datos.copete).slice(0, 500);
  }
  if (datos.cuerpo !== undefined) {
    const cuerpo = limpio(datos.cuerpo);
    if (!cuerpo) throw new ValidacionNoticia('El texto de la noticia es obligatorio');
    set.push('NOTA = :nota');
    campos.nota = aHtmlSeguro(cuerpo.slice(0, 10_000));
  }
  if (datos.tituloEn !== undefined) {
    set.push('TITULO_EN = :tituloEn');
    campos.tituloEn = limpio(datos.tituloEn).slice(0, 200);
  }
  if (datos.copeteEn !== undefined) {
    set.push('COPETE_EN = :copeteEn');
    campos.copeteEn = limpio(datos.copeteEn).slice(0, 500);
  }
  if (datos.cuerpoEn !== undefined) {
    set.push('NOTA_EN = :notaEn');
    campos.notaEn = aHtmlSeguro(limpio(datos.cuerpoEn).slice(0, 10_000));
  }
  if (datos.tituloBr !== undefined) {
    set.push('TITULO_BR = :tituloBr');
    campos.tituloBr = limpio(datos.tituloBr).slice(0, 200);
  }
  if (datos.copeteBr !== undefined) {
    set.push('COPETE_BR = :copeteBr');
    campos.copeteBr = limpio(datos.copeteBr).slice(0, 500);
  }
  if (datos.cuerpoBr !== undefined) {
    set.push('NOTA_BR = :notaBr');
    campos.notaBr = aHtmlSeguro(limpio(datos.cuerpoBr).slice(0, 10_000));
  }

  if (imagenBuf) await guardarFotoNoticia(notaId, imagenBuf);

  if (set.length > 0) {
    await sequelize.query(`UPDATE NOTAS SET ${set.join(', ')} WHERE ID = :notaId AND ID_CLIENTE = :clienteId`, {
      replacements: { ...campos, notaId, clienteId },
      type: QueryTypes.UPDATE,
    });
  }
  invalidarPerfilCache(clienteId);
};

export const eliminarNoticia = async (clienteId: number, notaId: number): Promise<void> => {
  if (!(await esDelCliente(notaId, clienteId))) throw new NoticiaNoEncontrada();
  await sequelize.query('DELETE FROM NOTAS WHERE ID = :notaId AND ID_CLIENTE = :clienteId', {
    replacements: { notaId, clienteId },
    type: QueryTypes.DELETE,
  });
  borrarFotoNoticia(notaId);
  invalidarPerfilCache(clienteId);
};
