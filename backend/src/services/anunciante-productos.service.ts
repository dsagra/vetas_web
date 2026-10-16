/**
 * "Mis productos" del panel de anunciantes: fotos de producto de la ficha (tabla FOTOS), con su rubro,
 * descripción, video, catálogo y si está en el slider de portada (FOTOS.SLIDER). NO toca el logo
 * (USUARIOS, carpeta clientes/logos): queda para una próxima etapa.
 *
 * FOTOS.SLIDER es la misma columna que ya lee la ficha pública (ver empresas.service.ts#obtenerPerfil):
 * una foto con SLIDER=1 no aparece en la grilla de productos de la ficha, aparece arriba de todo en el
 * slider de portada. Es la misma partición acá: listarProductos trae ambos grupos juntos, ordenados
 * SLIDER primero (igual que la ficha), y mover/crear respeta esa separación para no mezclar el orden de
 * un grupo con el del otro.
 *
 * FOTOS.RUBRO es solo la agrupación dentro de la propia ficha (ver empresas.service.ts): no tiene nada
 * que ver con en qué categorías de la Guía aparece la empresa (eso sale de CLIRUB). Por eso un anunciante
 * puede elegirlo libremente sin arriesgar su visibilidad en la Guía.
 */
import { QueryTypes } from 'sequelize';
import sequelize from '../config/database';
import config from '../config/config';
import { idYoutube, invalidarPerfilCache } from './empresas.service';
import { guardarFotoProducto, borrarFotoProducto, guardarCatalogoProducto, borrarCatalogoProducto, pareceImagen, parecePdf } from '../utils/mediaFs';

/** Tope por cliente: cuida el disco del hosting compartido. Se puede subir si hace falta. */
export const LIMITE_PRODUCTOS = 40;

/** FOTOS.DESTACADO también alimenta el carrusel de "productos destacados" de la home (una foto por
 *  cliente, ver productosDestacados en home.service.ts): sin un tope, si todos los anunciantes marcan
 *  todos sus productos como destacados, la selección deja de tener sentido. Confirmado con el dueño del
 *  producto: máximo 3 por cliente. */
export const LIMITE_DESTACADOS = 3;

const limpio = (v: unknown): string => String(v ?? '').trim();
/** Igual que empresas.service.ts: los productos viejos (de antes de este panel) tienen un nombre de
 *  archivo propio en FOTOS.ARCHIVO, no "{id}.jpg". Ignorar esa columna mostraba las fotos rotas en
 *  cualquier producto cargado antes de esta función. */
const fotoUrl = (id: number, archivo: string | null = null) => `${config.media.baseUrl}/clientes/fotos/${limpio(archivo) || `${id}.jpg`}`;

export interface ProductoAnunciante {
  id: number;
  imagen: string;
  rubroId: number | null;
  rubro: string | null;
  descripcion: string;
  /** Cada idioma es independiente, no se traduce solo (igual que la descripción de la empresa en "Mis datos"). */
  descripcionEn: string;
  descripcionBr: string;
  /** Tal cual lo escribió el anunciante (URL o ID de YouTube), para poder editarlo. */
  video: string | null;
  catalogo: string | null;
  orden: number;
  /** También decide si compite por el carrusel de "productos destacados" de la home (tope LIMITE_DESTACADOS).
   *  Sin efecto visual en una foto que además está en el slider (sale de la grilla, ver `slider`). */
  destacado: boolean;
  /** true = esta foto es del slider de portada de la ficha, no un producto de la grilla. */
  slider: boolean;
}

export interface RubroSelector {
  id: number;
  codigo: string;
  nombre: string;
  /** 1, 2 o 3: solo para indentar la lista en el selector, no tiene otro uso. */
  nivel: number;
}

/** Al sacar el filtro de SALE_EN_GUIA aparecen rubros que nunca se habían visto por acá y que tienen
 *  CODIGO vacío en la base (por eso tiraba "Cannot read properties of null"): limpio() lo deja en '' en
 *  vez de null, así split() nunca explota. */
const nivelDeCodigo = (codigo: string | null): number => {
  const sub = limpio(codigo).split('.')[1] ?? '';
  if (sub === '000') return 1;
  if (sub.endsWith('00')) return 2;
  return 3;
};

