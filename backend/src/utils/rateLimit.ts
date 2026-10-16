/** Limitador simple en memoria (por reinicio): máximo `max` acciones por clave en la ventana indicada. */
const registro = new Map<string, number[]>();

export const permitir = (clave: string, max: number, ventanaMs: number): boolean => {
  const ahora = Date.now();
  const recientes = (registro.get(clave) ?? []).filter((t) => ahora - t < ventanaMs);
  if (recientes.length >= max) {
    registro.set(clave, recientes);
    return false;
  }
  recientes.push(ahora);
  registro.set(clave, recientes);
  if (registro.size > 5000) {
    for (const [k, v] of registro) if (v.length === 0 || ahora - v[v.length - 1] > ventanaMs) registro.delete(k);
  }
  return true;
};
