/** Qué parte de la fecha de inicio está cargada: hay ferias con solo año ("2027-00-00") o año y mes */
export type PrecisionFecha = 'dia' | 'mes' | 'anio';

export interface Feria {
  id: number;
  nombre: string;
  pais: string;
  /** YYYY-MM-DD válido. Si la fecha es incompleta se completa con el primer día (ver `precision`). */
  inicio: string;
  precision: PrecisionFecha;
  /** YYYY-MM-DD válido (si la feria no tiene fin cargado, es igual a `inicio`) */
  fin: string;
  /** URL http(s) validada, o null */
  sitio: string | null;
}