/** Rubros para el selector del formulario. Se usa el nombre en español: el panel es solo en español.
 *  A propósito NO se filtra por SALE_EN_GUIA (a diferencia del árbol de la Guía en guia.service.ts):
 *  FOTOS.RUBRO es solo la agrupación dentro de la propia ficha, nada que ver con qué aparece en la Guía
 *  (ver el comentario al principio del archivo), así que acá va el listado completo. */
export const listarRubrosSelector = (): Promise<RubroSelector[]> =>
  sequelize
    .query<{ ID: number; CODIGO: string | null; NOMBRE: string | null }>(
      `SELECT ID, CODIGO, RUBRO_ES AS NOMBRE FROM RUBROS_NUEVO ORDER BY CODIGO`,
      { type: QueryTypes.SELECT }
    )
    .then((filas) => filas.map((f) => ({ id: f.ID, codigo: limpio(f.CODIGO), nombre: limpio(f.NOMBRE), nivel: nivelDeCodigo(f.CODIGO) })));

const existeRubro = async (rubroId: number): Promise<boolean> => {
  const [fila] = await sequelize.query<{ ID: number }>('SELECT ID FROM RUBROS_NUEVO WHERE ID = :rubroId', {
    replacements: { rubroId },
    type: QueryTypes.SELECT,
  });
  return !!fila;
};

interface FilaFoto {
  ID: number;
  ARCHIVO: string | null;
  RUBRO: number | null;
  RUBRO_NOMBRE: string | null;
  DESCRIPT: string | null;
  DESCRIPT_EN: string | null;
  DESCRIPT_BR: string | null;
  VIDEO: string | null;
  CATALOGO: string | null;
  ORDEN: number | null;
  DESTACADO: number | null;
  SLIDER: number | null;
}

const aProducto = (f: FilaFoto): ProductoAnunciante => ({
  id: f.ID,
  imagen: fotoUrl(f.ID, f.ARCHIVO),
  rubroId: f.RUBRO,
  rubro: f.RUBRO_NOMBRE ? limpio(f.RUBRO_NOMBRE) : null,
  descripcion: limpio(f.DESCRIPT),
  descripcionEn: limpio(f.DESCRIPT_EN),
  descripcionBr: limpio(f.DESCRIPT_BR),
  video: limpio(f.VIDEO) || null,
  catalogo: limpio(f.CATALOGO) || null,
  orden: Number(f.ORDEN ?? 0),
  destacado: Number(f.DESTACADO) === 1,
  slider: Number(f.SLIDER) === 1,
});

/** Los productos del cliente, slider de portada incluido. No incluye la "foto por defecto" que algunos
 *  clientes viejos tienen cargada sin haber subido nada (FOTODEFECTO=1). Mismo orden que usa la ficha
 *  pública (SLIDER primero) para que lo que se ve acá arriba sea lo que se ve arriba en la portada. */
export const listarProductos = async (clienteId: number): Promise<ProductoAnunciante[]> => {
  const filas = await sequelize.query<FilaFoto>(
    `SELECT F.ID, F.ARCHIVO, F.RUBRO, R.RUBRO_ES AS RUBRO_NOMBRE, F.DESCRIPT, F.DESCRIPT_EN, F.DESCRIPT_BR, F.VIDEO, F.CATALOGO, F.ORDEN, F.DESTACADO, F.SLIDER
     FROM FOTOS F LEFT JOIN RUBROS_NUEVO R ON R.ID = F.RUBRO
     WHERE F.CLIENTE = :clienteId AND (F.FOTODEFECTO IS NULL OR F.FOTODEFECTO <> 1)
     ORDER BY F.SLIDER DESC, F.ORDEN, F.ID`,
    { replacements: { clienteId }, type: QueryTypes.SELECT }
  );
  return filas.map(aProducto);
};

/** Cuántos productos de este cliente ya están marcados como destacados. `excluirId` se usa al editar: no
 *  hay que contarse a sí mismo si ya estaba destacado antes de este cambio. */
const contarDestacados = async (clienteId: number, excluirId?: number): Promise<number> => {
  const [{ total }] = await sequelize.query<{ total: number }>(
    `SELECT COUNT(*) as total FROM FOTOS WHERE CLIENTE = :clienteId AND DESTACADO = 1 AND SLIDER <> 1${excluirId ? ' AND ID <> :excluirId' : ''}`,
    { replacements: { clienteId, excluirId }, type: QueryTypes.SELECT }
  );
  return Number(total);
};

