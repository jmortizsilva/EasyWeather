import { CURRENT_LOCATION_ID, NotificationSettings, Place } from '../types';

// El lugar predeterminado: en el que se abre la app, y del que son el aviso de temperatura y los
// oficiales. Existe para quien no quiere dar la ubicación (un probador de Android, 2026-12-28): la
// app se abría siempre en «Mi ubicación» y esos avisos solo sabían funcionar con ella.
//
// Lógica pura: guardarlo y pedir permisos es cosa de los contextos.

/**
 * El predeterminado que toca. Un lugar guardado manda siempre; «Mi ubicación» solo vale si hay de
 * dónde sacarla. Sin ella se coge el primero de la lista, para no abrir en una pantalla vacía.
 */
export function resolverPredeterminado(
  guardado: string | undefined,
  places: Place[],
  hayUbicacion: boolean,
): string {
  if (guardado !== undefined && places.some((p) => p.id === guardado)) {
    return guardado;
  }
  return hayUbicacion ? CURRENT_LOCATION_ID : (places[0]?.id ?? CURRENT_LOCATION_ID);
}

export interface SituacionPermiso {
  concedido: boolean;
  /** El sistema dice que nunca se ha preguntado. */
  sinContestar: boolean;
  /** Si el sistema todavía enseña el diálogo. */
  sePuedePedir: boolean;
  /** Cuándo se instaló la app, solo en Android. En iOS `sinContestar` ya es fiable. */
  instalacion?: string;
  /** La instalación en que se preguntó por última vez. */
  preguntadoEn?: string;
}

/**
 * Si toca pedir la ubicación al abrir. No basta con lo que dice el sistema: en Android, la copia de
 * seguridad restaura la nota de «ya preguntado» de Expo al reinstalar o cambiar de móvil. La app no
 * preguntaba y enseñaba la ubicación de la instalación anterior (visto en el Pixel, 2026-12-28).
 */
export function debePedirUbicacion(s: SituacionPermiso): boolean {
  if (s.concedido || !s.sePuedePedir) {
    return false;
  }
  return s.sinContestar || (s.instalacion !== undefined && s.instalacion !== s.preguntadoEn);
}

/** El que queda al quitar un lugar: si era el predeterminado, «Mi ubicación» o el siguiente. */
export function predeterminadoAlQuitar(
  quitado: string,
  actual: string,
  places: Place[],
  hayPermiso: boolean,
): string {
  if (quitado !== actual) {
    return actual;
  }
  const indice = places.findIndex((p) => p.id === quitado);
  const quedan = places.filter((p) => p.id !== quitado);
  if (hayPermiso || quedan.length === 0) {
    return CURRENT_LOCATION_ID;
  }
  return (quedan[indice] ?? quedan[0]).id;
}

/** De qué lugares hablan los avisos activados. */
export interface UsoDeUbicacion {
  /**
   * Seguir al teléfono con la app cerrada. Solo con «Mi ubicación» de predeterminado: el servidor
   * guarda UNA ubicación por teléfono, y con un lugar fijo la ocupa ese lugar.
   */
  seguir: boolean;
  /** Hay un resumen de «Mi ubicación» con otro predeterminado: va con el sitio leído al abrir. */
  resumenSinSeguir: boolean;
}

export function usoDeUbicacion(
  ajustes: NotificationSettings,
  predeterminadoId: string,
): UsoDeUbicacion {
  const resumen = ajustes.summaries.some((s) => s.enabled && s.placeId === CURRENT_LOCATION_ID);
  const delPredeterminado = ajustes.threshold.enabled || ajustes.avisosOficiales.enabled;
  const fijo = predeterminadoId !== CURRENT_LOCATION_ID;
  return {
    seguir: !fijo && (resumen || delPredeterminado),
    resumenSinSeguir: fijo && resumen,
  };
}

/** En Hoy, a quien no ha dado la ubicación y aún no tiene lugares. */
export const TEXTO_SIN_UBICACION =
  'Sin tu ubicación, la app te dará el tiempo y los avisos del lugar que añadas en Mis lugares.';

/** Cómo se llama «Mi ubicación» en las listas cuando no se puede usar. */
export const UBICACION_SIN_PERMISO = 'Mi ubicación, sin permiso';

export const EXPLICACION_PREDETERMINADO =
  'La app se abre en este lugar, y de él son el aviso de temperatura y los avisos oficiales.';

export const FALTA_LUGAR_AVISO =
  'Elige un lugar predeterminado en Mis lugares o permite la ubicación para recibir este aviso.';

export const FALTA_LUGAR_RESUMEN =
  'Elige otro lugar para este resumen o permite la ubicación para recibirlo.';

export const RESUMEN_SIN_SEGUIR =
  'El resumen de Mi ubicación usará el sitio donde abriste la app por última vez.';

export const anuncioPredeterminado = (nombre: string) => `Lugar predeterminado, ${nombre}`;

export const errorSinPermiso = (nombreActual: string) => ({
  titulo: 'Sin permiso de ubicación',
  texto: `El lugar predeterminado sigue siendo ${nombreActual}. Para usar Mi ubicación, permite la ubicación de EasyWeather en los ajustes del teléfono.`,
});

/** Al pulsar «Actualizar mi ubicación» y decir que no. `ultima` es la que se sigue enseñando. */
export const errorActualizarSinPermiso = (ultima: string | undefined) => ({
  titulo: 'Sin permiso de ubicación',
  texto:
    (ultima ? `Se sigue mostrando la última ubicación, ${ultima}. ` : '') +
    'Puedes permitir la ubicación de EasyWeather en los ajustes del teléfono, o añadir un lugar en Mis lugares y usar la app sin ella.',
});

/** Las notas de Avisos. `nombre` es el del lugar fijo; sin él, el predeterminado es la ubicación. */
export function notaTemperatura(nombre: string | undefined): string {
  return nombre
    ? `Te avisa cuando la temperatura en ${nombre} sube de tu máximo o baja de tu mínimo.`
    : 'La app vigila tu ubicación actual y te avisa cuando la temperatura sube de tu máximo o baja de tu mínimo.';
}

export function notaOficiales(nombre: string | undefined): string {
  const zona = nombre
    ? `Te llegan los de la zona de ${nombre}.`
    : 'Te llegan si tu ubicación está en la zona avisada.';
  return `No son reglas tuyas: son los avisos que emite AEMET por lluvias, tormentas, viento, calor, nieve y otros fenómenos. ${zona} Solo hay avisos en España.`;
}

export function notaServidor(nombre: string | undefined): string {
  const envio = nombre
    ? 'Los avisos los envía un servidor con los lugares que has elegido y tu configuración, para poder avisarte aunque no abras la app.'
    : 'Los avisos los envía un servidor con tu ubicación y tu configuración, para poder avisarte del tiempo del sitio donde estés aunque no abras la app.';
  return `${envio} Puedes ver qué datos guarda en la política de privacidad.`;
}
