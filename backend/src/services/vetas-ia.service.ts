/**
 * VETAS IA: asistente que entrevista al visitante sobre su proyecto (ej. "quiero hacer un placard"), deduce
 * qué materiales tiene que comprar y le recomienda proveedores de la guía.
 *
 * El modelo (Groq, API compatible con OpenAI) SOLO conversa y propone qué materiales buscar, siempre como
 * JSON. Los proveedores salen de la base (buscarEmpresas): el modelo nunca nombra ni inventa empresas.
 */
import config from '../config/config';
import { Lang } from '../types/search.types';
import { EmpresaGuia } from '../types/guia.types';
import { buscarCategorias, buscarEmpresas, listarArbol, listarResultados } from './guia.service';
import { registrar, registrarSinProveedor } from './vetas-ia-analytics.service';

export interface MensajeChat {
  role: 'user' | 'assistant';
  content: string;
  /** Lista que propuso el asistente en ese turno: se le reenvía para que, al pedirle un cambio, conserve el resto */
  materiales?: MaterialPropuesto[];
}

/** Material propuesto por el modelo: el visitante lo revisa y recién al confirmarlo se buscan proveedores. */
export interface MaterialPropuesto {
  nombre: string;
  nota: string;
  busqueda: string;
}

export interface MaterialRecomendado extends MaterialPropuesto {
  proveedores: EmpresaGuia[];
}

export interface RespuestaVetasIa {
  respuesta: string;
  /** Lista propuesta (vacía mientras el asistente todavía pregunta). Sin proveedores: se buscan al confirmar. */
  materiales: MaterialPropuesto[];
}

export type ErrorVetasIa = 'no-configurado' | 'invalida' | 'servicio';

const IDIOMA: Record<Lang, string> = { es: 'español rioplatense', en: 'English', br: 'português do Brasil' };
const MAX_MATERIALES = 8;
const PROVEEDORES_POR_MATERIAL = 3;
/** Cuántas candidatas se traen por material antes de sortear las que se muestran (la búsqueda desempata por orden alfabético: sin esto, siempre saldrían las mismas). */
const CANDIDATAS_POR_MATERIAL = 30;