/** true si esa foto es del cliente autenticado. Se chequea antes de cualquier edición/borrado/archivo:
 *  igual que el resto del panel, nunca se confía en que el id de la URL sea del propio cliente. */
const esDelCliente = async (fotoId: number, clienteId: number): Promise<boolean> => {
  const [fila] = await sequelize.query<{ ID: number }>('SELECT ID FROM FOTOS WHERE ID = :fotoId AND CLIENTE = :clienteId', {
    replacements: { fotoId, clienteId },
    type: QueryTypes.SELECT,
  });
  return !!fila;
};

export class ValidacionProducto extends Error {}
export class LimiteProductosAlcanzado extends Error {}
export class DestacadosAlcanzado extends Error {}
export class ProductoNoEncontrado extends Error {}

interface DatosProducto {
  rubro?: string;
  descripcion?: string;
  descripcionEn?: string;
  descripcionBr?: string;
  video?: string;
  quitarCatalogo?: boolean;
  destacado?: boolean;
  slider?: boolean;
}

const validarComunes = async (
  datos: DatosProducto
): Promise<{ rubroId: number | null; descripcion: string; descripcionEn: string; descripcionBr: string; video: string | null }> => {
  let rubroId: number | null = null;
  if (datos.rubro !== undefined && datos.rubro !== '') {
    rubroId = parseInt(datos.rubro, 10);
    if (!Number.isInteger(rubroId) || !(await existeRubro(rubroId))) throw new ValidacionProducto('El rubro elegido no es válido');
  }
  const descripcion = limpio(datos.descripcion).slice(0, 1000);
  const descripcionEn = limpio(datos.descripcionEn).slice(0, 1000);
  const descripcionBr = limpio(datos.descripcionBr).slice(0, 1000);
  let video: string | null = null;
  if (datos.video !== undefined && limpio(datos.video) !== '') {
    if (!idYoutube(datos.video)) throw new ValidacionProducto('No pudimos reconocer ese link de YouTube');
    video = limpio(datos.video).slice(0, 300);
  }
  return { rubroId, descripcion, descripcionEn, descripcionBr, video };
};

/** Crea un producto nuevo. imagenBuf es obligatorio (ya viene validado por multer, no acá). */
export const crearProducto = async (
  clienteId: number,
  datos: DatosProducto,
  imagenBuf: Buffer,
  catalogoBuf: Buffer | null
): Promise<ProductoAnunciante> => {
  if (!pareceImagen(imagenBuf)) throw new ValidacionProducto('El archivo de la foto no parece una imagen válida (JPG, PNG o WEBP)');
  if (catalogoBuf && !parecePdf(catalogoBuf)) throw new ValidacionProducto('El catálogo tiene que ser un PDF');

  const [{ total }] = await sequelize.query<{ total: number }>(
    `SELECT COUNT(*) as total FROM FOTOS WHERE CLIENTE = :clienteId AND (FOTODEFECTO IS NULL OR FOTODEFECTO <> 1)`,
    { replacements: { clienteId }, type: QueryTypes.SELECT }
  );
  if (Number(total) >= LIMITE_PRODUCTOS) throw new LimiteProductosAlcanzado(`Llegaste al máximo de ${LIMITE_PRODUCTOS} productos`);

  const { rubroId, descripcion, descripcionEn, descripcionBr, video } = await validarComunes(datos);

  const destacado = !!datos.destacado;
  if (destacado && (await contarDestacados(clienteId)) >= LIMITE_DESTACADOS) {
    throw new DestacadosAlcanzado(`Ya tenés ${LIMITE_DESTACADOS} productos destacados. Quitá uno para destacar este.`);
  }
  const slider = !!datos.slider;

  // El orden es propio de cada grupo (slider / productos): así mover una foto con las flechas nunca la
  // saca de su grupo, igual que ordena la ficha pública (SLIDER primero, ORDEN adentro de cada uno).
  const [{ siguiente }] = await sequelize.query<{ siguiente: number | null }>(
    `SELECT MAX(ORDEN) + 1 as siguiente FROM FOTOS WHERE CLIENTE = :clienteId AND SLIDER = :slider`,
    { replacements: { clienteId, slider: slider ? 1 : 0 }, type: QueryTypes.SELECT }
  );
  const orden = siguiente ?? 1;

  const [id] = (await sequelize.query(
    `INSERT INTO FOTOS (CLIENTE, RUBRO, DESCRIPT, DESCRIPT_EN, DESCRIPT_BR, VIDEO, SLIDER, FOTODEFECTO, ORDEN, DESTACADO)
     VALUES (:clienteId, :rubroId, :descripcion, :descripcionEn, :descripcionBr, :video, :slider, 0, :orden, :destacado)`,
    {
      replacements: { clienteId, rubroId, descripcion, descripcionEn, descripcionBr, video, orden, destacado: destacado ? 1 : 0, slider: slider ? 1 : 0 },
      type: QueryTypes.INSERT,
    }
  )) as [number, number];

  // Si guardar la foto (o el catálogo) falla después de insertar la fila, no puede quedar un producto a
  // medias sin foto: se borra la fila recién creada y se avisa como si nunca se hubiera creado.
  try {
    await guardarFotoProducto(id, imagenBuf);
    let catalogo: string | null = null;
    if (catalogoBuf) {
      catalogo = guardarCatalogoProducto(id, catalogoBuf);
      await sequelize.query('UPDATE FOTOS SET CATALOGO = :catalogo WHERE ID = :id', { replacements: { catalogo, id }, type: QueryTypes.UPDATE });
    }
    invalidarPerfilCache(clienteId);
    return { id, imagen: fotoUrl(id), rubroId, rubro: null, descripcion, descripcionEn, descripcionBr, video, catalogo, orden, destacado, slider };
  } catch (error) {
    await sequelize.query('DELETE FROM FOTOS WHERE ID = :id', { replacements: { id }, type: QueryTypes.DELETE }).catch(() => {});
    throw error;
  }
};

