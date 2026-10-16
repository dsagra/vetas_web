/**
 * "Mis rubros" del panel de anunciantes: en qué categorías de la Guía Internacional de Proveedores
 * aparece la empresa. Vive en CLIRUB (CLIENTE, RUBRO), tabla legacy sin restricción de unicidad — la
 * unicidad la garantiza este service, no la base.
 *
 * OJO: no tiene nada que ver con FOTOS.RUBRO (la agrupación de cada foto de producto dentro de la propia
 * ficha, ver anunciante-productos.service.ts). Acá se decide en qué ramas del árbol público de la Guía
 * (/guia) se puede encontrar a la empresa. Confirmado con el dueño del producto: solo se puede elegir
 * nivel 3 (producto puntual) — familia y subcategoría se muestran en el panel nada más que como
 * encabezado para ubicarse en el árbol, no son tildables. Sin límite de cantidad.
 */
import { QueryTypes } from 'sequelize';
import sequelize from '../config/database';
import { invalidarArbolGuia } from './guia.service';

// Cota defensiva contra un body malformado/gigante — no es el "límite" de negocio (que no existe, según
// lo confirmado): es solo para no armar un IN() de miles de valores por un error o abuso.
const MAX_RUBROS_POR_PEDIDO = 2000;

export interface RubroArbolAnunciante {
  id: number;
  codigo: string;
  nombre: string;
  /** 1 (familia), 2 (subcategoría) o 3 (producto puntual): para armar el árbol y su indentación en el panel. */
  nivel: number;
}

const limpio = (v: unknown): string => String(v ?? '').trim();

/** Mismo cálculo que ya usan guia.service.ts y anunciante-productos.service.ts (nivelDe/nivelDeCodigo):
 *  "01.000" -> familia, "01.100" -> subcategoría, cualquier otro -> producto puntual. */
const nivelDeCodigo = (codigo: string | null): number => {
  const sub = limpio(codigo).split('.')[1] ?? '';
  if (sub === '000') return 1;
  if (sub.endsWith('00')) return 2;
  return 3;
};

/** Todo el árbol de la Guía (mismo SALE_EN_GUIA=1 que usa la página pública /guia), para que el
 *  anunciante elija en qué categorías aparece. Siempre en español: el panel es solo en español.
 *  Sin CODIGO no hay nivel ni jerarquía que calcular (nivelDeCodigo no tiene de qué agarrarse), así que
 *  acá se pide explícitamente (a diferencia del selector de FOTOS.RUBRO en anunciante-productos.service.ts,
 *  que sí tolera CODIGO nulo porque no arma un árbol, solo una lista plana). */
export const listarArbolCompleto = (): Promise<RubroArbolAnunciante[]> =>
  sequelize
    .query<{ ID: number; CODIGO: string | null; NOMBRE: string | null }>(
      `SELECT ID, CODIGO, RUBRO_ES AS NOMBRE FROM RUBROS_NUEVO
       WHERE SALE_EN_GUIA = 1 AND CODIGO IS NOT NULL AND CODIGO <> '' ORDER BY CODIGO`,
      { type: QueryTypes.SELECT }
    )
    .then((filas) => filas.map((f) => ({ id: f.ID, codigo: limpio(f.CODIGO), nombre: limpio(f.NOMBRE), nivel: nivelDeCodigo(f.CODIGO) })));

/** Rubros de nivel 3 en los que está anotado el cliente hoy — es lo único que este panel gestiona. Un
 *  cliente puede tener en CLIRUB registros de nivel 1/2 heredados de antes de esta restricción (o de
 *  algún otro alta manual); se ignoran acá a propósito, para que ni se muestren como tildados ni el
 *  guardado (que reemplaza toda la selección) los termine borrando. */
export const listarSeleccionados = async (clienteId: number): Promise<number[]> => {
  const filas = await sequelize.query<{ RUBRO: number; CODIGO: string | null }>(
    `SELECT C.RUBRO, R.CODIGO FROM CLIRUB C LEFT JOIN RUBROS_NUEVO R ON R.ID = C.RUBRO WHERE C.CLIENTE = :clienteId`,
    { replacements: { clienteId }, type: QueryTypes.SELECT }
  );
  return filas.filter((f) => nivelDeCodigo(f.CODIGO) === 3).map((f) => f.RUBRO);
};

export class RubroInvalido extends Error {}

/** Reemplaza TODA la selección del cliente por la lista nueva (diff: borra lo que sacó, agrega lo que
 *  sumó) — así el panel manda "todo lo tildado" en un solo POST, sin necesitar un endpoint por fila.
 *  Cada rubro tiene que existir, estar habilitado para la Guía (SALE_EN_GUIA=1), tener CODIGO (mismo
 *  filtro que listarArbolCompleto) y ser de nivel 3 (producto puntual) — nunca se inserta un ID que venga
 *  del body sin validar contra la base, ni uno que ni siquiera se le ofreció al anunciante en el árbol
 *  (una familia o subcategoría se muestra, pero no se puede tildar). */
export const guardarSeleccion = async (clienteId: number, rubroIdsCrudos: number[]): Promise<void> => {
  if (rubroIdsCrudos.length > MAX_RUBROS_POR_PEDIDO) {
    throw new RubroInvalido(`No se pueden mandar más de ${MAX_RUBROS_POR_PEDIDO} rubros en un solo pedido`);
  }
  const nuevos = [...new Set(rubroIdsCrudos)].filter((id) => Number.isInteger(id) && id > 0);

  if (nuevos.length > 0) {
    const validos = await sequelize.query<{ ID: number; CODIGO: string | null }>(
      `SELECT ID, CODIGO FROM RUBROS_NUEVO
       WHERE SALE_EN_GUIA = 1 AND CODIGO IS NOT NULL AND CODIGO <> '' AND ID IN (:nuevos)`,
      { replacements: { nuevos }, type: QueryTypes.SELECT }
    );
    const validosNivel3 = validos.filter((v) => nivelDeCodigo(v.CODIGO) === 3);
    if (validosNivel3.length !== nuevos.length) {
      throw new RubroInvalido('Alguno de los rubros elegidos no existe, no está disponible en la Guía, o no es un producto puntual (nivel 3)');
    }
  }

  const actuales = await listarSeleccionados(clienteId);
  const actualesSet = new Set(actuales);
  const nuevosSet = new Set(nuevos);
  const aQuitar = actuales.filter((id) => !nuevosSet.has(id));
  const aAgregar = nuevos.filter((id) => !actualesSet.has(id));

  if (aQuitar.length > 0) {
    await sequelize.query('DELETE FROM CLIRUB WHERE CLIENTE = :clienteId AND RUBRO IN (:aQuitar)', {
      replacements: { clienteId, aQuitar },
      type: QueryTypes.DELETE,
    });
  }
  if (aAgregar.length > 0) {
    // INSERT multi-fila: más simple/rápido que un INSERT por rubro. Los replacements van numerados
    // porque Sequelize no admite el mismo nombre de placeholder repetido en una sola query.
    const valores = aAgregar.map((_, i) => `(:clienteId, :rubro${i})`).join(', ');
    const replacements: Record<string, unknown> = { clienteId };
    aAgregar.forEach((id, i) => {
      replacements[`rubro${i}`] = id;
    });
    await sequelize.query(`INSERT INTO CLIRUB (CLIENTE, RUBRO) VALUES ${valores}`, {
      replacements,
      type: QueryTypes.INSERT,
    });
  }

  if (aQuitar.length > 0 || aAgregar.length > 0) invalidarArbolGuia();
};