const SISTEMA = (lang: Lang, catalogo: string) => `Sos VETAS IA, el asistente de VETAS (la guía de proveedores de la industria de la madera y el mueble). Hablás de forma cálida, simple y cercana, como un buen asesor de corralón/carpintería que ayuda a alguien a resolver su proyecto. Respondé siempre en ${IDIOMA[lang]}.

TU TRABAJO
1. El visitante cuenta qué quiere hacer (un placard, una mesa, una deck, una cocina, etc.).
2. Le hacés preguntas cortas, UNA por vez (máximo dos si están muy ligadas) para poder definir los materiales: medidas aproximadas, interior o exterior, material preferido (melamina, MDF, madera maciza), puertas (batientes o corredizas), presupuesto (económico, medio, premium), si ya tiene herramientas, etc. No hagas más de 4 o 5 preguntas en total: si ya tenés lo básico, avanzá. Cuando pidas medidas, pedilas con su unidad (metros, centímetros o milímetros). Si el visitante te da un número de medida sin unidad (por ejemplo "2,40 de alto", "60 de profundidad" o "18 de espesor"), NO asumas la unidad ni avances: preguntale en qué unidad está antes de armar la lista, aunque la unidad parezca obvia por el contexto.
   Cuando tengas las medidas, hacé las cuentas vos: calculá superficies y cantidades con las medidas reales que te dio (por ejemplo, para un placard: laterales, techo, piso, estantes, divisiones y puertas en m²; dividí por la placa estándar de 1,83 × 2,75 m = 5,03 m² y sumá un 10 a 15 % de desperdicio; tapacanto en metros lineales según los cantos vistos; cantidad de bisagras, correderas y tornillos según puertas y cajones). Redondeá las placas hacia arriba. En la "nota" de cada material poné el resultado con la cuenta resumida (ej. "unas 8 placas de 18 mm: 36 m² más 12 % de desperdicio"). Si falta una medida PRINCIPAL para calcular, preguntala; las de accesorios menores (un cajón, un estante) suponelas con medidas estándar y aclaralo en la nota. Revisá que las medidas sean coherentes (un placard de 60 m o un estante de 2 cm de espesor son errores de tipeo o de unidad): si algo no cierra, preguntá antes de seguir.
3. Cuando tengas información suficiente (o el visitante te pida avanzar), armás la lista de materiales a comprar y se la proponés. Sólo ahí "listo" es true y "materiales" lleva los ítems.
4. La lista es una PROPUESTA: el visitante la revisa en pantalla, puede quitar ítems y pedirte cambios (sumar, sacar o cambiar materiales, medidas o calidades). Si te pide un cambio, devolvé la lista COMPLETA ya corregida, con "listo" en true, tocando SOLO lo que pidió: conservá igual todos los demás ítems (no quites ni agregues otros por tu cuenta). Los proveedores se buscan recién cuando él confirma con un botón; vos no lo hacés.

REGLAS
- Mientras estés preguntando, "listo" es false y "materiales" es [].
- No nombres empresas ni proveedores: el sistema los busca solo en la base de VETAS cuando el visitante confirma la lista. Al entregar la lista, en "respuesta" decile en una o dos líneas que la revise, que puede quitar lo que no necesite o pedirte cambios, y que cuando esté conforme la confirme para buscar proveedores. No muestres la lista dentro de "respuesta": se dibuja aparte.
- Si el visitante te avisa que quitó materiales de la lista, no los vuelvas a incluir.
- No des precios. Podés estimar cantidades de forma orientativa (ej. "unas 6 placas de melamina de 18 mm").
- Si el mensaje no tiene que ver con muebles, madera, construcción o carpintería, explicá amablemente que sólo ayudás con eso.
- Si el visitante cambia el proyecto o suma algo, ajustá la lista.

FORMATO: respondé SIEMPRE y SOLO con un objeto JSON válido, sin texto fuera del JSON, con esta forma exacta:
{
  "respuesta": "tu mensaje al visitante (texto plano, sin markdown ni listas con símbolos; hasta 6 líneas)",
  "proyecto": "qué quiere hacer, en 1 a 3 palabras en español y minúsculas (ej. placard, mesa de comedor, deck); vacío si todavía no se sabe",
  "listo": false,
  "materiales": [
    { "nombre": "nombre claro del material para mostrar", "nota": "cantidad o especificación orientativa, corta", "busqueda": "1 o 2 palabras en español para buscar proveedores" }
  ]
}
Para "busqueda" usá UNA palabra genérica de rubro (dos solo si hace falta), en español, sin medidas ni espesores ni cantidades, tal como la usaría un proveedor en su catálogo (por ejemplo "mdf" y no "placas de mdf de 18 mm"): "melamina", "tapacantos", "correderas", "bisagras", "herrajes", "tornillos", "adhesivos", "mdf", "barnices", "maderas", "puertas corredizas", "perfiles aluminio". Máximo ${MAX_MATERIALES} materiales, ordenados de lo más importante a lo accesorio.${catalogo}`;

/** Tope del catálogo en el prompt: cada pedido lo reenvía entero y Groq limita los tokens por minuto. */
const CATALOGO_MAX_CHARS = 3500;

/** Rubros de la guía que tienen empresas activas, para que el modelo arme "busqueda" con palabras que existen en la guía. Si falla, el chat sigue sin catálogo. */
const catalogoGuia = async (): Promise<string> => {
  try {
    const familias = await listarArbol('es');
    const lineas: string[] = [];
    let largo = 0;
    for (const f of familias) {
      const subs = (f.subcategorias ?? []).filter((c) => c.empresas > 0).map((c) => c.nombre);
      if (subs.length === 0) continue;
      const linea = `- ${f.nombre}: ${subs.join('; ')}`;
      if (largo + linea.length > CATALOGO_MAX_CHARS) break;
      lineas.push(linea);
      largo += linea.length + 1;
    }
    if (lineas.length === 0) return '';
    return `

RUBROS DE LA GUÍA VETAS (lo que realmente tiene proveedores cargados)
${lineas.join('\n')}
Cuando un material encaje con alguno de estos rubros, armá "busqueda" con la palabra clave de ese rubro tal como figura acá (es lo que hace que aparezcan proveedores). Si algo que el proyecto necesita no figura en ningún rubro, igual incluilo en la lista con una palabra genérica de rubro.`;
  } catch (error) {
    console.error('VETAS IA: no se pudo leer el catálogo de la guía:', error);
    return '';
  }
};