/** Edita un producto existente. Todo es opcional: solo se cambia lo que venga. imagenBuf/catalogoBuf
 *  reemplazan el archivo existente; quitarCatalogo=true borra el catálogo sin poner uno nuevo. */
export const actualizarProducto = async (
  clienteId: number,
  fotoId: number,
  datos: DatosProducto,
  imagenBuf: Buffer | null,
  catalogoBuf: Buffer | null
): Promise<void> => {
  if (!(await esDelCliente(fotoId, clienteId))) throw new ProductoNoEncontrado();
  if (imagenBuf && !pareceImagen(imagenBuf)) throw new ValidacionProducto('El archivo de la foto no parece una imagen válida (JPG, PNG o WEBP)');
  if (catalogoBuf && !parecePdf(catalogoBuf)) throw new ValidacionProducto('El catálogo tiene que ser un PDF');

  const { rubroId, descripcion, descripcionEn, descripcionBr, video } = await validarComunes(datos);

  const campos: Record<string, unknown> = {};
  const set: string[] = [];
  if (datos.descripcion !== undefined) {
    set.push('DESCRIPT = :descripcion');
    campos.descripcion = descripcion;
  }
  if (datos.descripcionEn !== undefined) {
    set.push('DESCRIPT_EN = :descripcionEn');
    campos.descripcionEn = descripcionEn;
  }
  if (datos.descripcionBr !== undefined) {
    set.push('DESCRIPT_BR = :descripcionBr');
    campos.descripcionBr = descripcionBr;
  }
  if (datos.rubro !== undefined) {
    set.push('RUBRO = :rubroId');
    campos.rubroId = rubroId;
  }
  if (datos.video !== undefined) {
    set.push('VIDEO = :video');
    campos.video = video;
  }
  if (datos.destacado !== undefined) {
    if (datos.destacado && (await contarDestacados(clienteId, fotoId)) >= LIMITE_DESTACADOS) {
      throw new DestacadosAlcanzado(`Ya tenés ${LIMITE_DESTACADOS} productos destacados. Quitá uno para destacar este.`);
    }
    set.push('DESTACADO = :destacado');
    campos.destacado = datos.destacado ? 1 : 0;
  }
  if (datos.slider !== undefined) {
    const sliderNuevo = datos.slider ? 1 : 0;
    set.push('SLIDER = :slider');
    campos.slider = sliderNuevo;
    // Al cambiar de grupo (producto <-> slider) el ORDEN que tenía era del grupo viejo: lo manda al
    // final del grupo nuevo, igual que un producto recién creado ahí.
    const [{ siguiente }] = await sequelize.query<{ siguiente: number | null }>(
      `SELECT MAX(ORDEN) + 1 as siguiente FROM FOTOS WHERE CLIENTE = :clienteId AND SLIDER = :sliderNuevo AND ID <> :fotoId`,
      { replacements: { clienteId, sliderNuevo, fotoId }, type: QueryTypes.SELECT }
    );
    set.push('ORDEN = :orden');
    campos.orden = siguiente ?? 1;
  }
  if (imagenBuf) {
    await guardarFotoProducto(fotoId, imagenBuf);
    // Si el producto es viejo (de antes de este panel), FOTOS.ARCHIVO puede tener otro nombre de archivo;
    // sin esto, se sigue mostrando la foto vieja aunque ya se haya subido y guardado la nueva.
    set.push('ARCHIVO = NULL');
  }
  if (catalogoBuf) {
    const catalogo = guardarCatalogoProducto(fotoId, catalogoBuf);
    set.push('CATALOGO = :catalogo');
    campos.catalogo = catalogo;
  } else if (datos.quitarCatalogo) {
    borrarCatalogoProducto(fotoId);
    set.push('CATALOGO = NULL');
  }

  if (set.length > 0) {
    await sequelize.query(`UPDATE FOTOS SET ${set.join(', ')} WHERE ID = :fotoId AND CLIENTE = :clienteId`, {
      replacements: { ...campos, fotoId, clienteId },
      type: QueryTypes.UPDATE,
    });
  }
  invalidarPerfilCache(clienteId);
};

