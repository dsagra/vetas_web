/**
 * Caché en memoria con TTL. Evita repetir consultas idénticas a MySQL
 * (noticias y config cambian poco). Se vacía al reiniciar la app.
 */
interface Entry {
  value: unknown;
  expires: number;
}

const store = new Map<string, Entry>();
const inflight = new Map<string, Promise<unknown>>();
const MAX_ENTRIES = 500;

export const cached = async <T>(
  key: string,
  ttlMs: number,
  loader: () => Promise<T>
): Promise<T> => {
  const hit = store.get(key);
  if (hit && hit.expires > Date.now()) return hit.value as T;

  // Si ya hay una carga en curso para esta clave, la compartimos
  const pending = inflight.get(key);
  if (pending) return pending as Promise<T>;

  const promise = loader()
    .then((value) => {
      if (store.size >= MAX_ENTRIES) store.delete(store.keys().next().value as string);
      store.set(key, { value, expires: Date.now() + ttlMs });
      return value;
    })
    .finally(() => inflight.delete(key));

  inflight.set(key, promise);
  return promise;
};

export const clearCache = (): void => store.clear();

/** Borra una entrada puntual (p.ej. el perfil de una empresa que el anunciante acaba de editar), sin
 *  esperar a que venza el TTL. */
export const invalidar = (key: string): void => {
  store.delete(key);
};