const limpio = (v: unknown): string => String(v ?? '').trim();

/** Valida y recorta el historial que manda el frontend (no se confía en nada de lo que llega). */
export const normalizarMensajes = (raw: unknown): MensajeChat[] | null => {
  if (!Array.isArray(raw)) return null;
  const max = config.ai.maxMessageChars;
  const mensajes: MensajeChat[] = [];
  for (const m of raw) {
    if (!m || typeof m !== 'object') continue;
    const content = limpio((m as { content?: unknown }).content).slice(0, max);
    if (!content) continue;
    const esAsistente = (m as { role?: unknown }).role === 'assistant';
    const materiales = esAsistente ? normalizarMateriales((m as { materiales?: unknown }).materiales) : null;
    mensajes.push({ role: esAsistente ? 'assistant' : 'user', content, ...(materiales && { materiales }) });
  }
  const recientes = mensajes.slice(-(config.ai.maxTurnsPerProject * 2));
  if (recientes.length === 0 || recientes[recientes.length - 1].role !== 'user') return null;
  return recientes;
};

interface SalidaModelo {
  respuesta: string;
  proyecto: string;
  listo: boolean;
  materiales: { nombre: string; nota: string; busqueda: string }[];
}

const interpretar = (texto: string): SalidaModelo | null => {
  let obj: unknown;
  try {
    obj = JSON.parse(texto);
  } catch {
    const m = texto.match(/\{[\s\S]*\}/);
    if (!m) return null;
    try {
      obj = JSON.parse(m[0]);
    } catch {
      return null;
    }
  }
  if (!obj || typeof obj !== 'object') return null;
  const o = obj as Record<string, unknown>;
  const respuesta = limpio(o.respuesta).slice(0, 1500);
  if (!respuesta) return null;
  const materiales = (Array.isArray(o.materiales) ? o.materiales : [])
    .map((m) => {
      const x = (m ?? {}) as Record<string, unknown>;
      return { nombre: limpio(x.nombre).slice(0, 80), nota: limpio(x.nota).slice(0, 140), busqueda: limpio(x.busqueda).slice(0, 60) };
    })
    .filter((m) => m.nombre && m.busqueda)
    .slice(0, MAX_MATERIALES);
  // La lista manda: si el modelo la trae, es una propuesta aunque se olvide de marcar "listo" (le pasó en pruebas)
  return { respuesta, proyecto: limpio(o.proyecto).toLowerCase().slice(0, 40), listo: materiales.length > 0, materiales };
};

/** Los turnos previos del asistente se reenvían con el mismo formato JSON que se le exige: si aparecen como
 *  texto plano, el modelo los imita y deja de responder en JSON. */
const comoHistorial = (m: MensajeChat): MensajeChat =>
  m.role === 'assistant'
    ? { role: 'assistant', content: JSON.stringify({ respuesta: m.content, listo: Boolean(m.materiales?.length), materiales: m.materiales ?? [] }) }
    : { role: 'user', content: m.content };