export const eliminarProducto = async (clienteId: number, fotoId: number): Promise<void> => {
  if (!(await esDelCliente(fotoId, clienteId))) throw new ProductoNoEncontrado();
  await sequelize.query('DELETE FROM FOTOS WHERE ID = :fotoId AND CLIENTE = :clienteId', {
    replacements: { fotoId, clienteId },
    type: QueryTypes.DELETE,
  });
  borrarFotoProducto(fotoId);
  borrarCatalogoProducto(fotoId);
  invalidarPerfilCache(clienteId);
};

/** Mueve un producto un lugar hacia arriba o abajo en el orden de la ficha (intercambia ORDEN con el
 *  vecino). Si ya está en la punta, no hace nada. */
export const moverProducto = async (clienteId: number, fotoId: number, direccion: 'arriba' | 'abajo'): Promise<void> => {
  if (!(await esDelCliente(fotoId, clienteId))) throw new ProductoNoEncontrado();

  const [actual] = await sequelize.query<{ ORDEN: number; SLIDER: number | null }>('SELECT ORDEN, SLIDER FROM FOTOS WHERE ID = :fotoId', {
    replacements: { fotoId },
    type: QueryTypes.SELECT,
  });
  const operador = direccion === 'arriba' ? '<' : '>';
  const orden = direccion === 'arriba' ? 'DESC' : 'ASC';
  // El vecino se busca dentro del mismo grupo (slider / productos): mover una foto nunca la cruza al
  // otro grupo, eso solo lo hace el toggle de "slider" (ver actualizarProducto).
  const [vecino] = await sequelize.query<{ ID: number; ORDEN: number }>(
    `SELECT ID, ORDEN FROM FOTOS WHERE CLIENTE = :clienteId AND SLIDER = :slider AND ORDEN ${operador} :ordenActual
     ORDER BY ORDEN ${orden} LIMIT 1`,
    { replacements: { clienteId, slider: Number(actual.SLIDER) === 1 ? 1 : 0, ordenActual: actual.ORDEN }, type: QueryTypes.SELECT }
  );
  if (!vecino) return; // ya está en la punta

  await sequelize.query('UPDATE FOTOS SET ORDEN = :ordenVecino WHERE ID = :fotoId', {
    replacements: { ordenVecino: vecino.ORDEN, fotoId },
    type: QueryTypes.UPDATE,
  });
  await sequelize.query('UPDATE FOTOS SET ORDEN = :ordenActual WHERE ID = :vecinoId', {
    replacements: { ordenActual: actual.ORDEN, vecinoId: vecino.ID },
    type: QueryTypes.UPDATE,
  });
  invalidarPerfilCache(clienteId);
};