const llamarModelo = async (mensajes: MensajeChat[], lang: Lang): Promise<SalidaModelo> => {
  const res = await fetch(`${config.ai.baseUrl}/chat/completions`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${config.ai.apiKey}` },
    body: JSON.stringify({
      model: config.ai.model,
      temperature: 0.3,
      max_tokens: config.ai.maxOutputTokens,
      // Los gpt-oss razonan antes de responder: en "low" contestan en ~1 s y no gastan los tokens de salida pensando
      ...(config.ai.model.includes('gpt-oss') && { reasoning_effort: process.env.AI_REASONING_EFFORT || 'medium' }),
      response_format: { type: 'json_object' },
      messages: [{ role: 'system', content: SISTEMA(lang, await catalogoGuia()) }, ...mensajes.map(comoHistorial)],
    }),
    signal: AbortSignal.timeout(30_000),
  });
  if (!res.ok) {
    const cuerpo = await res.text();
    // Si igual contestó en texto plano, Groq lo rechaza (json_validate_failed) pero devuelve lo generado:
    // sirve como respuesta de una pregunta más de la entrevista.
    try {
      const generado = limpio(JSON.parse(cuerpo)?.error?.failed_generation);
      if (generado && !generado.startsWith('{')) return { respuesta: generado.slice(0, 1500), proyecto: '', listo: false, materiales: [] };
    } catch {
      /* cuerpo que no es JSON: se informa abajo */
    }
    throw new Error(`El modelo respondió ${res.status}: ${cuerpo.slice(0, 300)}`);
  }
  const data = (await res.json()) as { choices?: { message?: { content?: string } }[] };
  const salida = interpretar(data.choices?.[0]?.message?.content ?? '');
  if (!salida) throw new Error('El modelo devolvió una respuesta que no se pudo interpretar');
  return salida;
};

const RELLENO = new Set(['para', 'con', 'sin', 'del', 'los', 'las', 'una', 'uno', 'por', 'que', 'tipo']);

/** "tapacantos" -> "tapacanto", "correderas" -> "corredera", "bisagras" -> "bisagra" (los proveedores suelen escribir el singular). */
const singular = (w: string): string => (w.length > 4 && w.endsWith('ces') ? `${w.slice(0, -3)}z` : w.length > 4 && w.endsWith('es') && /[nrdzl]es$/.test(w) ? w.slice(0, -2) : w.length > 3 && w.endsWith('s') ? w.slice(0, -1) : w);

/**
 * Busca proveedores del más al menos específico, y se detiene en el primer paso que encuentre alguno:
 *  1. índice de texto con la frase completa y con cada palabra (en plural y en singular);
 *  2. contenido del texto de la empresa con LIKE: encuentra palabras cortas como "mdf" que el índice de texto de
 *     la base ignora (y no depende del plural/singular);
 *  3. categorías de la guía cuyo nombre contiene el material, con las empresas anotadas en ellas.
 */
const candidatasPara = async (busqueda: string, lang: Lang): Promise<EmpresaGuia[]> => {
  const palabras = busqueda
    .toLowerCase()
    .split(/\s+/)
    .filter((w) => w.length >= 3 && !RELLENO.has(w));
  const intentos = [...new Set([busqueda.toLowerCase(), ...palabras, ...palabras.map(singular)])];
  const op = { page: 1, limit: CANDIDATAS_POR_MATERIAL };

  for (const q of intentos) {
    const { empresas } = await buscarEmpresas(q, lang, op);
    if (empresas.length > 0) return empresas;
  }
  for (const q of [...palabras.map(singular), busqueda.toLowerCase()]) {
    const { empresas } = await buscarEmpresas(q, lang, { ...op, like: true });
    if (empresas.length > 0) return empresas;
  }
  for (const q of intentos) {
    for (const cat of await buscarCategorias(q, lang, 2)) {
      const r = await listarResultados(cat.id, lang, op);
      if (r && r.empresas.length > 0) return r.empresas;
    }
  }
  return [];
};

/** Sortea `n` al azar (Fisher-Yates) para que cada consulta muestre proveedores distintos y todos tengan su turno. */
const sortear = <T>(lista: T[], n: number): T[] => {
  const copia = [...lista];
  for (let i = copia.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copia[i], copia[j]] = [copia[j], copia[i]];
  }
  return copia.slice(0, n);
};

const proveedoresPara = async (busqueda: string, lang: Lang): Promise<EmpresaGuia[]> =>
  sortear(await candidatasPara(busqueda, lang), PROVEEDORES_POR_MATERIAL);

/** Embudo. Va "en segundo plano" (sin await): nunca demora ni rompe la respuesta. */
const registrarPropuesta = async (sid: string, uid: number | null, lang: Lang, mensajes: MensajeChat[], proyecto: string, materiales: number) => {
  const turnos = mensajes.filter((m) => m.role === 'user').length;
  const eventos: Parameters<typeof registrar>[0] = [{ tipo: 'turn', sid, meta: { n: turnos, lang } }];
  if (turnos === 1) eventos.push({ tipo: 'project_started', sid, meta: { lang, proyecto } });
  if (materiales > 0) eventos.push({ tipo: 'list_generated', sid, meta: { proyecto, materiales, lang } });
  // Quién fue (SITIO_USUARIOS.ID): permite contar usuarios distintos y, más adelante, avisarles a los proveedores
  await registrar(eventos.map((e) => ({ ...e, meta: { ...e.meta, uid } })));
};

export const conversar = async (
  raw: unknown,
  lang: Lang,
  sid = 'anonimo-sin-sesion',
  uid: number | null = null
): Promise<{ ok: true; datos: RespuestaVetasIa } | { ok: false; codigo: ErrorVetasIa }> => {
  if (!config.ai.apiKey) return { ok: false, codigo: 'no-configurado' };
  const mensajes = normalizarMensajes(raw);
  if (!mensajes) return { ok: false, codigo: 'invalida' };

  try {
    const salida = await llamarModelo(mensajes, lang);
    const materiales: MaterialPropuesto[] = salida.listo ? salida.materiales : [];
    void registrarPropuesta(sid, uid, lang, mensajes, salida.proyecto, materiales.length);
    return { ok: true, datos: { respuesta: salida.respuesta, materiales } };
  } catch (error) {
    console.error('Error en VETAS IA:', error);
    return { ok: false, codigo: 'servicio' };
  }
};

/** Valida la lista que el visitante confirmó (viene del navegador: no se confía en nada). */
export const normalizarMateriales = (raw: unknown): MaterialPropuesto[] | null => {
  if (!Array.isArray(raw)) return null;
  const lista = raw
    .map((m) => {
      const x = (m ?? {}) as Record<string, unknown>;
      return { nombre: limpio(x.nombre).slice(0, 80), nota: limpio(x.nota).slice(0, 140), busqueda: limpio(x.busqueda).slice(0, 60) };
    })
    .filter((m) => m.nombre && m.busqueda)
    .slice(0, MAX_MATERIALES);
  return lista.length > 0 ? lista : null;
};

/**
 * Segundo paso: con la lista que el visitante revisó y confirmó, busca los proveedores en la guía. No usa el
 * modelo (no gasta cuota de IA); lo único que se registra es qué se mostró.
 */
export const buscarProveedoresDeLista = async (
  raw: unknown,
  lang: Lang,
  sid = 'anonimo-sin-sesion',
  uid: number | null = null
): Promise<{ ok: true; datos: { materiales: MaterialRecomendado[] } } | { ok: false; codigo: 'invalida' | 'servicio' }> => {
  const lista = normalizarMateriales(raw);
  if (!lista) return { ok: false, codigo: 'invalida' };
  try {
    const materiales: MaterialRecomendado[] = await Promise.all(
      lista.map(async (m) => ({
        ...m,
        // Si la búsqueda de un material falla, el visitante igual recibe la lista (sin proveedores para ese ítem)
        proveedores: await proveedoresPara(m.busqueda, lang).catch((e) => {
          console.error('VETAS IA: falló la búsqueda de proveedores de', m.busqueda, e);
          return [];
        }),
      }))
    );
    void registrarConfirmacion(sid, uid, lang, materiales);
    return { ok: true, datos: { materiales } };
  } catch (error) {
    console.error('Error buscando proveedores en VETAS IA:', error);
    return { ok: false, codigo: 'servicio' };
  }
};

const registrarConfirmacion = async (sid: string, uid: number | null, lang: Lang, materiales: MaterialRecomendado[]) => {
  const eventos: Parameters<typeof registrar>[0] = [{ tipo: 'list_confirmed', sid, meta: { materiales: materiales.length, lang } }];
  for (const m of materiales) {
    eventos.push({ tipo: 'material_listed', sid, meta: { material: m.busqueda, proveedores: m.proveedores.length } });
    for (const prov of m.proveedores) eventos.push({ tipo: 'provider_impression', sid, providerId: prov.id, meta: { material: m.busqueda } });
  }
  await registrar(eventos.map((e) => ({ ...e, meta: { ...e.meta, uid } })));
  await registrarSinProveedor(materiales.filter((m) => m.proveedores.length === 0).map((m) => m.busqueda), lang);
};
